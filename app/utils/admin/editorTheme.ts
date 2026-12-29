import { HighlightStyle, syntaxHighlighting } from "@codemirror/language";
import type { Extension } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { tags } from "@lezer/highlight";

// Colours are the admin's custom properties, so a switch between dark and light needs no new theme.
// tests/unit/editorTheme.test.ts measures each one.
const accent = "var(--admin-accent)";
const muted = "var(--admin-muted)";
const text = "var(--admin-text)";

/**
 * Marks and addresses step back, headings and bold stand out by weight, links and code are the only colour.
 * A list shows by its marks. A later rule wins, so a link in a quote still looks like a link.
 */
export const adminHighlightStyle = HighlightStyle.define([
  { tag: tags.quote, color: muted },
  { tag: tags.heading, color: text, fontWeight: "700" },
  { tag: tags.strong, fontWeight: "700" },
  { tag: tags.emphasis, fontStyle: "italic" },
  { tag: tags.link, color: accent, textDecoration: "underline", textUnderlineOffset: "0.25em" },
  { tag: tags.monospace, color: accent },
  {
    tag: [tags.processingInstruction, tags.url, tags.labelName, tags.contentSeparator, tags.comment, tags.escape],
    color: muted,
    fontWeight: "400",
    textDecoration: "none",
  },
]);

export const adminHighlight: Extension = syntaxHighlighting(adminHighlightStyle);

const control = {
  minHeight: "var(--admin-target)",
  margin: "0.125rem 1rem 0.125rem 0",
  verticalAlign: "middle",
  fontFamily: "var(--font-mono)",
  fontSize: "var(--text-mono)",
};

export const adminEditorTheme: Extension = EditorView.theme({
  "&": { maxHeight: "var(--admin-editor-height)", backgroundColor: "var(--admin-panel)", color: "var(--admin-text)" },
  "&.cm-focused": { outline: "2px solid var(--admin-focus)", outlineOffset: "-1px" },
  ".cm-scroller": { overflow: "auto", fontFamily: "var(--font-mono)", lineHeight: "1.6" },
  ".cm-content": { minHeight: "var(--admin-editor-min-height)", padding: "0.75rem 0", caretColor: "var(--admin-text)" },
  ".cm-line": { padding: "0 0.75rem" },
  ".cm-content ::selection, .cm-content::selection": { backgroundColor: "var(--admin-muted)", color: "var(--admin-bg)" },
  ".cm-dropCursor": { borderLeft: "2px solid var(--admin-accent)" },
  ".cm-specialChar": { color: "var(--admin-danger)" },

  // The panels of the search (Mod-f) and of "go to line" (Mod-Alt-g).
  ".cm-panels": { backgroundColor: "var(--admin-panel)", color: "var(--admin-text)" },
  ".cm-panels.cm-panels-top": { borderBottom: "1px solid var(--admin-line)" },
  ".cm-panels.cm-panels-bottom": { borderTop: "1px solid var(--admin-line)" },
  // Rows of inline controls, because CodeMirror separates find from replace with a line break.
  ".cm-panel.cm-search, .cm-panel.cm-dialog": { padding: "0.25rem 2.5rem 0.25rem 0.75rem" },
  ".cm-panels .cm-panel .cm-textfield": {
    ...control,
    width: "12rem",
    padding: "0 0.5rem",
    border: "1px solid var(--admin-field-line)",
    borderRadius: "var(--radius-sm)",
    backgroundColor: "var(--admin-bg)",
    color: "var(--admin-text)",
  },
  ".cm-panels .cm-panel .cm-button": {
    ...control,
    padding: "0",
    border: "none",
    backgroundColor: "transparent",
    backgroundImage: "none",
    color: "var(--admin-accent)",
    textDecoration: "underline",
    textUnderlineOffset: "0.25em",
    cursor: "pointer",
  },
  ".cm-panel.cm-search label, .cm-panel.cm-dialog label": {
    ...control,
    display: "inline-flex",
    alignItems: "center",
    gap: "0.375rem",
    color: "var(--admin-muted)",
  },
  ".cm-panel.cm-search input[type=checkbox]": { margin: "0", accentColor: "var(--admin-accent)" },
  ".cm-panel.cm-search [name=close], .cm-panel .cm-dialog-close": {
    top: "0.25rem",
    right: "0.25rem",
    width: "var(--admin-target)",
    height: "var(--admin-target)",
    color: "var(--admin-muted)",
    fontSize: "1.25rem",
    cursor: "pointer",
  },
  ".cm-searchMatch": { backgroundColor: "transparent", outline: "1px solid var(--admin-warning)" },
  ".cm-searchMatch.cm-searchMatch-selected, .cm-searchMatch-selected span": {
    backgroundColor: "var(--admin-warning)",
    color: "var(--admin-bg)",
  },
});
