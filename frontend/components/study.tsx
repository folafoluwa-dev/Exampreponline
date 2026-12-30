'use client';
import { useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { FiBookmark } from 'react-icons/fi';
import { api } from '@/lib/api';
import { useApi } from '@/lib/hooks';
import { asList, label, pick, safeUrl } from '@/lib/format';
import { useTaxonomy } from '@/lib/taxonomy';
import { ActionButton, Alert, Async, Button, Card, Empty, Pagination, useToast } from './ui';
import { Filters } from './form';

export function ExamList({ mode, empty }: { mode: string; empty: string }) {
  const tax = useTaxonomy();
  const [f, setF] = useState<any>({});
  const q = useApi('/cbt-exams');
  return (
    <div className="stack">
      <Filters values={f} onChange={setF} fields={[{ name: 'examinationTypeId', label: 'Examination', options: tax.typeOptions }, { name: 'subjectId', label: 'Subject', options: tax.subjectOptions }]} />
      <Async q={q}>
        {(d: any) => {
          const rows = asList(d).filter((x) => (!x.mode || x.mode === mode) && (!f.examinationTypeId || x.examinationTypeId === f.examinationTypeId) && (!f.subjectId || x.subjectId === f.subjectId));
          if (!rows.length) return <Card><Empty title={empty} text="Nothing has been published for this selection yet." /></Card>;
          return <div className="grid">{rows.map((x) => (
            <Card key={x.id}>
              <div className="tags"><span className="chip">{tax.typeName(x.examinationTypeId)}</span>{x.subjectId ? <span className="chip">{tax.subjectName(x.subjectId)}</span> : null}{x.isPremium ? <span className="badge badge-warn">Premium</span> : null}</div>
              <h3>{x.title}</h3>
              <p className="muted">{[x.isTimed === false ? 'Untimed' : x.durationMinutes && `${x.durationMinutes} minutes`, x.questionCount && `${x.questionCount} questions`].filter(Boolean).join(' · ')}</p>
              <Button href={`/student/cbt/${x.id}`} size="sm">View and start</Button>
            </Card>
          ))}</div>;
        }}
      </Async>
    </div>
  );
}

function Question({ q, tax }: any) {
  const [picked, setPicked] = useState('');
  const [explanation, setExplanation] = useState<any>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const toast = useToast();
  const image = safeUrl(pick(q, 'imageMedia.url', 'imageMedia.publicUrl', 'imageUrl'));
  async function explain() {
    setBusy(true); setError('');
    try { setExplanation(await api(`/questions/${q.id}/explanation`)); }
    catch (e: any) { setError(e.status === 404 ? 'No explanation has been added for this question.' : e.message); }
    finally { setBusy(false); }
  }
  async function bookmark() {
    try { await api(`/students/me/bookmarks/${q.id}`, { method: 'POST' }); setSaved(true); toast('Question bookmarked.'); }
    catch (e: any) { toast(e.message, 'bad'); }
  }
  return (
    <Card>
      <div className="row between"><div className="tags">{q.examinationYear ? <span className="chip">{q.examinationYear}</span> : null}{q.subjectId ? <span className="chip">{tax.subjectName(q.subjectId)}</span> : null}{q.difficulty ? <span className="chip">{label(q.difficulty)}</span> : null}</div>
        <Button size="sm" variant="secondary" onClick={bookmark} disabled={saved}><FiBookmark /> {saved ? 'Saved' : 'Bookmark'}</Button></div>
      {q.passageText ? <p className="muted">{q.passageText}</p> : null}
      <p className="stem">{q.stem}</p>
      {image ? <img src={image} alt="Illustration for this question" /> : null}
      {(q.options || []).map((o: any, i: number) => (
        <button key={o.id || i} type="button" className={`option${picked === (o.id || String(i)) ? ' on' : ''}`} aria-pressed={picked === (o.id || String(i))} onClick={() => setPicked(o.id || String(i))}><b>{o.label || String.fromCharCode(65 + i)}</b><span>{o.content || o.text}</span></button>
      ))}
      <div className="row" style={{ marginTop: 14 }}><Button size="sm" variant="ghost" busy={busy} onClick={explain}>Show explanation</Button></div>
      {explanation ? <Alert>{explanation.content}</Alert> : null}
      {error ? <Alert tone="warn">{error}</Alert> : null}
    </Card>
  );
}

/** Published questions, one page at a time. Selections here are not marked or recorded. */
export function QuestionBrowser({ years }: { years?: boolean }) {
  const params = useSearchParams();
  const tax = useTaxonomy();
  const [f, setF] = useState<any>({ page: 1, subjectId: params.get('subjectId') || '' });
  const topics = useApi(f.subjectId ? '/topics' : null, { subjectId: f.subjectId });
  const q = useApi('/questions', { ...f, limit: 5 });
  return (
    <div className="stack">
      <Filters values={f} onChange={(v: any) => setF(v.subjectId !== f.subjectId ? { ...v, topicId: '' } : v)} fields={[
        { name: 'examinationTypeId', label: 'Examination', options: tax.typeOptions }, { name: 'subjectId', label: 'Subject', options: tax.subjectOptions },
        { name: 'topicId', label: 'Topic', options: asList(topics.data).map((t) => [t.id, t.name]) },
        ...(years ? [{ name: 'year', label: 'Year', type: 'number' }] : []),
        { name: 'difficulty', label: 'Difficulty', options: [['EASY', 'Easy'], ['MEDIUM', 'Medium'], ['HARD', 'Hard']] },
        { name: 'search', label: 'Search text' },
      ]} />
      <Alert>This is a browsing view: your choices are not marked or saved to your results. Use a practice set or mock exam for scored work.</Alert>
      <Async q={q} isEmpty={(d: any) => !asList(d).length} empty={<Card><Empty title="No questions found" text="Try different filters. Premium past papers need a plan that includes them." /></Card>}>
        {(d: any) => (<>
          <p className="muted">{d.meta?.total ?? asList(d).length} questions</p>
          {asList(d).map((x) => <Question key={x.id} q={x} tax={tax} />)}
          <Pagination meta={d.meta} page={f.page} onPage={(page: number) => setF({ ...f, page })} />
        </>)}
      </Async>
    </div>
  );
}
