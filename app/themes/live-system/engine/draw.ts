import type { Colour, Scene } from "./scenes";
import { DOWNTIME, type LiveNode, type Point, type Request, type Simulation } from "./simulation";

/** Read from the theme's tokens, so that no colour lives here. */
export interface Palette {
  ground: string;
  ink: string;
  rail: string;
  railEdge: string;
  floor: string;
  wall: string;
  paper: string;
  off: string;
  lamp: string;
  lost: string;
  colours: Record<Colour, string>;
}

export interface Camera {
  /** Pixels per floor unit. */
  unit: number;
  x: number;
  y: number;
}

const COS = 0.866;
/** Room above and below the floor for what stands on it, in floor units. */
const [LEFT, RIGHT, ABOVE, BELOW] = [1.6, 1.8, 2.6, 1.6];
const MAX_UNIT = 74;
const LABEL_HEIGHT: Record<LiveNode["kind"], number> = { server: 2, screen: 2, phone: 2.1, shop: 1.65, box: 1.45, gateway: 1.6, store: -1.15 };

/** The camera that shows a whole scene in a box of this size. */
export function fitCamera({ nodes, walls = [] }: Scene, width: number, height: number): Camera {
  const flat = ([x, y]: Point): Point => [(x - y) * COS, (x + y) / 2];
  const spots = nodes.map((n) => flat([n.x, n.y]));
  const corners = walls.flatMap(([a, b, c, d]) => ([[a, b], [a, d], [c, b], [c, d]] as Point[]).map(flat));
  const xs = [...spots.flatMap(([x]) => [x - LEFT, x + RIGHT]), ...corners.map(([x]) => x)];
  const ys = [...spots.flatMap(([, y]) => [y - ABOVE, y + BELOW]), ...corners.map(([, y]) => y)];
  const [minX, maxX, minY, maxY] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const unit = Math.min(width / (maxX - minX), height / (maxY - minY), MAX_UNIT);
  return {
    unit,
    x: (width - (maxX - minX) * unit) / 2 - minX * unit,
    y: (height - (maxY - minY) * unit) / 2 - minY * unit,
  };
}

/** Towards white (above 0) or black. Takes and gives #rrggbb. */
export function shade(colour: string, amount: number): string {
  const value = Number.parseInt(colour.slice(1), 16);
  const to = amount < 0 ? 0 : 255;
  const part = (shift: number): string => {
    const c = (value >> shift) & 255;
    return Math.round(c + (to - c) * Math.abs(amount)).toString(16).padStart(2, "0");
  };
  return `#${part(16)}${part(8)}${part(0)}`;
}

export function project({ unit, x, y }: Camera, [fx, fy]: Point, z = 0): Point {
  return [x + (fx - fy) * unit * COS, y + (fx + fy) * unit * 0.5 - z * unit];
}

