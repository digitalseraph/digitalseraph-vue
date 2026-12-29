import type { PreviewMessage, PreviewView } from "#shared/types/admin";
import { isThemeId } from "#shared/themeIds";

export type Preview = Extract<PreviewMessage, { type: "preview" }>;

const VIEWS: readonly unknown[] = ["post", "workDetail", "about"] satisfies PreviewView[];
const MODES: readonly unknown[] = ["dark", "light"] satisfies Preview["mode"][];

const isObject = (value: unknown): value is object => typeof value === "object" && value !== null;

/** Whether the framed page can show this message. */
export function isPreview(message: PreviewMessage): message is Preview {
  if (message.type !== "preview") return false;
  return isThemeId(message.theme) && VIEWS.includes(message.view) && MODES.includes(message.mode) && isObject(message.props);
}
