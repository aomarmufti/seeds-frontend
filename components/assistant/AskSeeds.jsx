'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { api, money } from '@/lib/api';
import './ask-seeds.css';

/**
 * "Ask Seeds" — the assistant drawer for tutors and admins.
 *
 * Questions go to POST /api/assistant, which answers from the caller's own
 * data. When the assistant proposes a lesson, it comes back as a card here;
 * nothing is booked until the person presses Confirm, which calls the
 * confirm route directly (no model involved) — the same checks as the
 * Add-lesson modal.
 *
 * The conversation lives in sessionStorage: it survives moving between portal
 * pages, and is gone when the tab closes.
 */

const SUGGESTIONS = {
  tutor: [
    'How many lessons have I got this week, and with whom?',
    'How much am I projected to earn this month?',
    'Which of my lessons have been paid out, and which not yet?',
    'Which finished lessons still need an outcome?',
  ],
  admin: [
    'Are all family payments up to date? Who is behind and by how much?',
    'How did this month go — lessons, revenue collected and outstanding?',
    'Which tutors are owed a payout?',
    "What's on today?",
  ],
};

const storageKey = (portal) => `seeds-assistant:${portal}`;

export default function AskSeeds({ portal }) {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState([]); // { role, content, proposals? }
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const inputRef = useRef(null);
  const listRef = useRef(null);
  const buttonRef = useRef(null);

  useEffect(() => {
    try {
      const saved = JSON.parse(sessionStorage.getItem(storageKey(portal)) || '[]');
      if (Array.isArray(saved)) setItems(saved);
    } catch { /* a corrupt entry just means a fresh chat */ }
  }, [portal]);

  useEffect(() => {
    try { sessionStorage.setItem(storageKey(portal), JSON.stringify(items.slice(-40))); } catch { /* storage full or blocked */ }
    if (listRef.current) listRef.current.scrollTop = listRef.current.scrollHeight;
  }, [items, portal]);

  useEffect(() => {
    if (!open) return undefined;
    inputRef.current?.focus();
    const onKey = (e) => { if (e.key === 'Escape') close(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  function close() {
    setOpen(false);
    buttonRef.current?.focus();
  }

  async function send(text) {
    const question = (text ?? draft).trim();
    if (!question || busy) return;
    setDraft('');
    setError('');
    const next = [...items, { role: 'user', content: question }];
    setItems(next);
    setBusy(true);
    try {
      // Only the words go back: the server re-derives everything else.
      const messages = next.slice(-20).map(({ role, content }) => ({ role, content }));
      const data = await api('/api/assistant', { method: 'POST', body: { messages }, timeout: 60000 });
      setItems((cur) => [...cur, {
        role: 'assistant',
        content: data?.reply || 'No answer came back.',
        proposals: (data?.proposals || []).map((p) => ({ ...p, state: 'pending' })),
      }]);
    } catch (err) {
      setError(err.message);
      // Take the unanswered question back off, so a retry doesn't leave two
      // user turns in a row (the server refuses that shape).
      setItems((cur) => cur.slice(0, -1));
      setDraft(question);
    } finally {
      setBusy(false);
    }
  }

  function updateProposal(msgIndex, propIndex, patch) {
    setItems((cur) => cur.map((m, i) => (i !== msgIndex ? m : {
      ...m,
      proposals: m.proposals.map((p, j) => (j === propIndex ? { ...p, ...patch } : p)),
    })));
  }

  async function confirm(msgIndex, propIndex, p) {
    updateProposal(msgIndex, propIndex, { state: 'saving', error: '' });
    try {
      const res = await api('/api/assistant?action=confirm-lesson', {
        method: 'POST',
        body: {
          enrolmentId: p.enrolmentId, startTime: p.startTime, intervalWeeks: p.intervalWeeks,
          occurrences: p.occurrences, durationMins: p.durationMins, lessonType: p.lessonType,
        },
      });
      updateProposal(msgIndex, propIndex, { state: 'done', created: res.created, skipped: res.skipped || 0 });
    } catch (err) {
      updateProposal(msgIndex, propIndex, { state: 'pending', error: err.message });
    }
  }

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        className="ask-fab"
        aria-expanded={open}
        aria-controls="ask-seeds"
        onClick={() => (open ? close() : setOpen(true))}
      >
        <Sparkle /> Ask Seeds
      </button>

      {open ? (
        <aside id="ask-seeds" className="ask-panel" role="dialog" aria-label="Ask Seeds assistant">
          <header className="ask-hd">
            <div>
              <div className="ask-title"><Sparkle /> Ask Seeds</div>
              <div className="ask-sub">Answers from your {portal === 'admin' ? 'business' : 'lessons and earnings'} data</div>
            </div>
            <div className="ask-hd-actions">
              {items.length ? (
                <button type="button" className="ask-ghost" onClick={() => { setItems([]); setError(''); }}>Clear</button>
              ) : null}
              <button type="button" className="ask-ghost" aria-label="Close assistant" onClick={close}>✕</button>
            </div>
          </header>

          <div className="ask-list" ref={listRef} aria-live="polite">
            {!items.length ? (
              <div className="ask-empty">
                <p>Ask about your {portal === 'admin' ? 'families, payments, tutors and lessons' : 'lessons, students, earnings and payouts'}
                  {' '}— or ask me to book a lesson, e.g. <em>&ldquo;Book Ibrahim for maths every Tuesday at 4pm for 6 weeks&rdquo;</em>.</p>
                <div className="ask-chips">
                  {(SUGGESTIONS[portal] || []).map((s) => (
                    <button key={s} type="button" className="ask-chip" onClick={() => send(s)}>{s}</button>
                  ))}
                </div>
              </div>
            ) : null}

            {items.map((m, i) => (
              <div key={i} className={`ask-msg ${m.role}`}>
                {m.role === 'assistant' ? <Markdown text={m.content} /> : m.content}
                {(m.proposals || []).map((p, j) => (
                  <ProposalCard
                    key={j}
                    p={p}
                    portal={portal}
                    onConfirm={() => confirm(i, j, p)}
                    onDiscard={() => updateProposal(i, j, { state: 'discarded' })}
                  />
                ))}
              </div>
            ))}
            {busy ? <div className="ask-msg assistant ask-typing" aria-label="Thinking">Thinking…</div> : null}
          </div>

          {error ? <div className="ask-error" role="alert">{error}</div> : null}

          <form className="ask-form" onSubmit={(e) => { e.preventDefault(); send(); }}>
            <textarea
              ref={inputRef}
              rows={2}
              maxLength={2000}
              value={draft}
              placeholder="Ask a question…"
              aria-label="Your question"
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } }}
            />
            <button type="submit" className="btn" disabled={busy || !draft.trim()}>Send</button>
          </form>
          <div className="ask-foot">Answers can be wrong — check anything important against the page it came from.</div>
        </aside>
      ) : null}
    </>
  );
}

