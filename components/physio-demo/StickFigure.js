import { LM } from './scoring';

// Mirrors the semantic tokens in physio-demo.css — muted sage / amber / clay,
// kept in the same family as the rest of the demo palette.
export const COLORS = {
  good: '#4E9C7F',
  close: '#D9A441',
  off: '#C9695A',
  neutral: 'rgba(255,255,255,0.88)',
  ghost: 'rgba(30,42,56,0.30)',
  accent: '#D98A64',
  panel: 'rgba(253,252,249,0.88)',
  panelLine: 'rgba(30,42,56,0.10)',
  panelInk: 'rgba(30,42,56,0.52)',
};

export const SEGMENTS = [
  [LM.LEFT_SHOULDER, LM.RIGHT_SHOULDER],
  [LM.LEFT_SHOULDER, LM.LEFT_HIP],
  [LM.RIGHT_SHOULDER, LM.RIGHT_HIP],
  [LM.LEFT_HIP, LM.RIGHT_HIP],
  [LM.LEFT_SHOULDER, 13],
  [13, 15],
  [LM.RIGHT_SHOULDER, 14],
  [14, 16],
  [LM.LEFT_HIP, LM.LEFT_KNEE],
  [LM.LEFT_KNEE, LM.LEFT_ANKLE],
  [LM.RIGHT_HIP, LM.RIGHT_KNEE],
  [LM.RIGHT_KNEE, LM.RIGHT_ANKLE],
];

const JOINTS = [
  LM.LEFT_SHOULDER, LM.RIGHT_SHOULDER, 13, 14, 15, 16,
  LM.LEFT_HIP, LM.RIGHT_HIP, LM.LEFT_KNEE, LM.RIGHT_KNEE,
  LM.LEFT_ANKLE, LM.RIGHT_ANKLE,
];

export function segmentKey(a, b) {
  return a < b ? `${a}-${b}` : `${b}-${a}`;
}

// Maps normalised landmark coords onto the canvas the same way the <video>
// behind it is laid out (object-fit: cover), so the skeleton lands on the body.
export function createProjector({ width, height, videoWidth, videoHeight, mirror }) {
  const scale = Math.max(width / videoWidth, height / videoHeight);
  const drawnW = videoWidth * scale;
  const drawnH = videoHeight * scale;
  const offsetX = (width - drawnW) / 2;
  const offsetY = (height - drawnH) / 2;
  return (point) => {
    const x = mirror ? 1 - point.x : point.x;
    return [offsetX + x * drawnW, offsetY + point.y * drawnH];
  };
}

export function drawSkeleton(ctx, landmarks, project, segmentColors = {}) {
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  for (const [a, b] of SEGMENTS) {
    const pa = landmarks[a];
    const pb = landmarks[b];
    if (!pa || !pb) continue;
    const color = segmentColors[segmentKey(a, b)] || COLORS.neutral;
    const highlighted = color !== COLORS.neutral;
    const [x1, y1] = project(pa);
    const [x2, y2] = project(pb);

    ctx.strokeStyle = 'rgba(0,0,0,0.45)';
    ctx.lineWidth = highlighted ? 11 : 8;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();

    ctx.strokeStyle = color;
    ctx.lineWidth = highlighted ? 7 : 4;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  }

  ctx.fillStyle = '#ffffff';
  for (const i of JOINTS) {
    const p = landmarks[i];
    if (!p) continue;
    const [x, y] = project(p);
    ctx.beginPath();
    ctx.arc(x, y, 4.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

// Side-on figure in unit space (head to the left). Only the near leg moves;
// `phase` 0 = leg down/neutral, 1 = leg raised to the target angle.
const FIGURE = {
  head: { x: 0.15, y: 0.5, r: 0.055 },
  shoulder: { x: 0.28, y: 0.55 },
  hip: { x: 0.56, y: 0.6 },
  hand: { x: 0.44, y: 0.74 },
  restKnee: { x: 0.74, y: 0.63 },
  restAnkle: { x: 0.92, y: 0.65 },
  downKnee: { x: 0.74, y: 0.72 },
  downAnkle: { x: 0.92, y: 0.76 },
  upKnee: { x: 0.71, y: 0.45 },
  upAnkle: { x: 0.86, y: 0.29 },
};

function lerpPoint(a, b, t) {
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
}

export function drawReferenceFigure(ctx, box, phase) {
  const { x, y, w, h } = box;
  const px = (p) => [x + p.x * w, y + p.y * h];
  const line = (a, b) => {
    const [x1, y1] = px(a);
    const [x2, y2] = px(b);
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  };

  ctx.save();
  ctx.fillStyle = 'rgba(8,14,28,0.68)';
  ctx.strokeStyle = 'rgba(255,255,255,0.18)';
  ctx.lineWidth = 1;
  const r = Math.min(w, h) * 0.12;
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = 'rgba(255,255,255,0.7)';
  ctx.font = `600 ${Math.round(h * 0.11)}px system-ui, sans-serif`;
  ctx.textBaseline = 'top';
  ctx.fillText('TARGET', x + w * 0.08, y + h * 0.08);

  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = COLORS.ghost;
  ctx.lineWidth = Math.max(2, h * 0.035);

  const [hx, hy] = px(FIGURE.head);
  ctx.beginPath();
  ctx.arc(hx, hy, FIGURE.head.r * w, 0, Math.PI * 2);
  ctx.stroke();
  line(FIGURE.head, FIGURE.shoulder);
  line(FIGURE.shoulder, FIGURE.hip);
  line(FIGURE.shoulder, FIGURE.hand);
  line(FIGURE.hip, FIGURE.restKnee);
  line(FIGURE.restKnee, FIGURE.restAnkle);

  const knee = lerpPoint(FIGURE.downKnee, FIGURE.upKnee, phase);
  const ankle = lerpPoint(FIGURE.downAnkle, FIGURE.upAnkle, phase);
  ctx.strokeStyle = COLORS.accent;
  ctx.lineWidth = Math.max(3, h * 0.045);
  line(FIGURE.hip, knee);
  line(knee, ankle);

  ctx.fillStyle = COLORS.accent;
  for (const p of [knee, ankle]) {
    const [jx, jy] = px(p);
    ctx.beginPath();
    ctx.arc(jx, jy, Math.max(2.5, h * 0.028), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

export function referencePhase(timeMs, cycleMs = 3200) {
  return 0.5 - 0.5 * Math.cos((timeMs % cycleMs) * ((2 * Math.PI) / cycleMs));
}
