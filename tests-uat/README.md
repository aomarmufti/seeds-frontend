# Sign-in journeys against a real deployment

`tests-e2e/` fakes Supabase and the backend, so it proves the pages behave
but not that a real person can get in. This suite signs in for real, as a
family, a tutor and an admin, and checks:

- each lands in their own portal and can't open anyone else's;
- a session survives a reload, and signing out really ends it;
- the backend hands a family only its own record, and a tutor no phone
  numbers or Stripe ids;
- a wrong password gets a message, and a signed-out visitor is sent to
  sign in.

It only reads. Nothing is booked, paid, changed or deleted, so it is safe to
run against production.

## The accounts

One account per role, made for this and used for nothing else. Create them
(and the enrolment that links the family to the tutor) with the backend's
seed script, which does nothing until you add `--yes`:

```bash
cd seeds_backend
SUPABASE_URL=… SUPABASE_SERVICE_KEY=… \
UAT_FAMILY_EMAIL=… UAT_FAMILY_PASSWORD=… \
UAT_TUTOR_EMAIL=… UAT_TUTOR_PASSWORD=… \
UAT_ADMIN_EMAIL=… UAT_ADMIN_PASSWORD=… \
node scripts/seed-uat-accounts.js --yes
```

Use addresses you control and passwords of at least 12 characters. The
accounts are named "UAT Family", "UAT Tutor" and "UAT Admin" so nobody
mistakes them for real people. The UAT admin is a real admin: keep its
password somewhere safe.

## Running it

```bash
UAT_BASE_URL=https://www.seedsinstitute.co.uk \
UAT_FAMILY_EMAIL=… UAT_FAMILY_PASSWORD=… \
UAT_TUTOR_EMAIL=… UAT_TUTOR_PASSWORD=… \
UAT_ADMIN_EMAIL=… UAT_ADMIN_PASSWORD=… \
npm run test:uat
```

`UAT_BACKEND_URL` defaults to the production backend. A role whose
credentials aren't set is skipped, not failed.

From GitHub: **Actions → UAT (real sign-in) → Run workflow**. It reads the
same names from the repository's secrets (Settings → Secrets and variables →
Actions): `UAT_BASE_URL`, `UAT_BACKEND_URL` (optional), and the six
`UAT_*_EMAIL` / `UAT_*_PASSWORD` values.
