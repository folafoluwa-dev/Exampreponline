'use client';
import { API_URL } from '@/lib/config';
import { safeUrl } from '@/lib/format';

/** Renders article text without ever injecting backend HTML into the page. */
export function SafeText({ text }: { text: string }) {
  const plain = String(text || '')
    .replace(/<\s*(script|style)[\s\S]*?<\/\s*\1\s*>/gi, '')
    .replace(/<h[1-6][^>]*>/gi, '\n\n## ').replace(/<li[^>]*>/gi, '\n• ')
    .replace(/<\/(p|h[1-6]|div|ul|ol|blockquote)>|<br\s*\/?>/gi, '\n\n').replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
  return (
    <div className="prose">
      {plain.split(/\n{2,}/).map((b) => b.trim()).filter(Boolean).map((b, i) => /^#{1,6}\s/.test(b) ? <h2 key={i}>{b.replace(/^#{1,6}\s+/, '')}</h2> : <p key={i} style={{ whiteSpace: 'pre-line' }}>{b}</p>)}
    </div>
  );
}
export function coverUrl(post: any) {
  const m = post?.coverMedia;
  if (!m) return null;
  return safeUrl(m.publicUrl || m.url) || (post.coverMediaId ? `${API_URL}/media/${post.coverMediaId}` : null);
}
export function Cover({ post }: any) {
  const url = coverUrl(post);
  return url ? <img className="cover" src={url} alt={post.coverMedia?.altText || ''} onError={(e: any) => (e.currentTarget.style.display = 'none')} /> : null;
}
