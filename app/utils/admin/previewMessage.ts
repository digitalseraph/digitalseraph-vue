import type { PreviewMessage, PreviewView } from "#shared/types/admin";
import { isThemeId } from "#shared/themeIds";

export type Preview = Extract<PreviewMessage, { type: "preview" }>;
type Failure = Extract<PreviewMessage, { type: "failed" }>;

const VIEWS: readonly unknown[] = ["post", "workDetail", "about"] satisfies PreviewView[];
const MODES: readonly unknown[] = ["dark", "light"] satisfies Preview["mode"][];
const REASONS: readonly unknown[] = ["theme", "view"] satisfies Failure["reason"][];

const isObject = (value: unknown): value is object => typeof value === "object" && value !== null;

/** Whether the framed page can show this message. */
export function isPreview(message: PreviewMessage): message is Preview {
  if (message.type !== "preview") return false;
  return isThemeId(message.theme) && VIEWS.includes(message.view) && MODES.includes(message.mode) && isObject(message.props);
}

/** Whether this is a failure that the pane can name. */
export function isFailure(message: PreviewMessage): message is Failure {
  return message.type === "failed" && isThemeId(message.theme) && REASONS.includes(message.reason);
}
