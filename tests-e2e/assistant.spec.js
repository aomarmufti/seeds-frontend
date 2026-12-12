// "Ask Seeds" — the assistant drawer in the tutor and admin portals.
//
// What matters here: the drawer is offered to tutors and admins and not to
// families; a question round-trips to /api/assistant with the conversation as
// plain text; and a proposed lesson books nothing until Confirm, which calls
// the confirm route with exactly the proposal's fields.
const { test, expect } = require('@playwright/test');
const { signIn, stubBackend, expectPortalReady, BACKEND } = require('./support/portal');

const PROPOSAL = {
  kind: 'create_lesson',
  enrolmentId: '33333333-3333-3333-3333-333333333333',
  studentName: 'Ibrahim Khan', subject: 'Mathematics', level: 'GCSE', tutorName: 'Suleiman',
  startTime: '2027-01-12T16:00:00.000Z', intervalWeeks: 2, occurrences: 3, durationMins: 55,
  lessonType: 'gcse', feePence: 4000, repeat: 'fortnightly', clashes: 1,
  dates: [
    { start: '2027-01-12T16:00:00.000Z', label: 'Tue, 12 Jan 2027, 4:00pm', clash: false },
    { start: '2027-01-26T16:00:00.000Z', label: 'Tue, 26 Jan 2027, 4:00pm', clash: true },
    { start: '2027-02-09T16:00:00.000Z', label: 'Tue, 9 Feb 2027, 4:00pm', clash: false },
  ],
};

test.describe('Ask Seeds assistant', () => {
  test('a tutor asks a question and gets a formatted answer', async ({ page }) => {
    const sent = [];
    await stubBackend(page, {
      'resource=my-tutor-bookings': { recentBookings: [] },
      '/api/payouts': [],
      '/api/assistant': (req) => {
        sent.push(req.postDataJSON());
        return { reply: 'You have **3 lessons** this week:\n- Tue 4pm — Ibrahim\n- Wed 5pm — Amina\n- Thu 4pm — Yusuf', proposals: [] };
      },
    });
    await signIn(page, { role: 'tutor', fullName: 'Suleiman', tutorName: 'Suleiman', next: '/tutor/schedule' });
    await expectPortalReady(page, 'Schedule');

    await page.getByRole('button', { name: 'Ask Seeds' }).click();
    const panel = page.getByRole('dialog', { name: 'Ask Seeds assistant' });
    await expect(panel).toBeVisible();
    await panel.getByRole('button', { name: /How many lessons have I got this week/ }).click();

    await expect(panel.locator('.ask-msg.assistant strong')).toHaveText('3 lessons');
    await expect(panel.locator('.ask-msg.assistant li')).toHaveCount(3);
    expect(sent).toHaveLength(1);
    expect(sent[0].messages).toEqual([{ role: 'user', content: 'How many lessons have I got this week, and with whom?' }]);

    // Escape closes and hands focus back to the button.
    await page.keyboard.press('Escape');
    await expect(panel).toBeHidden();
  });

  test('a proposed series books nothing until Confirm, then sends the proposal unchanged', async ({ page }) => {
    let confirmBody = null;
    await stubBackend(page, {
      'resource=my-tutor-bookings': { recentBookings: [] },
      '/api/payouts': [],
      '/api/assistant': { reply: 'Here are the lessons — check the card and press Confirm.', proposals: [PROPOSAL] },
      'action=confirm-lesson': (req) => { confirmBody = req.postDataJSON(); return { success: true, created: 2, skipped: 1 }; },
    });
    await signIn(page, { role: 'tutor', fullName: 'Suleiman', tutorName: 'Suleiman', next: '/tutor/schedule' });
    await expectPortalReady(page, 'Schedule');

    await page.getByRole('button', { name: 'Ask Seeds' }).click();
    const panel = page.getByRole('dialog', { name: 'Ask Seeds assistant' });
    await panel.getByLabel('Your question').fill('Book Ibrahim every other Tuesday at 4pm, 3 lessons');
    await panel.getByLabel('Your question').press('Enter');

    const card = panel.locator('.ask-card');
    await expect(card).toContainText('Book GCSE Mathematics for Ibrahim Khan');
    await expect(card.locator('li.clash')).toContainText('clashes, will be skipped');
    await expect(card).toContainText('£40 each · £80 total');
    expect(confirmBody).toBeNull();

    await card.getByRole('button', { name: 'Confirm 2 lessons' }).click();
    await expect(card).toContainText('Booked 2 lessons (1 skipped — clash)');
    expect(confirmBody).toEqual({
      enrolmentId: PROPOSAL.enrolmentId, startTime: PROPOSAL.startTime, intervalWeeks: 2,
      occurrences: 3, durationMins: 55, lessonType: 'gcse',
    });
  });

  test('a failed question is put back in the box rather than lost', async ({ page }) => {
    await stubBackend(page, { '/api/analytics': {}, 'pending-profiles': [], '/api/leads': [] });
    await page.route(`${BACKEND}/api/assistant`, (route) =>
      route.fulfill({ status: 429, json: { error: "You've reached today's limit of 40 questions." } }));
    await signIn(page, { role: 'admin', fullName: 'Admin', next: '/admin/today' });
    await page.getByRole('button', { name: 'Ask Seeds' }).click();
    const panel = page.getByRole('dialog', { name: 'Ask Seeds assistant' });
    await panel.getByRole('button', { name: /Are all family payments up to date/ }).click();
    await expect(panel.getByRole('alert')).toContainText("today's limit");
    await expect(panel.getByLabel('Your question')).toHaveValue(/Are all family payments up to date/);
  });

  test('families do not get the assistant', async ({ page }) => {
    await stubBackend(page, { 'resource=my-bookings': { recentBookings: [] } });
    await signIn(page, { role: 'student', fullName: 'Sara Khan', next: '/student' });
    await expect(page.locator('.page-hd h1')).toBeVisible({ timeout: 15000 });
    await expect(page.getByRole('button', { name: 'Ask Seeds' })).toHaveCount(0);
  });
});