function ProposalCard({ p, portal, onConfirm, onDiscard }) {
  const bookable = p.dates.filter((d) => !d.clash).length;
  const pattern = p.repeat === 'none' ? 'One lesson' : `${p.occurrences} lessons, ${p.repeat}`;
  return (
    <div className="ask-card" data-state={p.state}>
      <div className="ask-card-title">Book {p.level} {p.subject} for {p.studentName}</div>
      <dl className="ask-card-meta">
        <dt>Tutor</dt><dd>{p.tutorName}</dd>
        <dt>Pattern</dt><dd>{pattern} · {p.durationMins} min</dd>
        <dt>Fee</dt><dd>{p.feePence ? `${money(p.feePence)} each · ${money(p.feePence * bookable)} total` : 'Free'}</dd>
      </dl>
      <ol className="ask-dates">
        {p.dates.map((d) => (
          <li key={d.start} className={d.clash ? 'clash' : ''}>
            {d.label}{d.clash ? ' — clashes, will be skipped' : ''}
          </li>
        ))}
      </ol>
      {p.error ? <div className="ask-error" role="alert">{p.error}</div> : null}
      {p.state === 'done' ? (
        <div className="ask-card-done">
          ✓ Booked {p.created} lesson{p.created === 1 ? '' : 's'}{p.skipped ? ` (${p.skipped} skipped — clash)` : ''}.{' '}
          <Link href={portal === 'admin' ? '/admin/bookings' : '/tutor/schedule'}>Open {portal === 'admin' ? 'Bookings' : 'Schedule'}</Link>
        </div>
      ) : p.state === 'discarded' ? (
        <div className="ask-card-done muted">Not booked.</div>
      ) : (
        <div className="ask-card-actions">
          <button type="button" className="btn-xs" disabled={p.state === 'saving' || !bookable} onClick={onConfirm}>
            {p.state === 'saving' ? 'Booking…' : `Confirm ${bookable} lesson${bookable === 1 ? '' : 's'}`}
          </button>
          <button type="button" className="btn-xs ghost" disabled={p.state === 'saving'} onClick={onDiscard}>Don&rsquo;t book</button>
        </div>
      )}
    </div>
  );
}

