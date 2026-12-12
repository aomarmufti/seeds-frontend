// The onboarding video's script: what the narrator says, and what happens on
// screen while they say it. Each segment is recorded on its own, so the build
// can cut a families-only and a tutors-only version as well as the full one.
//
// `say` is spoken (and shown as captions). `do` runs at the start of the beat;
// the beat lasts as long as the narration, or the action if that is longer.

const { sleep } = require('./harness');

const FAMILY = { role: 'student', fullName: 'Ibrahim Khan', tutorName: null, email: 'sara.khan@example.com' };
const TUTOR = { role: 'tutor', fullName: 'Suleiman', tutorName: 'Suleiman', email: 'suleiman@seedsinstitute.co.uk' };
const ADMIN = { role: 'admin', fullName: 'Azeem Omar-Mufti', tutorName: 'Azeem Omar-Mufti', email: 'azeem@seedsinstitute.co.uk' };

const Q_TUTOR_WEEK = 'Which lessons have I got next week, and with whom?';
const Q_TUTOR_MONTH = 'How much am I projected to earn this month?';
const Q_TUTOR_BOOK = 'Book Yusuf an extra Physics lesson every other Saturday at 10am, starting next Saturday. 4 lessons.';
const Q_ADMIN_PAY = 'Are all family payments up to date? Who is behind, and by how much?';

// ── Helpers used by the beats ─────────────────────────────────────────────

async function openAsk(r) {
  await r.click('.ask-fab');
  await sleep(500);
}

async function ask(r, question) {
  await r.type('.ask-form textarea', question);
  await sleep(300);
  await r.click(r.page.getByRole('button', { name: 'Send', exact: true }));
  await r.page.locator('.ask-typing').waitFor({ state: 'detached', timeout: 20000 }).catch(() => {});
  await sleep(300);
  await r.page.evaluate(() => { const l = document.querySelector('.ask-list'); if (l) l.scrollTo({ top: l.scrollHeight, behavior: 'smooth' }); });
}

async function scrollTop(r) {
  await r.page.evaluate(() => window.scrollTo({ top: 0, behavior: 'smooth' }));
  await sleep(500);
}

async function hover(r, locator, ms = 600) {
  await r.moveTo(typeof locator === 'string' ? r.page.locator(locator).first() : locator);
  await sleep(ms);
}

// Buttons and links are matched by their visible text, whichever element
// the page happens to use for them.
const btn = (r, text) => r.page.locator('a:visible, button:visible').filter({ hasText: text }).first();
const link = btn;

// ── Script ────────────────────────────────────────────────────────────────

