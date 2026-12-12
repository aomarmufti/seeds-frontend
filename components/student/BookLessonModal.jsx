'use client';

import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { hasUsedFreeLesson } from '@/lib/lessons';

// What a family can book is what admin has arranged for them: their active
// enrolments, each one a subject and level with a tutor and an agreed rate.
// This used to offer a hardcoded list of three tutors and a free-text
// subject, and posted neither an enrolment nor a student id, so the backend
// (which books into enrolments) refused every lesson booked here.
//
// Group sessions are deliberately absent (SCRUM-XX42a): a booking holds one
// student, and the tutor-overlap constraint refuses a second attendee, so
// offering one sold a group session and created a 1:1 at the group price.
function pounds(pence) {
  if (pence == null) return '';
  return `£${(pence / 100).toFixed(pence % 100 ? 2 : 0)}`;
}

function enrolmentLabel(e) {
  const tutor = e.tutors?.name;
  return `${e.subject} (${e.level})${tutor ? ` with ${tutor}` : ''}`;
}

const FREE_TYPES = new Set(['trial', 'consultation']);

// Cal.com's embedded booking page posts a window message once a visitor
// finishes scheduling. Payload shape is best-effort (never verified against
// a live embed in the legacy environment either — see legacy
// src/modules/06-config.js); if it ever changes this returns null and the
// student simply picks the time and confirms manually instead of the modal
// hanging on a booking that went through on Cal.com's own calendar.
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
 * The student portal's "Book a lesson" modal: choose one of your subjects,
 * then a time from that tutor's real Cal.com availability in a sandboxed
 * iframe, then confirm → POST /api/lifecycle?resource=lessons with the
 * enrolment's id.
 *
 * Eligibility rules are the legacy ones (SCRUM-69 / SCRUM-87), computed
 * from the student's own bookings: a free consultation is offered only
 * before they've had one, and a free trial only after the consultation and
 * before any trial. "Had one" excludes cancelled bookings (SCRUM-XX41) — a
 * lesson that never happened cannot have been used up.
 */
