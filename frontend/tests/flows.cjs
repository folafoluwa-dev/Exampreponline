/* User-flow checks against the preview build and the test-only fixture API. */
const assert = require('assert');
const { chromium } = require('playwright');
const { create } = require('../preview/server.cjs');
(async () => {
  const server = create(); await new Promise((r) => server.listen(0, r));
  const base = `http://localhost:${server.address().port}`;
  const browser = await chromium.launch();
  let failed = 0, passed = 0;
  async function flow(name, role, fn) {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    if (role) await ctx.addCookies([{ name: 'fixture_role', value: role, url: base }]);
    const page = await ctx.newPage(); page.setDefaultTimeout(5000);
    const sent = [];
    page.on('request', (q) => { const u = new URL(q.url()); if (u.pathname.startsWith('/api/v1/') && q.method() !== 'GET') sent.push({ method: q.method(), path: u.pathname.slice(7), body: q.headers()['content-type']?.includes('json') ? q.postDataJSON() : null, headers: q.headers() }); });
    try { await fn(page, sent, ctx); passed++; console.log(`ok   ${name}`); }
    catch (e) { failed++; console.log(`FAIL ${name}: ${e.message.split('\n')[0]}`); }
    await ctx.close();
  }
  const go = async (page, p) => { await page.goto(base + p); await page.waitForLoadState('networkidle'); };
  const settle = (page) => page.waitForTimeout(400);
  const btn = (scope, name) => scope.getByRole('button', { name, exact: true });

  await flow('signed-out visitor is sent to login with a return path', '', async (page) => {
    await go(page, '/admin/users'); await page.waitForURL(/\/login\?next=%2Fadmin%2Fusers/);
  });
  await flow('student cannot open the admin area', 'STUDENT', async (page) => {
    await go(page, '/admin/users'); await page.getByText('not available to your account').waitFor();
  });
  await flow('login form validates before calling the server, then signs in', '', async (page, sent, ctx) => {
    await go(page, '/login');
    await btn(page, 'Sign in').click();
    await page.getByText('Email address is required.').waitFor(); assert(!sent.some((s) => s.path === '/auth/login'));
    await page.getByLabel('Email address').fill('a@example.test'); await page.getByLabel('Password', { exact: false }).first().fill('Passw0rd!');
    await ctx.addCookies([{ name: 'fixture_role', value: 'STUDENT', url: base }]);
    await btn(page, 'Sign in').click();
    await page.waitForURL(/student\/dashboard/);
    assert.deepEqual(Object.keys(sent.find((s) => s.path === '/auth/login').body).sort(), ['email', 'password']);
  });
  await flow('open redirect is ignored after login', 'STUDENT', async (page) => {
    await go(page, '/login?next=//evil.example'); await page.waitForURL(`${base}/student/dashboard`);
  });
  await flow('exam answer is queued while offline, saved on reconnect, submit confirmed', 'STUDENT', async (page, sent) => {
    let down = true;
    await page.route('**/answers/**', (r) => (down ? r.abort() : r.continue()));
    await go(page, '/student/cbt/attempt/fixture-1');
    await page.getByRole('radio').nth(1).click();
    await page.getByText('1 answer waiting to be saved').waitFor();
    down = false; await btn(page, 'Retry now').click();
    await page.getByText('All answers saved').waitFor();
    await btn(page, 'Submit').click();
    assert(!sent.some((s) => s.path.endsWith('/submit')), 'submitted without confirmation');
    await btn(page, 'Submit now').click();
    await page.waitForURL(/student\/results\/fixture-1/);
    assert(sent.find((s) => s.path.endsWith('/submit')).body.idempotencyKey);
  });
  await flow('admin suspends a user only after confirming', 'ADMIN', async (page, sent) => {
    await go(page, '/admin/users/fixture-1');
    await btn(page, 'Suspend').click(); assert.equal(sent.length, 0);
    await btn(page, 'Confirm').click(); await settle(page);
    assert.deepEqual(sent.at(-1).body, { status: 'SUSPENDED' });
  });
  await flow('admin creates a subject', 'ADMIN', async (page, sent) => {
    await go(page, '/admin/subjects');
    await btn(page, 'New subject').click();
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('textbox', { name: 'Name', exact: true }).fill('Mathematics'); await btn(dialog, 'Save').click(); await settle(page);
    const s = sent.find((x) => x.method === 'POST' && x.path === '/subjects');
    assert.equal(s.body.name, 'Mathematics');
  });
  await flow('admin creates a question with the documented body', 'ADMIN', async (page, sent) => {
    await go(page, '/admin/questions');
    await btn(page, 'New question').click();
    const d = page.getByRole('dialog');
    await d.getByLabel('Subject').selectOption({ index: 1 });
    await d.getByLabel('Question', { exact: false }).first().fill('Two plus two?');
    await d.getByLabel('Option A').fill('3'); await d.getByLabel('Option B').fill('4');
    await d.getByRole('group', { name: 'Correct option(s)' }).getByText('B', { exact: true }).click();
    await btn(d, 'Save').click(); await settle(page);
    const s = sent.find((x) => x.method === 'POST' && x.path === '/questions');
    assert(s, 'no request'); assert.equal(s.body.options[1].isCorrect, true); assert(!('optA' in s.body));
  });
  await flow('CSV import blocks bad rows and sends good ones', 'ADMIN', async (page, sent) => {
    await go(page, '/admin/questions/import');
    const file = (text) => ({ name: 'q.csv', mimeType: 'text/csv', buffer: Buffer.from(text) });
    await page.getByLabel('Import file').setInputFiles(file('subjectId,stem,optionA,optionB,correct\ns1,Q?,a,b,Z'));
    await page.getByText('no correct option matches').waitFor();
    await page.getByLabel('Import file').setInputFiles(file('subjectId,stem,optionA,optionB,correct\ns1,"Q, with comma?",a,b,A'));
    await btn(page, 'Import 1 question(s)').click(); await settle(page);
    assert.equal(sent.at(-1).body.questions[0].stem, 'Q, with comma?');
  });
  await flow('sign out calls the logout endpoint', 'TEACHER', async (page, sent) => {
    await go(page, '/teacher/dashboard');
    await page.locator('.profile-menu summary').click(); await btn(page, 'Sign out').click();
    await page.waitForURL(/login/); assert(sent.some((s) => s.path === '/auth/logout'));
  });
  await flow('mobile navigation opens and closes', 'STUDENT', async (page) => {
    await page.setViewportSize({ width: 390, height: 844 }); await go(page, '/student/dashboard');
    await btn(page, 'Open navigation').click(); await page.locator('.sidebar.open').waitFor();
    await page.locator('.sidebar.open').getByRole('link', { name: 'Bookmarks' }).click();
    await page.waitForURL(/bookmarks/); assert.equal(await page.locator('.sidebar.open').count(), 0);
  });
  await flow('unsupported features say so and offer no fake form', 'ADMIN', async (page) => {
    for (const p of ['/admin/audit-logs', '/admin/notifications']) { await go(page, p); await page.locator('[data-dependency]').waitFor(); assert.equal(await page.locator('main form').count(), 0); }
    await go(page, '/contact'); await page.locator('[data-dependency]').first().waitFor();
  });
  await browser.close(); server.close();
  console.log(`${passed} passed, ${failed} failed.`);
  if (failed) process.exitCode = 1;
})();
