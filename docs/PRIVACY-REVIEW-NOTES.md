# Privacy policy: notes for the reviewer

The policy at `/privacy` was updated in December 2026 for the Ask Seeds
assistant. It is still marked **Draft for review**. These are the points a
data protection professional should confirm before that banner comes off.
Each one is a question of fact or law that the code can't settle.

## What changed

- Section 3 adds answering staff questions in the assistant as a purpose.
- Section 5 adds Vercel, Cal.com, Google sign-in and Anthropic as service
  providers (Vercel, Cal.com and Google sign-in were already in use but not
  listed), and names the United States and the UK IDTA for transfers.
- New section 5a describes the assistant: who uses it (tutors and staff
  only), what is sent to Anthropic, what is not, and that a person confirms
  every booking it drafts.

## What the assistant actually sends

From `seeds_backend/lib/assistant/data.js`, scoped to what the person asking
may already see (a tutor: their own lessons and students; staff: all):

- Student and parent names; lesson dates, times, subjects and types.
- Fees, payment status, delivery outcome, payout status; tutor earnings.
- For staff only: parent email addresses (overdue payments, sign-ups
  waiting for approval) and the subject and level on a pending sign-up.
- Never: card details, phone numbers, Stripe ids, tutor notes, homework or
  progress records.

The model is Anthropic's Claude, called through Anthropic's API
(`ANTHROPIC_API_KEY` on the backend). Families have no access to the
assistant.

## To confirm

1. **Processor terms with Anthropic.** That Anthropic's commercial terms and
   data processing addendum apply to the account behind `ANTHROPIC_API_KEY`
   (an API account, not a consumer one), and that it is recorded as a
   processor in the records of processing.
2. **International transfer.** Processing is in the United States. Confirm
   the mechanism actually relied on (the UK IDTA or Addendum within
   Anthropic's DPA, or the UK Extension to the Data Privacy Framework if
   Anthropic is certified), and make the policy name that one.
3. **Retention.** The policy says Anthropic keeps API data "only for a limited
   period". Check the current period in Anthropic's terms and state it if
   you'd rather be specific. Zero data retention is available from Anthropic
   by arrangement if the period isn't acceptable.
4. **Training.** The policy says Anthropic does not train on this data,
   which is the default under its commercial terms. Confirm nothing on the
   account has opted in to sharing.
5. **Lawful basis.** Legitimate interests is stated. A short legitimate
   interests assessment should back it, given that children's names and
   lesson details are involved.
6. **DPIA.** Children's data plus a new technology is the combination the
   ICO expects a data protection impact assessment for. Worth doing, and
   short: the assistant only reads what the person could already see.
7. **Automated decisions.** The assistant makes none: it answers questions,
   and a person confirms any booking it drafts. Confirm that keeps it
   outside UK GDPR Article 22.
8. **Tutors.** Tutors use the assistant, so their contractor agreement (not
   the public Terms) should say their questions and their lesson and earnings
   data are processed this way.
9. **ICO registration.** Still outstanding from the original draft banner.

## Switching it off

If the review isn't done by launch, turn the assistant off: remove
`ANTHROPIC_API_KEY` from the backend's Vercel environment and redeploy the
backend. Ask Seeds then answers that it isn't switched on, and nothing is
sent to Anthropic. No code change is needed, and adding the key back turns
it on again.
