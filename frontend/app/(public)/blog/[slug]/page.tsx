'use client';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { Async, Button, Card, Unavailable } from '@/components/ui';
import { Form } from '@/components/form';
import { Cover, SafeText } from '@/components/content';
import { api } from '@/lib/api';
import { useApi } from '@/lib/hooks';
import { useAuth } from '@/lib/auth';
import { asList, fmtDate, fullName } from '@/lib/format';
export default function Article() {
  const { slug } = useParams<{ slug: string }>();
  const q = useApi(`/blog/${slug}`);
  const related = useApi(`/blog/${slug}/related`);
  const { user } = useAuth();
  return (
    <div className="wrap page-body">
      <Async q={q}>
        {(p: any) => (
          <div className="grid-main">
            <article className="card">
              <p className="muted"><Link href="/blog">Blog</Link>{p.category ? ` · ${p.category.name}` : ''}</p>
              <h1>{p.title}</h1>
              <p className="muted">{p.author ? `${fullName(p.author)} · ` : ''}{fmtDate(p.publishedAt)}</p>
              <Cover post={p} />
              <SafeText text={p.content} />
              <div className="tags">{(p.tags || []).map((t: any) => <span key={t.id} className="chip">{t.name}</span>)}</div>
              <h2>Comments ({p.commentCount ?? 0})</h2>
              <Unavailable title="Comments cannot be listed yet" reason="You can submit a comment for moderation, but the platform does not yet provide a way to read published comments." needs={['GET /blog/:postId/comments (not in the API reference)']} />
              {user ? (
                <Form fields={[{ name: 'content', label: 'Your comment', type: 'textarea', required: true }]} submitLabel="Submit for moderation" resetOnSuccess success="Your comment was submitted and is awaiting moderation." onSubmit={(v: any) => api(`/blog/${p.id}/comments`, { method: 'POST', body: v })} />
              ) : <Button variant="secondary" href={`/login?next=/blog/${slug}`}>Sign in to comment</Button>}
            </article>
            <Card title="Related articles">
              {asList(related.data).length ? <ul className="list">{asList(related.data).map((r) => <li key={r.id}><Link href={`/blog/${r.slug}`}>{r.title}</Link></li>)}</ul> : <p className="muted">No related articles yet.</p>}
            </Card>
          </div>
        )}
      </Async>
    </div>
  );
}
