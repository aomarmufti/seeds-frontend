export const LM = {
  LEFT_SHOULDER: 11,
  RIGHT_SHOULDER: 12,
  LEFT_HIP: 23,
  RIGHT_HIP: 24,
  LEFT_KNEE: 25,
  RIGHT_KNEE: 26,
  LEFT_ANKLE: 27,
  RIGHT_ANKLE: 28,
};

export const MIN_VISIBILITY = 0.5;

// Straight leg raise targets. `raise` is measured up from the body line,
// so 0° = leg in line with the torso, 45° = a good raise.
export const TARGET = {
  kneeStraightMin: 160,
  kneeTolerance: 40,
  raiseMin: 35,
  raiseMax: 70,
  raiseTolerance: 35,
};

const GOOD = 85;
const CLOSE = 60;

function clamp(v, lo, hi) {
  return Math.min(hi, Math.max(lo, v));
}

// Interior angle at `b` for the three points a–b–c, in degrees (0–180).
// The two atan2 bearings are subtracted and folded back into 0–180 so the
// result never depends on which way round the joint was measured.
export function jointAngle(a, b, c) {
  const raw =
    Math.atan2(c.y - b.y, c.x - b.x) - Math.atan2(a.y - b.y, a.x - b.x);
  let deg = Math.abs((raw * 180) / Math.PI);
  if (deg > 180) deg = 360 - deg;
  return deg;
}

// Landmarks are normalised 0–1 on *both* axes, so on a non-square frame the
// x axis is compressed relative to y. Undo that before measuring angles.
function scaleX(p, aspect) {
  return { x: p.x * aspect, y: p.y };
}

export function readLegAngles(landmarks, aspect = 1) {
  if (!landmarks || landmarks.length <= LM.RIGHT_ANKLE) return null;

  const sides = [
    {
      side: 'left',
      shoulder: LM.LEFT_SHOULDER,
      hip: LM.LEFT_HIP,
      knee: LM.LEFT_KNEE,
      ankle: LM.LEFT_ANKLE,
    },
    {
      side: 'right',
      shoulder: LM.RIGHT_SHOULDER,
      hip: LM.RIGHT_HIP,
      knee: LM.RIGHT_KNEE,
      ankle: LM.RIGHT_ANKLE,
    },
  ];

  let best = null;
  for (const s of sides) {
    const points = [s.shoulder, s.hip, s.knee, s.ankle].map((i) => landmarks[i]);
    if (points.some((p) => !p)) continue;
    const visibility = Math.min(
      ...points.map((p) => (typeof p.visibility === 'number' ? p.visibility : 1))
    );
    if (visibility < MIN_VISIBILITY) continue;
    if (!best || visibility > best.visibility) best = { ...s, visibility };
  }
  if (!best) return null;

  const shoulder = scaleX(landmarks[best.shoulder], aspect);
  const hip = scaleX(landmarks[best.hip], aspect);
  const knee = scaleX(landmarks[best.knee], aspect);
  const ankle = scaleX(landmarks[best.ankle], aspect);

  return {
    side: best.side,
    visibility: best.visibility,
    kneeAngle: jointAngle(hip, knee, ankle),
    raiseAngle: 180 - jointAngle(shoulder, hip, knee),
    indices: {
      shoulder: best.shoulder,
      hip: best.hip,
      knee: best.knee,
      ankle: best.ankle,
    },
  };
}

export function kneeStraightScore(kneeAngle) {
  const miss = Math.max(0, TARGET.kneeStraightMin - kneeAngle);
  return clamp(100 - (miss / TARGET.kneeTolerance) * 100, 0, 100);
}

export function legRaiseScore(raiseAngle) {
  let miss = 0;
  if (raiseAngle < TARGET.raiseMin) miss = TARGET.raiseMin - raiseAngle;
  else if (raiseAngle > TARGET.raiseMax) miss = raiseAngle - TARGET.raiseMax;
  return clamp(100 - (miss / TARGET.raiseTolerance) * 100, 0, 100);
}

function statusOf(subScore) {
  if (subScore >= GOOD) return 'good';
  if (subScore >= CLOSE) return 'close';
  return 'off';
}

export function scoreStraightLegRaise({ kneeAngle, raiseAngle }) {
  const knee = kneeStraightScore(kneeAngle);
  const raise = legRaiseScore(raiseAngle);
  const score = Math.round(0.4 * knee + 0.6 * raise);

  let feedback;
  if (knee >= GOOD && raise >= GOOD) {
    feedback = 'Nice — hold it there';
  } else if (raise <= knee) {
    feedback =
      raiseAngle < TARGET.raiseMin
        ? 'Lift your leg a bit higher'
        : 'Ease the leg back down a little';
  } else {
    feedback = 'Keep your knee straight';
  }

  return {
    score,
    knee,
    raise,
    kneeStatus: statusOf(knee),
    raiseStatus: statusOf(raise),
    feedback,
    inGoodZone: knee >= GOOD && raise >= GOOD,
  };
}

export function analyseFrame(landmarks, aspect = 1) {
  const angles = readLegAngles(landmarks, aspect);
  if (!angles) return null;
  return { ...angles, ...scoreStraightLegRaise(angles) };
}
