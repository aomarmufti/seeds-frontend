// Can each kind of person actually get in, land in the right place, and see
// only what is theirs? Run against a real deployment: see README.md here.
const { test, expect } = require('@playwright/test');

const BACKEND = (process.env.UAT_BACKEND_URL || 'https://seeds-backend-six.vercel.app').replace(/\/$/, '');

const ROLES = {
  family: {
    email: process.env.UAT_FAMILY_EMAIL, password: process.env.UAT_FAMILY_PASSWORD,
    homePath: '/student/lessons', home: /\/student\/lessons/, title: 'My lessons', otherPortal: '/admin/today', bounceTo: /\/student/,
  },
  tutor: {
    email: process.env.UAT_TUTOR_EMAIL, password: process.env.UAT_TUTOR_PASSWORD,
    homePath: '/tutor/schedule', home: /\/tutor\/schedule/, title: 'Schedule', otherPortal: '/admin/today', bounceTo: /\/tutor/,
  },
  admin: {
    email: process.env.UAT_ADMIN_EMAIL, password: process.env.UAT_ADMIN_PASSWORD,
    homePath: '/admin/today', home: /\/admin\/today/, title: 'Today', otherPortal: '/student/lessons', bounceTo: /\/admin/,
  },
};

async function signIn(page, { email, password }) {
  await page.goto('/login');
  await page.locator('#lg-email').fill(email);
  await page.locator('#lg-password').fill(password);
  await page.locator('#lg-enter').click();
  await page.waitForURL((url) => !url.pathname.startsWith('/login'), { timeout: 30000 });
}

function title(page) {
  return page.locator('.page-hd h1');
}

// The portal calls the backend with the signed-in user's token as soon as it
// loads. Reading it from that request rather than from storage keeps this
// independent of how the Supabase client chooses to store it.
async function signInCapturingToken(page, creds) {
  const tokenSeen = page.waitForRequest(
    (r) => r.url().startsWith(BACKEND) && /^Bearer /.test(r.headers().authorization || ''),
    { timeout: 30000 },
  );
  await signIn(page, creds);
  const req = await tokenSeen;
  return req.headers().authorization;
}

for (const [role, r] of Object.entries(ROLES)) {
  test.describe(`${role} account`, () => {
    test.skip(!r.email || !r.password, `UAT_${role.toUpperCase()}_EMAIL / _PASSWORD not set`);

    test('signs in and lands in their own portal', async ({ page }) => {
      await signIn(page, r);
      await expect(page).toHaveURL(r.home);
      await expect(title(page)).toHaveText(r.title, { timeout: 30000 });
      await expect(page.getByText(/something went wrong|failed to fetch/i)).toHaveCount(0);
    });

    test('is sent back to their own portal from someone else\'s', async ({ page }) => {
      await signIn(page, r);
      await expect(title(page)).toHaveText(r.title, { timeout: 30000 });
      await page.goto(r.otherPortal);
      await page.waitForURL(r.bounceTo, { timeout: 30000 });
      expect(new URL(page.url()).pathname).not.toBe(r.otherPortal);
    });

    test('stays signed in across a reload, and signing out ends the session', async ({ page }) => {
      await signIn(page, r);
      await expect(title(page)).toHaveText(r.title, { timeout: 30000 });
      await page.reload();
      await expect(title(page)).toHaveText(r.title, { timeout: 30000 });

      await page.getByRole('button', { name: 'Sign out' }).click();
      await page.waitForURL(/\/login/, { timeout: 30000 });
      await page.goto(r.homePath);
      await page.waitForURL(/\/login/, { timeout: 30000 });
    });
  });
}

test.describe('what the backend hands each role', () => {
  test('a family sees only its own student record', async ({ page, request }) => {
    const r = ROLES.family;
    test.skip(!r.email || !r.password, 'UAT_FAMILY_EMAIL / _PASSWORD not set');
    const authorization = await signInCapturingToken(page, r);
    const res = await request.get(`${BACKEND}/api/analytics?resource=students`, { headers: { authorization } });
    expect(res.status()).toBe(200);
    const rows = await res.json();
    for (const row of rows) {
      expect(row.parent_email?.toLowerCase()).toBe(r.email.toLowerCase());
      expect(row).not.toHaveProperty('stripe_customer_id');
    }
  });

  test('a family cannot read the admin roster', async ({ page, request }) => {
    const r = ROLES.family;
    test.skip(!r.email || !r.password, 'UAT_FAMILY_EMAIL / _PASSWORD not set');
    const authorization = await signInCapturingToken(page, r);
    const res = await request.get(`${BACKEND}/api/analytics?resource=accounts`, { headers: { authorization } });
    expect([401, 403]).toContain(res.status());
  });

  test('a tutor gets no phone numbers or Stripe ids', async ({ page, request }) => {
    const r = ROLES.tutor;
    test.skip(!r.email || !r.password, 'UAT_TUTOR_EMAIL / _PASSWORD not set');
    const authorization = await signInCapturingToken(page, r);
    const res = await request.get(`${BACKEND}/api/analytics?resource=students`, { headers: { authorization } });
    expect(res.status()).toBe(200);
    for (const row of await res.json()) {
      expect(row).not.toHaveProperty('parent_phone');
      expect(row).not.toHaveProperty('stripe_customer_id');
    }
  });
});

test.describe('signing in', () => {
  test('a wrong password is refused with a message, not a blank page', async ({ page }) => {
    await page.goto('/login');
    await page.locator('#lg-email').fill(ROLES.family.email || 'nobody@example.com');
    await page.locator('#lg-password').fill('definitely-not-the-password');
    await page.locator('#lg-enter').click();
    await expect(page.locator('.error-note')).toBeVisible({ timeout: 30000 });
    await expect(page).toHaveURL(/\/login/);
  });

  test('a signed-out visitor asking for a portal page is sent to sign in', async ({ page }) => {
    await page.goto('/tutor/schedule');
    await page.waitForURL(/\/login/, { timeout: 30000 });
  });
});
