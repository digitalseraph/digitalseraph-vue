import type { Colour, Flow, Scene, SceneNode } from "./scenes";

export type Point = [x: number, y: number];

/** Floor units per second: slow enough to follow one request with the eye. */
export const REQUEST_SPEED = 3.4;
/** Requests per second for each step of the traffic slider. */
const RATE = 0.2;
/** Seconds that a request waits for a server before it is lost. */
export const PATIENCE = 2.2;
/** Seconds that a server is off. */
export const DOWNTIME = 5;
const OUTAGE_SECONDS = 9;
/** One step of the simulation, in seconds: the same on every screen. */
const STEP = 1 / 120;
const TRAIL_LENGTH = 14;

export interface LiveNode extends SceneNode {
  /** 0 to 1 and a little over it: a spring that rises and falls. */
  height: number;
  speed: number;
  /** Seconds until it is back; 0 when it runs. */
  down: number;
  /** Seconds before it rises, so that a system builds up piece by piece. */
  delay: number;
  /** Fades after a request came through. */
  glow: number;
}

export interface Request {
  flow: Flow;
  colour: Colour;
  at: Point;
  trail: Point[];
  /** Counts down from 1 once the request is lost. */
  fading: number | null;
  /** The nodes it came through, the sender first. */
  visited: LiveNode[];
  target: LiveNode | null;
  points: Point[];
  waited: number;
  isReturning: boolean;
}

export interface Stats {
  answered: number;
  lost: number;
}

interface Options {
  random?: () => number;
  /** False puts everything in its final place at once. */
  animated?: boolean;
}