export default function BookLessonModal({ open, onClose, bookings = [], onBooked }) {
  const [enrolments, setEnrolments] = useState({ status: 'loading', list: [], message: '' });
  const [enrolmentId, setEnrolmentId] = useState('');
  const [type, setType] = useState('');
  const [weeks, setWeeks] = useState(1);
  const [embed, setEmbed] = useState({ status: 'loading', url: '', message: '' });
  const [startTime, setStartTime] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);

  const active = enrolments.list.filter((e) => e.status === 'active' && e.tutors?.name);
  const waiting = enrolments.list.filter((e) => e.status === 'pending' || (e.status === 'active' && !e.tutors?.name));
  const enrolment = active.find((e) => e.id === enrolmentId) || null;
  const tutor = enrolment?.tutors?.name || '';

  // A cancelled free lesson was never had, so it must not count against the
  // family's one consultation and one trial.
  const hadConsultation = hasUsedFreeLesson(bookings, 'consultation');
  const hadTrial = hasUsedFreeLesson(bookings, 'trial');
  const paidType = enrolment?.level === 'A-Level' ? 'alevel' : 'gcse';
  const types = [
    ...(!hadConsultation
      ? [{ value: 'consultation', label: 'Free initial consultation (15 min)' }] : []),
    ...(hadConsultation && !hadTrial
      ? [{ value: 'trial', label: 'Free trial lesson — £0' }] : []),
    { value: paidType, label: enrolment ? `${enrolment.level} lesson — ${pounds(enrolment.rate_pence)}` : 'Lesson' },
  ];
  // Whatever is selected must always be a currently-offered type — e.g. the
  // consultation option disappears once one exists on the calendar.
  const effectiveType = types.some((t) => t.value === type) ? type : types[0].value;
  const isFree = FREE_TYPES.has(effectiveType);

  // Reset for each opening and load this family's enrolments. Body scroll is
  // locked while the modal is up.
  useEffect(() => {
    if (!open) return;
    setError('');
    setDone(false);
    setBusy(false);
    setStartTime(null);
    setWeeks(1);
    setEnrolments({ status: 'loading', list: [], message: '' });

    let alive = true;
    api('/api/enrolments')
      .then((rows) => {
        if (!alive) return;
        const list = Array.isArray(rows) ? rows : [];
        setEnrolments({ status: 'ready', list, message: '' });
        const first = list.find((e) => e.status === 'active' && e.tutors?.name);
        setEnrolmentId((id) => (list.some((e) => e.id === id && e.status === 'active') ? id : first?.id || ''));
      })
      .catch((e) => {
        if (alive) setEnrolments({ status: 'error', list: [], message: e.message || "We couldn't load your subjects." });
      });

    document.body.style.overflow = 'hidden';
    return () => { alive = false; document.body.style.overflow = ''; };
  }, [open]);

  // Load the tutor's real availability whenever tutor/type changes. A trial
  // and a paid lesson are different Cal.com event types, so type is part of
  // what must trigger a reload (the legacy cache key was tutor|type too).
  useEffect(() => {
    if (!open || done || !tutor) return;
    let alive = true;
    setStartTime(null);
    setEmbed({ status: 'loading', url: '', message: `Loading ${tutor}'s availability…` });
    api(`/api/bookings?action=scheduling-link&tutorName=${encodeURIComponent(tutor)}&lessonType=${encodeURIComponent(effectiveType)}`)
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
          message: e.message || "We couldn't load real-time availability for this tutor. Please email hello@seedsinstitute.co.uk to arrange a time.",
        });
      });
    return () => { alive = false; };
  }, [open, done, tutor, effectiveType]);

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
    if (!enrolment) { setError('Please choose a subject'); return; }
    if (!startTime) { setError('Please pick a time in the calendar above'); return; }
    setBusy(true);
    try {
      // The backend checks the enrolment is this family's own and prices
      // the lesson from it; only the free types are ours to name.
      await api('/api/lifecycle?resource=lessons', {
        method: 'POST',
        body: {
          enrolmentId: enrolment.id,
          ...(isFree ? { lessonType: effectiveType } : {}),
          startTime: new Date(startTime).toISOString(),
          recurringWeeks: isFree ? 1 : weeks,
        },
      });
      setDone(true);
      onBooked?.();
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
    <div className="sx-overlay" onClick={onClose}>
      <div
        className="sx-modal" role="dialog" aria-modal="true" aria-label="Book a lesson"
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 4 }}>
          <h3>{done ? 'Requested' : 'Book a lesson'}</h3>
          <button type="button" className="sx-close" onClick={onClose} aria-label="Close">✕</button>
        </div>

        {done ? (
          <>
            <div className="sx-success" style={{ marginTop: 12 }}>
              {isFree
                ? "✓ Requested! It's in your calendar now — your tutor will confirm shortly."
                : "✓ Lesson booked! It'll be included in your next billing cycle."}
            </div>
            <button type="button" className="sx-enter" style={{ marginTop: 14 }} onClick={onClose}>
              Done
            </button>
          </>
        ) : (
          <>
            <p className="sx-sub">
              Book a lesson with one of your tutors — it&rsquo;s billed automatically on your
              next billing date, not right now.
            </p>

            {error ? <div className="sx-error">{error}</div> : null}

            <span className="sx-label">Subject</span>
            {enrolments.status === 'loading' ? (
              <div className="sx-cal-status">Loading your subjects…</div>
            ) : enrolments.status === 'error' ? (
              <div className="sx-error">{enrolments.message}</div>
            ) : active.length === 0 ? (
              <div className="sx-note" style={{ marginTop: 0 }}>
                {waiting.length
                  ? `We're arranging ${waiting.map((e) => `${e.subject} (${e.level})`).join(' and ')} and will confirm your tutor shortly. You can book as soon as it's ready.`
                  : 'Your lessons open once we’ve confirmed your subject and tutor. You can ask for a subject on your Profile page, or email hello@seedsinstitute.co.uk.'}
              </div>
            ) : (
              <select
                className="sx-input" aria-label="Subject"
                value={enrolmentId} onChange={(e) => setEnrolmentId(e.target.value)}
              >
                {active.map((e) => <option key={e.id} value={e.id}>{enrolmentLabel(e)}</option>)}
              </select>
            )}

            {/* Nothing to choose until there is something to book into. */}
            {enrolment ? (
              <>
                <span className="sx-label">Lesson type</span>
                <select className="sx-input" aria-label="Lesson type" value={effectiveType} onChange={(e) => setType(e.target.value)}>
                  {types.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
                </select>

                {/* Recurring was a DOM-injected monkey-patch in legacy (module
                    19); here it's a first-class control. Paid lessons only —
                    repeating a free consultation weekly makes no sense. */}
                {!isFree && (
                  <>
                    <span className="sx-label">Repeat weekly for</span>
                    <select className="sx-input" value={weeks} onChange={(e) => setWeeks(Number(e.target.value))}>
                      {[1, 4, 8, 12].map((w) => (
                        <option key={w} value={w}>{w === 1 ? 'Just this once' : `${w} weeks`}</option>
                      ))}
                    </select>
                  </>
                )}

                <span className="sx-label">Pick a real available time</span>
                {startTime ? (
                  <div className="sx-chosen">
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
                    title={`${tutor} availability`}
                    src={embed.url}
                    // Deliberately no allow-top-navigation (SCRUM-79): Cal.com's
                    // post-booking redirect must not be able to navigate the
                    // portal itself out from under the student.
                    sandbox="allow-scripts allow-forms allow-same-origin allow-popups allow-popups-to-escape-sandbox"
                    style={{ width: '100%', minWidth: 280, height: 630, border: 'none' }}
                  />
                ) : (
                  <div className="sx-cal-status">{embed.message}</div>
                )}

                <div className="sx-note">
                  {isFree
                    ? '🌱 Completely free — no payment now or later. Your tutor confirms the time, and you\'ll see it in your calendar straight away as pending.'
                    : '💳 No payment needed now — this lesson will be included in your next billing cycle (see Payments in your portal).'}
                </div>

                <button type="button" className="sx-enter" disabled={busy || !enrolment} onClick={submit}>
                  {busy ? 'Requesting…' : isFree ? 'Request this time →' : 'Book lesson →'}
                </button>
              </>
            ) : null}
          </>
        )}
      </div>
    </div>
  );
}