export function drawScene(ctx: CanvasRenderingContext2D, sim: Simulation, camera: Camera, palette: Palette, options: { time: number; font: string; requests: boolean }): void {
  const { unit } = camera;
  const at = (x: number, y: number, z = 0): Point => project(camera, [x, y], z);
  const built = Math.min(1, Math.max(0, sim.nodes[0]!.height));

  function shape(points: Point[], fill: string): void {
    ctx.beginPath();
    points.forEach((p, i) => (i ? ctx.lineTo(...p) : ctx.moveTo(...p)));
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
  }
  function line(points: Point[], colour: string, width: number): void {
    ctx.beginPath();
    points.forEach((p, i) => (i ? ctx.lineTo(...p) : ctx.moveTo(...p)));
    ctx.strokeStyle = colour;
    ctx.lineWidth = width;
    ctx.stroke();
  }
  /** A box on the floor: left side, right side, top. */
  function block(x: number, y: number, w: number, d: number, z: number, h: number, colour: string): void {
    const [a, b, c, e] = [x - w / 2, x + w / 2, y - d / 2, y + d / 2];
    shape([at(a, e, z), at(b, e, z), at(b, e, z + h), at(a, e, z + h)], shade(colour, -0.18));
    shape([at(b, c, z), at(b, e, z), at(b, e, z + h), at(b, c, z + h)], shade(colour, -0.36));
    shape([at(a, c, z + h), at(b, c, z + h), at(b, e, z + h), at(a, e, z + h)], shade(colour, 0.14));
  }
  const strip = (x: number, y: number, from: number, to: number, z: number, h: number, colour: string): void =>
    shape([at(x + from, y, z), at(x + to, y, z), at(x + to, y, z + h), at(x + from, y, z + h)], colour);
  function shadow(n: LiveNode, w: number, d: number): void {
    ctx.globalAlpha = 0.12 * Math.min(n.height, 1);
    shape([at(n.x - w / 2, n.y - d / 2), at(n.x + w / 2 + 0.5, n.y - d / 2), at(n.x + w / 2 + 0.5, n.y + d / 2), at(n.x - w / 2, n.y + d / 2)], palette.colours.navy);
    ctx.globalAlpha = 1;
  }
  function display(n: LiveNode, half: number, low: number, high: number): void {
    const x = n.x + 0.05;
    shape([at(x, n.y - half, low * n.height), at(x, n.y + half, low * n.height), at(x, n.y + half, high * n.height), at(x, n.y - half, high * n.height)], palette.paper);
  }

  const DRAW: Record<LiveNode["kind"], (n: LiveNode, colour: string) => void> = {
    server(n, colour) {
      const h = n.height * 1.4;
      shadow(n, 1.1, 1.35);
      block(n.x, n.y, 1.1, 1.35, 0, h, n.down > 0 ? palette.off : shade(colour, n.glow * 0.35));
      if (h < 0.4) return;
      for (let i = 0; i < 3; i++) {
        const z = h * (0.22 + i * 0.25);
        const blinks = Math.sin(options.time * 2.4 + i * 2 + n.x * 3 + n.y) > -0.3;
        strip(n.x, n.y + 0.675, -0.4, 0.12, z, 0.1, shade(n.down > 0 ? palette.off : colour, -0.45));
        strip(n.x, n.y + 0.675, 0.22, 0.4, z, 0.1, n.down > 0 ? shade(palette.off, -0.5) : blinks ? palette.lamp : shade(colour, 0.3));
      }
      if (n.down > 0 && Number.isFinite(n.down)) {
        const [x, y] = at(n.x, n.y, h + 0.55);
        ctx.strokeStyle = palette.ink;
        ctx.lineWidth = unit * 0.11;
        ctx.beginPath();
        ctx.arc(x, y, unit * 0.3, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (1 - n.down / DOWNTIME));
        ctx.stroke();
      }
    },
    gateway(n, colour) {
      shadow(n, 1.6, 1.6);
      block(n.x, n.y, 1.6, 1.6, 0, 0.65 * n.height, shade(colour, n.glow * 0.2));
      block(n.x, n.y, 1, 1, 0.65 * n.height, 0.45 * n.height, palette.paper);
    },
    box(n, colour) {
      shadow(n, 1.6, 1.2);
      block(n.x, n.y, 1.6, 1.1, 0, n.height, shade(colour, n.glow * 0.3));
      if (n.height < 0.5) return;
      strip(n.x, n.y + 0.55, -0.62, 0.62, 0.62, 0.16, shade(colour, -0.7));
      strip(n.x, n.y + 0.55, -0.62, -0.2, 0.25, 0.12, palette.paper);
    },
    screen(n, colour) {
      shadow(n, 0.5, 2);
      block(n.x - 0.1, n.y, 0.3, 2.1, 0, 1.55 * n.height, colour);
      display(n, 0.92, 0.18, 1.42);
    },
    phone(n, colour) {
      shadow(n, 0.4, 1);
      block(n.x - 0.06, n.y, 0.22, 1, 0, 1.7 * n.height, colour);
      display(n, 0.4, 0.22, 1.52);
    },
    shop(n, colour) {
      shadow(n, 1.4, 1.5);
      block(n.x, n.y, 1.3, 1.5, 0, n.height, palette.paper);
      for (let i = 0; i < 5; i++) {
        const y = n.y - 0.75 + i * 0.3;
        shape([at(n.x + 0.65, y, n.height), at(n.x + 0.65, y + 0.3, n.height), at(n.x + 1.05, y + 0.3, 0.68 * n.height), at(n.x + 1.05, y, 0.68 * n.height)], i % 2 ? palette.paper : colour);
      }
      block(n.x, n.y, 1.3, 1.5, n.height, 0.16 * n.height, colour);
    },
    store(n, colour) {
      const size = n.small ? 0.72 : 1;
      shadow(n, 1.8 * size, 1.8 * size);
      const [w, h, tall] = [unit * 1.02 * size, unit * 0.54 * size, unit * 0.37 * n.height * size];
      for (let i = 0; i < 3; i++) {
        const [x, y] = at(n.x, n.y, i * 0.46 * n.height * size);
        ctx.fillStyle = shade(colour, -0.35);
        ctx.beginPath();
        ctx.ellipse(x, y, w, h, 0, 0, Math.PI);
        ctx.lineTo(x - w, y - tall);
        ctx.ellipse(x, y - tall, w, h, 0, Math.PI, 0, true);
        ctx.fill();
        ctx.fillStyle = i === 2 ? shade(colour, 0.15 + n.glow * 0.45) : shade(colour, 0.05);
        ctx.beginPath();
        ctx.ellipse(x, y - tall, w, h, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    },
  };

  function wall([a, b, c, d]: [number, number, number, number], isFront: boolean): void {
    const side = (p: Point, q: Point): void => shape([at(...p), at(...q), at(...q, 0.55), at(...p, 0.55)], palette.wall);
    ctx.globalAlpha = built * (isFront ? 0.45 : 0.7);
    if (isFront) {
      side([a, d], [c, d]);
      side([c, b], [c, d]);
    } else {
      side([a, b], [c, b]);
      side([a, b], [a, d]);
    }
    ctx.globalAlpha = 1;
  }

  function request(r: Request): void {
    const colour = palette.colours[r.colour];
    ctx.globalAlpha = 0.3;
    if (r.trail.length > 1) line(r.trail.map((p) => at(...p, 0.2)), colour, unit * 0.17);
    ctx.globalAlpha = r.fading ?? 1;
    const isLost = r.fading !== null;
    const [x, y] = at(...r.at, 0.32 + (isLost ? (1 - r.fading!) * 1.4 : 0));
    ctx.fillStyle = isLost ? palette.lost : colour;
    ctx.beginPath();
    ctx.arc(x, y, unit * (isLost ? 0.3 : 0.22), 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = palette.paper;
    ctx.lineWidth = unit * 0.05;
    ctx.stroke();
    if (isLost) {
      const s = unit * 0.11;
      line([[x - s, y - s], [x + s, y + s]], palette.paper, unit * 0.08);
      line([[x + s, y - s], [x - s, y + s]], palette.paper, unit * 0.08);
    }
    ctx.globalAlpha = 1;
  }

  function label(n: LiveNode): void {
    if (!n.label || n.height < 0.35) return;
    const [x, y] = at(n.x, n.y, LABEL_HEIGHT[n.kind] * (n.kind === "server" && n.down > 0 ? 0.75 : 1));
    ctx.strokeStyle = palette.ground;
    ctx.lineWidth = Math.max(unit * 0.16, 4);
    ctx.strokeText(n.label, x, y);
    ctx.fillStyle = palette.ink;
    ctx.fillText(n.label, x, y);
  }

  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  for (const w of sim.scene.walls ?? []) {
    ctx.globalAlpha = built;
    shape([at(w[0], w[1]), at(w[2], w[1]), at(w[2], w[3]), at(w[0], w[3])], palette.floor);
    ctx.globalAlpha = 1;
    wall(w, false);
  }
  const rails = sim.scene.flows.flatMap(({ path }) =>
    path.slice(1).map((name, i) => {
      const [from, to] = [sim.members(path[i]!), sim.members(name)];
      const [a, b] = [from[0]!, to.at(-1)!];
      return [[a.x, a.y] as Point, ...sim.wayTo(a, b)].map((p) => at(...p));
    }),
  );
  for (const [colour, width] of [[palette.railEdge, 0.46], [palette.rail, 0.3]] as const) {
    for (const rail of rails) line(rail, colour, unit * width * built);
  }

  // Back to front: what is nearer to the viewer covers what is behind it.
  const things: { depth: number; draw: () => void }[] = [
    ...sim.nodes.filter((n) => n.height > 0.02).map((n) => ({ depth: n.x + n.y, draw: () => DRAW[n.kind](n, palette.colours[n.colour]) })),
    ...(options.requests ? sim.requests.map((r) => ({ depth: r.at[0] + r.at[1] + 0.35, draw: () => request(r) })) : []),
  ];
  for (const thing of things.sort((a, b) => a.depth - b.depth)) thing.draw();
  for (const w of sim.scene.walls ?? []) wall(w, true);

  ctx.textAlign = "center";
  ctx.font = `700 ${Math.max(unit * 0.46, 12)}px ${options.font}`;
  sim.nodes.forEach(label);
}

/** The server under a point of the canvas. */
export function serverAt(sim: Simulation, camera: Camera, [x, y]: Point): LiveNode | null {
  const near = sim.nodes
    .filter((n) => n.kind === "server")
    .map((n) => {
      const [nx, ny] = project(camera, [n.x, n.y], 0.7);
      return { n, distance: Math.hypot(nx - x, ny - y) };
    })
    .filter(({ distance }) => distance < Math.max(camera.unit * 0.95, 22))
    .sort((a, b) => a.distance - b.distance);
  return near[0]?.n ?? null;
}
