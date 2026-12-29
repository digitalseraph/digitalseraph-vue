import { defaultKeymap, history, historyKeymap, indentWithTab } from "@codemirror/commands";
import { markdown, markdownKeymap, pasteURLAsLink } from "@codemirror/lang-markdown";
import { search, searchKeymap } from "@codemirror/search";
import { EditorState, Prec } from "@codemirror/state";
import { EditorView, dropCursor, keymap } from "@codemirror/view";
import { adminEditorTheme, adminHighlight } from "./editorTheme";
import { createImageUploads, type ImageUploadOptions } from "./imageUploads";
import { MARKDOWN_KEYMAP, runMarkdownCommand, type MarkdownCommand } from "./markdownCommands";

// The only way into CodeMirror. Import it on demand, so it stays in a chunk of its own.

export interface MarkdownEditorOptions extends ImageUploadOptions {
  parent: Element;
  value: string;
  /** The accessible name of the text. */
  label: string;
  /** The id of the element that describes how to leave the editor. */
  describedBy: string;
  /** Every change except a text loaded with `setText`, unless that text gets a finished image. */
  onChange: (text: string) => void;
}

export interface MarkdownEditorHandle {
  view: EditorView;
  /** Loads a text, with a new undo history. Does nothing when it is the text already there. */
  setText(value: string): void;
  /** Applies a command to the selection and returns the focus to the text. */
  run(command: MarkdownCommand): void;
  destroy(): void;
}

/** CodeMirror's own wording is in lower case. */
const PHRASES = {
  next: "Next",
  previous: "Previous",
  all: "Select all",
  "match case": "Match case",
  regexp: "Regular expression",
  "by word": "Whole word",
  replace: "Replace",
  "replace all": "Replace all",
  close: "Close",
  go: "Go",
};

/** How long Tab leaves the editor after Escape, as in CodeMirror. */
const TAB_LEAVES_MS = 2000;

/**
 * Escape lets the next Tab leave the editor. CodeMirror does this only when Escape has no other work, such as closing
 * the search. This runs first and returns false, so that work is still done.
 */
const escapeFreesTab = Prec.highest(
  keymap.of([
    {
      key: "Escape",
      run: (view) => {
        view.setTabFocusMode(TAB_LEAVES_MS);
        return false;
      },
    },
  ]),
);

/** Markdown without the extras of `markdown()`: they close HTML tags, and the site shows those as text. */
const markdownSupport = [markdown().language, pasteURLAsLink];

/** The editor holds line breaks as \n only, so a text with others would never equal its own. */
const asEditorText = (value: string): string => value.replace(/\r\n?/g, "\n");

export function createMarkdownEditor(options: MarkdownEditorOptions): MarkdownEditorHandle {
  const uploads = createImageUploads(options);
  const extensions = [
    history(),
    escapeFreesTab,
    keymap.of([...MARKDOWN_KEYMAP, ...markdownKeymap, ...searchKeymap, ...historyKeymap, ...defaultKeymap, indentWithTab]),
    search({ top: true }),
    markdownSupport,
    dropCursor(),
    EditorView.lineWrapping,
    adminEditorTheme,
    adminHighlight,
    EditorState.phrases.of(PHRASES),
    // tabindex changes nothing for the keyboard. Accessibility checkers do not count editable text as focusable without it.
    EditorView.contentAttributes.of({
      "aria-label": options.label,
      "aria-describedby": options.describedBy,
      spellcheck: "true",
      tabindex: "0",
    }),
    uploads.extension,
    EditorView.updateListener.of(({ docChanged, view }) => {
      // An undo can bring back the placeholder of a finished upload. Settling it is a change of its own, which reports.
      if (docChanged && !uploads.settle(view)) options.onChange(view.state.doc.toString());
    }),
  ];
  const stateFor = (doc: string) => EditorState.create({ doc, extensions });
  const view = new EditorView({ state: stateFor(options.value), parent: options.parent });

  return {
    view,
    setText(value) {
      if (asEditorText(value) === view.state.doc.toString()) return;
      view.setState(stateFor(value));
      // A saved draft can hold the placeholder of an upload that has finished since. Reports only when it does.
      uploads.settle(view);
    },
    run(command) {
      runMarkdownCommand(view, command);
      view.focus();
    },
    destroy() {
      uploads.close();
      view.destroy();
    },
  };
}
