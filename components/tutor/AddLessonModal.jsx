'use client';

import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { currentSession, currentProfile } from '@/lib/supabase';

// The tutor-side lesson types and their prices — the platform's pricing
// constants (rebuild spec §5), shown in the label as legacy did.
//
// No group session here, for the same reason as the student modal
// (SCRUM-XX42a): the tutor overlap exclusion constraint makes a second
// attendee impossible, so what this created was a 1:1 lesson at £20. A tutor
// hit it sooner than a family would — their own next attendee booking came
// back as "you already have a lesson at that time".
// The paid lesson's type and price come from the enrolment (its level and
// agreed rate) on the server; the tutor only chooses between a normal
// lesson and the family's free trial.
const FREE_TYPES = new Set(['trial']);

function pounds(pence) {
  if (pence == null) return '';
  return `£${(pence / 100).toFixed(pence % 100 ? 2 : 0)}`;
}

function enrolmentLabel(e) {
  const who = e.students?.student_name || 'Student';
  return `${who} — ${e.subject} (${e.level})`;
}

// Cal.com's embedded booking page posts a window message once a visitor
// finishes scheduling. Same best-effort parser the student booking modal
// uses — if the payload shape ever changes this returns null and the tutor
// picks the time and confirms manually instead of the modal hanging on a
// booking that went through on Cal.com's own calendar.
function calParseBookingSuccess(eventData) {
  if (!eventData || typeof eventData !== 'object') return null;
  const type = eventData.type || (eventData.data && eventData.data.type);
  if (typeof type !== 'string' || !/bookingSuccessful/i.test(type)) return null;
  const data = eventData.data || eventData;
  const booking = data.booking || data;
  const startTime = booking.startTime || booking.start_time;
  if (!startTime) return null;
  return { startTime };
}

/**
 * The tutor portal's "+ Add lesson" modal: pick one of your enrolments, then
 * a time from your own Cal.com availability in a sandboxed iframe, then
 * confirm → POST /api/lifecycle?resource=lessons.
 *
 * A lesson belongs to an enrolment — a family, a subject and level, a tutor
 * and an agreed rate that admin set up. The backend has required an
 * enrolmentId since enrolments were introduced, and this modal used to send
 * a student and a free-text subject instead, so every lesson added here
 * failed. Choosing the enrolment also settles the subject and the price:
 * there is nothing left for the tutor to type or get wrong.
 *
 * Only active enrolments are bookable. A family assigned to this tutor whose
 * enrolment admin hasn't activated yet is listed as such, so the tutor
 * knows why they can't book rather than seeing an empty list.
 */
