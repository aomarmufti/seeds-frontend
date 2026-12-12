// Recording harness for the onboarding video: a browser pointed at the real
// Next.js app, with Supabase and the backend answered from demo data, plus a
// visible cursor, captions and chapter cards drawn into the page so the
// recording reads like someone sharing their screen.
const fs = require('fs');
const path = require('path');
const { chromium } = require('@playwright/test');

const BACKEND = 'https://seeds-backend-six.vercel.app';

// Injected into every page before the app's own scripts.
const OVERLAY = `
(() => {
  if (window.__seedsOverlay || window.top !== window) return; window.__seedsOverlay = true;
  const css = \`
    #ov-cursor{position:fixed;left:0;top:0;width:22px;height:22px;z-index:2147483647;pointer-events:none;
      transform:translate(-3px,-2px);transition:opacity .2s;filter:drop-shadow(0 2px 3px rgba(0,0,0,.35))}
    #ov-ring{position:fixed;width:34px;height:34px;margin:-17px 0 0 -17px;border-radius:50%;z-index:2147483644;
      border:3px solid #C8A15A;pointer-events:none;opacity:0;transform:scale(.4)}
    #ov-ring.go{animation:ovring .55s ease-out}
    @keyframes ovring{0%{opacity:.95;transform:scale(.4)}100%{opacity:0;transform:scale(1.6)}}
    #ov-cap{position:fixed;bottom:22px;left:50%;transform:translateX(-50%);max-width:920px;z-index:2147483646;
      background:rgba(13,27,42,.88);color:#fff;font:500 19px/1.42 Inter,system-ui,sans-serif;padding:12px 20px;
      border-radius:12px;text-align:center;pointer-events:none;transition:opacity .25s;box-shadow:0 6px 24px rgba(0,0,0,.25)}
    #ov-cap.left{left:258px;transform:none;max-width:540px;text-align:left}
    #ov-cap:empty{opacity:0;padding:0}
    #ov-badge{position:fixed;left:50%;top:17px;transform:translateX(-50%);z-index:2147483643;background:#C8A15A;color:#0D1B2A;
      font:700 11px/1 Inter,system-ui,sans-serif;letter-spacing:.06em;text-transform:uppercase;padding:6px 9px;border-radius:99px;pointer-events:none}
    #ov-chapter{position:fixed;inset:0;z-index:2147483645;background:#0D1B2A;color:#fff;display:flex;flex-direction:column;
      align-items:center;justify-content:center;gap:14px;opacity:0;pointer-events:none;transition:opacity .5s}
    #ov-chapter.on{opacity:1}
    #ov-chapter.on ~ #ov-cursor{opacity:0}
    #ov-chapter.now{transition:none}
    #ov-chapter .k{font:700 14px Inter,system-ui,sans-serif;letter-spacing:.18em;text-transform:uppercase;color:#C8A15A}
    #ov-chapter .t{font:600 52px Fraunces,Georgia,serif}
    #ov-chapter .s{font:400 20px Inter,system-ui,sans-serif;opacity:.75;max-width:760px;text-align:center}
    #ov-hl{position:fixed;z-index:2147483642;border:3px solid #C8A15A;border-radius:12px;pointer-events:none;opacity:0;
      transition:all .35s ease;box-shadow:0 0 0 9999px rgba(13,27,42,.18)}
    #ov-hl.on{opacity:1}
  \`;
  const mount = () => {
    if (document.getElementById('ov-cap')) return;
    const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
    const add = (html) => { const d = document.createElement('div'); d.innerHTML = html; const el = d.firstElementChild; document.body.appendChild(el); return el; };
    add('<div id="ov-ring"></div>');
    add('<div id="ov-hl"></div>');
    add('<div id="ov-badge">Demo data</div>');
    add('<div id="ov-cap"></div>');
    add('<div id="ov-chapter"><div class="k"></div><div class="t"></div><div class="s"></div></div>');
    add('<svg id="ov-cursor" viewBox="0 0 24 24"><path d="M4 2l15 11-6.5 1.2L16 21l-3 1.4-3.6-6.8L4 20z" fill="#fff" stroke="#0D1B2A" stroke-width="1.6" stroke-linejoin="round"/></svg>');
    const cur = document.getElementById('ov-cursor');
    const pos = JSON.parse(sessionStorage.getItem('ov-pos') || '[640,360]');
    cur.style.left = pos[0] + 'px'; cur.style.top = pos[1] + 'px';
    document.addEventListener('mousemove', (e) => {
      cur.style.left = e.clientX + 'px'; cur.style.top = e.clientY + 'px';
      sessionStorage.setItem('ov-pos', JSON.stringify([e.clientX, e.clientY]));
    }, true);
    document.addEventListener('mousedown', (e) => {
      const r = document.getElementById('ov-ring');
      r.style.left = e.clientX + 'px'; r.style.top = e.clientY + 'px';
      r.classList.remove('go'); void r.offsetWidth; r.classList.add('go');
    }, true);
    const cap = JSON.parse(sessionStorage.getItem('ov-cap') || '{"t":"","l":false}');
    window.__ovCaption(cap.t, cap.l);
    const ch = JSON.parse(sessionStorage.getItem('ov-chapter') || 'null');
    if (ch) { const el = document.getElementById('ov-chapter'); el.classList.add('now'); window.__ovChapter(ch[0], ch[1], ch[2]); requestAnimationFrame(() => requestAnimationFrame(() => el.classList.remove('now'))); }
  };
  window.__ovCaption = (text, left) => {
    sessionStorage.setItem('ov-cap', JSON.stringify({ t: text || '', l: !!left }));
    const el = document.getElementById('ov-cap'); if (!el) return;
    el.textContent = text || ''; el.className = left ? 'left' : '';
  };
  window.__ovChapter = (k, t, s) => {
    sessionStorage.setItem('ov-chapter', JSON.stringify(t ? [k, t, s] : null));
    const el = document.getElementById('ov-chapter'); if (!el) return;
    if (!t) { el.classList.remove('on'); return; }
    el.querySelector('.k').textContent = k || ''; el.querySelector('.t').textContent = t; el.querySelector('.s').textContent = s || '';
    el.classList.add('on');
  };
  window.__ovHighlight = (sel) => {
    const hl = document.getElementById('ov-hl'); if (!hl) return;
    const el = sel && document.querySelector(sel);
    if (!el) { hl.classList.remove('on'); return; }
    const r = el.getBoundingClientRect(); const pad = 6;
    Object.assign(hl.style, { left: (r.left - pad) + 'px', top: (r.top - pad) + 'px', width: (r.width + pad * 2) + 'px', height: (r.height + pad * 2) + 'px' });
    hl.classList.add('on');
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount); else mount();
})();
`;

