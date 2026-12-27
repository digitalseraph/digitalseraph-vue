import { describe, it, expect } from "vitest";
import { layoutBoard, BOARD_DONE_MS, TILE_FLIP_MS, ROW_STEP_MS } from "~/themes/departures-board/boardTiles";

describe("layoutBoard", () => {
  it("splits a row into word groups of tiles, spaces are not tiles", () => {
    const [row] = layoutBoard(["DAVID MILLER"]);
    expect(row!.words.map((w) => w.length)).toEqual([5, 6]);
    expect(row!.text).toBe("DAVID MILLER");
  });

  it("starts the first tile at 0 and the second row at one row step", () => {
    const rows = layoutBoard(["AB", "CD"]);
    expect(rows[0]!.words[0]![0]!.delayMs).toBe(0);
    expect(rows[1]!.words[0]![0]!.delayMs).toBe(ROW_STEP_MS);
    expect(ROW_STEP_MS).toBe(220);
  });

  it("steps tiles by min(18, 700 / (tiles - 1)) ms", () => {
    const [row] = layoutBoard(["ABC DE"]);
    const delays = row!.words.flat().map((t) => t.delayMs);
    expect(delays).toEqual([0, 18, 36, 54, 72]);
  });

  it("finishes every tile of a 90-character row inside the board time", () => {
    const rows = layoutBoard(["A", "B", "C".repeat(45) + " " + "D".repeat(44)]);
    const tiles = rows[2]!.words.flat();
    expect(tiles).toHaveLength(89);
    for (const t of tiles) expect(t.delayMs + TILE_FLIP_MS).toBeLessThanOrEqual(BOARD_DONE_MS);
  });

  it("keeps the case of each character", () => {
    const [row] = layoutBoard(["Hi There"]);
    expect(row!.words.flat().map((t) => t.char).join("")).toBe("HiThere");
  });

  it("gives empty rows no words", () => {
    expect(layoutBoard([""])[0]!.words).toEqual([]);
    expect(layoutBoard(["   "])[0]!.words).toEqual([]);
  });

  it("handles a single tile without dividing by zero", () => {
    expect(layoutBoard(["A"])[0]!.words[0]![0]!.delayMs).toBe(0);
  });

  it("keeps row starts 0/220/440 for three rows", () => {
    const rows = layoutBoard(["A", "B", "C"]);
    expect(rows.map((r) => r.words[0]![0]!.delayMs)).toEqual([0, 220, 440]);
  });

  it("finishes 19 rows of 40 characters inside the board time", () => {
    const rows = layoutBoard(Array.from({ length: 19 }, () => "X".repeat(40)));
    for (const t of rows.flatMap((r) => r.words.flat())) expect(t.delayMs + TILE_FLIP_MS).toBeLessThanOrEqual(BOARD_DONE_MS);
  });
});
