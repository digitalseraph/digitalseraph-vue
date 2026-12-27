export type Tile = { char: string; delayMs: number };
export type BoardWord = Tile[];
export type BoardRow = { text: string; words: BoardWord[] };

/** Every tile lands by this time, whatever the text length. */
export const BOARD_DONE_MS = 1400;
export const TILE_FLIP_MS = 220;
export const ROW_STEP_MS = 220;
const MAX_TILE_STEP_MS = 18;
/** Budget for one row's tile cascade. */
const ROW_SPAN_MS = 700;
/** What is left of BOARD_DONE_MS for staggering row starts: 1400 - 700 - 220. */
const ROW_STARTS_MS = BOARD_DONE_MS - ROW_SPAN_MS - TILE_FLIP_MS;

/**
 * Splits rows into words of tiles. A space is not a tile: it only separates word groups.
 * Tile i of row r drops in at `r * rowStep + i * step`, i counting non-space characters.
 * Rows start ROW_STEP_MS apart, tightened for many rows so the whole board ends by BOARD_DONE_MS.
 */
export function layoutBoard(rows: string[]): BoardRow[] {
  const rowStep = Math.min(ROW_STEP_MS, ROW_STARTS_MS / Math.max(1, rows.length - 1));
  return rows.map((text, r) => {
    const words = text.split(/\s+/).filter(Boolean);
    const count = words.reduce((n, w) => n + w.length, 0);
    const step = Math.min(MAX_TILE_STEP_MS, ROW_SPAN_MS / Math.max(1, count - 1));
    let i = 0;
    return {
      text,
      words: words.map((w) => [...w].map((char) => ({ char, delayMs: Math.round(r * rowStep + i++ * step) }))),
    };
  });
}
