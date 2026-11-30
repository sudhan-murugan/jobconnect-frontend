// Deployment smoke test: checks a running JobConnect site and API end to end in
// a real (headless) Chrome. Needs the demo data (npm run seed in the backend).
//
//   npm run smoke                                            # local: :5173 + :5000
//   BASE=https://site.example API=https://api.example SMOKE_WRITE=0 npm run smoke
//
// SMOKE_WRITE=0 skips submitting an application, so a live demo isn't changed.
import { chromium } from 'playwright-core'

const BASE = (process.env.BASE || 'http://localhost:5173').replace(/\/$/, '')
const API = (process.env.API || 'http://localhost:5000').replace(/\/$/, '')
const WRITE = process.env.SMOKE_WRITE !== '0'
let failures = 0
const check = (name, ok, extra = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? `  (${extra})` : ''}`); if (!ok) failures++ }
const step = async (name, fn) => { try { await fn(); check(name, true) } catch (e) { check(name, false, e.message.split('\n')[0]) } }

// Wake the API (free hosting may be asleep) before timing-sensitive checks.
const t0 = Date.now()
const health = await fetch(`${API}/health`, { signal: AbortSignal.timeout(120_000) }).then((r) => r.json()).catch((e) => ({ error: e.message }))
check('API /health responds', health.status === 'ok', `${Math.round((Date.now() - t0) / 1000)}s`)
const jobs = (await (await fetch(`${API}/api/jobs?keyword=devops`)).json()).jobs
const mern = (await (await fetch(`${API}/api/jobs?keyword=MERN`)).json()).jobs[0]
check('API returns seeded jobs', jobs.length > 0 && Boolean(mern))
const docs = await fetch(`${API}/api/docs/`)
check('Swagger UI is served', docs.ok && (await docs.text()).includes('swagger-ui'))

const browser = await chromium.launch({ channel: 'chrome', headless: true }) // uses the installed Google Chrome
const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } })
const page = await ctx.newPage()
page.setDefaultTimeout(30_000)
const errors = []
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
page.on('pageerror', (e) => errors.push(e.message))
const login = async (email) => {
  await page.goto(`${BASE}/login`)
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password').fill('Demo1234')
  await page.getByRole('button', { name: 'Log in' }).click()
  await page.waitForURL(/dashboard/)
}
const opensPdf = async (button) => {
  const [popup] = await Promise.all([ctx.waitForEvent('page'), button.click()])
  await popup.waitForURL(/^blob:/); await popup.close()
}

await step('home page loads and footer shows "API online" (CORS ok)', async () => {
  await page.goto(BASE); await page.getByText('API online').waitFor()
})
await step('latest jobs on the home page', () => page.locator('section[aria-labelledby="latest-jobs-heading"] article').first().waitFor())
await step('deep link to a job page works on first load (SPA rewrite)', async () => {
  await page.goto(`${BASE}/jobs/${jobs[0]._id}`); await page.getByRole('heading', { name: jobs[0].title }).waitFor()
})
await step('deep link to a protected page redirects to login', async () => {
  await page.goto(`${BASE}/profile`); await page.waitForURL('**/login'); await page.getByText('Please log in to continue.').waitFor()
})
await step('job search with filters', async () => {
  await page.goto(`${BASE}/jobs?keyword=react&jobType=full-time`); await page.getByText(/\d+ jobs? found/).waitFor()
})
await step('job seeker logs in and sees their applications', async () => {
  await login('demo.seeker@example.com'); await page.getByRole('heading', { name: 'My applications' }).waitFor()
})
await step('job seeker opens a submitted resume (authenticated PDF download)', () => opensPdf(page.getByRole('button', { name: /View resume/ }).first()))
if (WRITE) {
  // Pick a job the demo seeker hasn't applied to yet, so the test can be re-run.
  const { token } = await (await fetch(`${API}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'demo.seeker@example.com', password: 'Demo1234' }),
  })).json()
  const mine = (await (await fetch(`${API}/api/applications/me`, { headers: { Authorization: `Bearer ${token}` } })).json()).applications
  const appliedIds = new Set(mine.map((a) => a.job?._id))
  const allJobs = (await (await fetch(`${API}/api/jobs?limit=50`)).json()).jobs
  const target = allJobs.find((job) => !appliedIds.has(job._id))
  if (!target) console.log('SKIP  one-click apply (the demo seeker has applied to every job; re-seed to reset)')
  else await step('one-click apply with the profile resume', async () => {
    await page.goto(`${BASE}/jobs/${target._id}`)
    await page.getByRole('button', { name: 'Apply now' }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Submit application' }).click()
    await page.getByText('Application sent!').waitFor()
  })
}
await step('log out', async () => { await page.getByRole('button', { name: 'Log out' }).click(); await page.waitForURL(`${BASE}/`) })
await step('recruiter logs in; dashboard shows applicant counts', async () => {
  await login('demo.recruiter@example.com'); await page.getByText(/\d+ applicants? ·|\d+ applicants?/).first().waitFor()
})
await step('recruiter sees applicants and opens a resume', async () => {
  await page.goto(`${BASE}/recruiter/jobs/${mern._id}/applicants`)
  await page.locator('article').first().waitFor()
  await opensPdf(page.locator('article').first().getByRole('button', { name: /View resume/ }))
})
await step('page refresh keeps the session', async () => {
  await page.reload(); await page.locator('article').first().waitFor()
})
const unexpected = errors.filter((e) => !e.includes('Failed to load resource'))
check('no console errors', unexpected.length === 0, unexpected.slice(0, 3).join(' | '))

const e = await (await browser.newContext()).newPage()
await e.route('**/*NotFoundPage*', (route) => route.abort())
await step('error page if a page file fails to download', async () => {
  await e.goto(`${BASE}/this-page-does-not-exist`); await e.getByRole('heading', { name: 'Something went wrong' }).waitFor()
})
const m = await (await browser.newContext({ viewport: { width: 360, height: 780 }, isMobile: true })).newPage()
await step('mobile home page has no horizontal scroll', async () => {
  await m.goto(BASE); await m.getByRole('heading', { name: 'Latest jobs' }).waitFor()
  if (await m.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)) throw new Error('overflow')
})
await browser.close()
console.log(failures ? `\n${failures} check(s) FAILED` : '\nAll checks passed')
process.exit(failures ? 1 : 0)
