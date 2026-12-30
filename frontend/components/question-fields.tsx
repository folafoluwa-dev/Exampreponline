'use client';
import { useTaxonomy } from '@/lib/taxonomy';
import { useApi } from '@/lib/hooks';
import { asList } from '@/lib/format';
import { Field } from './form';

export const LETTERS = ['A', 'B', 'C', 'D', 'E'];
export const DIFFICULTY: [string, string][] = [['EASY', 'Easy'], ['MEDIUM', 'Medium'], ['HARD', 'Hard']];
export const TYPES: [string, string][] = [['SINGLE_CHOICE', 'Single choice'], ['MULTIPLE_CHOICE', 'Multiple choice'], ['TRUE_FALSE', 'True or false'], ['NUMERIC', 'Numeric']];

export function useQuestionFields(): Field[] {
  const tax = useTaxonomy(true);
  const topics = useApi('/topics');
  return [
    { name: 'examinationTypeId', label: 'Examination', type: 'select', options: tax.typeOptions, nullable: true },
    { name: 'subjectId', label: 'Subject', type: 'select', required: true, options: tax.subjectOptions },
    { name: 'topicId', label: 'Topic', type: 'select', nullable: true, options: asList(topics.data).map((t) => [t.id, t.name]) },
    { name: 'examinationYear', label: 'Year', type: 'number', min: 1970, nullable: true },
    { name: 'difficulty', label: 'Difficulty', type: 'select', options: DIFFICULTY },
    { name: 'questionType', label: 'Type', type: 'select', options: TYPES, default: 'SINGLE_CHOICE' },
    { name: 'stem', label: 'Question', type: 'textarea', required: true },
    { name: 'passageText', label: 'Passage (optional)', type: 'textarea', nullable: true },
    ...LETTERS.map((l) => ({ name: `opt${l}`, label: `Option ${l}`, required: l < 'C', full: true }) as Field),
    { name: 'correct', label: 'Correct option(s)', type: 'multi', required: true, options: LETTERS },
    { name: 'explanation', label: 'Explanation', type: 'textarea', nullable: true },
    { name: 'image', label: 'Image (optional)', type: 'file', accept: 'image/png,image/jpeg', full: true },
  ];
}
export function toOptions(v: any) {
  const options = LETTERS.filter((l) => v[`opt${l}`]).map((l) => ({ label: l, content: v[`opt${l}`], isCorrect: (v.correct || []).includes(l) }));
  if (options.length < 2) throw new Error('Provide at least two options.');
  if (!options.some((o) => o.isCorrect)) throw new Error('Mark a correct option that has text.');
  if (v.questionType !== 'MULTIPLE_CHOICE' && options.filter((o) => o.isCorrect).length > 1) throw new Error('Only multiple-choice questions can have more than one correct option.');
  return options;
}
export function fromOptions(options: any[] = []) {
  const out: any = { correct: [] };
  options.forEach((o, i) => { const l = LETTERS.includes(o.label) ? o.label : LETTERS[i]; if (!l) return; out[`opt${l}`] = o.content; if (o.isCorrect) out.correct.push(l); });
  return out;
}
export const stripOptionFields = (v: any) => Object.fromEntries(Object.entries(v).filter(([k]) => !/^opt[A-E]$/.test(k) && k !== 'correct'));
