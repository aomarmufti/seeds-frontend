// Tutor portal, against the Next.js routes (SCRUM-XX25).
//
// Rewritten from the legacy #tp-overlay suite. The property worth protecting
// is the billing one: a finished lesson with no recorded outcome is unbilled
// revenue, so the schedule has to put those in front of the tutor rather than
// leaving them mixed into history.
const { test, expect } = require('@playwright/test');
const { signIn, stubBackend, expectPortalReady } = require('./support/portal');

const IN_3_DAYS = new Date(Date.now() + 3 * 864e5).toISOString();
const YESTERDAY_START = new Date(Date.now() - 864e5).toISOString();
const YESTERDAY_END = new Date(Date.now() - 864e5 + 55 * 60000).toISOString();

const TUTOR_BOOKINGS = {
  recentBookings: [
    {
      id: 't1', subject: 'GCSE History', studentName: 'Ibrahim Khan',
      startTime: IN_3_DAYS, endTime: IN_3_DAYS, status: 'confirmed', feePence: 4000,
    },
    // Taught yesterday, no deliveryStatus — this is the one that must be
    // chased, because until it is recorded the family is not billed.
    {
      id: 't2', subject: 'A-Level Arabic', studentName: 'Yusuf Ahmed',
      startTime: YESTERDAY_START, endTime: YESTERDAY_END, status: 'confirmed', feePence: 4500,
    },
    {
      id: 't3', subject: 'GCSE History', studentName: 'Maryam Ali',
      startTime: YESTERDAY_START, endTime: YESTERDAY_END, status: 'confirmed',
      deliveryStatus: 'delivered', feePence: 4000,
    },
  ],
};

async function signInAsTutor(page, { bookings = TUTOR_BOOKINGS, payouts = [] } = {}) {
  await stubBackend(page, {
    'resource=my-tutor-bookings': bookings,
    '/api/payouts': payouts,
  });
  await signIn(page, {
    role: 'tutor', fullName: 'Suleiman', tutorName: 'Suleiman', next: '/tutor/schedule',
  });
}

