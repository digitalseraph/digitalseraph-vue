/** What a bug has done to the page. */
export interface Breakage {
  id: string;
  /** The open issue. */
  issue: string;
  /** The commit message once it is fixed. */
  fix: string;
  /** A letter that the bug carries away. */
  letter?: string;
}

export interface Walker {
  x: number;
  y: number;
  /** Where it heads, in radians. */
  heading: number;
  /** How fast it turns. */
  turning: number;
  pace: number;
  /** Seconds until it changes its mind. */
  mood: number;
  isResting: boolean;
  /** 1 right after a fright, then less. */
  fright: number;
}

export interface Field {
  width: number;
  height: number;
}

const FEAR_DISTANCE = 130;
const MARGIN = 40;
const EDGE = 18;

/** The shorter way from one direction to another. */
const turnTo = (from: number, to: number): number => Math.atan2(Math.sin(to - from), Math.cos(to - from));

export function createWalker(index: number, { width, height }: Field, random: () => number): Walker {
  // Spread over the field without two in one place.
  return {
    x: width * (0.1 + 0.8 * ((index * 0.37 + 0.18) % 1)),
    y: height * (0.14 + 0.72 * ((index * 0.61 + 0.1) % 1)),
    heading: random() * Math.PI * 2, turning: 0, pace: 40 + random() * 40, mood: 0, isResting: false, fright: 0,
  };
}

/** One step of a bug: it wanders, turns at the edge, and runs from the pointer. */
export function walk(bug: Walker, field: Field, pointer: { x: number; y: number } | null, dt: number, random: () => number): Walker {
  let { heading, turning, mood, isResting, fright } = bug;
  mood -= dt;
  if (mood < 0) {
    mood = 0.6 + random() * 1.6;
    turning = (random() - 0.5) * 2.6;
    isResting = random() < 0.2;
  }
  fright = Math.max(0, fright - dt * 1.6);
  if (pointer && Math.hypot(bug.x - pointer.x, bug.y - pointer.y) < FEAR_DISTANCE) {
    heading += turnTo(heading, Math.atan2(bug.y - pointer.y, bug.x - pointer.x)) * dt * 3.4;
    fright = 1;
    isResting = false;
  }
  heading += turning * dt;
  const inward = {
    x: bug.x < MARGIN ? 1 : bug.x > field.width - MARGIN ? -1 : 0,
    y: bug.y < MARGIN ? 1 : bug.y > field.height - MARGIN ? -1 : 0,
  };
  if (inward.x || inward.y) {
    heading += turnTo(heading, Math.atan2(inward.y, inward.x)) * Math.min(dt * 7, 1);
    isResting = false;
  }
  const way = (isResting ? 0 : bug.pace) * (1 + fright * 1.5) * dt;
  const within = (value: number, size: number): number => Math.max(EDGE, Math.min(size - EDGE, value));
  return {
    ...bug, heading, turning, mood, isResting, fright,
    x: within(bug.x + Math.cos(heading) * way, field.width),
    y: within(bug.y + Math.sin(heading) * way, field.height),
  };
}

/** What can go wrong with a home page that has this name and these projects. The first six come first. */
export function homeBreakages(name: string, projects: readonly string[]): Breakage[] {
  const letters = [...name].filter((c) => c.trim());
  const second = name.split(/\s+/)[0]!.length;
  const steal = (index: number, issue: (l: string) => string, fix: (l: string) => string): Breakage[] => {
    const letter = letters[index];
    return letter ? [{ id: `letter-${index}`, issue: issue(letter), fix: fix(letter), letter }] : [];
  };
  const project = (index: number, what: string, issue: (p: string) => string, fix: (p: string) => string): Breakage[] => {
    const title = projects[index];
    return title ? [{ id: `${what}-${index}`, issue: issue(title), fix: fix(title) }] : [];
  };
  return [
    ...steal(second, (l) => `The ${l} is missing`, (l) => `put the ${l} back`),
    ...project(1, "flip", (p) => `${p} is upside down`, (p) => `turn ${p} the right way up`),
    { id: "button", issue: "The button is slipping", fix: "screw the button on" },
    { id: "backwards", issue: "The job title runs backwards", fix: "read the title from left to right" },
    ...project(4, "drop", (p) => `${p} is falling off`, (p) => `fasten ${p}`),
    ...project(2, "blur", (p) => `${p} is out of focus`, (p) => `bring ${p} into focus`),
    ...steal(0, (l) => `The ${l} has left`, (l) => `bring the ${l} home`),
    ...steal(2, (l) => `The ${l} walked off`, (l) => `return the ${l}`),
    ...project(0, "flip", (p) => `${p} is upside down`, (p) => `turn ${p} the right way up`),
    ...project(3, "drop", (p) => `${p} is falling off`, (p) => `fasten ${p}`),
    { id: "huge", issue: "The intro is far too big", fix: "set the intro to its normal size" },
  ];
}

/** What can go wrong with any other page; tokens.css does the damage. */
export const PAGE_BREAKAGES: readonly Breakage[] = [
  { id: "title", issue: "The title hangs by a thread", fix: "hang the title straight" },
  { id: "logo", issue: "The name in the corner is mirrored", fix: "turn the name round" },
  { id: "menu", issue: "The menu is sliding off", fix: "push the menu back up" },
];