function sessionFor(email) {
  return {
    access_token: 'demo-access-token', token_type: 'bearer', expires_in: 3600,
    expires_at: Math.floor(Date.now() / 1000) + 3600, refresh_token: 'demo-refresh-token',
    user: { id: '33333333-3333-3333-3333-333333333333', aud: 'authenticated', role: 'authenticated', email, app_metadata: {}, user_metadata: {}, created_at: new Date().toISOString() },
  };
}

// Stands in for the tutor's Cal.com availability inside the Add lesson
// dialog: the real one lives on cal.eu, which the recording doesn't reach.
const DEMO_CAL = 'https://availability.demo.invalid/';
const DEMO_CAL_PAGE = `<!doctype html><html><body style="margin:0;font:14px Inter,system-ui,sans-serif;color:#0D1B2A">
<div style="padding:14px 4px">
  <div style="font-weight:650;margin-bottom:10px">Choose a time</div>
  ${['Mon', 'Tue', 'Wed', 'Thu', 'Fri'].map((d, i) => `<div style="display:flex;align-items:center;gap:8px;margin:8px 0">
    <div style="width:42px;color:#5b6b7f">${d}</div>
    ${['15:00', '16:00', '17:00', '18:00'].filter((_, j) => (i + j) % 3 !== 0).map((t) =>
      `<span style="border:1px solid #d9d4c7;border-radius:8px;padding:6px 10px">${t}</span>`).join('')}
  </div>`).join('')}
</div></body></html>`;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

class Recorder {
  constructor({ baseURL, outDir, demo, assistant }) {
    this.baseURL = baseURL;
    this.outDir = outDir;
    this.demo = demo;
    this.assistant = assistant; // (question) => { reply, proposals }
    this.who = { role: 'student', fullName: 'Sara Khan', tutorName: null, email: 'sara.khan@example.com' };
    this.outcomes = {};
    this.frames = [];
    this.beats = [];
    this.segments = [];
    this.captions = [];
  }

