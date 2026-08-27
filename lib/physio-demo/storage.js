const GOAL_KEY = 'physioDemoGoal';
const SESSION_KEY = 'physioDemoSession';

const DEFAULT_GOAL = { current: 4, target: 8 };

function read(key, fallback) {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function write(key, value) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* private mode / quota — the demo works fine without persistence */
  }
}

export function readGoal() {
  const goal = read(GOAL_KEY, DEFAULT_GOAL);
  return {
    current: Number(goal?.current) || DEFAULT_GOAL.current,
    target: Number(goal?.target) || DEFAULT_GOAL.target,
  };
}

export function writeGoal(goal) {
  write(GOAL_KEY, { current: goal.current, target: goal.target });
}

export function readSession() {
  return read(SESSION_KEY, null);
}

export function writeSession(session) {
  write(SESSION_KEY, session);
}