export default function AddLessonModal({ open, onClose, onAdded }) {
  const [enrolments, setEnrolments] = useState({ status: 'loading', list: [], message: '' });
  const [enrolmentId, setEnrolmentId] = useState('');
  const [type, setType] = useState('lesson');
  const [weeks, setWeeks] = useState(1);
  const [tutorName, setTutorName] = useState('');
  const [embed, setEmbed] = useState({ status: 'loading', url: '', message: '' });
  const [startTime, setStartTime] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState('');

  const isFree = FREE_TYPES.has(type);
  const active = enrolments.list.filter((e) => e.status === 'active');
  const waiting = enrolments.list.filter((e) => e.status !== 'active');
  const enrolment = active.find((e) => e.id === enrolmentId) || null;
  // Cal.com has separate event types for a trial and a paid lesson.
  const calType = isFree ? 'trial' : (enrolment?.level === 'A-Level' ? 'alevel' : 'gcse');

  // Reset for each opening, load this tutor's enrolments, and resolve the
  // tutor's own name — profiles.tutor_name is
  // the display name Cal.com knows them by, full_name the fallback. Body
  // scroll is locked while the modal is up.
  useEffect(() => {
    if (!open) return;
    let alive = true;
    setError('');
    setDone('');
    setBusy(false);
    setStartTime(null);
    setWeeks(1);
    setType('lesson');
    setEnrolments({ status: 'loading', list: [], message: '' });
    setTutorName('');
    currentSession()
      .then((session) => currentProfile(session))
      .then((profile) => {
        if (alive) setTutorName(profile?.tutor_name || profile?.full_name || '');
      })
      .catch(() => {});
    api('/api/enrolments')
      .then((rows) => {
        if (!alive) return;
        const list = (Array.isArray(rows) ? rows : []).filter((e) => e.status !== 'ended');
        setEnrolments({ status: 'ready', list, message: '' });
        const firstActive = list.find((e) => e.status === 'active');
        setEnrolmentId((id) => (list.some((e) => e.id === id && e.status === 'active') ? id : firstActive?.id || ''));
      })
      .catch((e) => {
        if (!alive) return;
        setEnrolments({ status: 'error', list: [], message: e.message || "We couldn't load your students." });
      });
    document.body.style.overflow = 'hidden';
    return () => { alive = false; document.body.style.overflow = ''; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // Load the tutor's real availability whenever type changes or the name
  // resolves. A trial and a paid lesson are different Cal.com event types,
  // so type is part of what must trigger a reload (the legacy cache key was
  // tutor|type too).
  useEffect(() => {
    if (!open || done || !tutorName) return;
    let alive = true;
    setStartTime(null);
    setEmbed({ status: 'loading', url: '', message: 'Loading your availability…' });
    api(`/api/bookings?action=scheduling-link&tutorName=${encodeURIComponent(tutorName)}&lessonType=${encodeURIComponent(calType)}`)
      .then((data) => {
        if (!alive) return;
        // ?embed=true renders Cal.com's iframe-friendly layout (no site
        // chrome around the booking calendar).
        const url = data.url + (data.url.includes('?') ? '&' : '?') + 'embed=true';
        setEmbed({ status: 'ready', url, message: '' });
      })
      .catch((e) => {
        if (!alive) return;
        setEmbed({
          status: 'error', url: '',
          message: e.message || "We couldn't load your real-time availability. Please email hello@seedsinstitute.co.uk to arrange this instead.",
        });
      });
    return () => { alive = false; };
  }, [open, done, calType, tutorName]);

  // Listen for Cal.com's bookingSuccessful postMessage while open — this is
  // how the chosen slot gets back out of the sandboxed iframe.
  useEffect(() => {
    if (!open) return;
    const onMessage = (e) => {
      const booking = calParseBookingSuccess(e.data);
      if (booking) setStartTime(booking.startTime);
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [open]);

  if (!open) return null;

  async function submit() {
    setError('');
    if (!enrolment) { setError('Please choose a student'); return; }
    if (!startTime) { setError('Please pick a time in the calendar above'); return; }
    setBusy(true);
    try {
      // No per-lesson charge here — the lesson is billed automatically on
      // the family's next billing date, as in legacy tpCreateLesson.
      const data = await api('/api/lifecycle?resource=lessons', {
        method: 'POST',
        body: {
          enrolmentId: enrolment.id,
          ...(isFree ? { lessonType: 'trial' } : {}),
          startTime: new Date(startTime).toISOString(),
          recurringWeeks: isFree ? 1 : weeks,
        },
      });
      const payMsg = isFree ? ' Free lesson.' : " It'll be included in the family's next billing cycle.";
      const skipped = data?.skipped ? ` ${data.skipped} clashed with another lesson and ${data.skipped === 1 ? 'was' : 'were'} skipped.` : '';
      setDone(`✓ ${data?.created ?? (isFree ? 1 : weeks)} lesson(s) added.${skipped}${payMsg}`);
      onAdded?.();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  const chosenLabel = startTime
    ? `✓ ${new Date(startTime).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })} · ${new Date(startTime).toLocaleTimeString('en-GB', { hour: 'numeric', minute: '2-digit' })}`
    : '';

  return (
    <div className="tx-overlay" onClick={onClose}>
      <div
        className="tx-modal" role="dialog" aria-modal="true" aria-label="Add lesson"
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 4 }}>
          <h3>{done ? 'Added' : 'Add lesson'}</h3>
          <button type="button" className="tx-close" onClick={onClose} aria-label="Close">✕</button>
        </div>

        {done ? (
          <>
            <div className="tx-success" style={{ marginTop: 12 }}>{done}</div>
            <button type="button" className="tx-enter" style={{ marginTop: 14 }} onClick={onClose}>
              Done
            </button>
          </>
        ) : (
          <>
            <p className="tx-sub">
              Schedule a lesson against your real availability — the family is billed
              automatically on their next billing date, not right now.
            </p>

            {error ? <div className="tx-error">{error}</div> : null}

            <span className="tx-label">Student</span>
            {enrolments.status === 'loading' ? (
              <div className="tx-note" style={{ margin: '0 0 4px' }}>Loading your students…</div>
            ) : enrolments.status === 'error' ? (
              <div className="tx-error">{enrolments.message}</div>
            ) : active.length === 0 ? (
              <div className="tx-note" style={{ margin: '0 0 4px' }}>
                {waiting.length
                  ? `${waiting.map(enrolmentLabel).join(', ')} — waiting for admin to confirm the arrangement. You can add lessons once it's active.`
                  : 'No students yet — they appear here as soon as admin places a family with you.'}
              </div>
            ) : (
              <select
                className="tx-input" aria-label="Student"
                value={enrolmentId} onChange={(e) => setEnrolmentId(e.target.value)}
              >
                {active.map((e) => <option key={e.id} value={e.id}>{enrolmentLabel(e)}</option>)}
              </select>
            )}

            <span className="tx-label">Lesson type</span>
            <select className="tx-input" aria-label="Lesson type" value={type} onChange={(e) => setType(e.target.value)}>
              <option value="lesson">
                {enrolment ? `${enrolment.level} lesson — ${pounds(enrolment.rate_pence)}` : 'Lesson'}
              </option>
              <option value="trial">Free trial — £0</option>
            </select>

            {/* Paid lessons only — repeating a free trial weekly makes no
                sense. First-class control here; the equivalent in the
                student flow was a DOM-injected monkey-patch in legacy. */}
            {!isFree && (
              <>
                <span className="tx-label">Repeat weekly for</span>
                <select className="tx-input" aria-label="Repeat weekly for" value={weeks} onChange={(e) => setWeeks(Number(e.target.value))}>
                  {[1, 4, 8, 12].map((w) => (
                    <option key={w} value={w}>{w === 1 ? 'Just this once' : `${w} weeks`}</option>
                  ))}
                </select>
              </>
            )}

            <span className="tx-label">Pick a real available time</span>
            {startTime ? (
              <div className="tx-chosen">
                {chosenLabel}{' '}
                <button
                  type="button" className="card-link" style={{ marginLeft: 6 }}
                  onClick={() => setStartTime(null)}
                >
                  pick a different time
                </button>
              </div>
            ) : embed.status === 'ready' ? (
              <iframe
                title="Your availability"
                src={embed.url}
                // Deliberately no allow-top-navigation (SCRUM-79): Cal.com's
                // post-booking redirect must not be able to navigate the
                // portal itself out from under the tutor. 480px as the
                // legacy tutor modal had it — narrower than the student's
                // 630px because this modal is slimmer.
                sandbox="allow-scripts allow-forms allow-same-origin allow-popups allow-popups-to-escape-sandbox"
                style={{ width: '100%', minWidth: 280, height: 480, border: 'none' }}
              />
            ) : (
              <div className="tx-cal-status">{embed.message}</div>
            )}

            <div className="tx-note">
              {isFree
                ? '🌱 Completely free — the family is never charged for a trial.'
                : '💳 No payment is taken now — this lesson is included in the family\'s next billing cycle.'}
            </div>

            <button type="button" className="tx-enter" disabled={busy || !enrolment} onClick={submit}>
              {busy ? 'Adding…' : 'Add to calendar'}
            </button>
          </>
        )}
      </div>
    </div>
  );
}
