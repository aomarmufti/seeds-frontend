'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { readGoal, readSession } from '@/lib/physio-demo/storage';

const W = 300;
const H = 90;

function Sparkline({ scores }) {
  if (!scores || scores.length < 2) {
    return <p className="pd-empty">Not enough movement captured for a trace this time.</p>;
  }
  const step = W / (scores.length - 1);
  const points = scores
    .map((s, i) => `${(i * step).toFixed(1)},${(H - (s / 100) * H).toFixed(1)}`)
    .join(' ');

  return (
    <svg className="pd-spark" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label="Accuracy over the session">
      <line x1="0" y1={H * 0.15} x2={W} y2={H * 0.15} className="pd-spark-guide" />
      <polyline className="pd-spark-line" points={points} />
    </svg>
  );
}

function formatDuration(ms) {
  const total = Math.max(0, Math.round(ms / 1000));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return m ? `${m}m ${s}s` : `${s}s`;
}

export default function SummaryPage() {
  const [goal, setGoal] = useState(null);
  const [session, setSession] = useState(null);

  useEffect(() => {
    setGoal(readGoal());
    setSession(readSession());
  }, []);

  const scores = session?.scores || [];

  return (
    <main className="pd-page">
      <header className="pd-head">
        <p className="pd-eyebrow">Session complete</p>
        <h1>Great first session</h1>
        <p className="pd-sub">
          {session
            ? `${session.areaLabel} · ${session.exerciseName} · ${formatDuration(session.durationMs)}`
            : 'Run a session to see your movement trace here.'}
        </p>
      </header>

      <div className="pd-panel">
        <div className="pd-stats">
          <div className="pd-stat">
            <span className="pd-stat-value">{session?.average ?? 0}%</span>
            <span className="pd-stat-label">Average accuracy</span>
          </div>
          <div className="pd-stat">
            <span className="pd-stat-value">{session?.best ?? 0}%</span>
            <span className="pd-stat-label">Best</span>
          </div>
          <div className="pd-stat">
            <span className="pd-stat-value">{session?.reps ?? 0}</span>
            <span className="pd-stat-label">Reps</span>
          </div>
        </div>

        <h2 className="pd-panel-title">Accuracy over the session</h2>
        <Sparkline scores={scores} />

        <h2 className="pd-panel-title">Your mobility goal</h2>
        <div className="pd-goal-recap">
          <div>
            <span className="pd-stat-value">{goal?.current ?? '-'}</span>
            <span className="pd-stat-label">Today</span>
          </div>
          <span className="pd-goal-arrow" aria-hidden="true">
            →
          </span>
          <div>
            <span className="pd-stat-value">{goal?.target ?? '-'}</span>
            <span className="pd-stat-label">Target</span>
          </div>
        </div>

        <Link href="/physio-demo" className="pd-btn pd-btn--primary">
          Do another session
        </Link>
      </div>
    </main>
  );
}
