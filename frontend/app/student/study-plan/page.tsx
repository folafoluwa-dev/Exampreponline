'use client';
import { useState } from 'react';
import { api } from '@/lib/api';
import { useApi } from '@/lib/hooks';
import { asList, fmtDate, label } from '@/lib/format';
import { useTaxonomy } from '@/lib/taxonomy';
import { ActionButton, Async, Badge, Button, Card, Empty, Modal, PageHeader, useToast } from '@/components/ui';
import { Form, Field } from '@/components/form';
import { Bars } from '@/components/charts';
export default function StudyPlan() {
  const list = useApi('/students/me/study-plans');
  const [picked, setPicked] = useState('');
  const plans = asList(list.data);
  const id = plans.find((p) => p.id === picked)?.id || plans.find((p) => p.status === 'ACTIVE')?.id || plans[0]?.id;
  const detail = useApi(id ? `/students/me/study-plans/${id}` : null);
  const tax = useTaxonomy();
  const toast = useToast();
  const [modal, setModal] = useState<any>(null);
  const planFields: Field[] = [
    { name: 'title', label: 'Plan title', required: true, full: true },
    { name: 'examinationTypeId', label: 'Examination', type: 'select', options: tax.typeOptions },
    { name: 'targetScore', label: 'Target score (%)', type: 'number', min: 0, max: 100 },
    { name: 'startDate', label: 'Start date', type: 'date', required: true },
    { name: 'endDate', label: 'End date', type: 'date', required: true },
    { name: 'dailyQuestionGoal', label: 'Daily question goal', type: 'number', min: 1 },
    { name: 'status', label: 'Status', type: 'select', options: ['ACTIVE', 'PAUSED', 'COMPLETED', 'ARCHIVED'].map((s) => [s, label(s)]) },
    { name: 'description', label: 'Notes', type: 'textarea' },
  ];
  const taskFields: Field[] = [
    { name: 'title', label: 'Task', required: true, full: true },
    { name: 'scheduledDate', label: 'Date', type: 'date', required: true },
    { name: 'subjectId', label: 'Subject', type: 'select', options: tax.subjectOptions },
    { name: 'targetQuestionCount', label: 'Target questions', type: 'number', min: 0 },
    { name: 'completedQuestionCount', label: 'Completed questions', type: 'number', min: 0 },
    { name: 'status', label: 'Status', type: 'select', options: ['PENDING', 'IN_PROGRESS', 'COMPLETED', 'SKIPPED'].map((s) => [s, label(s)]) },
    { name: 'notes', label: 'Notes', type: 'textarea' },
  ];
  const refresh = () => { list.reload(); detail.reload(); };
  const done = (msg: string) => () => { toast(msg); setModal(null); refresh(); };
  return (
    <div className="stack">
      <PageHeader title="Study plan" actions={<Button onClick={() => setModal({ kind: 'plan' })}>New plan</Button>} />
      <Async q={list} isEmpty={(d: any) => !asList(d).length} empty={<Card><Empty title="You have no study plan yet" text="Set a date and a target, then break your revision into small dated tasks." action={<Button onClick={() => setModal({ kind: 'plan' })}>Create your first plan</Button>} /></Card>}>
        {() => (
          <>
            {plans.length > 1 ? <div className="filters"><label><select aria-label="Choose plan" value={id} onChange={(e) => setPicked(e.target.value)}>{plans.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}</select></label></div> : null}
            <Async q={detail}>
              {(p: any) => {
                const tasks = asList(p.tasks || p.items);
                const complete = tasks.filter((t) => t.status === 'COMPLETED').length;
                return (
                  <>
                    <Card title={p.title} action={<Badge value={p.status} />}>
                      <p className="muted">{fmtDate(p.startDate)} – {fmtDate(p.endDate)}{p.targetScore ? ` · target ${p.targetScore}%` : ''}{p.dailyQuestionGoal ? ` · ${p.dailyQuestionGoal} questions a day` : ''}</p>
                      <p>{p.description}</p>
                      {tasks.length ? <Bars unit="" items={[{ name: 'Tasks completed', value: complete, note: `of ${tasks.length}` }]} /> : null}
                      <div className="row" style={{ marginTop: 14 }}><Button size="sm" variant="secondary" onClick={() => setModal({ kind: 'plan', row: p })}>Edit plan</Button>
                        <ActionButton variant="danger" confirm="Delete this plan and its tasks?" run={() => api(`/students/me/study-plans/${p.id}`, { method: 'DELETE' })} success="Plan deleted." onDone={() => { setPicked(''); list.reload(); }}>Delete plan</ActionButton></div>
                    </Card>
                    <Card title="Tasks" action={<Button size="sm" onClick={() => setModal({ kind: 'task', plan: p })}>Add task</Button>}>
                      {tasks.length ? <ul className="list">{tasks.map((t) => (
                        <li key={t.id}><div className="grow"><strong>{t.title || 'Task'}</strong><small>{fmtDate(t.scheduledDate)}{t.subjectId ? ` · ${tax.subjectName(t.subjectId)}` : ''}{t.targetQuestionCount ? ` · ${t.completedQuestionCount || 0}/${t.targetQuestionCount} questions` : ''}</small></div>
                          <Badge value={t.status} />
                          {t.status !== 'COMPLETED' ? <ActionButton run={() => api(`/students/me/study-plans/${p.id}/tasks/${t.id}`, { method: 'PATCH', body: { status: 'COMPLETED' } })} success="Task completed." onDone={refresh}>Complete</ActionButton> : null}
                          <Button size="sm" variant="ghost" onClick={() => setModal({ kind: 'task', plan: p, row: t })}>Edit</Button>
                          <ActionButton variant="danger" confirm="Delete this task?" run={() => api(`/students/me/study-plans/${p.id}/tasks/${t.id}`, { method: 'DELETE' })} success="Task deleted." onDone={refresh}>Delete</ActionButton></li>
                      ))}</ul> : <Empty title="No tasks in this plan" />}
                    </Card>
                  </>
                );
              }}
            </Async>
          </>
        )}
      </Async>
      {modal ? (
        <Modal wide title={`${modal.row ? 'Edit' : 'New'} ${modal.kind}`} onClose={() => setModal(null)}>
          {modal.kind === 'plan' ? (
            <Form fields={planFields} initial={modal.row} onSubmit={(v: any) => { if (v.endDate && v.startDate && v.endDate < v.startDate) throw new Error('The end date must be after the start date.'); return api(`/students/me/study-plans${modal.row ? `/${modal.row.id}` : ''}`, { method: modal.row ? 'PATCH' : 'POST', body: v }); }} onSuccess={done('Plan saved.')} />
          ) : (
            <Form fields={taskFields} initial={modal.row} onSubmit={(v: any) => api(`/students/me/study-plans/${modal.plan.id}/tasks${modal.row ? `/${modal.row.id}` : ''}`, { method: modal.row ? 'PATCH' : 'POST', body: v })} onSuccess={done('Task saved.')} />
          )}
        </Modal>
      ) : null}
    </div>
  );
}