const SEGMENTS = [
  {
    id: 'intro',
    beats: [
      { id: 'welcome', chapter: ['Seeds Tuition', 'Welcome to the Seeds portal', 'A quick tour of signing in, and everything you can do once you’re in'],
        say: 'Welcome to Seeds Tuition. This short video walks you through the Seeds portal: how to sign in, and where to find everything you need.',
        do: async (r) => { await r.goto('/'); } },
      { id: 'landing',
        say: 'Everything starts at seeds institute dot co dot uk. Families, tutors and the Seeds team all sign in from the same place: the Student Portal button at the top of the page.',
        caption: 'Everything starts at seedsinstitute.co.uk. Families, tutors and the Seeds team all sign in from the same place: the Student Portal button at the top of the page.',
        do: async (r) => { await r.chapter(); await sleep(1800); await hover(r, link(r, 'Student Portal'), 900); } },
      { id: 'login',
        say: 'You can sign in with Google, or with the email and password you chose when your account was set up. Forgotten your password? The link underneath emails you a new one.',
        do: async (r) => {
          await r.click(link(r, 'Student Portal'));
          await r.page.waitForURL('**/login**').catch(() => {});
          await sleep(1200);
          await hover(r, '#lg-google-btn', 1600);
          await hover(r, '#lg-email', 1200);
          await hover(r, link(r, 'Forgot password'), 800);
        } },
      { id: 'approval',
        say: 'New accounts are checked by the Seeds team before they open. So if you’ve just signed up and see a message saying you’re waiting for approval, that’s expected, and we’ll let you know as soon as you’re in.' },
      { id: 'roles',
        say: 'Once you’re signed in, you land in your own portal. What you see depends on who you are: a family, a tutor, or the Seeds team.' },
    ],
  },

  {
    id: 'family',
    beats: [
      { id: 'chapter', chapter: ['For families', 'Your family portal', 'Lessons, calendar, progress and payments'],
        say: 'Let’s start with families.',
        do: async (r) => { await r.signIn(FAMILY, '/student/lessons'); } },
      { id: 'home',
        say: 'My lessons is your home page. Your next lesson sits at the top, with a button that takes you straight into the video call. No links to hunt for in your inbox.',
        do: async (r) => { await r.chapter(); await sleep(1500); await hover(r, btn(r, 'Join the lesson'), 1500); } },
      { id: 'calendar-add',
        say: 'Add your lessons to Google, Apple or Outlook calendars in one click. Further down, you’ll see everything coming up, and every lesson already taught.',
        do: async (r) => { await hover(r, link(r, 'Google Calendar'), 1400); await r.scroll(700, 30); await sleep(800); await r.scroll(500, 24); } },
      { id: 'payment-due',
        say: 'If a payment is waiting, it shows here too, with a secure link to pay. Lessons carry on as normal in the meantime.',
        do: async (r) => { await scrollTop(r); await hover(r, r.page.getByText(/Payment due/).first(), 400); } },
      { id: 'cancel',
        say: 'Need to cancel? Press Cancel on the lesson. With at least eighteen hours’ notice it’s free. Later than that, the lesson is still charged, because your tutor has kept that time for you.',
        caption: 'Need to cancel? Press Cancel on the lesson. With at least 18 hours’ notice it’s free. Later than that, the lesson is still charged, because your tutor has kept that time for you.',
        do: async (r) => { await hover(r, btn(r, 'Cancel'), 600); } },
      { id: 'calendar',
        say: 'The Calendar shows every lesson, month by month. To book something new, press Book lesson and pick a time from your tutor’s real availability.',
        do: async (r) => { await r.nav('Calendar'); await sleep(1200); await hover(r, btn(r, 'Book lesson'), 600); } },
      { id: 'progress',
        say: 'Progress is where your tutor leaves notes after lessons, sets homework, and tracks grades against your targets.',
        do: async (r) => { await r.nav('Progress'); await sleep(1500); await r.scroll(300, 16); } },
      { id: 'payments',
        say: 'Payments shows exactly what you’ve been charged, and which lesson each charge was for. You’re billed automatically for lessons that have taken place. Choose weekly or monthly, whichever suits you.',
        do: async (r) => { await r.nav('Payments'); await sleep(1800); await hover(r, btn(r, 'Weekly'), 900); await hover(r, btn(r, 'Monthly'), 600); } },
      { id: 'cards',
        say: 'Your card is held securely by Stripe, our payment provider, so Seeds never sees your full card number. You can add or remove a card here at any time.',
        do: async (r) => { await hover(r, btn(r, 'Add card'), 1200); await r.scroll(500, 24); } },
      { id: 'profile',
        say: 'Finally, Profile holds your contact details, your child’s school year and target grades, and the subjects they’re studying. Keeping it up to date helps your tutor plan.',
        do: async (r) => { await r.nav('Profile'); await sleep(1500); await r.scroll(450, 24); } },
    ],
  },

  {
    id: 'tutor',
    beats: [
      { id: 'chapter', chapter: ['For tutors', 'Your tutor portal', 'Schedule, outcomes, students, earnings, and Ask Seeds'],
        say: 'Now, the tutor portal.',
        do: async (r) => { await r.signIn(TUTOR, '/tutor/schedule'); } },
      { id: 'schedule',
        say: 'Your Schedule shows the month at a glance, your upcoming lessons with their join links, and what you’ll be paid for.',
        do: async (r) => { await r.chapter(); await sleep(1500); await r.scroll(420, 24); await sleep(1500); await r.scroll(500, 24); await sleep(600); await scrollTop(r); } },
      { id: 'outcome',
        say: 'The most important job after each lesson is the box at the top: Confirm what happened. Until an outcome is recorded, the lesson can’t be billed to the family, or paid out to you.',
        do: async (r) => { await r.highlight('.card'); await sleep(2500); await r.highlight(); await hover(r, btn(r, 'What happened?'), 300); } },
      { id: 'outcome-save',
        say: 'Choose what happened, and save. Lessons taught, no-shows and late cancellations are charged. Lessons cancelled by agreement, or by you, are not.',
        do: async (r) => {
          await r.click(btn(r, 'What happened?'));
          await sleep(900);
          await r.click(r.page.getByText('Taught as planned').first());
          await sleep(1200);
          await r.click(btn(r, 'Save outcome'));
          await sleep(1200);
        } },
      { id: 'add-lesson',
        say: 'To add a lesson yourself, press Add lesson. Pick the student and lesson type, then choose a time. You can repeat it weekly.',
        do: async (r) => {
          await r.click(btn(r, 'Add lesson'));
          await sleep(3500);
          await r.click(r.page.getByRole('button', { name: 'Close' }).first()).catch(() => r.page.keyboard.press('Escape'));
        } },
      { id: 'students',
        say: 'My students lists every family assigned to you, including any you haven’t taught yet.',
        do: async (r) => { await r.nav('My students'); } },
      { id: 'earnings',
        say: 'Earnings shows what you’ve earned so far, what’s been paid out, and what’s still to come. Your share is seventy-eight percent of each lesson fee.',
        caption: 'Earnings shows what you’ve earned so far, what’s been paid out, and what’s still to come. Your share is 78% of each lesson fee.',
        do: async (r) => { await r.nav('Earnings'); await sleep(1500); await r.scroll(500, 24); } },
      { id: 'payouts',
        say: 'Payouts are automatic, weekly or monthly, once the family has paid and you’re owed at least fifty pounds. To receive them, set up payouts on your Profile page. Stripe collects your bank details directly, and it takes a few minutes.',
        caption: 'Payouts are automatic, weekly or monthly, once the family has paid and you’re owed at least £50. To receive them, set up payouts on your Profile page. Stripe collects your bank details directly, and it takes a few minutes.',
        do: async (r) => { await scrollTop(r); await r.nav('Profile'); await sleep(800); await hover(r, btn(r, 'Set up payouts'), 400); } },
      { id: 'ask-open', chapter: ['New', 'Ask Seeds', 'Your assistant for lessons, earnings and bookings'],
        say: 'And now, something new: Ask Seeds. Press the button in the corner, and ask about your lessons and earnings in plain English.',
        do: async (r) => { await sleep(3000); await r.chapter(); await r.nav('Schedule'); await openAsk(r); } },
      { id: 'ask-week',
        say: 'For example: which lessons have I got next week, and with whom? It looks it up from your real schedule, and answers in seconds.',
        do: async (r) => { await ask(r, Q_TUTOR_WEEK); } },
      { id: 'ask-month',
        say: 'Or: how much am I projected to earn this month? It counts what you’ve taught, what’s still to come, and what’s already been paid out.',
        do: async (r) => { await ask(r, Q_TUTOR_MONTH); } },
      { id: 'ask-book',
        say: 'It can also set things up for you. Ask it to book a lesson, weekly or every other week, and it shows you exactly what it would book, flagging any clashes.',
        do: async (r) => { await ask(r, Q_TUTOR_BOOK); } },
      { id: 'ask-confirm',
        say: 'Nothing is booked until you press Confirm. Then the lessons go straight onto your schedule, and the family’s.',
        do: async (r) => { await sleep(1500); await r.click(r.page.locator('.ask-card .btn-xs').first()); } },
      { id: 'ask-caveat',
        say: 'Ask Seeds only ever sees your own students and lessons. Like any assistant it can get things wrong, so check anything important against the page it came from.' },
    ],
  },

  {
    id: 'admin',
    beats: [
      { id: 'chapter', chapter: ['For the Seeds team', 'The admin portal', 'Running the business day to day'],
        say: 'Finally, the admin portal, for the Seeds team.',
        do: async (r) => { await r.signIn(ADMIN, '/admin/today'); } },
      { id: 'today',
        say: 'It opens on Today: everything that needs you, in the order it costs money if it doesn’t get done.',
        do: async (r) => { await r.chapter(); await sleep(1500); await r.scroll(350, 20); await sleep(800); await scrollTop(r); } },
      { id: 'approve',
        say: 'New sign-ups wait here for approval. Approving opens their account. Lessons without a recorded outcome are flagged too, because they can’t be billed or paid out until someone answers for them.',
        do: async (r) => { await hover(r, btn(r, 'Approve'), 2500); await r.scroll(300, 20); } },
      { id: 'leads',
        say: 'Leads collects every enquiry from the website, so nobody slips through the cracks.',
        do: async (r) => { await scrollTop(r); await r.nav('Leads'); } },
      { id: 'bookings',
        say: 'Bookings is every lesson on the platform, filtered by what’s awaiting an outcome, what’s upcoming, or what’s unpaid.',
        do: async (r) => { await r.nav('Bookings'); await sleep(1200); await r.click(btn(r, 'Unpaid')); await sleep(1500); await r.scroll(400, 20); } },
      { id: 'students',
        say: 'Students is your family roster: who they are, which tutor they’re with, and how many lessons they’ve had.',
        do: async (r) => { await scrollTop(r); await r.nav('Students'); } },
      { id: 'tutors',
        say: 'Tutors and payouts shows what each tutor has earned, how often they’re paid, and whether their Stripe account is connected.',
        do: async (r) => { await r.nav('Tutors & payouts'); await sleep(1500); await hover(r, r.page.getByText('Not set up').first(), 400); } },
      { id: 'ask-admin',
        say: 'For the team, Ask Seeds can see the whole business. Ask: are all family payments up to date? Who is behind, and by how much?',
        do: async (r) => { await openAsk(r); await ask(r, Q_ADMIN_PAY); } },
      { id: 'ask-admin-more',
        say: 'It answers family by family, and it handles revenue, tutor payouts and new sign-ups the same way.' },
    ],
  },

  {
    id: 'outro',
    beats: [
      { id: 'thanks', chapter: ['Any questions?', 'We’re here to help', 'hello@seedsinstitute.co.uk'],
        say: 'That’s the Seeds portal. If you have any questions, or something doesn’t look right, just email hello at seeds institute dot co dot uk, and we’ll help. Thanks for watching.',
        caption: 'That’s the Seeds portal. Any questions, or something doesn’t look right? Email hello@seedsinstitute.co.uk and we’ll help. Thanks for watching.' },
    ],
  },
];

