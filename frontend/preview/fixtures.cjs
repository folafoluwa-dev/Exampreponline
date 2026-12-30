/* TEST DATA ONLY. Values are generated to fit the documented response types; none of it is real. */
const day = 86400000;
const iso = (d) => new Date(Date.now() + d * day).toISOString();
const rich = (i = 1) => ({
  id: `fixture-${i}`, title: `Sample title ${i}`, name: `Sample name ${i}`, fullName: `Test Teacher ${i}`, displayName: `Tester ${i}`, firstName: 'Test', lastName: `Person ${i}`, email: `person${i}@example.test`,
  slug: `sample-${i}`, description: 'Sample description used only for layout testing.', content: 'Sample content.\n## A heading\nMore text.', excerpt: 'Sample excerpt.', stem: 'Which option is used for this layout test?',
  status: 'PUBLISHED', reference: `FIXTURE-REF-${i}`, amount: '2500.00', price: '2500.00', currency: 'NGN', score: 7, rank: i, percentage: '70.00', rating: 4, questionCount: 20, durationMinutes: 30, mode: 'CBT',
  createdAt: iso(-3), updatedAt: iso(-1), startsAt: iso(-1), endsAt: iso(7), scheduledStartAt: iso(2), scheduledEndAt: iso(2.05), currentPeriodEnd: iso(20), billingInterval: 'MONTHLY', isActive: true,
});
function value(key, t) {
  const k = key.toLowerCase();
  if (t === 'string') return k === 'id' || k.endsWith('id') ? 'fixture-1' : k.includes('email') ? 'person@example.test' : k.includes('currency') ? 'NGN' : k.includes('url') ? null : k === 'role' ? 'STUDENT' : k.includes('timezone') ? 'Africa/Lagos' : k === 'firstname' ? 'Test' : k === 'lastname' ? 'Person' : `Sample ${key || 'text'}`;
  if (t === 'number') return k === 'page' ? 1 : k === 'totalpages' ? 2 : k.includes('seconds') ? 900 : k.includes('minute') ? 540 : 3;
  if (t === 'bool') return !/deleted|flagged|answered|passed/.test(k);
  if (t === 'date') return /deleted|cancelled|submitted|completed|rejected|revoked/.test(k) ? null : iso(/expire|end|until/.test(k) ? 7 : -2);
  if (t === 'dec') return '50.00';
  return null;
}
/** Splits on a separator at nesting depth zero. */
function split(s, sep) {
  const out = []; let d = 0, q = false, cur = '';
  for (const c of s) {
    if (c === '"') q = !q;
    if (!q) { if ('{<(['.includes(c)) d++; else if ('}>)]'.includes(c)) d--; }
    if (c === sep && !d && !q) { out.push(cur); cur = ''; } else cur += c;
  }
  out.push(cur);
  return out.map((x) => x.trim()).filter(Boolean);
}
function sample(type, key, all) {
  if (key === 'features' || key === 'benefits') return [{ featureKey: 'sample_feature_one', isEnabled: true, limitValue: null, isUnlimited: true }, { featureKey: 'sample_feature_two', isEnabled: false, limitValue: null, isUnlimited: false }];
  let t = type.trim().replace(/;$/, '');
  if (t.startsWith('=#')) return sample(all[+t.slice(2)].type, key, all);
  if (t.startsWith('?')) t = t.slice(1);
  if (t.startsWith('{') && t.endsWith('}')) {
    const o = {};
    for (const part of split(t.slice(1, -1), ';')) { const m = part.match(/^(\w+)\??\s*:\s*([\s\S]+)$/); if (m) o[m[1]] = sample(m[2], m[1], all); }
    return o;
  }
  const alts = split(t, '|');
  if (alts.length > 1) { const a = alts.find((x) => x === '"PUBLISHED"' || x === '"ACTIVE"') || alts[0]; return sample(a, key, all); }
  if (t.startsWith('"')) return t.slice(1, -1);
  const arr = t.match(/^Array<([\s\S]*)>$/);
  if (arr) return arr[1] === 'object' ? [rich(1), rich(2)] : arr[1] === 'string' ? ['Sample'] : [sample(arr[1], key, all), sample(arr[1], key, all)].map((x, i) => (x && typeof x === 'object' && !x.rank ? { ...rich(i + 1), ...x, ...(x.challengeId ? { challengeId: `fixture-${i + 1}` } : {}), id: `fixture-${i + 1}`, ...(x.name ? { name: `${x.name} ${i + 1}` } : {}), ...(x.dayOfWeek ? { dayOfWeek: i ? 'TUESDAY' : 'MONDAY' } : {}), ...(x.currency ? { currency: i ? 'USD' : 'NGN' } : {}) } : x && typeof x === 'object' ? { ...x, rank: i + 1, ...(x.challengeId ? { challengeId: `fixture-${i + 1}` } : {}) } : x));
  if (t === 'object') return rich(1);
  return value(key, t);
}
/** Extra fields for responses the reference only types as `object`. */
function enrich(endpoint, body) {
  const p = endpoint.path;
  if (body && Array.isArray(body.data) && body.data.length && body.data[0]?.createdAt === undefined) body.data = [rich(1), rich(2)];
  if (body && Array.isArray(body.data) && !body.data.length) body.data = [rich(1), rich(2)];
  if (/leaderboard/.test(p) && body && !Array.isArray(body)) body.entries = body.entries && body.entries.length ? body.entries : [{ rank: 1, displayName: 'Tester 1', score: 9 }, { rank: 2, displayName: 'Tester 2', score: 7 }];
  if (p === '/admin/payments/stats') return { payments: { total: 2, byStatus: { SUCCESSFUL: 1, FAILED: 1 }, failedCount: 1, successfulVolume: [{ purpose: 'SUBSCRIPTION', currency: 'NGN', count: 1, amount: '2500.00' }] }, refunds: { total: 0, byStatus: [], successfulVolume: [] }, teacherEarnings: [{ status: 'PENDING', currency: 'NGN', count: 1, grossAmount: '2500.00', platformCommissionAmount: '250.00', netAmount: '2250.00' }] };
  return body;
}
module.exports = { sample, enrich, rich };
