import type { PublishStatus } from "../../server/db/schema";
import type { ThemeId } from "../themeIds";
import type { ContentRef } from "./content";

/** What the admin UI knows about its session: `csrf` goes in the x-csrf-token header of every write. */
export type AdminSessionInfo = { login: string; csrf: string };

export type Issue = { path: (string | number)[]; message: string };

/** `title` is the draft's, else the published one, else the slug; `date` is a post's date or a project's year. */
export type AdminListItem = {
  slug: string;
  title: string;
  status: PublishStatus;
  hasDraft: boolean;
  date: string | null;
  draftUpdatedAt: number | null;
  publishedAt: number | null;
};

/** Never-published items first, then writing by date and work by year, newest first. */
export type AdminLists = { work: AdminListItem[]; writing: AdminListItem[] };

/** `data` and `bodyMd` are the draft's when one exists, else rebuilt from the published columns. */
export type EditableItem = {
  ref: ContentRef;
  status: PublishStatus;
  data: Record<string, unknown>;
  bodyMd: string | null;
  hasDraft: boolean;
  neverPublished: boolean;
  draftUpdatedAt: number | null;
  publishedAt: number | null;
};

/** `base` and `basePublishedAt` are the stamps the editor loaded; a change in either is a conflict. */
export type SaveDraftInput = {
  data: Record<string, unknown>;
  bodyMd?: string;
  base: number | null;
  basePublishedAt: number | null;
};

export type SaveDraftResult =
  | { ok: true; draftUpdatedAt: number; issues: Issue[] }
  | { ok: false; reason: "conflict" | "not-found" };

export type PublishResponse = { ok: true; publishedAt: number; purge: "ok" | "not-configured" | "failed" };

/** Body of a publish's 409: the stamp was not the draft's, or the item has no draft to publish. */
export type PublishRefusal = { ok: false; reason: "conflict" | "no-draft" };

export type PurgeResponse = { purge: PublishResponse["purge"] };

/** `purge` is null when the item was never published, so there was nothing to purge. */
export type DeleteResponse = { ok: true; purge: PublishResponse["purge"] | null };

export type UploadResult = { key: string; url: string };

export type PreviewView = "post" | "workDetail" | "about";

/**
 * What the editor and the page it frames say to each other. The editor sends "preview", the page the others: "ready"
 * once it listens, then "shown" or "failed" for the newest preview only. After a "theme" failure the last preview is
 * still there. A "view" failure leaves nothing to look at, and can follow "shown" when a part of the page loads late.
 * "save" is the author's Ctrl+S while the focus is in the page.
 */
export type PreviewMessage =
  | { type: "preview"; view: PreviewView; theme: ThemeId; mode: "dark" | "light"; props: Record<string, unknown> }
  | { type: "ready" }
  | { type: "shown" }
  | { type: "failed"; reason: "theme" | "view"; theme: ThemeId }
  | { type: "save" };