// Which segments make each finished video.
const CUTS = {
  'seeds-portal-tour': ['intro', 'family', 'tutor', 'admin', 'outro'],
  'seeds-portal-for-families': ['intro', 'family', 'outro'],
  'seeds-portal-for-tutors': ['intro', 'tutor', 'outro'],
};

// ── Demo answers for Ask Seeds ────────────────────────────────────────────
// The real assistant needs an Anthropic API key, which the recording
// environment doesn't have. These replies are computed from the same demo
// data the screens show, in the shape and tone the real one uses.

const TZ = 'Europe/London';
const fmtDay = (iso) => new Intl.DateTimeFormat('en-GB', { timeZone: TZ, weekday: 'short', day: 'numeric', month: 'short' }).format(new Date(iso));
const fmtTime = (iso) => new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: 'numeric', minute: '2-digit', hour12: true }).format(new Date(iso)).replace(' ', '').toLowerCase();
const pounds = (p) => `£${(p / 100).toLocaleString('en-GB', { minimumFractionDigits: p % 100 ? 2 : 0, maximumFractionDigits: 2 })}`;
const londonDate = (d) => new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(d);
const BILLABLE = new Set(['delivered', 'partial', 'no_show', 'late_cancelled']);
const share = (p) => Math.round(p * 0.78);

