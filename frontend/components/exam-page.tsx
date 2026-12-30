'use client';
import { useApi } from '@/lib/hooks';
import { asList } from '@/lib/format';
import { EXAMS, matchExam } from '@/lib/taxonomy';
import { PageBand } from './shell';
import { Async, Button, Card, Empty, Unavailable } from './ui';

export function ExamPage({ slug }: { slug: string }) {
  const exam = EXAMS.find((e) => e.slug === slug)!;
  const types = useApi('/examination-types');
  const type = matchExam(asList(types.data), slug);
  const subjects = useApi(type ? '/subjects' : null, { examinationTypeId: type?.id });
  const exams = useApi(type ? '/cbt-exams' : null);
  const mine = asList(exams.data).filter((x) => x.examinationTypeId === type?.id);
  const next = `/register?next=${encodeURIComponent('/student/examinations')}`;
  return (
    <>
      <PageBand eyebrow={exam.long} title={`${exam.name} preparation`} text={exam.text}>
        <div className="row"><Button variant="accent" href={next}>Register to practise</Button><Button variant="outline-light" href="/student/mock-exams">Go to mock exams</Button></div>
      </PageBand>
      <div className="wrap page-body grid-main">
        <div className="stack">
          <Card title="Available subjects">
            <Async q={types}>{() => !type ? <Empty title="Subjects not published yet" text={`${exam.name} has not been set up in the examination catalogue yet.`} /> : (
              <Async q={subjects} isEmpty={(d: any) => !asList(d).length} empty={<Empty title="No subjects published yet" />}>{(d: any) => <div className="tags">{asList(d).map((s) => <span key={s.id} className="chip">{s.name}</span>)}</div>}</Async>
            )}</Async>
          </Card>
          <Card title="Practice and mock examinations">
            {mine.length ? <ul className="list">{mine.map((x) => <li key={x.id}><div className="grow"><strong>{x.title}</strong><small>{x.mode} · {x.durationMinutes} min{x.questionCount ? ` · ${x.questionCount} questions` : ''}</small></div><Button size="sm" href={`/student/cbt/${x.id}`}>Open</Button></li>)}</ul>
              : <Empty title="No practice sets published yet" text="Published practice, mock and past-paper sets will be listed here." />}
          </Card>
          {slug === 'post-utme' ? <Unavailable title="Institution-specific information is not available yet" reason="The platform does not yet provide a list of institutions or their screening requirements. Check each institution’s official notice." needs={['GET /institutions (not in the API reference)', 'institutionId filter on subjects and CBT exams']} /> : null}
        </div>
        <Card title="Preparation guidance"><ul>{exam.tips.map((t) => <li key={t}>{t}</li>)}</ul><Button href={next}>Start preparing</Button></Card>
      </div>
    </>
  );
}
