import Link from 'next/link';
import { AREAS } from '@/lib/physio-demo/areas';

export default function PhysioDemoHome() {
  return (
    <main className="pd-page">
      <header className="pd-head">
        <p className="pd-eyebrow">Seeds Physio</p>
        <h1>Where does it hurt?</h1>
        <p className="pd-sub">
          Pick the area you want to work on. Your camera does the rest — we track your movement
          live and score it as you go.
        </p>
      </header>

      <div className="pd-grid">
        {AREAS.map((area) => (
          <Link key={area.slug} href={`/physio-demo/goals?area=${area.slug}`} className="pd-card">
            <span className="pd-card-icon" aria-hidden="true">
              {area.icon}
            </span>
            <span className="pd-card-name">{area.label}</span>
            <span className="pd-card-blurb">{area.blurb}</span>
            {area.tracked && <span className="pd-tag">Live tracking</span>}
          </Link>
        ))}
      </div>

      <p className="pd-foot">
        Demo build — one fully tracked exercise, run entirely in your browser. Nothing is recorded
        or uploaded.
      </p>
    </main>
  );
}
