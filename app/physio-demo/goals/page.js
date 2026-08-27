'use client';

import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { DEMO_EXERCISE, findArea } from '@/lib/physio-demo/areas';
import { readGoal, writeGoal } from '@/lib/physio-demo/storage';

function GoalSlider({ id, label, value, onChange, hint }) {
  return (
    <div className="pd-slider">
      <label htmlFor={id}>
        <span>{label}</span>
        <strong>{value}</strong>
      </label>
      <input
        id={id}
        type="range"
        min="1"
        max="10"
        step="1"
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
      />
      <p className="pd-slider-hint">{hint}</p>
    </div>
  );
}

function GoalsForm() {
  const router = useRouter();
  const params = useSearchParams();
  const area = findArea(params.get('area'));

  const [goal, setGoal] = useState({ current: 4, target: 8 });

  useEffect(() => {
    setGoal(readGoal());
  }, []);

  const update = (patch) => {
    const next = { ...goal, ...patch };
    setGoal(next);
    writeGoal(next);
  };

  const start = () => {
    writeGoal(goal);
    router.push(`/physio-demo/session?area=${area.slug}`);
  };

  return (
    <main className="pd-page">
      <header className="pd-head">
        <p className="pd-eyebrow">{area.label} programme</p>
        <h1>Set your goal</h1>
        <p className="pd-sub">
          Two quick numbers so we can show progress over the weeks. Slide, then start.
        </p>
      </header>

      <div className="pd-panel">
        <GoalSlider
          id="pd-current"
          label="Mobility today"
          value={goal.current}
          onChange={(v) => update({ current: v, target: Math.max(v, goal.target) })}
          hint="1 = barely moving without pain · 10 = full painless range"
        />
        <GoalSlider
          id="pd-target"
          label="Where you want to be"
          value={goal.target}
          onChange={(v) => update({ target: Math.max(v, goal.current) })}
          hint="Your target for the end of the programme"
        />

        <div className="pd-exercise-note">
          <strong>Today: {DEMO_EXERCISE.name}</strong>
          <p>{DEMO_EXERCISE.setup}</p>
          <p>{DEMO_EXERCISE.cue}</p>
          {!area.tracked && (
            <p className="pd-note-soft">
              The full {area.label.toLowerCase()} library is coming soon — this session runs the
              tracked {DEMO_EXERCISE.name.toLowerCase()} so you can see the coaching in action.
            </p>
          )}
        </div>

        <button type="button" className="pd-btn pd-btn--primary" onClick={start}>
          Start session
        </button>
        <Link href="/physio-demo" className="pd-back">
          Pick a different area
        </Link>
      </div>
    </main>
  );
}

export default function GoalsPage() {
  return (
    <Suspense fallback={<main className="pd-page" />}>
      <GoalsForm />
    </Suspense>
  );
}