function weekBounds(now, offsetWeeks) {
  const today = new Date(`${londonDate(now)}T00:00:00Z`);
  const dow = (today.getUTCDay() + 6) % 7; // Monday = 0
  const start = new Date(today.getTime() + (offsetWeeks * 7 - dow) * 864e5);
  return [start, new Date(start.getTime() + 7 * 864e5)];
}

function assistantFor(demo) {
  const now = demo.now;
  return (question, who) => {
    const mine = demo.all.filter((b) => b.tutorName === who.tutorName && b.status !== 'cancelled');

    if (question === Q_TUTOR_WEEK) {
      const [from, to] = weekBounds(now, 1);
      const rows = mine.filter((b) => new Date(b.startTime) >= from && new Date(b.startTime) < to)
        .sort((a, b) => a.startTime.localeCompare(b.startTime));
      const total = rows.reduce((s, b) => s + share(b.feePence), 0);
      return { reply: [
        `You have **${rows.length} lessons** next week (${fmtDay(from.toISOString())} – ${fmtDay(new Date(to - 864e5).toISOString())}):`,
        '',
        ...rows.map((b) => `- **${fmtDay(b.startTime)}, ${fmtTime(b.startTime)}**: ${b.studentName}, ${b.subject}`),
        '',
        `Together they're worth **${pounds(total)}** to you once taught.`,
      ].join('\n'), proposals: [] };
    }

    if (question === Q_TUTOR_MONTH) {
      const monthKey = londonDate(now).slice(0, 7);
      const inMonth = mine.filter((b) => londonDate(new Date(b.startTime)).startsWith(monthKey) && b.feePence > 0);
      const taught = inMonth.filter((b) => BILLABLE.has(b.deliveryStatus));
      const upcoming = inMonth.filter((b) => new Date(b.endTime) > now);
      const unrecorded = inMonth.filter((b) => new Date(b.endTime) <= now && !b.deliveryStatus);
      const sum = (rows) => rows.reduce((s, b) => s + share(b.feePence), 0);
      const paidOut = sum(taught.filter((b) => b.paidOutAt));
      const monthName = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, month: 'long' }).format(now);
      return { reply: [
        `You're on track for **${pounds(sum(taught) + sum(upcoming))}** in ${monthName}:`,
        '',
        '| | Lessons | Your share |',
        '|---|---|---|',
        `| Taught so far | ${taught.length} | ${pounds(sum(taught))} |`,
        `| Still to come | ${upcoming.length} | ${pounds(sum(upcoming))} |`,
        '',
        paidOut ? `${pounds(paidOut)} of that has already been paid out.` : 'None of this month\'s lessons have been paid out yet: payouts follow once each family\'s payment goes through.',
        unrecorded.length ? `\n${unrecorded.length} finished lesson${unrecorded.length > 1 ? 's still need' : ' still needs'} an outcome before it counts.` : '',
      ].join('\n'), proposals: [] };
    }

    if (question === Q_TUTOR_BOOK) {
      const today = new Date(`${londonDate(now)}T00:00:00Z`);
      const toSat = ((6 - today.getUTCDay() + 7) % 7) || 7;
      const first = new Date(today.getTime() + toSat * 864e5);
      const dates = [0, 1, 2, 3].map((i) => {
        const d = new Date(first.getTime() + i * 14 * 864e5);
        const ymd = d.toISOString().slice(0, 10);
        const label = new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }).format(d);
        return { start: `${ymd}T10:00`, label: `${label}, 10:00am`, clash: false };
      });
      return {
        reply: 'Here’s what I’d book. **Nothing is booked until you press Confirm.** None of these dates clash with your other lessons.',
        proposals: [{
          kind: 'create_lesson', enrolmentId: 'en-demo-yusuf', studentName: 'Yusuf Ahmed', subject: 'Physics', level: 'GCSE',
          tutorName: 'Suleiman', startTime: dates[0].start, intervalWeeks: 2, occurrences: 4, durationMins: 55,
          lessonType: 'gcse', feePence: 4000, repeat: 'fortnightly', dates, clashes: 0,
        }],
      };
    }

    if (question === Q_ADMIN_PAY) {
      const fam = {};
      for (const b of demo.all) {
        if (b.status === 'cancelled' || !b.feePence) continue;
        const f = (fam[b.studentName] = fam[b.studentName] || { failed: 0, invoiced: 0 });
        if (b.paymentStatus === 'failed') f.failed += b.feePence;
        if (b.paymentStatus === 'invoiced') f.invoiced += b.feePence;
      }
      const behind = Object.entries(fam).filter(([, f]) => f.failed > 0);
      const invoiced = Object.values(fam).reduce((s, f) => s + f.invoiced, 0);
      const familyOf = (name) => demo.students.find((s) => s.student_name === name)?.parent_name;
      return { reply: [
        behind.length === 1 ? '**One family is behind.**' : `**${behind.length} families are behind.**`,
        '',
        '| Family | Student | Owed | Why |',
        '|---|---|---|---|',
        ...behind.map(([name, f]) => `| ${familyOf(name)} | ${name} | **${pounds(f.failed)}** | Card payments failed |`),
        '',
        `Everyone else is up to date. ${pounds(invoiced)} was invoiced in the last week and isn't due yet.`,
      ].join('\n'), proposals: [] };
    }

    return { reply: 'I can answer questions about lessons, earnings and payments.', proposals: [] };
  };
}

module.exports = { SEGMENTS, CUTS, assistantFor };
