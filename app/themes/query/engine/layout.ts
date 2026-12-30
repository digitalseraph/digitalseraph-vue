import type { Group, GroupBy } from "./table";

export interface Place {
  x: number;
  y: number;
  width: number;
  height: number;
}
export interface Label extends Place {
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
const LABEL_HEIGHT = 58;

const widthOf = (text: string): number => Math.min(TILE.width + 60, text.length * 8 + 32);

/** Columns that grow from the ground, as in a chart. */
function columns(groups: Group[], width: number, height: number, perRow: (column: number) => number): Layout {
  const gap = 12;
  const column = Math.min(330, (width - gap * (groups.length - 1)) / groups.length);
  const across = perRow(column);
  const tallest = Math.max(1, ...groups.map((g) => Math.ceil(g.rows.length / across)));
  const step = Math.max(TILE.min + GAP, Math.min(TILE.max + GAP, (height - LABEL_HEIGHT) / tallest));
  const total = Math.max(height, tallest * step + LABEL_HEIGHT);
  const ground = total - LABEL_HEIGHT;
  const tile = column / across - GAP;
  const tiles = new Map<string, Place>();
  groups.forEach((g, i) => {
    const sorted = [...g.rows].sort((a, b) => a.kind.localeCompare(b.kind) || a.technology.localeCompare(b.technology));
    sorted.forEach((row, k) => {
      tiles.set(row.id, { x: i * (column + gap) + (k % across) * (tile + GAP), y: ground - (Math.floor(k / across) + 1) * step, width: tile, height: step - GAP });
    });
  });
  const labels = groups.map((g, i) => ({ name: g.name, note: g.note, x: i * (column + gap), y: ground + 6, width: column, height: LABEL_HEIGHT }));
  return { tiles, labels, height: total };
}

/** One line for each technology, one tile for each job. */
function lines(groups: Group[], width: number, isNarrow: boolean): Layout {
  const across = isNarrow ? 1 : 2;
  const perColumn = Math.ceil(groups.length / across);
  const column = width / across;
  const [labelWidth, step] = [isNarrow ? 108 : 160, 46];
  const longest = Math.max(1, ...groups.map((g) => g.rows.length));
  const tile = Math.min(72, (column - labelWidth - 16) / longest - GAP);
  const tiles = new Map<string, Place>();
  const labels = groups.map((g, i) => {
    const [x, y] = [Math.floor(i / perColumn) * column, (i % perColumn) * step];
    g.rows.forEach((row, k) => tiles.set(row.id, { x: x + labelWidth + k * (tile + GAP), y: y + 4, width: tile, height: TILE.max }));
    return { name: g.name, note: g.note, x, y, width: labelWidth, height: step };
  });
  return { tiles, labels, height: perColumn * step };
}

/** Under each other, for a phone. */
function stacks(groups: Group[], width: number): Layout {
  const tiles = new Map<string, Place>();
  let y = 0;
  const labels = groups.map((g) => {
    const label = { name: g.name, note: g.note, x: 0, y, width, height: 44 };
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
  return columns(groups, width, height, (column) => (by === "kind" ? Math.max(1, Math.floor(column / 104)) : 1));
}
