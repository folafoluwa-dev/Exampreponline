/** Minimal RFC 4180 CSV parser (quoted fields, embedded commas and newlines). */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [], cell = '', quoted = false;
  const src = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (quoted) { if (c === '"') { if (src[i + 1] === '"') { cell += '"'; i++; } else quoted = false; } else cell += c; }
    else if (c === '"') quoted = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && src[i + 1] === '\n') i++; row.push(cell); cell = ''; if (row.some((x) => x.trim())) rows.push(row); row = []; }
    else cell += c;
  }
  row.push(cell);
  if (row.some((x) => x.trim())) rows.push(row);
  return rows;
}

/** Turns an import file into request objects plus per-row problems. */
export function parseImport(name: string, text: string): { questions: any[]; errors: string[] } {
  const errors: string[] = [];
  let questions: any[] = [];
  if (/\.json$/i.test(name)) {
    let data: any;
    try { data = JSON.parse(text); } catch { return { questions: [], errors: ['The file is not valid JSON.'] }; }
    questions = Array.isArray(data) ? data : data?.questions;
    if (!Array.isArray(questions)) return { questions: [], errors: ['Expected an array of questions, or { "questions": [...] }.'] };
  } else {
    const [head, ...rows] = parseCsv(text);
    if (!head) return { questions: [], errors: ['The file is empty.'] };
    const keys = head.map((h) => h.trim());
    const missing = ['subjectId', 'stem', 'optionA', 'optionB', 'correct'].filter((k) => !keys.includes(k));
    if (missing.length) return { questions: [], errors: [`Missing column(s): ${missing.join(', ')}.`] };
    questions = rows.map((r) => {
      const v: any = Object.fromEntries(keys.map((k, i) => [k, (r[i] || '').trim()]));
      const correct = v.correct.toUpperCase().split(/[;| ]+/).filter(Boolean);
      const q: any = { subjectId: v.subjectId, stem: v.stem, options: ['A', 'B', 'C', 'D', 'E'].filter((l) => v[`option${l}`]).map((l) => ({ label: l, content: v[`option${l}`], isCorrect: correct.includes(l) })) };
      for (const k of ['examinationTypeId', 'topicId', 'passageText', 'difficulty', 'questionType']) if (v[k]) q[k] = v[k];
      if (v.examinationYear) q.examinationYear = Number(v.examinationYear);
      if (v.explanation) q.explanation = { content: v.explanation };
      return q;
    });
  }
  questions.forEach((q, i) => {
    const at = `Row ${i + 1}`;
    if (!q?.subjectId) errors.push(`${at}: subjectId is missing.`);
    if (!q?.stem) errors.push(`${at}: question text is missing.`);
    if (!Array.isArray(q?.options) || q.options.length < 2) errors.push(`${at}: needs at least two options.`);
    else if (!q.options.some((o: any) => o.isCorrect)) errors.push(`${at}: no correct option matches.`);
  });
  if (!questions.length) errors.push('No questions found.');
  return { questions, errors };
}
