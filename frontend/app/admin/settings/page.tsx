'use client';
import { useState } from 'react';
import { api } from '@/lib/api';
import { useApi } from '@/lib/hooks';
import { asList, fmtDate, label } from '@/lib/format';
import { Async, Card, Empty, PageHeader, Pagination, Table, Unavailable } from '@/components/ui';
import { Form } from '@/components/form';
const G = '/admin/gamification';
const save = (path: string) => (v: any) => { if (!window.confirm('Save these platform settings? They affect all students.')) throw new Error('Cancelled. Nothing was changed.'); return api(path, { method: 'PATCH', body: v }); };
export default function Settings() {
  const rewards = useApi(`${G}/config/rewards`);
  const rules = useApi(`${G}/config/rules`);
  const [page, setPage] = useState(1);
  const ledger = useApi(`${G}/points/transactions`, { page, limit: 10 });
  return (
    <div className="stack">
      <PageHeader title="Platform settings" subtitle="Gamification is the only configurable area exposed. Secrets are never shown." />
      <div className="grid-2">
        <Card title="Point rewards"><Async q={rewards}>{(c: any) => <Form initial={c} fields={[...['practiceExamPoints', 'cbtExamPoints', 'challengeCompletionFallbackPoints', 'streakDailyPoints', 'badgeAwardPoints'].map((n) => ({ name: n, label: label(n.replace(/([A-Z])/g, ' $1')), type: 'number' as const, min: 0 })), { name: 'streakMilestones', label: 'Streak milestones (JSON)', type: 'json' as const }, { name: 'performanceMilestones', label: 'Performance milestones (JSON)', type: 'json' as const }]} success="Rewards saved." onSubmit={save(`${G}/config/rewards`)} />}</Async></Card>
        <div className="stack">
          <Card title="Qualifying rules"><Async q={rules}>{(c: any) => <Form initial={c} fields={[{ name: 'qualifyingActivities', label: 'Qualifying activities', type: 'multi', options: [['EXAM_COMPLETED', 'Exam completed'], ['CHALLENGE_COMPLETED', 'Challenge completed']] }, { name: 'timezone', label: 'Timezone', required: true }, { name: 'maxPointsPerAdjustment', label: 'Maximum points per adjustment', type: 'number', min: 1 }]} success="Rules saved." onSubmit={save(`${G}/config/rules`)} />}</Async></Card>
          <Card title="Adjust a student’s points"><Form fields={[{ name: 'userId', label: 'User ID', required: true, full: true }, { name: 'delta', label: 'Points (negative to deduct)', type: 'number', required: true }, { name: 'description', label: 'Reason', required: true }]} submitLabel="Apply adjustment" success="Adjustment recorded." resetOnSuccess
            onSubmit={(v: any) => { if (!window.confirm(`Apply ${v.delta} points to this user? This is recorded permanently.`)) throw new Error('Cancelled.'); return api(`${G}/points/adjust`, { method: 'POST', body: { ...v, idempotencyKey: `adj-${v.userId}-${v.delta}-${Math.floor(Date.now() / 60000)}` } }); }} onSuccess={ledger.reload} /></Card>
          <Card title="Background jobs"><Form fields={[{ name: 'job', label: 'Job name', required: true, hint: 'Values are defined by GamificationJobName in Swagger.' }]} submitLabel="Run job" success="Job run." onSubmit={(v: any) => { if (!window.confirm(`Run ${v.job}?`)) throw new Error('Cancelled.'); return api(`${G}/jobs/run`, { method: 'POST', body: v }); }} /></Card>
        </div>
      </div>
      <Card title="Points ledger"><Async q={ledger}>{(d: any) => (<><Table rows={asList(d)} empty={<Empty title="No transactions" />} columns={[{ header: 'Date', cell: (t: any) => fmtDate(t.createdAt, true) }, { header: 'User', cell: (t: any) => t.user?.email || t.userId }, { header: 'Reason', cell: (t: any) => t.description || label(t.reason) }, { header: 'Points', cell: (t: any) => (t.delta > 0 ? `+${t.delta}` : t.delta) }]} /><Pagination meta={d.meta} page={page} onPage={setPage} /></>)}</Async></Card>
      <Unavailable title="General platform settings are not available" reason="Branding, contact details, legal text and feature switches cannot be edited from the site yet." needs={['GET/PATCH /admin/settings']} />
    </div>
  );
}
