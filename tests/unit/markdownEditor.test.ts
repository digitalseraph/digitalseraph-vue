// @vitest-environment nuxt
import { undo } from "@codemirror/commands";
import { afterEach, describe, expect, it } from "vitest";
import { openEditor, type EditorHarness } from "./editorHarness";

let h: EditorHarness;
afterEach(() => h.close());

describe("the document", () => {
  it("reports what the author types", () => {
    h = openEditor("a");
    h.type("b", 1, 1);
    expect(h.changes.mock.calls).toEqual([["ab"]]);
  });

  it("does not report a loaded text", () => {
    h = openEditor("one");
    h.editor.setText("two");
    expect(h.text()).toBe("two");
    expect(h.changes).not.toHaveBeenCalled();
  });

  it("keeps the cursor when the same text comes back", () => {
    h = openEditor();
    h.type("typed");
    h.editor.setText("typed");
    expect(h.view.state.selection.main.head).toBe(5);
  });

  // The editor holds \n only, so "a\r\nb" never equals its text.
  it("takes a text with other line endings as the same text", () => {
    h = openEditor("a\r\nb\rc");
    expect(h.text()).toBe("a\nb\nc");
    const before = h.view.state;
    h.editor.setText("a\r\nb\rc");
    expect(h.view.state).toBe(before);
    expect(h.changes).not.toHaveBeenCalled();
  });

  it("undo does not go back past a loaded text", () => {
    h = openEditor("one");
    expect(undo(h.view)).toBe(false);
    h.type(" more", 3, 3);
    h.editor.setText("two");
    expect(undo(h.view)).toBe(false);
    expect(h.text()).toBe("two");
  });

  it("changes nothing the author wrote", () => {
    const text = "\ttab  \n\n\n* a\n  * b \n<b>x</b>\u00a0\u2028y\n";
    h = openEditor(text);
    expect(h.text()).toBe(text);
  });
});

describe("accessibility", () => {
  it("has a name and points at its hint", () => {
    h = openEditor();
    expect(h.view.contentDOM.getAttribute("role")).toBe("textbox");
    expect(h.view.contentDOM.getAttribute("aria-label")).toBe("Body");
    expect(h.view.contentDOM.getAttribute("aria-describedby")).toBe("hint");
  });

  it("Tab indents, and after Escape it is left to the browser", () => {
    h = openEditor("a");
    const goesOn = () => h.press("Tab", 9);
    expect(goesOn()).toBe(false);
    expect(h.text()).toBe("  a");
    h.press("Escape", 27);
    expect(goesOn()).toBe(true);
    expect(h.text()).toBe("  a");
  });
});

describe("leaving with Escape, then Tab", () => {
  /** Whether Tab was left to the browser, which moves the focus on. */
  const leaves = () => {
    h.press("Escape", 27);
    return h.press("Tab", 9);
  };

  it("works while text is selected", () => {
    h = openEditor("one two");
    h.view.dispatch({ selection: { anchor: 0, head: 3 } });
    expect(leaves()).toBe(true);
    expect(h.text()).toBe("one two");
  });

  it("works while the search is open", () => {
    h = openEditor("one two");
    h.press("f", 70, { ctrlKey: true });
    expect(h.parent.querySelector(".cm-search")).not.toBeNull();
    expect(leaves()).toBe(true);
    expect(h.text()).toBe("one two");
    // Escape still does its own work.
    expect(h.parent.querySelector(".cm-search")).toBeNull();
  });
});

describe("typing Markdown", () => {
  it.each(["<div>", "<b>x</", "<script>"])("adds nothing to %s", (typed) => {
    h = openEditor();
    for (const c of typed) h.key(c);
    expect(h.text()).toBe(typed);
  });

  it("Enter continues a list and numbers the rest again", () => {
    h = openEditor("1. a\n2. b");
    h.view.dispatch({ selection: { anchor: 4 } });
    h.press("Enter", 13);
    expect(h.text()).toBe("1. a\n2. \n3. b");
  });

  it("Backspace takes the list marker away", () => {
    h = openEditor("- a\n- ");
    h.view.dispatch({ selection: { anchor: 6 } });
    h.press("Backspace", 8);
    expect(h.text()).toBe("- a\n  ");
  });

  it("a pasted address becomes the link of the selected text", () => {
    h = openEditor("docs");
    h.view.dispatch({ selection: { anchor: 0, head: 4 } });
    h.paste([], "https://example.com/a");
    expect(h.text()).toBe("[docs](https://example.com/a)");
  });

  it("has the spelling checked", () => {
    h = openEditor();
    expect(h.view.contentDOM.getAttribute("spellcheck")).toBe("true");
  });
});

describe("commands", () => {
  it("a shortcut wins over the default for the same key", () => {
    h = openEditor("one word");
    h.view.dispatch({ selection: { anchor: 4, head: 8 } });
    h.press("i", 73, { ctrlKey: true });
    expect(h.text()).toBe("one *word*");
  });

  it("run applies a command to the selection and returns the focus", () => {
    h = openEditor("word");
    h.view.dispatch({ selection: { anchor: 0, head: 4 } });
    h.editor.run("bold");
    expect(h.text()).toBe("**word**");
    expect(document.activeElement).toBe(h.view.contentDOM);
  });

  it("opens the search with labels in sentence case", () => {
    h = openEditor("word");
    h.press("f", 70, { ctrlKey: true });
    const panel = h.parent.querySelector(".cm-panels-top .cm-search")!;
    const labels = [...panel.querySelectorAll("button, label")].map((e) => e.getAttribute("aria-label") ?? e.textContent);
    expect(labels).toEqual(["Next", "Previous", "Select all", "Match case", "Regular expression", "Whole word", "Replace", "Replace all", "Close"]);
  });
});
