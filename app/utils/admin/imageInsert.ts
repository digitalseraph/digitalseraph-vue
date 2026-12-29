// The text side of an image upload. No CodeMirror here, so a page can use it without loading the editor.

/** Characters that could end the brackets around a name or start other Markdown. An underscore inside a word cannot. */
const MARKDOWN_CHARS = /[\\[\]`*<>&~!^$]|(?<![\p{L}\p{N}])_|_(?![\p{L}\p{N}])/gu;
/** The address of any placeholder, with an id as `uploadId` makes it. */
const UPLOAD_ADDRESS = /#upload-[0-9a-f]{8}(?![\w-])/;

const escapeMarkdown = (text: string): string => text.replace(MARKDOWN_CHARS, "\\$&");
const onOneLine = (text: string): string => text.replace(/\s+/g, " ").trim();

/** The images among the files of a paste or a drop, by the type the browser gives them; the server checks the bytes. */
export function imageFiles(data: DataTransfer | null): File[] {
  return [...(data?.files ?? [])].filter((file) => file.type.startsWith("image/"));
}

/**
 * The images to upload from a paste. Word processors and spreadsheets add a picture of the copied text, so real
 * text wins over an image. File managers add the name or path of the copied file, which is not real text.
 */
export function pastedImages(data: DataTransfer | null): File[] {
  const names = [...(data?.files ?? [])].flatMap(({ name }) => [name, encodeURI(name)]);
  const lines = (data?.getData("text/plain") ?? "").split(/[\r\n]+/).filter((line) => line.trim());
  return lines.every((line) => names.some((name) => line.endsWith(name))) ? imageFiles(data) : [];
}

/** What an image says until the author describes it: its file name without the extension. */
export const altText = (fileName: string): string => onOneLine(fileName.replace(/\.[^.]*$/, "")) || "image";

export const imageMarkdown = (alt: string, url: string): string => `![${escapeMarkdown(alt)}](${url})`;

/** Eight hex characters: short enough to read past, long enough to appear nowhere else in a text. */
export const uploadId = (): string => crypto.randomUUID().slice(0, 8);

export const uploadAddress = (id: string): string => `#upload-${id}`;

/** What a placeholder says in its brackets, in front of the file name and with it. */
export const UPLOADING = "Uploading ";
export const uploadLabel = (name: string): string => `${UPLOADING}${escapeMarkdown(onOneLine(name))}`;

/** Holds the place of an image until its upload is done. */
export const uploadPlaceholder = (name: string, id: string): string => `![${uploadLabel(name)}](${uploadAddress(id)})`;

/** Whether an upload in this text has not finished. Such a text can be saved as a draft, but not published. */
export const hasUploadPlaceholder = (text: string): boolean => UPLOAD_ADDRESS.test(text);

/** Every place where `part` is in the text. */
export function occurrences(text: string, part: string): { from: number; to: number }[] {
  const found: { from: number; to: number }[] = [];
  for (let from = text.indexOf(part); from !== -1; from = text.indexOf(part, from + part.length)) {
    found.push({ from, to: from + part.length });
  }
  return found;
}