// ── A deliberately small markdown renderer ────────────────────────────────
// Paragraphs, bullet/numbered lists, simple tables, **bold** and *italic*.
// It builds React elements — never innerHTML — so nothing in a reply can
// inject markup into the portal.

function inline(text, keyBase) {
  const out = [];
  const re = /(\*\*[^*]+\*\*|\*[^*\s][^*]*\*|`[^`]+`)/g;
  let last = 0; let m; let k = 0;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index));
    const t = m[0];
    if (t.startsWith('**')) out.push(<strong key={`${keyBase}-${k++}`}>{t.slice(2, -2)}</strong>);
    else if (t.startsWith('`')) out.push(<code key={`${keyBase}-${k++}`}>{t.slice(1, -1)}</code>);
    else out.push(<em key={`${keyBase}-${k++}`}>{t.slice(1, -1)}</em>);
    last = m.index + t.length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

const cells = (row) => row.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim());

export function Markdown({ text }) {
  const lines = String(text || '').split('\n');
  const blocks = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) { i++; continue; }
    if (/^\s*\|.*\|\s*$/.test(line) && i + 1 < lines.length && /^\s*\|?[\s:-]+\|[\s|:-]*$/.test(lines[i + 1])) {
      const head = cells(line);
      const rows = [];
      i += 2;
      while (i < lines.length && /^\s*\|.*\|\s*$/.test(lines[i])) rows.push(cells(lines[i++]));
      blocks.push(
        <div className="ask-table-wrap" key={blocks.length}>
          <table className="ask-table">
            <thead><tr>{head.map((h, j) => <th key={j}>{inline(h, `h${j}`)}</th>)}</tr></thead>
            <tbody>{rows.map((r, ri) => <tr key={ri}>{r.map((c, j) => <td key={j}>{inline(c, `c${ri}${j}`)}</td>)}</tr>)}</tbody>
          </table>
        </div>,
      );
      continue;
    }
    if (/^\s*([-*•]|\d+[.)])\s+/.test(line)) {
      const ordered = /^\s*\d+[.)]/.test(line);
      const lis = [];
      while (i < lines.length && /^\s*([-*•]|\d+[.)])\s+/.test(lines[i])) {
        lis.push(lines[i].replace(/^\s*([-*•]|\d+[.)])\s+/, ''));
        i++;
      }
      const Tag = ordered ? 'ol' : 'ul';
      blocks.push(<Tag key={blocks.length}>{lis.map((li, j) => <li key={j}>{inline(li, `l${j}`)}</li>)}</Tag>);
      continue;
    }
    const para = [];
    while (i < lines.length && lines[i].trim() && !/^\s*([-*•]|\d+[.)])\s+/.test(lines[i]) && !/^\s*\|.*\|\s*$/.test(lines[i])) {
      para.push(lines[i].replace(/^#+\s*/, ''));
      i++;
    }
    blocks.push(<p key={blocks.length}>{inline(para.join(' '), `p${blocks.length}`)}</p>);
  }
  return <div className="ask-md">{blocks}</div>;
}

function Sparkle() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 3l1.8 4.9L19 9.7l-4.9 1.8L12 16.4l-1.8-4.9L5.3 9.7l4.9-1.8z" />
      <path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z" />
    </svg>
  );
}