export function createSimulation(scene: Scene, { random = Math.random, animated = true }: Options = {}) {
  const nodes: LiveNode[] = scene.nodes.map((n, i) => ({
    ...n, height: animated ? 0 : n.gone ? 0.4 : 1, speed: 0, down: n.gone ? Infinity : 0, delay: animated ? 0.15 + i * 0.05 : 0, glow: 0,
  }));
  let requests: Request[] = [];
  let traffic = 4;
  let untilNext = 0;
  let outage = 0;
  let untilFailure = 0;
  /** Time that has gone by without a step yet. */
  let debt = 0;
  const stats: Stats = { answered: 0, lost: 0 };

  const pick = <T>(items: readonly T[]): T => items[Math.floor(random() * items.length)]!;
  const members = (name: string): LiveNode[] => nodes.filter((n) => n.id === name || n.group === name);
  const isUp = (n: LiveNode): boolean => n.down === 0 && n.height > 0.5;
  const servers = (): LiveNode[] => nodes.filter((n) => n.kind === "server");

  /** The first node of a group, so that every way to the group turns at the same place. */
  const front = (n: LiveNode): LiveNode => (n.group ? members(n.group)[0]! : n);

  function wayTo(from: LiveNode, to: LiveNode): Point[] {
    if (from.y === to.y) return [[to.x, to.y]];
    const [left, right] = from.x < to.x ? [from, front(to)] : [to, front(from)];
    const turn = left.x + Math.min(2, (right.x - left.x) * 0.45);
    return [[turn, from.y], [turn, to.y], [to.x, to.y]];
  }

  function send(): void {
    const flow = pick(scene.flows);
    const sender = members(flow.path[0]!)[0]!;
    sender.glow = 1;
    requests = [...requests, {
      flow, colour: flow.colour, at: [sender.x, sender.y], trail: [], fading: null, visited: [sender], target: null, points: [], waited: 0, isReturning: false,
    }];
  }

  /** Heads for a node that can take the request, or waits where it is. */
  function goOn(r: Request, dt: number): void {
    const here = r.visited.at(-1)!;
    const next = r.flow.path[r.visited.length];
    if (next === undefined) return turnBack(r);
    const up = members(next).filter(isUp);
    if (!up.length) {
      r.waited += dt;
      if (r.waited > PATIENCE) {
        stats.lost += 1;
        r.fading = 1;
      }
      return;
    }
    r.waited = 0;
    r.target = pick(up);
    // Turned away at the door of a server: on to its neighbour, not back to the start.
    r.points = r.at[1] === r.target.y && r.at[0] > here.x ? [[r.target.x, r.target.y]] : wayTo(here, r.target);
  }

  function turnBack(r: Request): void {
    r.isReturning = true;
    const from = r.visited.pop()!;
    r.target = r.visited.at(-1) ?? null;
    if (r.target) r.points = wayTo(from, r.target);
  }

  function arrive(r: Request, dt: number): void {
    const { target } = r;
    if (!target) return goOn(r, dt);
    if (r.isReturning) {
      target.glow = 1;
      if (r.visited.length === 1) {
        stats.answered += 1;
        r.visited = [];
        return;
      }
      return turnBack(r);
    }
    r.target = null;
    if (isUp(target)) {
      target.glow = 1;
      r.visited.push(target);
    }
    goOn(r, dt);
  }

  function move(r: Request, dt: number): void {
    let left = REQUEST_SPEED * dt;
    while (left > 0 && r.points.length) {
      const [x, y] = r.points[0]!;
      const [dx, dy] = [x - r.at[0], y - r.at[1]];
      const distance = Math.hypot(dx, dy);
      if (distance <= left) {
        r.at = [x, y];
        r.points.shift();
        left -= distance;
      } else {
        r.at = [r.at[0] + (dx / distance) * left, r.at[1] + (dy / distance) * left];
        left = 0;
      }
    }
    r.trail = [...r.trail.slice(1 - TRAIL_LENGTH), r.at];
  }

  function stepNode(n: LiveNode, dt: number): void {
    if (n.delay > 0) {
      n.delay -= dt;
      return;
    }
    if (n.down > 0) n.down = Math.max(0, n.down - dt);
    const rest = n.down > 0 ? 0.4 : 1;
    if (animated) {
      n.speed += ((rest - n.height) * 130 - n.speed * 11) * dt;
      n.height += n.speed * dt;
    } else {
      n.height = rest;
    }
    n.glow = Math.max(0, n.glow - dt * 3);
  }

  function stepOutage(dt: number): void {
    if (outage <= 0) return;
    outage = Math.max(0, outage - dt);
    untilFailure -= dt;
    if (untilFailure > 0) return;
    const running = servers().filter(isUp);
    untilFailure = servers().length > 3 ? 1.3 : 3.5;
    if (running.length) switchOff(pick(running).id);
  }

  /** False when it is off already, or no server. */
  function switchOff(id: string): boolean {
    const n = nodes.find((one) => one.id === id);
    if (!n || n.kind !== "server" || n.down > 0) return false;
    n.down = DOWNTIME;
    n.speed = 0;
    return true;
  }

  function step(dt: number): void {
    for (const n of nodes) stepNode(n, dt);
    if (nodes[0]!.height > 0.8) {
      untilNext -= dt;
      if (untilNext <= 0) {
        send();
        untilNext = 1 / (traffic * RATE * (scene.busy ?? 1));
      }
    }
    stepOutage(dt);
    for (const r of requests) {
      if (r.fading !== null) {
        r.fading -= dt * 1.2;
        continue;
      }
      move(r, dt);
      if (!r.points.length) arrive(r, dt);
    }
    requests = requests.filter((r) => r.visited.length > 0 && (r.fading === null || r.fading > 0));
  }

  return {
    scene,
    nodes,
    stats,
    get requests(): readonly Request[] { return requests; },
    get isOutage(): boolean { return outage > 0; },
    /** Whether another server of its group runs or is still starting. */
    hasStandIn: (id: string): boolean => {
      const n = nodes.find((one) => one.id === id);
      return !!n?.group && members(n.group).some((other) => other.id !== id && other.down === 0);
    },
    setTraffic: (value: number): void => void (traffic = value),
    switchOff,
    startOutage(): void {
      outage = OUTAGE_SECONDS;
      untilFailure = 0;
      Object.assign(stats, { answered: 0, lost: 0 });
    },
    wayTo,
    members,
    step,
    /** Goes on by the time of a frame, however long that is. */
    advance(seconds: number): void {
      for (debt += seconds; debt >= STEP; debt -= STEP) step(STEP);
    },
  };
}

export type Simulation = ReturnType<typeof createSimulation>;