test.describe('Tutor portal', () => {
  test('signs in and shows the real schedule', async ({ page }) => {
    await signInAsTutor(page);
    await expectPortalReady(page, 'Schedule');

    expect(page.url()).toContain('/tutor/schedule');
    await expect(page.getByText('Ibrahim Khan').first()).toBeVisible();
  });

  test('a finished lesson with no outcome is chased, not buried', async ({ page }) => {
    await signInAsTutor(page);
    await expectPortalReady(page, 'Schedule');

    // One of the three lessons qualifies: taught, and no deliveryStatus.
    await expect(page.getByText(/Confirm what happened \(1\)/)).toBeVisible();
    await expect(page.getByText('Yusuf Ahmed').first()).toBeVisible();
  });

  test('an already-recorded outcome is not chased again', async ({ page }) => {
    await signInAsTutor(page, {
      bookings: {
        recentBookings: TUTOR_BOOKINGS.recentBookings.filter((b) => b.id !== 't2'),
      },
    });
    await expectPortalReady(page, 'Schedule');
    await expect(page.getByText(/Confirm what happened/)).toHaveCount(0);
  });

  test('a tutor with an empty schedule sees an honest empty state', async ({ page }) => {
    await signInAsTutor(page, { bookings: { recentBookings: [] } });
    await expectPortalReady(page, 'Schedule');
    await expect(page.getByText('Nothing booked yet. New bookings will appear here.')).toBeVisible();
  });

  test('the earnings page renders and does not offer a manual payout request', async ({ page }) => {
    await stubBackend(page, {
      'resource=my-tutor-bookings': TUTOR_BOOKINGS,
      '/api/payouts': [],
    });
    await signIn(page, {
      role: 'tutor', fullName: 'Suleiman', tutorName: 'Suleiman', next: '/tutor/earnings',
    });
    await expectPortalReady(page, 'Earnings');

    // Payouts are automatic. A "Request payout" button would be a promise the
    // backend does not keep.
    await expect(page.getByRole('button', { name: /request payout/i })).toHaveCount(0);
  });

  // A lesson is booked into an enrolment, and the backend has required its
  // id since enrolments arrived. This modal used to send a student and a
  // free-text subject, so every lesson a tutor added failed.
  const ENROLMENTS = [
    {
      id: 'enr-1', status: 'active', subject: 'History', level: 'GCSE', rate_pence: 4200,
      tutor_id: 'tut-1', tutors: { name: 'Suleiman' }, students: { student_name: 'Newly Assigned' },
    },
    {
      id: 'enr-2', status: 'pending', subject: 'Arabic', level: 'A-Level', rate_pence: 4500,
      tutor_id: 'tut-1', tutors: { name: 'Suleiman' }, students: { student_name: 'Still Waiting' },
    },
  ];

  async function openAddLesson(page, overrides = {}) {
    await stubBackend(page, {
      'resource=my-tutor-bookings': { recentBookings: [] },
      'api/enrolments': ENROLMENTS,
      ...overrides,
    });
    await signIn(page, {
      role: 'tutor', fullName: 'Suleiman', tutorName: 'Suleiman', next: '/tutor/schedule',
    });
    await expectPortalReady(page, 'Schedule');
    await page.getByRole('button', { name: /add lesson/i }).first().click();
    return page.getByRole('dialog', { name: 'Add lesson' });
  }

  test('adding a lesson books it into the chosen enrolment', async ({ page }) => {
    let posted = null;
    const modal = await openAddLesson(page, {
      'resource=lessons': (request) => {
        posted = request.postDataJSON();
        return { created: 4, skipped: 0 };
      },
    });
    // Only active enrolments can take lessons.
    await expect(modal.getByRole('option', { name: 'Newly Assigned — History (GCSE)' })).toBeAttached();
    await expect(modal.getByRole('option', { name: /Still Waiting/ })).toHaveCount(0);
    // The price shown is the enrolment's agreed rate, not a list price.
    await expect(modal.getByRole('option', { name: 'GCSE lesson — £42' })).toBeAttached();

    await modal.getByLabel('Repeat weekly for').selectOption('4');

    // Stand in for Cal.com's postMessage out of the sandboxed iframe — the
    // only way a time reaches the modal.
    await page.evaluate(() => {
      window.postMessage(
        { type: 'bookingSuccessful', data: { booking: { startTime: '2030-01-15T10:00:00.000Z' } } },
        '*',
      );
    });
    await expect(modal.getByText(/pick a different time/)).toBeVisible();

    await modal.getByRole('button', { name: 'Add to calendar' }).click();
    await expect(modal.getByText(/4 lesson\(s\) added/)).toBeVisible();
    expect(posted).toEqual({ enrolmentId: 'enr-1', startTime: '2030-01-15T10:00:00.000Z', recurringWeeks: 4 });
  });

  test('a tutor whose only family is still being arranged is told why they cannot book', async ({ page }) => {
    const modal = await openAddLesson(page, { 'api/enrolments': [ENROLMENTS[1]] });
    await expect(modal.getByText(/Still Waiting — Arabic \(A-Level\) — waiting for admin/)).toBeVisible();
    await expect(modal.getByRole('button', { name: 'Add to calendar' })).toBeDisabled();
  });

  // SCRUM-XX42a, tutor side. Adding a second attendee came back as "you
  // already have a lesson at that time" — the overlap constraint doing its
  // job against a product that needs a session entity instead.
  test('a group session is not offered when adding a lesson', async ({ page }) => {
    const modal = await openAddLesson(page);
    await expect(modal.getByRole('option', { name: /group session/i })).toHaveCount(0);
    await expect(modal.getByRole('option', { name: /Free trial/ })).toBeAttached();
  });

  test('a tutor who lands on an admin URL is sent to their own portal', async ({ page }) => {
    await stubBackend(page, { 'resource=my-tutor-bookings': TUTOR_BOOKINGS });
    await signIn(page, {
      role: 'tutor', fullName: 'Suleiman', tutorName: 'Suleiman', next: '/tutor/schedule',
    });
    await expectPortalReady(page, 'Schedule');

    // A URL is a request, not a grant — signed in as a tutor, asking for the
    // admin portal lands back in the tutor's own.
    await page.goto('/admin/leads');
    await page.waitForURL(/\/tutor/, { timeout: 15000 });
    expect(page.url()).not.toContain('/admin');
  });
});