  async start() {
    fs.mkdirSync(path.join(this.outDir, 'frames'), { recursive: true });
    const executablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE || undefined;
    // A 1280×720 page rendered at 1.5× so frames come out at 1920×1080.
    // Playwright's deviceScaleFactor isn't honoured by the screencast (it
    // sends CSS-pixel frames), but Chrome's own scale factor is; the window
    // is a little taller than 720 to leave room for the headless frame.
    this.browser = await chromium.launch({
      executablePath, args: ['--force-device-scale-factor=1.5', '--window-size=1280,806'],
    });
    this.context = await this.browser.newContext({ viewport: null, locale: 'en-GB', timezoneId: 'Europe/London' });
    await this.context.addInitScript(OVERLAY);
    await this.routes();
    this.page = await this.context.newPage();
    this.cdp = await this.context.newCDPSession(this.page);
    let n = 0;
    this.cdp.on('Page.screencastFrame', async ({ data, metadata, sessionId }) => {
      const file = path.join('frames', `${String(++n).padStart(6, '0')}.jpg`);
      fs.writeFileSync(path.join(this.outDir, file), Buffer.from(data, 'base64'));
      this.frames.push({ file, ts: metadata.timestamp });
      this.cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => {});
    });
  }

  async beginCapture() {
    await this.cdp.send('Page.startScreencast', { format: 'jpeg', quality: 90, maxWidth: 1920, maxHeight: 1080, everyNthFrame: 1 });
  }

  async routes() {
    const ctx = this.context;
    const d = this.demo;
    // Third parties the demo never needs: answer them empty rather than wait.
    await ctx.route(/cal\.(eu|com)|js\.stripe\.com|googletagmanager|google-analytics/, (r) => r.fulfill({ status: 200, body: '' }));
    await ctx.route(`${DEMO_CAL}**`, (r) => r.fulfill({ contentType: 'text/html', body: DEMO_CAL_PAGE }));
    await ctx.route('**/auth/v1/token*', (r) => r.fulfill({ json: sessionFor(this.who.email) }));
    await ctx.route('**/auth/v1/user*', (r) => r.fulfill({ json: sessionFor(this.who.email).user }));
    await ctx.route('**/auth/v1/logout*', (r) => r.fulfill({ status: 204, body: '' }));
    await ctx.route('**/rest/v1/profiles*', (r) => r.fulfill({ json: {
      role: this.who.role, full_name: this.who.fullName, tutor_name: this.who.tutorName,
      assigned_tutor: this.who.role === 'student' ? 'Suleiman' : null, email: this.who.email,
      student_name: 'Ibrahim Khan', school_year: 'Year 11', target_grades: 'Maths 8', subjects_at_school: 'Maths, Physics, Chemistry, English',
      bio: 'GCSE and A-Level Maths and Physics tutor. Calm, structured, exam-focused.', subjects: 'Mathematics, Physics', levels: 'GCSE, A-Level',
      whatsapp_opt_in: true,
    } }));
    await ctx.route(`${BACKEND}/**`, async (route, req) => {
      const url = req.url();
      const json = (body, status = 200) => route.fulfill({ status, json: body });
      if (url.includes('/api/assistant')) {
        if (url.includes('confirm-lesson')) {
          const b = req.postDataJSON();
          await sleep(900);
          return json({ success: true, created: b.occurrences, skipped: 0 });
        }
        await sleep(1400); // a believable think
        const msgs = req.postDataJSON().messages;
        return json(this.assistant(msgs[msgs.length - 1].content, this.who));
      }
      if (url.includes('resource=my-tutor-bookings')) {
        const { recentBookings } = d.tutorBookings(this.who.tutorName);
        return json({ recentBookings: recentBookings.map((b) => ({ ...b, ...this.outcomes[b.id] })) });
      }
      if (url.includes('resource=my-bookings')) return json(d.familyBookings);
      if (url.includes('resource=pending-profiles')) return json(d.pendingProfiles);
      if (url.includes('resource=accounts')) return json(d.accounts);
      if (url.includes('resource=students')) return json(d.studentsResource);
      if (url.includes('/api/analytics')) return json(d.adminAnalytics);
      if (url.includes('billing-history')) return json(d.billingHistory);
      if (url.includes('billing-cycle')) return json({ billingCycle: 'weekly' });
      if (url.includes('payment-methods')) return json([{ id: 'pm_demo', brand: 'visa', last4: '4242', expMonth: 8, expYear: 2028 }]);
      if (url.includes('resource=progress')) return json(d.progress);
      if (url.includes('resource=homework')) return json(d.homework);
      if (url.includes('resource=notes')) return json(d.notes);
      if (url.includes('/api/enrolments')) return json(d.enrolments);
      if (url.includes('connect-status')) return json({ connected: false, onboardingComplete: false, payoutCycle: 'weekly' });
      if (url.includes('resource=mark-delivered')) {
        const { bookingId, outcome } = req.postDataJSON();
        // Remembered for this sign-in only, so the admin tour still sees
        // the lesson as waiting.
        this.outcomes[bookingId] = { deliveryStatus: outcome, status: 'completed' };
        return json({ success: true });
      }
      if (url.includes('/api/payouts')) return json(this.who.role === 'tutor' ? d.tutorPayouts : []);
      if (url.includes('/api/leads')) return json(d.leads);
      if (url.includes('scheduling-link')) return json({ url: DEMO_CAL });
      return json({});
    });
  }

  // ── Narration timeline ──────────────────────────────────────────────────

  segment(id) {
    const t = Date.now() / 1000;
    if (this.segments.length) this.segments[this.segments.length - 1].end = t;
    if (id) this.segments.push({ id, start: t, end: null });
  }

  // One narrated beat: the audio clip plays from `start` for `duration`
  // seconds; captions step through its sentences in proportion to their
  // length while the on-screen action runs alongside.
  async beat({ id, caption, duration, action, chapter, gap = 0.5 }) {
    const start = Date.now() / 1000;
    this.beats.push({ id, segment: this.segments.at(-1)?.id, start, duration });
    if (chapter) await this.chapter(...chapter);
    const sentences = caption.match(/[^.!?]+[.!?]+["’”)]*\s*|[^.!?]+$/g).map((x) => x.trim()).filter(Boolean);
    const chars = sentences.reduce((n, x) => n + x.length, 0);
    const captions = (async () => {
      let at = start;
      for (const text of sentences) {
        const wait = at - Date.now() / 1000;
        if (wait > 0) await sleep(wait * 1000);
        await this.caption(text);
        at += duration * (text.length / chars);
      }
    })();
    if (action) await action(this);
    await captions;
    await this.highlight(null);
    const rest = start + duration + gap - Date.now() / 1000;
    if (rest > 0) await sleep(rest * 1000);
  }

  async caption(text, left = false) {
    this.captions.push({ t: Date.now() / 1000, text });
    await this.page.evaluate(([t, l]) => window.__ovCaption && window.__ovCaption(t, l), [text, left]).catch(() => {});
  }

  async chapter(kicker, title, sub) {
    await this.page.evaluate(([k, t, s]) => window.__ovChapter && window.__ovChapter(k, t, s), [kicker, title, sub]).catch(() => {});
  }

  async highlight(selector) {
    await this.page.evaluate((s) => window.__ovHighlight && window.__ovHighlight(s), selector).catch(() => {});
  }

  // ── Actions, paced like a person ────────────────────────────────────────

  async goto(p) {
    await this.page.goto(new URL(p, this.baseURL).toString(), { waitUntil: 'networkidle' }).catch(() => {});
  }

  async moveTo(locator, { steps = 28 } = {}) {
    const el = typeof locator === 'string' ? this.page.locator(locator).first() : locator;
    await el.scrollIntoViewIfNeeded().catch(() => {});
    const box = await el.boundingBox({ timeout: 4000 }).catch(() => null);
    if (!box) return null;
    const x = box.x + Math.min(box.width / 2, 60); const y = box.y + box.height / 2;
    await this.page.mouse.move(x, y, { steps });
    return el;
  }

  async click(locator, { pause = 250 } = {}) {
    const el = await this.moveTo(locator);
    if (!el) throw new Error(`Nothing to click: ${locator}`);
    await sleep(pause);
    await el.click();
  }

  async nav(label) {
    await this.click(this.page.locator('nav.sidebar').getByRole('link', { name: label }));
    await this.page.waitForLoadState('networkidle').catch(() => {});
    await sleep(500);
  }

  async type(locator, text) {
    const el = typeof locator === 'string' ? this.page.locator(locator).first() : locator;
    await this.click(el);
    await el.pressSequentially(text, { delay: 38 });
  }

  async scroll(dy, steps = 12) {
    for (let i = 0; i < steps; i++) { await this.page.mouse.wheel(0, dy / steps); await sleep(35); }
  }

  async signIn(who, next) {
    this.who = who;
    this.outcomes = {};
    await this.page.evaluate(() => localStorage.clear()).catch(() => {});
    await this.goto(`/login?next=${encodeURIComponent(next)}`);
    await this.type('#lg-email', who.email);
    await this.page.locator('#lg-password').fill('demo-password');
    await this.click('#lg-enter');
    await this.page.waitForURL((u) => !u.pathname.startsWith('/login'), { timeout: 20000 });
    await this.page.waitForLoadState('networkidle').catch(() => {});
    await sleep(600);
  }

  async stop() {
    this.segment(null);
    await this.cdp.send('Page.stopScreencast').catch(() => {});
    await sleep(300);
    fs.writeFileSync(path.join(this.outDir, 'timeline.json'), JSON.stringify({
      frames: this.frames, beats: this.beats, segments: this.segments, captions: this.captions,
    }, null, 1));
    await this.browser.close();
  }
}

module.exports = { Recorder, sleep };
