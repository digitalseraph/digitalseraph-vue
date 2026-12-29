import { EditorSelection, EditorState, type TransactionSpec } from "@codemirror/state";
import { EditorView, runScopeHandlers, keymap } from "@codemirror/view";
import { afterEach, describe, expect, it } from "vitest";
import { MARKDOWN_KEYMAP, insertLink, setHeading, toggleWrap } from "~/utils/admin/markdownCommands";

type Range = [from: number, to: number];

function stateOf(doc: string, ...ranges: Range[]): EditorState {
  return EditorState.create({
    doc,
    selection: EditorSelection.create(ranges.map(([from, to]) => EditorSelection.range(from, to))),
    extensions: EditorState.allowMultipleSelections.of(true),
  });
}

const apply = (state: EditorState, spec: TransactionSpec): EditorState => state.update(spec).state;
const text = (state: EditorState) => state.doc.toString();
const selected = (state: EditorState) => state.selection.ranges.map((r) => state.sliceDoc(r.from, r.to));
/** The document with `|` where the cursor is. */
function withCursor(state: EditorState): string {
  const { from, to } = state.selection.main;
  expect(from).toBe(to);
  return `${state.sliceDoc(0, from)}|${state.sliceDoc(from)}`;
}

describe("toggleWrap", () => {
  it("bold wraps the selection", () => {
    const state = stateOf("say hello now", [4, 9]);
    const next = apply(state, toggleWrap(state, "**"));
    expect(text(next)).toBe("say **hello** now");
    expect(selected(next)).toEqual(["hello"]);
  });

  it("bold again unwraps", () => {
    const state = stateOf("say **hello** now", [6, 11]);
    const next = apply(state, toggleWrap(state, "**"));
    expect(text(next)).toBe("say hello now");
    expect(selected(next)).toEqual(["hello"]);
  });

  it("unwraps a selection that includes the markers", () => {
    const state = stateOf("say **hello** now", [4, 13]);
    const next = apply(state, toggleWrap(state, "**"));
    expect(text(next)).toBe("say hello now");
    expect(selected(next)).toEqual(["hello"]);
  });

  it("bold on an empty selection puts the cursor between markers", () => {
    const state = stateOf("a  b", [2, 2]);
    const next = apply(state, toggleWrap(state, "**"));
    expect(withCursor(next)).toBe("a **|** b");
    expect(withCursor(apply(next, toggleWrap(next, "**")))).toBe("a | b");
  });

  it("wraps every range of a multi-selection", () => {
    const state = stateOf("one two three", [0, 3], [8, 13]);
    const next = apply(state, toggleWrap(state, "`"));
    expect(text(next)).toBe("`one` two `three`");
    expect(selected(next)).toEqual(["one", "three"]);
    expect(text(apply(next, toggleWrap(next, "`")))).toBe("one two three");
  });

  it("italic inside bold adds a marker instead of breaking the bold", () => {
    const bold = stateOf("**hello**", [2, 7]);
    const both = apply(bold, toggleWrap(bold, "*"));
    expect(text(both)).toBe("***hello***");
    expect(text(apply(both, toggleWrap(both, "*")))).toBe("**hello**");
    expect(text(apply(both, toggleWrap(both, "**")))).toBe("*hello*");
  });

  it("bold inside italic adds its own markers", () => {
    const state = stateOf("*hello*", [1, 6]);
    expect(text(apply(state, toggleWrap(state, "**")))).toBe("***hello***");
  });

  it("does not take the markers of two words for one pair", () => {
    const state = stateOf("*a* and *b*", [0, 11]);
    const next = apply(state, toggleWrap(state, "*"));
    expect(text(next)).toBe("**a* and *b**");
    expect(text(apply(state, toggleWrap(state, "`")))).toBe("`*a* and *b*`");
  });

  it.each([
    ["**", "**a * b**", "a * b"],
    ["**", "**a *i* b**", "a *i* b"],
    ["**", "**a ** b**", "a ** b"],
    ["**", "**a \\*\\* b**", "a \\*\\* b"],
    ["*", "*a **b** c*", "a **b** c"],
    ["*", "*2 * 3*", "2 * 3"],
    ["`", "``a ` b``", "a ` b"],
  ] as const)("%s comes off all of %s", (marker, wrapped, plain) => {
    const all = stateOf(wrapped, [0, wrapped.length]);
    const next = apply(all, toggleWrap(all, marker));
    expect(text(next)).toBe(plain);
    expect(selected(next)).toEqual([plain]);
    const size = (wrapped.length - plain.length) / 2;
    const inner = stateOf(wrapped, [size, wrapped.length - size]);
    expect(text(apply(inner, toggleWrap(inner, marker)))).toBe(plain);
  });

  it.each([
    ["**", "**a** or **b**"],
    ["*", "*a* or *b*"],
    ["`", "`a` or `b`"],
  ] as const)("%s does not take the ends of two pairs for one: %s", (marker, doc) => {
    const size = marker.length;
    const all = stateOf(doc, [0, doc.length]);
    expect(text(apply(all, toggleWrap(all, marker)))).toBe(marker + doc + marker);
    const inner = stateOf(doc, [size, doc.length - size]);
    expect(text(apply(inner, toggleWrap(inner, marker)))).toBe(marker + doc + marker);
  });

  it.each([
    ["`", "`a`|`b`", "`a``|``b`"],
    ["**", "**a**|**b**", "**a****|****b**"],
    ["*", "*a*|*b*", "*a**|**b*"],
  ] as const)("%s between two pairs adds an empty pair and leaves both alone", (marker, before, after) => {
    const at = before.indexOf("|");
    const state = stateOf(before.replace("|", ""), [at, at]);
    expect(withCursor(apply(state, toggleWrap(state, marker)))).toBe(after);
  });

  it("leaves two pairs around a selected word alone", () => {
    const state = stateOf("`a`x`b`", [3, 4]);
    expect(text(apply(state, toggleWrap(state, "`")))).toBe("`a``x``b`");
  });

  it.each([
    ["* item *|*", "*", "* item |"],
    ["2*3 *|*", "*", "2*3 |"],
    ["**a** **|**", "**", "**a** |"],
    ["``|``", "`", "|"],
  ] as const)("takes the empty pair away: %s", (before, marker, after) => {
    const at = before.indexOf("|");
    const state = stateOf(before.replace("|", ""), [at, at]);
    expect(withCursor(apply(state, toggleWrap(state, marker)))).toBe(after);
  });

  // "**hello **" is not bold in Markdown.
  it("leaves spaces at the ends of the selection outside the markers", () => {
    const state = stateOf("say hello now", [3, 10]);
    const next = apply(state, toggleWrap(state, "**"));
    expect(text(next)).toBe("say **hello** now");
    expect(selected(next)).toEqual(["hello"]);
  });
});

