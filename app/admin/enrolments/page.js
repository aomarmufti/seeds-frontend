'use client';

import { useState, useCallback } from 'react';
import { api, money, longDate } from '@/lib/api';
import {
  PageHead, Card, Table, Avatar, Badge, Empty, Loading, ErrorNote, useAsync,
} from '@/components/ui';
import { Lessons } from '@/components/icons';

/**
 * Enrolments: who studies what, with whom, at what rate.
 *
 * An enrolment is the arrangement every lesson is booked into: a family, a
 * subject and level, a tutor and an agreed hourly rate. Tutors and families
 * can only book lessons inside an active one, so until admin creates and
 * activates it, nobody can book anything. This is where that happens.
 *
 * Requests come first. A family asking for a subject lands as 'pending' with
 * no tutor, and "Needs a tutor" is the queue of those: pick a tutor, check
 * the rate, activate. Everything else is below, editable in place.
 */

const LEVELS = ['KS3', 'GCSE', 'A-Level'];
const DEFAULT_RATE = { KS3: 4000, GCSE: 4000, 'A-Level': 4500 };

const STATUS = {
  active: { label: 'Active', tone: 'good' },
  pending: { label: 'Pending', tone: 'warn' },
  paused: { label: 'Paused', tone: '' },
  ended: { label: 'Ended', tone: '' },
};

const inline = {
  padding: '4px 6px', border: '1.5px solid var(--line)', borderRadius: 7,
  fontSize: '.74rem', fontFamily: 'inherit', background: 'var(--surface)',
};

function toPence(pounds) {
  const n = Number(String(pounds).replace(/[£,\s]/g, ''));
  if (!Number.isFinite(n) || n < 0) return null;
  return Math.round(n * 100);
}

