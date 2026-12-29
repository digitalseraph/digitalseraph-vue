import { EditorSelection, type EditorState, type Line, type SelectionRange, type TransactionSpec } from "@codemirror/state";
import type { EditorView, KeyBinding } from "@codemirror/view";

type Marker = "**" | "*" | "`";
type HeadingLevel = 1 | 2 | 3;
export type MarkdownCommand = "bold" | "italic" | "link" | "code" | `heading${HeadingLevel}`;

const HEADING_PREFIX = /^ {0,3}(#{1,6})(?:[ \t]+|$)/;

/** The range without the spaces at its ends: `**hello **` is not bold in Markdown. */
function trimmed(state: EditorState, range: SelectionRange): SelectionRange {
  const text = state.sliceDoc(range.from, range.to);
  if (!text.trim()) return range;
  const from = range.from + text.length - text.trimStart().length;
  return EditorSelection.range(from, from + text.trim().length);
}

/**
 * How many characters the marker takes from runs of its character this long, or 0 when they do not hold it. In a run of
 * `*`, two are bold and an odd one is italic. The ends of code are equally long, however long they are.
 */
function markerSize(marker: Marker, before: number, after: number): number {
  if (marker === "`") return before === after ? before : 0;
  const run = Math.min(before, after);
  const isHeld = marker === "*" ? run % 2 === 1 : run >= marker.length;
  return isHeld ? marker.length : 0;
}

/** How many times `char` repeats in `text`, counted from its start. */
function runLength(text: Iterable<string>, char: string): number {
  let length = 0;
  for (const c of text) {
    if (c !== char) break;
    length += 1;
  }
  return length;
}

/** The runs in the text that hold the marker, and whether each can open or close it: `*` next to a space cannot. */
function markerRuns(text: string, marker: Marker, codeSize: number): { opens: boolean; closes: boolean }[] {
  if (marker === "`") {
    return [...text.matchAll(/`+/g)].filter(([run]) => run.length === codeSize).map(() => ({ opens: true, closes: true }));
  }
  return [...text.matchAll(/\\.|\*+/g)]
    .filter(([run]) => run.startsWith("*") && markerSize(marker, run.length, run.length))
    .map(({ index, 0: run }) => ({
      opens: /\S/.test(text.charAt(index + run.length)),
      closes: /\S/.test(text.charAt(index - 1)),
    }));
}

/** Whether a marker right after this text would close one that the text opened. */
function closesEarlier(text: string, marker: Marker, codeSize: number): boolean {
  const isOpen = markerRuns(text, marker, codeSize).reduce((open, run) => (open ? !run.closes : run.opens), false);
  return isOpen && (marker === "`" || /\S$/.test(text));
}

/** The size of the marker around `inside`, or 0 when its ends are not one pair: in `*a* and *b*` they belong to two. */
function pairSize(marker: Marker, before: number, inside: string, after: number): number {
  const size = markerSize(marker, before, after);
  return markerRuns(inside, marker, size).some((run) => run.closes) ? 0 : size;
}

/** Bold, italic or code on each selected range, or off again where it is on already. */
export function toggleWrap(state: EditorState, marker: Marker): TransactionSpec {
  const char = marker[0]!;
  return state.changeByRange((selected) => {
    const range = trimmed(state, selected);
    const { from, to } = range;
    const text = state.sliceDoc(from, to);
    const line = state.doc.lineAt(from);
    const lineBefore = state.sliceDoc(line.from, from);
    const before = runLength([...lineBefore].reverse(), char);
    const after = runLength(state.sliceDoc(to, state.doc.lineAt(to).to), char);

    const around = pairSize(marker, before, text, after);
    if (around && !closesEarlier(lineBefore.slice(0, lineBefore.length - before), marker, around)) {
      return {
        changes: [{ from: from - around, to: from }, { from: to, to: to + around }],
        range: EditorSelection.range(from - around, to - around),
      };
    }
    // The selection may include the markers themselves.
    const start = runLength(text, char);
    const end = runLength([...text].reverse(), char);
    const inside = text.slice(start, text.length - end);
    const within = inside && pairSize(marker, start, inside, end);
    if (within) {
      return {
        changes: [{ from, to: from + within }, { from: to - within, to }],
        range: EditorSelection.range(from, to - 2 * within),
      };
    }
    return {
      changes: [{ from, insert: marker }, { from: to, insert: marker }],
      range: EditorSelection.range(from + marker.length, to + marker.length),
    };
  });
}

/** Makes each selected range a link and selects its `url`; without a selection the cursor goes where the text belongs. */
export function insertLink(state: EditorState): TransactionSpec {
  return state.changeByRange(({ from, to, empty }) => ({
    changes: [{ from, insert: "[" }, { from: to, insert: "](url)" }],
    range: empty ? EditorSelection.cursor(from + 1) : EditorSelection.range(to + 3, to + 6),
  }));
}

/** The selected lines, each once. A selection that ends in front of a line does not include that line. */
function selectedLines(state: EditorState): Line[] {
  const lines = new Map<number, Line>();
  for (const { from, to } of state.selection.ranges) {
    let line = state.doc.lineAt(from);
    lines.set(line.number, line);
    while (line.to + 1 < to) {
      line = state.doc.line(line.number + 1);
      lines.set(line.number, line);
    }
  }
  return [...lines.values()];
}

/** Makes the selected lines headings of this level, or plain text again when they all are already. */
export function setHeading(state: EditorState, level: HeadingLevel): TransactionSpec {
  const selected = selectedLines(state);
  // Empty lines between paragraphs stay empty; a single one starts a heading.
  const lines = (selected.length > 1 ? selected.filter((line) => line.text.trim()) : selected).map((line) => {
    const [prefix = "", marks = ""] = HEADING_PREFIX.exec(line.text) ?? [];
    return { from: line.from, to: line.from + prefix.length, level: marks.length };
  });
  const insert = lines.every((line) => line.level === level) ? "" : `${"#".repeat(level)} `;
  const changes = state.changes(lines.map(({ from, to }) => ({ from, to, insert })));
  return { changes, selection: state.selection.map(changes, 1) };
}

const SPECS: Record<MarkdownCommand, (state: EditorState) => TransactionSpec> = {
  bold: (state) => toggleWrap(state, "**"),
  italic: (state) => toggleWrap(state, "*"),
  link: insertLink,
  code: (state) => toggleWrap(state, "`"),
  heading1: (state) => setHeading(state, 1),
  heading2: (state) => setHeading(state, 2),
  heading3: (state) => setHeading(state, 3),
};

export function runMarkdownCommand(view: EditorView, command: MarkdownCommand): true {
  view.dispatch(view.state.update(SPECS[command](view.state), { scrollIntoView: true, userEvent: "input" }));
  return true;
}

const bind = (key: string, command: MarkdownCommand): KeyBinding => ({
  key,
  run: (view) => runMarkdownCommand(view, command),
});

export const MARKDOWN_KEYMAP: KeyBinding[] = [
  bind("Mod-b", "bold"),
  bind("Mod-i", "italic"),
  bind("Mod-k", "link"),
  bind("Mod-e", "code"),
  bind("Mod-Alt-1", "heading1"),
  bind("Mod-Alt-2", "heading2"),
  bind("Mod-Alt-3", "heading3"),
];
