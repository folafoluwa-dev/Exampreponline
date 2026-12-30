'use client';
import { useState } from 'react';
import { api } from '@/lib/api';
import { useAction } from '@/lib/hooks';
import { parseImport } from '@/lib/csv';
import { useTaxonomy } from '@/lib/taxonomy';
import { Alert, Button, Card, PageHeader } from '@/components/ui';
export default function Import() {
  const [parsed, setParsed] = useState<{ name: string; questions: any[]; errors: string[] } | null>(null);
  const [created, setCreated] = useState<number | null>(null);
  const tax = useTaxonomy(true);
  const action = useAction();
  async function read(file?: File) {
    setCreated(null); action.setError(null);
    if (!file) return setParsed(null);
    setParsed({ name: file.name, ...parseImport(file.name, await file.text()) });
  }
  return (
    <div className="stack">
      <PageHeader title="Import questions" crumbs={[['Question bank', '/admin/questions'], ['Import']]} subtitle="CSV or JSON. Imported questions are created as drafts." />
      <Card title="1. Choose a file">
        <input type="file" accept=".csv,.json" aria-label="Import file" onChange={(e) => read(e.target.files?.[0])} />
        <details style={{ marginTop: 12 }}><summary>CSV columns</summary><p>Required: <code>subjectId, stem, optionA, optionB, correct</code>. Optional: <code>optionC, optionD, optionE, examinationTypeId, topicId, examinationYear, difficulty, questionType, passageText, explanation</code>. <code>correct</code> holds the letter, e.g. <code>B</code>.</p></details>
        <details><summary>Subject IDs</summary><ul>{tax.subjects.map((s) => <li key={s.id}>{s.name}: <code>{s.id}</code></li>)}</ul></details>
      </Card>
      {parsed ? (
        <Card title={`2. Check ${parsed.name}`}>
          <p>{parsed.questions.length} question(s) read, {parsed.errors.length} problem(s).</p>
          {parsed.errors.length ? <Alert tone="bad"><ul>{parsed.errors.slice(0, 50).map((e) => <li key={e}>{e}</li>)}</ul>Fix the file and choose it again. Nothing has been sent.</Alert> : null}
          {action.error ? <Alert tone="bad">Nothing was imported. The server rejected the batch: {action.error.message}</Alert> : null}
          {created !== null ? <Alert tone="ok">{created} draft question(s) created. 0 rejected, 0 skipped (the import is all or nothing). <Button size="sm" href="/admin/questions">Review drafts</Button></Alert> : (
            <Button busy={action.busy} disabled={!!parsed.errors.length} onClick={() => action.run(() => api('/questions/bulk', { method: 'POST', body: { questions: parsed.questions } }), (r: any) => setCreated(r.count))}>Import {parsed.questions.length} question(s)</Button>
          )}
        </Card>
      ) : null}
    </div>
  );
}
