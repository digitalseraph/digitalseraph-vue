import type { Group, GroupBy } from "./table";

export interface Place {
  x: number;
  y: number;
  width: number;
  height: number;
}
export interface Label extends Place {
  key: string;
  name: string;
  note: string;
}
export interface Layout {
  tiles: Map<string, Place>;
  labels: Label[];
  height: number;
}

/** Below this width there is no room for columns. */
export const COLUMNS_FROM = 860;
const GAP = 4;
const TILE = { min: 20, max: 30, width: 118 };
const NARROWEST = 100;
const LABEL = { letter: 9.5, line: 19, note: 32 };

/** The height of the longest name under a column of this width, with the line below it. */
function labelHeightOf(groups: Group[], width: number): number {
  const letters = Math.floor(width / LABEL.letter);
  const linesOf = (name: string): number => {
    let [lines, used] = [1, 0];
    for (const word of name.split(" ")) {
      if (used && used + 1 + word.length > letters) [lines, used] = [lines + 1, word.length];
      else used += (used ? 1 : 0) + word.length;
    }
    return lines;
  };
  return Math.max(...groups.map((g) => linesOf(g.name))) * LABEL.line + LABEL.note;
}

const widthOf = (text: string): number => Math.min(TILE.width + 60, text.length * 8 + 32);

/** How many tiles stand side by side in each column: only a column that is too tall for the board gets more than one. */
function tilesAcross(groups: Group[], room: number, height: number): number[] {
  const most = Math.max(...groups.map((g) => g.rows.length));
  let fit = Math.max(1, Math.floor(height / (TILE.min + GAP)));
  const across = (): number[] => groups.map((g) => Math.max(1, Math.ceil(g.rows.length / fit)));
  // A taller board is better than names that cannot be read.
  while (fit < most && room / across().reduce((a, b) => a + b) < NARROWEST) fit++;
  return across();
}

/** Columns that grow from the ground, as in a chart. */
function columns(groups: Group[], width: number, height: number): Layout {
  const gap = 12;
  const room = width - gap * (groups.length - 1);
  // Two columns more than there are: some get room for two tiles.
  const labelHeight = labelHeightOf(groups, Math.max(NARROWEST, room / (groups.length + 2)));
  const across = tilesAcross(groups, room, height - labelHeight);
  const slot = Math.min(165, room / across.reduce((a, b) => a + b));
  const tallest = Math.max(1, ...groups.map((g, i) => Math.ceil(g.rows.length / across[i]!)));
  const step = Math.max(TILE.min + GAP, Math.min(TILE.max + GAP, (height - labelHeight) / tallest));
  const total = Math.max(height, tallest * step + labelHeight);
  const ground = total - labelHeight;
  const left = groups.map((_, i) => across.slice(0, i).reduce((x, n) => x + n * slot + gap, 0));
  const tiles = new Map<string, Place>();
  groups.forEach((g, i) => {
    const sorted = [...g.rows].sort((a, b) => a.kind.localeCompare(b.kind) || a.technology.localeCompare(b.technology));
    sorted.forEach((row, k) => {
      tiles.set(row.id, { x: left[i]! + (k % across[i]!) * slot, y: ground - (Math.floor(k / across[i]!) + 1) * step, width: slot - GAP, height: step - GAP });
    });
  });
  const labels = groups.map((g, i) => ({ key: g.key, name: g.name, note: g.note, x: left[i]!, y: ground + 6, width: across[i]! * slot, height: labelHeight }));
  return { tiles, labels, height: total };
}

/** One line for each technology, one tile for each job. */
function lines(groups: Group[], width: number, isNarrow: boolean): Layout {
  const across = isNarrow ? 1 : 2;
  const perColumn = Math.ceil(groups.length / across);
  const column = width / across;
  const labelWidth = isNarrow ? 108 : 160;
  const room = column - labelWidth - 16;
  const longest = Math.max(1, ...groups.map((g) => g.rows.length));
  // A tile has to show its year; what does not fit goes on below.
  const perRow = Math.max(1, Math.min(longest, Math.floor(room / (52 + GAP))));
  const tile = Math.min(72, room / perRow - GAP);
  const below = Array.from({ length: across }, () => 0);
  const tiles = new Map<string, Place>();
  const labels = groups.map((g, i) => {
    const at = Math.floor(i / perColumn);
    const [x, y] = [at * column, below[at]!];
    const height = Math.ceil(g.rows.length / perRow) * (TILE.max + GAP) + 12;
    g.rows.forEach((row, k) =>
      tiles.set(row.id, { x: x + labelWidth + (k % perRow) * (tile + GAP), y: y + 4 + Math.floor(k / perRow) * (TILE.max + GAP), width: tile, height: TILE.max }),
    );
    below[at] = y + height;
    return { key: g.key, name: g.name, note: g.note, x, y, width: labelWidth, height };
  });
  return { tiles, labels, height: Math.max(...below) };
}

/** Under each other, for a phone. */
function stacks(groups: Group[], width: number): Layout {
  const tiles = new Map<string, Place>();
  let y = 0;
  const labels = groups.map((g) => {
    const label = { key: g.key, name: g.name, note: g.note, x: 0, y, width, height: 44 };
    let [x, line] = [0, y + 50];
    for (const row of g.rows) {
      const tile = widthOf(row.technology);
      if (x + tile > width) [x, line] = [0, line + TILE.max + GAP];
      tiles.set(row.id, { x, y: line, width: tile, height: TILE.max });
      x += tile + GAP;
    }
    y = line + TILE.max + 20;
    return label;
  });
  return { tiles, labels, height: y };
}

export function layOut(groups: Group[], by: GroupBy, width: number, height: number): Layout {
  if (!groups.length) return { tiles: new Map(), labels: [], height };
  const isNarrow = width < COLUMNS_FROM;
  if (by === "technology") return lines(groups, width, isNarrow);
  if (isNarrow) return stacks(groups, width);
  return columns(groups, width, height);
}
