export const DEMO_EXERCISE = {
  name: 'Straight Leg Raise',
  setup: 'Stand or lie side-on to the camera so your whole body is in frame.',
  cue: 'Keep the knee locked straight and raise the leg to about 45°.',
};

export const AREAS = [
  {
    slug: 'knee',
    label: 'Knee',
    icon: '🦵',
    blurb: 'Quad strength without loading the joint.',
    tracked: true,
  },
  { slug: 'shoulder', label: 'Shoulder', icon: '💪', blurb: 'Range of motion and control.' },
  { slug: 'back', label: 'Back', icon: '🧘', blurb: 'Core support and mobility.' },
  { slug: 'wrist', label: 'Wrist', icon: '🤲', blurb: 'Grip and flexion recovery.' },
  { slug: 'ankle', label: 'Ankle / Foot', icon: '🦶', blurb: 'Balance and load tolerance.' },
  { slug: 'hip', label: 'Hip', icon: '🕺', blurb: 'Hip flexor and glute activation.' },
];

export function findArea(slug) {
  return AREAS.find((a) => a.slug === slug) || AREAS[0];
}