describe("insertLink", () => {
  it("link selects url", () => {
    const state = stateOf("see docs here", [4, 8]);
    const next = apply(state, insertLink(state));
    expect(text(next)).toBe("see [docs](url) here");
    expect(selected(next)).toEqual(["url"]);
  });

  it("an empty selection puts the cursor in the brackets", () => {
    const state = stateOf("see ", [4, 4]);
    expect(withCursor(apply(state, insertLink(state)))).toBe("see [|](url)");
  });
});

describe("setHeading", () => {
  const heading = (state: EditorState, level: 1 | 2 | 3) => apply(state, setHeading(state, level));

  it("adds the prefix and keeps the cursor with its text", () => {
    expect(withCursor(heading(stateOf("Title", [0, 0]), 2))).toBe("## |Title");
    expect(withCursor(heading(stateOf("Title", [5, 5]), 1))).toBe("# Title|");
  });

  it("heading 2 replaces an existing heading 3", () => {
    expect(text(heading(stateOf("a\n### Title\nb", [8, 8]), 2))).toBe("a\n## Title\nb");
  });

  it("heading 2 on a heading 2 removes it", () => {
    expect(text(heading(stateOf("a\n## Title\nb", [6, 6]), 2))).toBe("a\nTitle\nb");
  });

  it("sets every selected line that has text, once", () => {
    const state = stateOf("one\n\n# two\nthree", [0, 1], [2, 14]);
    const next = heading(state, 1);
    expect(text(next)).toBe("# one\n\n# two\n# three");
    expect(text(heading(next, 1))).toBe("one\n\ntwo\nthree");
  });

  it("does not touch the line a selection only ends in front of", () => {
    expect(text(heading(stateOf("one\ntwo", [0, 4]), 3))).toBe("### one\ntwo");
  });

  it("starts a heading on an empty line", () => {
    expect(withCursor(heading(stateOf("", [0, 0]), 3))).toBe("### |");
  });

  it("does not take a hashtag for a heading", () => {
    expect(text(heading(stateOf("#tag", [1, 1]), 2))).toBe("## #tag");
  });
});

it("commands never touch text outside the selection", () => {
  const before = "\tindented\t \ntrailing   \n";
  const after = "\n\n\t* list  \n  end \t";
  const state = stateOf(`${before}word${after}`, [before.length, before.length + 4]);
  const specs = [toggleWrap(state, "**"), toggleWrap(state, "*"), toggleWrap(state, "`"), insertLink(state), setHeading(state, 2)];
  for (const spec of specs) {
    const next = text(apply(state, spec));
    expect(next.startsWith(before)).toBe(true);
    expect(next.endsWith(after)).toBe(true);
  }
});

describe("MARKDOWN_KEYMAP", () => {
  let view: EditorView;
  afterEach(() => view.destroy());

  const press = (key: string, code: number, altKey = false) =>
    runScopeHandlers(view, new KeyboardEvent("keydown", { key, keyCode: code, ctrlKey: true, altKey } as KeyboardEventInit), "editor");

  it.each([
    ["b", 66, false, "**word**"],
    ["i", 73, false, "*word*"],
    ["k", 75, false, "[word](url)"],
    ["e", 69, false, "`word`"],
    ["1", 49, true, "# word"],
    ["2", 50, true, "## word"],
    ["3", 51, true, "### word"],
  ])("Ctrl with %s", (key, code, altKey, expected) => {
    view = new EditorView({ doc: "word", selection: { anchor: 0, head: 4 }, extensions: keymap.of(MARKDOWN_KEYMAP) });
    expect(press(key, code, altKey)).toBe(true);
    expect(text(view.state)).toBe(expected);
  });
});
