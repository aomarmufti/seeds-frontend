'use client';

import { Suspense, useCallback } from 'react';
import dynamic from 'next/dynamic';
import { useRouter, useSearchParams } from 'next/navigation';
import { DEMO_EXERCISE, findArea } from '@/lib/physio-demo/areas';
import { writeSession } from '@/lib/physio-demo/storage';

const CameraSession = dynamic(() => import('@/components/physio-demo/CameraSession'), {
  ssr: false,
  loading: () => (
    <div className="pd-stage">
      <div className="pd-veil">
        <div className="pd-veil-card">
          <h2>Warming up</h2>
          <p>Loading the movement tracker…</p>
        </div>
      </div>
    </div>
  ),
});

function Session() {
  const router = useRouter();
  const params = useSearchParams();
  const area = findArea(params.get('area'));

  const handleEnd = useCallback(
    (result) => {
      const scores = result.scores || [];
      const best = scores.length ? Math.max(...scores) : 0;
      const average = scores.length
        ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length)
        : 0;
      writeSession({ ...result, areaSlug: area.slug, best, average, endedAt: Date.now() });
      router.push('/physio-demo/summary');
    },
    [area.slug, router]
  );

  return (
    <CameraSession
      areaLabel={area.label}
      exerciseName={DEMO_EXERCISE.name}
      onEnd={handleEnd}
    />
  );
}

export default function SessionPage() {
  return (
    <Suspense fallback={<div className="pd-stage" />}>
      <Session />
    </Suspense>
  );
}
