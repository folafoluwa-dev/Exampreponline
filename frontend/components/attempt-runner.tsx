'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { FiFlag, FiChevronLeft, FiChevronRight, FiClock } from 'react-icons/fi';
import { api } from '@/lib/api';
import { duration, safeUrl } from '@/lib/format';
import { Alert, Button, Card, ErrorBox, Loading, Modal } from './ui';

const read = (k: string) => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch { return null; } };
const write = (k: string, v: any) => { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); } catch {} };
const newKey = () => (typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`);

export function AttemptRunner({ id }: { id: string }) {
  const router = useRouter();
  const [attempt, setAttempt] = useState<any>(null);
  const [loadError, setLoadError] = useState<any>(null);
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string | null>>({});
  const [flags, setFlags] = useState<Record<string, boolean>>({});
  const [feedback, setFeedback] = useState<Record<string, any>>({});
  const [waiting, setWaiting] = useState(0);
  const [notice, setNotice] = useState('');
  const [left, setLeft] = useState<number | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const pending = useRef<Record<string, string | null>>({});
  const flushing = useRef<Promise<boolean> | null>(null);
  const deadline = useRef<number | null>(null);
  const autoDone = useRef(false);
  const submitLock = useRef(false);
  const store = `epo.pending.${id}`;

  const persist = () => { const n = Object.keys(pending.current).length; write(store, n ? pending.current : null); setWaiting(n); };
  const setClock = (s: any) => { if (s === null || s === undefined) return; deadline.current = Date.now() + Number(s) * 1000; setLeft(Number(s)); };

  /** Sends queued answers one at a time. Resolves true when nothing is left unsaved. */
  const flush = useCallback((): Promise<boolean> => {
    if (flushing.current) return flushing.current;
    flushing.current = (async () => {
      for (;;) {
        const qid = Object.keys(pending.current)[0];
        if (!qid) return true;
        const value = pending.current[qid];
        try {
          const r = await api(`/exam-attempts/${id}/answers/${qid}`, { method: 'PUT', body: { optionId: value } });
          if (r && (r.isCorrect !== undefined || r.explanation)) setFeedback((f) => ({ ...f, [qid]: r }));
          if (pending.current[qid] === value) delete pending.current[qid];
          persist();
        } catch (e: any) {
          if (e.status === 0 || e.status === 429 || e.status >= 500 || e.status === 401) return false; // keep and retry
          delete pending.current[qid]; persist();
          setNotice(`An answer was not accepted: ${e.message}`);
          load();
        }
      }
    })().finally(() => { flushing.current = null; });
    return flushing.current;
  }, [id]);

  const load = useCallback(async () => {
    try {
      const a = await api(`/exam-attempts/${id}`);
      const queued: Record<string, string | null> = a.status === 'IN_PROGRESS' ? read(store) || {} : {};
      pending.current = { ...queued, ...pending.current };
      const ans: any = {}, fl: any = {};
      (a.questions || []).forEach((q: any) => { if (q.id) { ans[q.id] = q.selectedOptionId; fl[q.id] = q.isFlagged; } });
      setAnswers({ ...ans, ...pending.current }); setFlags(fl); setAttempt(a); setLoadError(null);
      setClock(a.remainingSeconds); persist();
      if (a.status !== 'IN_PROGRESS') write(store, null); else if (Object.keys(pending.current).length) flush();
    } catch (e) { setLoadError(e); }
  }, [id]);
  useEffect(() => { load(); }, [load]);

  const submit = useCallback(async (auto = false) => {
    if (submitLock.current) return;
    submitLock.current = true; setSubmitting(true); setSubmitError('');
    try {
      const saved = await flush();
      if (!saved && !auto) throw new Error('Some answers have not reached the server yet. Check your connection, then submit again.');
      const keyName = `epo.submit.${id}`;
      const key = read(keyName) || newKey();
      write(keyName, key);
      await api(`/exam-attempts/${id}/submit`, { method: 'POST', body: { idempotencyKey: key } });
      write(store, null);
      const challenge = read(`epo.challenge.${id}`);
      if (challenge) await api(`/students/me/gamification/challenges/${challenge}/complete`, { method: 'POST', body: { attemptId: id } }).catch(() => {});
      router.replace(`/student/results/${id}`);
    } catch (e: any) {
      setSubmitError(e.message); setConfirm(false);
      submitLock.current = false; setSubmitting(false);
    }
  }, [id, flush]);

  const live = attempt?.status === 'IN_PROGRESS';
  useEffect(() => {
    if (!live) return;
    const tick = setInterval(() => {
      if (deadline.current === null) return;
      const s = Math.max(0, Math.round((deadline.current - Date.now()) / 1000));
      setLeft(s);
      if (s === 0 && !autoDone.current) { autoDone.current = true; submit(true); }
    }, 500);
    const retry = setInterval(() => { if (Object.keys(pending.current).length) flush(); }, 5000);
    const sync = setInterval(async () => {
      try { const p = await api(`/exam-attempts/${id}/progress`); if (p.status !== 'IN_PROGRESS') load(); else setClock(p.remainingSeconds); } catch {}
    }, 30000);
    const online = () => flush();
    const leaving = (e: BeforeUnloadEvent) => { if (Object.keys(pending.current).length) { e.preventDefault(); e.returnValue = ''; } };
    window.addEventListener('online', online); window.addEventListener('beforeunload', leaving);
    return () => { clearInterval(tick); clearInterval(retry); clearInterval(sync); window.removeEventListener('online', online); window.removeEventListener('beforeunload', leaving); };
  }, [live, id, flush, load, submit]);

  if (loadError && !attempt) return <ErrorBox error={loadError} onRetry={load} />;
  if (!attempt) return <Loading lines={5} text="Loading your attempt" />;
  if (!live) {
    return (
      <Card><div className="state"><h3>This attempt is closed</h3><p>Status: {String(attempt.status).toLowerCase()}. Answers can no longer be changed.</p><div className="row center"><Button href={`/student/results/${id}`}>View result</Button><Button variant="secondary" href="/student/history">Back to history</Button></div></div></Card>
    );
  }
  const questions = [...(attempt.questions || [])].sort((a, b) => a.order - b.order);
  if (!questions.length) return <Card><div className="state"><h3>This attempt has no questions</h3><Button href="/student/mock-exams">Back to exams</Button></div></Card>;
  const q = questions[Math.min(index, questions.length - 1)];
  const fb = q.id ? feedback[q.id] : null;
  const answered = questions.filter((x) => x.id && answers[x.id]).length;
  const flagged = questions.filter((x) => x.id && flags[x.id]).length;
  const image = safeUrl(q.imageUrl);
  const unsupported = q.questionType === 'NUMERIC' && !q.options?.length;

  function choose(optionId: string | null) {
    if (!q.id || submitting || left === 0) return;
    setAnswers((a) => ({ ...a, [q.id]: optionId }));
    setFeedback((f) => { const n = { ...f }; delete n[q.id]; return n; });
    pending.current[q.id] = optionId; persist(); flush();
  }
  async function toggleFlag() {
    const on = !flags[q.id];
    setFlags((f) => ({ ...f, [q.id]: on }));
    try { await api(`/exam-attempts/${id}/flag/${q.id}`, { method: on ? 'POST' : 'DELETE' }); }
    catch (e: any) { setFlags((f) => ({ ...f, [q.id]: !on })); setNotice(`Could not update the review flag: ${e.message}`); }
  }

  return (
    <div className="cbt">
      <div className="cbt-bar">
        <div><h1>{attempt.title || 'Examination'}</h1><small aria-live="polite">{waiting ? `${waiting} answer${waiting > 1 ? 's' : ''} waiting to be saved` : 'All answers saved'}</small></div>
        {left !== null ? <div className={`timer${left < 300 ? ' low' : ''}`} role="timer" aria-label={`Time remaining ${duration(left)}`}><FiClock aria-hidden /> {duration(left)}</div> : <span>Untimed</span>}
        <Button variant="accent" size="sm" busy={submitting} onClick={() => setConfirm(true)}>Submit</Button>
      </div>
      <div className="stack">
        {waiting ? <Alert tone="warn">Your latest answers are stored on this device and will be sent automatically. Keep this page open. <Button variant="ghost" size="sm" onClick={() => flush()}>Retry now</Button></Alert> : null}
        {notice ? <Alert tone="warn">{notice}</Alert> : null}
        {submitError ? <Alert tone="bad">Submission failed: {submitError} <Button size="sm" variant="secondary" onClick={() => submit(left === 0)}>Try again</Button></Alert> : null}
        <Card>
          <div className="row between"><strong>Question {index + 1} of {questions.length}</strong>{q.id ? <Button size="sm" variant={flags[q.id] ? 'accent' : 'secondary'} onClick={toggleFlag} aria-pressed={!!flags[q.id]}><FiFlag /> {flags[q.id] ? 'Flagged' : 'Flag for review'}</Button> : null}</div>
          <p className="stem">{q.stem}</p>
          {image ? <img src={image} alt="Illustration for this question" /> : null}
          {!q.id ? <Alert tone="warn">This question can no longer be answered.</Alert> : null}
          {q.questionType === 'MULTIPLE_CHOICE' ? <Alert>The platform currently records one selected option per question.</Alert> : null}
          {unsupported ? <Alert tone="warn">Typed numeric answers are not supported yet.</Alert> : null}
          <div role="radiogroup" aria-label="Answer options">
            {(q.options || []).map((o: any, i: number) => {
              const on = answers[q.id] === o.id;
              const mark = on && fb?.isCorrect !== undefined ? (fb.isCorrect ? ' right' : ' wrong') : '';
              return (
                <button key={o.id} type="button" role="radio" aria-checked={on} className={`option${on ? ' on' : ''}${mark}`} disabled={!q.id || submitting || left === 0} onClick={() => choose(o.id)}>
                  <b>{o.label || String.fromCharCode(65 + i)}</b><span>{o.content || o.text}</span>
                </button>
              );
            })}
          </div>
          {fb?.isCorrect !== undefined ? <Alert tone={fb.isCorrect ? 'ok' : 'bad'}>{fb.isCorrect ? 'Correct.' : 'Not correct.'} {fb.explanation}</Alert> : null}
          <div className="row between" style={{ marginTop: 18 }}>
            <Button variant="secondary" disabled={index === 0} onClick={() => setIndex(index - 1)}><FiChevronLeft /> Previous</Button>
            {answers[q.id] ? <Button variant="ghost" size="sm" onClick={() => choose(null)}>Clear answer</Button> : null}
            <Button disabled={index >= questions.length - 1} onClick={() => setIndex(index + 1)}>Next <FiChevronRight /></Button>
          </div>
        </Card>
      </div>
      <Card title="Questions">
        <p className="muted">{answered} answered · {questions.length - answered} left · {flagged} flagged</p>
        <div className="palette">
          {questions.map((x, i) => <button key={x.id || i} className={`${x.id && answers[x.id] ? 'answered' : ''}${x.id && flags[x.id] ? ' flagged' : ''}${i === index ? ' current' : ''}`} aria-label={`Question ${i + 1}${answers[x.id] ? ', answered' : ''}${flags[x.id] ? ', flagged' : ''}`} onClick={() => setIndex(i)}>{i + 1}</button>)}
        </div>
        <p style={{ marginTop: 16 }}><Link href="/student/history">Leave and resume later</Link><br /><small className="muted">The clock keeps running.</small></p>
      </Card>
      {confirm ? (
        <Modal title="Submit your attempt?" onClose={() => !submitting && setConfirm(false)}>
          <p>You answered {answered} of {questions.length} questions{flagged ? `, with ${flagged} flagged for review` : ''}. You cannot change answers after submitting.</p>
          <div className="row end"><Button variant="ghost" onClick={() => setConfirm(false)}>Keep working</Button><Button busy={submitting} onClick={() => submit(false)}>Submit now</Button></div>
        </Modal>
      ) : null}
    </div>
  );
}