export default function AdminEnrolmentsPage() {
  const [refreshKey, setRefreshKey] = useState(0);
  const [notice, setNotice] = useState(null); // { tone: 'good' | 'bad', text }
  const [busyId, setBusyId] = useState(null);
  const [showEnded, setShowEnded] = useState(false);

  const load = useCallback(async () => {
    const [enrolments, accounts] = await Promise.all([
      api('/api/enrolments'),
      api('/api/analytics?resource=accounts'),
    ]);
    const all = Array.isArray(accounts) ? accounts : [];
    return {
      enrolments: Array.isArray(enrolments) ? enrolments : [],
      families: all
        .filter((a) => a.role === 'student')
        .map((a) => ({ id: a.id, studentId: a.studentId, label: a.studentName || a.fullName || a.email, email: a.email }))
        .sort((a, b) => (a.label || '').localeCompare(b.label || '')),
      tutors: all
        .filter((a) => a.role === 'tutor' && a.tutorId)
        .map((a) => ({ id: a.tutorId, name: a.tutorName || a.fullName, subjects: a.subjects }))
        .sort((a, b) => (a.name || '').localeCompare(b.name || '')),
    };
  }, [refreshKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const { loading, error, data } = useAsync(load, [refreshKey]);
  const enrolments = data?.enrolments ?? [];
  const families = data?.families ?? [];
  const tutors = data?.tutors ?? [];

  const queue = enrolments.filter((e) => e.status === 'pending' || (e.status !== 'ended' && !e.tutor_id));
  const queued = new Set(queue.map((e) => e.id));
  const rest = enrolments.filter((e) => !queued.has(e.id) && (showEnded || e.status !== 'ended'));
  const endedCount = enrolments.filter((e) => e.status === 'ended').length;

  async function save(e, body, successText) {
    setBusyId(e.id);
    setNotice(null);
    try {
      await api('/api/enrolments', { method: 'PATCH', body: { id: e.id, ...body } });
      setNotice({ tone: 'good', text: successText });
      setRefreshKey((k) => k + 1);
    } catch (err) {
      setNotice({ tone: 'bad', text: err.message });
    } finally {
      setBusyId(null);
    }
  }

  const who = (e) => e.students?.student_name || e.students?.parent_name || 'this student';

  function editRate(e) {
    const entered = window.prompt(
      `Hourly rate for ${who(e)} — ${e.subject} (${e.level}), in pounds:`,
      ((e.rate_pence ?? DEFAULT_RATE[e.level] ?? 4000) / 100).toFixed(2),
    );
    if (entered == null) return;
    const pence = toPence(entered);
    if (pence == null) { setNotice({ tone: 'bad', text: 'Enter the rate in pounds, e.g. 40 or 42.50.' }); return; }
    save(e, { rate_pence: pence }, `Rate for ${who(e)} set to ${money(pence)}.`);
  }

  function setStatus(e, status) {
    if (status === 'ended' && !window.confirm(`End ${who(e)}'s ${e.subject} enrolment?\n\nNo more lessons can be booked into it. Past lessons and billing are kept.`)) return;
    save(e, { status }, `${who(e)} — ${e.subject} is now ${STATUS[status].label.toLowerCase()}.`);
  }

  const row = (e, { inQueue }) => {
    const st = STATUS[e.status] || { label: e.status, tone: '' };
    const busy = busyId === e.id;
    return (
      <tr key={e.id}>
        <td>
          <span style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
            <Avatar name={who(e)} />
            <span>
              {who(e)}
              <span style={{ display: 'block', color: 'var(--ink-3)', fontSize: '.74rem' }}>
                {e.students?.parent_email || ''}
              </span>
            </span>
          </span>
        </td>
        <td>
          {e.subject}
          <select
            aria-label={`Level for ${who(e)} ${e.subject}`}
            value={e.level} disabled={busy}
            onChange={(ev) => save(e, { level: ev.target.value }, `Level changed to ${ev.target.value}.`)}
            style={{ ...inline, marginLeft: 6 }}
          >
            {LEVELS.map((l) => <option key={l} value={l}>{l}</option>)}
          </select>
        </td>
        <td>
          <select
            aria-label={`Tutor for ${who(e)} ${e.subject}`}
            value={e.tutor_id || ''} disabled={busy}
            onChange={(ev) => {
              const t = tutors.find((x) => x.id === ev.target.value);
              save(e, { tutor_id: ev.target.value || '' }, t ? `${t.name} now teaches ${who(e)} ${e.subject}.` : 'Tutor removed.');
            }}
            style={{ ...inline, maxWidth: 170 }}
          >
            <option value="">No tutor</option>
            {tutors.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>
        </td>
        <td className="num">
          <button type="button" className="card-link" disabled={busy} onClick={() => editRate(e)} title="Change rate">
            {money(e.rate_pence ?? 0)}
          </button>
        </td>
        <td><Badge tone={st.tone || 'mute'}>{st.label}</Badge></td>
        <td style={{ color: 'var(--ink-3)' }}>{longDate(e.created_at)}</td>
        <td>
          <span style={{ display: 'inline-flex', gap: 6, flexWrap: 'wrap' }}>
            {e.status !== 'active' ? (
              <button
                type="button" className="btn-xs" disabled={busy || !e.tutor_id}
                title={e.tutor_id ? '' : 'Choose a tutor first'}
                onClick={() => setStatus(e, 'active')}
              >
                {inQueue ? 'Activate' : e.status === 'ended' ? 'Restart' : 'Resume'}
              </button>
            ) : (
              <button type="button" className="btn-xs ghost" disabled={busy} onClick={() => setStatus(e, 'paused')}>
                Pause
              </button>
            )}
            {e.status !== 'ended' ? (
              <button type="button" className="btn-xs danger" disabled={busy} onClick={() => setStatus(e, 'ended')}>
                End
              </button>
            ) : null}
          </span>
        </td>
      </tr>
    );
  };

  const head = ['Student', 'Subject & level', 'Tutor', 'Rate / hr', 'Status', 'Since', ''];

  return (
    <>
      <PageHead title="Enrolments">
        Who studies what, with whom, at what rate. Lessons can only be booked into an active enrolment.
      </PageHead>

      {error ? <ErrorNote>{error}</ErrorNote> : null}

      {notice ? (
        <div
          className="error-note" role="status"
          style={{
            marginBottom: 14,
            ...(notice.tone === 'good' ? { background: 'var(--good-bg)', color: 'var(--good)' } : {}),
          }}
        >
          {notice.text}
        </div>
      ) : null}

      <NewEnrolment
        families={families} tutors={tutors} disabled={loading}
        onCreated={(text) => { setNotice({ tone: 'good', text }); setRefreshKey((k) => k + 1); }}
        onError={(text) => setNotice({ tone: 'bad', text })}
      />

      <Card title={loading ? 'Needs a tutor' : `Needs a tutor (${queue.length})`}>
        {loading ? (
          <Loading rows={2} />
        ) : queue.length === 0 ? (
          <Empty icon={Lessons}>Nothing waiting. New subject requests from families appear here.</Empty>
        ) : (
          <Table head={head}>{queue.map((e) => row(e, { inQueue: true }))}</Table>
        )}
      </Card>

      <Card
        title={loading ? 'All enrolments' : `All enrolments (${rest.length})`}
        action={endedCount ? (
          <button type="button" className="card-link" onClick={() => setShowEnded((v) => !v)}>
            {showEnded ? 'Hide ended' : `Show ended (${endedCount})`}
          </button>
        ) : null}
      >
        {loading ? (
          <Loading rows={4} />
        ) : rest.length === 0 ? (
          <Empty icon={Lessons}>No enrolments yet. Create one above to let a family book lessons.</Empty>
        ) : (
          <Table head={head}>{rest.map((e) => row(e, { inQueue: false }))}</Table>
        )}
      </Card>
    </>
  );
}

function NewEnrolment({ families, tutors, disabled, onCreated, onError }) {
  const [open, setOpen] = useState(false);
  const [accountId, setAccountId] = useState('');
  const [subject, setSubject] = useState('');
  const [level, setLevel] = useState('GCSE');
  const [tutorId, setTutorId] = useState('');
  const [rate, setRate] = useState('');
  const [activate, setActivate] = useState(true);
  const [busy, setBusy] = useState(false);

  const ratePlaceholder = (DEFAULT_RATE[level] / 100).toFixed(2);

  function reset() {
    setAccountId(''); setSubject(''); setLevel('GCSE'); setTutorId(''); setRate(''); setActivate(true);
  }

  async function submit(ev) {
    ev.preventDefault();
    const family = families.find((f) => f.id === accountId);
    if (!family) { onError('Choose a family.'); return; }
    if (!subject.trim()) { onError('Enter a subject.'); return; }
    const pence = rate.trim() ? toPence(rate) : DEFAULT_RATE[level];
    if (pence == null) { onError('Enter the rate in pounds, e.g. 40 or 42.50.'); return; }
    const status = activate && tutorId ? 'active' : 'pending';
    setBusy(true);
    try {
      await api('/api/enrolments', {
        method: 'POST',
        body: {
          ...(family.studentId ? { student_id: family.studentId } : { account_id: family.id }),
          subject: subject.trim(),
          level,
          ...(tutorId ? { tutor_id: tutorId } : {}),
          rate_pence: pence,
          status,
        },
      });
      onCreated(`${family.label} enrolled for ${subject.trim()} (${level})${status === 'active' ? ' — they can book lessons now.' : ' — waiting for a tutor.'}`);
      reset();
      setOpen(false);
    } catch (err) {
      onError(err.message);
    } finally {
      setBusy(false);
    }
  }

  if (!open) {
    return (
      <div style={{ marginBottom: 14 }}>
        <button type="button" className="btn-xs" disabled={disabled} onClick={() => setOpen(true)}>
          + New enrolment
        </button>
      </div>
    );
  }

  return (
    <Card title="New enrolment">
      <form onSubmit={submit} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: '0 14px' }}>
        <label className="field">
          <span>Family</span>
          <select aria-label="Family" value={accountId} onChange={(e) => setAccountId(e.target.value)} required>
            <option value="">Choose…</option>
            {families.map((f) => <option key={f.id} value={f.id}>{f.label}{f.email && f.email !== f.label ? ` (${f.email})` : ''}</option>)}
          </select>
        </label>
        <label className="field">
          <span>Subject</span>
          <input aria-label="Subject" value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="e.g. Mathematics" required />
        </label>
        <label className="field">
          <span>Level</span>
          <select aria-label="Level" value={level} onChange={(e) => setLevel(e.target.value)}>
            {LEVELS.map((l) => <option key={l} value={l}>{l}</option>)}
          </select>
        </label>
        <label className="field">
          <span>Tutor</span>
          <select aria-label="Tutor" value={tutorId} onChange={(e) => setTutorId(e.target.value)}>
            <option value="">Decide later</option>
            {tutors.map((t) => (
              <option key={t.id} value={t.id}>{t.name}{t.subjects ? ` — ${t.subjects}` : ''}</option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Rate per hour (£)</span>
          <input aria-label="Rate per hour in pounds" value={rate} onChange={(e) => setRate(e.target.value)} inputMode="decimal" placeholder={ratePlaceholder} />
        </label>
        <label className="field" style={{ display: 'flex', alignItems: 'center', gap: 8, alignSelf: 'end' }}>
          <input
            type="checkbox" checked={activate && !!tutorId} disabled={!tutorId}
            onChange={(e) => setActivate(e.target.checked)} style={{ width: 'auto' }}
          />
          <span style={{ margin: 0, textTransform: 'none', letterSpacing: 0, fontSize: '.84rem' }}>
            {tutorId ? 'Active now (bookable straight away)' : 'Pending until a tutor is chosen'}
          </span>
        </label>
        <div style={{ gridColumn: '1 / -1', display: 'flex', gap: 8 }}>
          <button type="submit" className="btn-xs" disabled={busy}>{busy ? 'Saving…' : 'Create enrolment'}</button>
          <button type="button" className="btn-xs ghost" disabled={busy} onClick={() => { reset(); setOpen(false); }}>Cancel</button>
        </div>
      </form>
    </Card>
  );
}
