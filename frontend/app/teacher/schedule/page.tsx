'use client';
import { useState } from 'react';
import Link from 'next/link';
import { FiChevronLeft, FiChevronRight, FiTrash2 } from 'react-icons/fi';
import { api } from '@/lib/api';
import { useAction, useApi } from '@/lib/hooks';
import { asList, label } from '@/lib/format';
import { Alert, Async, Badge, Button, Card, Empty, PageHeader, Tabs } from '@/components/ui';
import { LessonName, when } from '@/components/bookings';
import { useMe } from '@/components/teacher';
import { minutes } from '@/components/catalog';
const DAYS = ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY', 'SUNDAY'];
const toMin = (s: string) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3, 5));
function Availability({ initial, onSaved }: any) {
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const [rows, setRows] = useState<any[]>(initial.map((a: any) => ({ dayOfWeek: a.dayOfWeek, start: minutes(a.startMinute), end: minutes(a.endMinute), timezone: a.timezone })));
  const action = useAction();
  const [saved, setSaved] = useState(false);
  const set = (i: number, k: string, v: string) => { setSaved(false); setRows(rows.map((r, n) => (n === i ? { ...r, [k]: v } : r))); };
  const invalid = rows.some((r) => !r.start || !r.end || toMin(r.end) <= toMin(r.start));
  return (
    <>
      {rows.length === 0 ? <p className="muted">No availability set. Students can only book times you offer.</p> : null}
      {rows.map((r, i) => (
        <div key={i} className="filters" style={{ marginBottom: 10 }}>
          <label><select aria-label="Day" value={r.dayOfWeek} onChange={(e) => set(i, 'dayOfWeek', e.target.value)}>{DAYS.map((d) => <option key={d} value={d}>{label(d)}</option>)}{DAYS.includes(r.dayOfWeek) ? null : <option value={r.dayOfWeek}>{r.dayOfWeek}</option>}</select></label>
          <label><input type="time" aria-label="Start time" value={r.start} onChange={(e) => set(i, 'start', e.target.value)} /></label>
          <label><input type="time" aria-label="End time" value={r.end} onChange={(e) => set(i, 'end', e.target.value)} /></label>
          <label><input aria-label="Timezone" value={r.timezone} onChange={(e) => set(i, 'timezone', e.target.value)} /></label>
          <button className="icon-btn" aria-label="Remove time slot" onClick={() => { setSaved(false); setRows(rows.filter((_, n) => n !== i)); }}><FiTrash2 /></button>
        </div>
      ))}
      {invalid ? <Alert tone="bad">Each slot needs an end time later than its start time.</Alert> : null}
      {action.error ? <Alert tone="bad">{action.error.message}</Alert> : null}
      {saved ? <Alert tone="ok">Availability saved.</Alert> : null}
      <div className="row">
        <Button variant="secondary" onClick={() => setRows([...rows, { dayOfWeek: 'MONDAY', start: '16:00', end: '18:00', timezone: zone }])}>Add time slot</Button>
        <Button busy={action.busy} disabled={invalid} onClick={() => action.run(() => api('/teachers/me', { method: 'PATCH', body: { availability: rows.map((r) => ({ dayOfWeek: r.dayOfWeek, startMinute: toMin(r.start), endMinute: toMin(r.end), timezone: r.timezone })) } }), () => { setSaved(true); onSaved(); })}>Save availability</Button>
      </div>
    </>
  );
}
export default function Schedule() {
  const me = useMe();
  const [view, setView] = useState('week');
  const [offset, setOffset] = useState(0);
  const q = useApi('/teachers/me/bookings', { period: 'UPCOMING', page: 1, limit: 50 });
  const monday = new Date(); monday.setHours(0, 0, 0, 0); monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7) + offset * 7);
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  return (
    <div className="stack">
      <PageHeader title="Schedule" subtitle={`Booked sessions are shown in your device timezone (${zone}).`} />
      <Card>
        <Tabs value={view} onChange={setView} tabs={[['week', 'Week'], ['list', 'List']]} />
        <Async q={q}>
          {(d: any) => {
            const rows = asList(d).filter((b) => !['CANCELLED', 'REJECTED', 'REFUNDED'].includes(b.status));
            if (view === 'list') return rows.length ? <ul className="list">{rows.map((b) => <li key={b.id}><div className="grow"><strong><LessonName own id={b.lessonId} /></strong><small>{when(b)}</small></div><Badge value={b.status} /><Link href={`/teacher/bookings?open=${b.id}`}>Manage</Link></li>)}</ul> : <Empty title="No upcoming sessions" />;
            return (
              <>
                <div className="toolbar"><Button size="sm" variant="secondary" onClick={() => setOffset(offset - 1)}><FiChevronLeft /> Previous</Button><strong>Week of {monday.toLocaleDateString('en-NG', { day: 'numeric', month: 'long', year: 'numeric' })}</strong><Button size="sm" variant="secondary" onClick={() => setOffset(offset + 1)}>Next <FiChevronRight /></Button></div>
                <div className="week">
                  {DAYS.map((day, i) => {
                    const date = new Date(monday); date.setDate(monday.getDate() + i);
                    return (
                      <div key={day}>
                        <h4>{label(day).slice(0, 3)} {date.getDate()}</h4>
                        {(me.data?.availability || []).filter((a: any) => a.dayOfWeek === day).map((a: any, n: number) => <span key={n} className="slot">Open {minutes(a.startMinute)}–{minutes(a.endMinute)}</span>)}
                        {rows.filter((b) => new Date(b.scheduledStartAt).toDateString() === date.toDateString()).map((b) => <Link key={b.id} className="slot booked" href={`/teacher/bookings?open=${b.id}`}>{new Date(b.scheduledStartAt).toLocaleTimeString('en-NG', { hour: '2-digit', minute: '2-digit' })} booked</Link>)}
                      </div>
                    );
                  })}
                </div>
              </>
            );
          }}
        </Async>
      </Card>
      <Card title="Weekly availability">
        <Async q={me}>{(t: any) => <Availability initial={t.availability || []} onSaved={me.reload} />}</Async>
      </Card>
    </div>
  );
}
