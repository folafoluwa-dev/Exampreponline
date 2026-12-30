'use client';
import { useApi } from './hooks';
import { asList } from './format';
import { EXAMS } from './exams';
export { EXAMS };

export function useTaxonomy(admin = false) {
  const types = useApi(admin ? '/examination-types/admin' : '/examination-types');
  const subjects = useApi(admin ? '/subjects/admin' : '/subjects');
  const t = asList(types.data), s = asList(subjects.data);
  return {
    types: t, subjects: s, typesQ: types, subjectsQ: subjects,
    typeOptions: t.map((x) => [x.id, x.name] as [string, string]),
    subjectOptions: s.map((x) => [x.id, x.name] as [string, string]),
    typeName: (id: string) => t.find((x) => x.id === id)?.name || '—',
    subjectName: (id: string) => s.find((x) => x.id === id)?.name || '—',
  };
}
export const examKey = (v: any) => String(v || '').toLowerCase().replace(/[^a-z]/g, '');
export const matchExam = (types: any[], slug: string) => types.find((t) => examKey(t.slug) === examKey(slug) || examKey(t.name) === examKey(slug));
