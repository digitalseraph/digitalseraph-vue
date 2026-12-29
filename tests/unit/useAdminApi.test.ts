// @vitest-environment nuxt
import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from "vitest";
import { createError, getQuery, readBody, readRawBody, setResponseStatus, type H3Event } from "h3";
import { registerEndpoint } from "@nuxt/test-utils/runtime";
import { refPath, statusOf, useAdminApi } from "~/composables/useAdminApi";
import type { EditableItem, SaveDraftInput } from "#shared/types/admin";
import { safeAdminRedirect } from "../../server/utils/adminPaths";

type Method = "GET" | "POST" | "PUT" | "DELETE";
type Call = { route: string; token: string | null; body?: unknown };
type Handler = (event: H3Event) => unknown;

const NEW_ITEM = { title: "Hello", today: "2026-03-01" };
const POST_REF = { type: "writing", slug: "2099-01-01-hello" } as const;
const POST_PATH = "writing/2099-01-01-hello";
const ITEM: EditableItem = {
  ref: POST_REF,
  status: "draft",
  data: { title: "Hello" },
  bodyMd: "Hi",
  hasDraft: true,
  neverPublished: true,
  draftUpdatedAt: 5,
  publishedAt: null,
};
const INPUT: SaveDraftInput = { data: { title: "Hello" }, bodyMd: "Hi", base: 5, basePublishedAt: null };
const ISSUES = [{ path: ["bodyMd"], message: "Too deep" }];

const PUT_DRAFT = `PUT draft/${POST_PATH}`;
const DELETE_DRAFT = `DELETE draft/${POST_PATH}`;
const PUBLISH = `POST publish/${POST_PATH}`;
const CREATE_ITEM = `POST items/${POST_PATH}`;
const DELETE_ITEM = `DELETE items/${POST_PATH}`;

let calls: Call[] = [];
let answers: Record<string, Handler> = {};
let assign: Mock<Location["assign"]>;

/** Answers `route` as the test says; every call is recorded with its token and JSON body. */
function endpoint(method: Method, path: string) {
  const route = `${method} ${path}`;
  registerEndpoint(`/api/admin/${path}`, {
    method,
    handler: async (event) => {
      const hasJson = event.headers.get("content-type")?.startsWith("application/json");
      calls.push({ route, token: event.headers.get("x-csrf-token"), ...(hasJson ? { body: await readBody(event) } : {}) });
      const answer = answers[route];
      if (!answer) throw new Error(`no answer for ${route}`);
      return answer(event);
    },
  });
}

for (const path of ["session", "items", `items/${POST_PATH}`, "items/about"]) endpoint("GET", path);
for (const path of ["logout", "purge", "preview", "media", `items/${POST_PATH}`, `publish/${POST_PATH}`]) endpoint("POST", path);
for (const path of [`items/${POST_PATH}`, `draft/${POST_PATH}`]) endpoint("DELETE", path);
endpoint("PUT", `draft/${POST_PATH}`);

// The two ways the real handlers refuse: a thrown error, and `reply` with a body of its own.
const refuse = (statusCode: number): Handler => () => {
  throw createError({ statusCode });
};
const reply = (status: number, body: unknown): Handler => (event) => {
  setResponseStatus(event, status);
  return body;
};

const callsTo = (route: string) => calls.filter((call) => call.route === route);

beforeEach(async () => {
  answers = {
    "GET session": () => ({ login: "me", csrf: "token-1" }),
    [PUT_DRAFT]: () => ({ ok: true, draftUpdatedAt: 6, issues: [] }),
  };
  // Each test starts signed in, also after one that signed out, but with no session loaded.
  await useAdminApi().session();
  clearNuxtState("admin-session");
  calls = [];
  assign = vi.spyOn(window.location, "assign").mockImplementation(() => {});
  window.history.replaceState(null, "", "/admin");
});

afterEach(() => {
  clearNuxtState("admin-session");
  vi.restoreAllMocks();
});

describe("refPath", () => {
  it.each([
    [{ type: "about" }, "about"],
    [{ type: "site" }, "site"],
    [{ type: "resume" }, "resume"],
    [{ type: "work", slug: "alpha" }, "work/alpha"],
    [POST_REF, POST_PATH],
  ] as const)("refPath maps refs to paths: %o", (ref, path) => {
    expect(refPath(ref)).toBe(path);
  });

  // The router decodes a slug, so `/admin/work/..%2Fsite` would otherwise open the site settings.
  it("keeps a slug with a slash in it one segment", () => {
    expect(refPath({ type: "work", slug: "../site" })).toBe("work/..%2Fsite");
  });
});

describe("the session", () => {
  it("fetches the session once", async () => {
    expect(await useAdminApi().session()).toEqual({ login: "me", csrf: "token-1" });
    await useAdminApi().session();
    await useAdminApi().saveDraft(POST_REF, INPUT);
    expect(callsTo("GET session")).toHaveLength(1);
  });

  it("shares one request between calls made at the same time", async () => {
    const api = useAdminApi();
    await Promise.all([api.session(), useAdminApi().session(), api.saveDraft(POST_REF, INPUT), api.saveDraft(POST_REF, INPUT)]);
    expect(callsTo("GET session")).toHaveLength(1);
    expect(callsTo(PUT_DRAFT)).toHaveLength(2);
  });

  it("does not remember a failed request", async () => {
    answers["GET session"] = refuse(503);
    await expect(useAdminApi().session()).rejects.toMatchObject({ statusCode: 503 });
    answers["GET session"] = () => ({ login: "me", csrf: "token-2" });
    expect(await useAdminApi().session()).toEqual({ login: "me", csrf: "token-2" });
  });

  it.each([401, 403])("a %i makes the next call fetch a new token, and the failed call is not sent again", async (status) => {
    const api = useAdminApi();
    answers[PUT_DRAFT] = refuse(status);
    await expect(api.saveDraft(POST_REF, INPUT)).rejects.toMatchObject({ statusCode: status });
    expect(callsTo(PUT_DRAFT)).toHaveLength(1);

    // Signed in again, in another tab.
    answers["GET session"] = () => ({ login: "me", csrf: "token-2" });
    answers[PUT_DRAFT] = () => ({ ok: true, draftUpdatedAt: 7, issues: [] });
    expect(await api.saveDraft(POST_REF, INPUT)).toEqual({ ok: true, draftUpdatedAt: 7, issues: [] });
    expect(callsTo(PUT_DRAFT).map((call) => call.token)).toEqual(["token-1", "token-2"]);
  });

  it("keeps the token after another failure", async () => {
    const api = useAdminApi();
    answers[PUT_DRAFT] = refuse(500);
    await expect(api.saveDraft(POST_REF, INPUT)).rejects.toMatchObject({ statusCode: 500 });
    await expect(api.saveDraft(POST_REF, INPUT)).rejects.toMatchObject({ statusCode: 500 });
    expect(callsTo("GET session")).toHaveLength(1);
  });
});

describe("the CSRF token", () => {
  it("sends the csrf token on PUT", async () => {
    await useAdminApi().saveDraft(POST_REF, INPUT);
    expect(callsTo(PUT_DRAFT)).toEqual([{ route: PUT_DRAFT, token: "token-1", body: INPUT }]);
  });

  it("sends it on every POST and DELETE, and on no GET", async () => {
    answers = {
      ...answers,
      "GET items": () => ({ work: [], writing: [] }),
      [`GET items/${POST_PATH}`]: () => ITEM,
      [CREATE_ITEM]: reply(201, ITEM),
      [DELETE_ITEM]: () => ({ ok: true, purge: null }),
      [DELETE_DRAFT]: () => ({ ok: true }),
      [PUBLISH]: () => ({ ok: true, publishedAt: 9, purge: "ok" }),
      "POST purge": () => ({ purge: "ok" }),
      "POST preview": () => ({ type: "minimark", value: [] }),
      "POST media": () => ({ key: "a.png", url: "/media/a.png" }),
      "POST logout": () => ({ ok: true }),
    };
    const api = useAdminApi();
    await api.lists();
    await api.item(POST_REF);
    await api.create("writing", POST_REF.slug, NEW_ITEM);
    await api.remove("writing", POST_REF.slug);
    await api.discard(POST_REF, 5);
    await api.publish(POST_REF, 5);
    await api.purge();
    await api.preview("Hi");
    await api.upload(new Blob(["x"], { type: "image/png" }));
    await api.signOut();

    const isRead = (call: Call) => call.route.startsWith("GET ");
    const writes = calls.filter((call) => !isRead(call));
    expect(new Set(calls.filter(isRead).map((call) => call.token))).toEqual(new Set([null]));
    expect(writes).toHaveLength(8);
    expect(new Set(writes.map((call) => call.token))).toEqual(new Set(["token-1"]));
  });

  it("sends no write when there is no session to take the token from", async () => {
    answers["GET session"] = refuse(503);
    await expect(useAdminApi().saveDraft(POST_REF, INPUT)).rejects.toMatchObject({ statusCode: 503 });
    expect(callsTo(PUT_DRAFT)).toEqual([]);
  });
});

describe("a 401", () => {
  it("redirects to sign-in on 401", async () => {
    window.history.replaceState(null, "", "/admin/work/x");
    answers["GET items"] = refuse(401);
    await expect(useAdminApi().lists()).rejects.toMatchObject({ statusCode: 401 });
    expect(assign.mock.calls).toEqual([["/admin/auth/login?redirect=%2Fadmin%2Fwork%2Fx"]]);
  });

  it("sends a path that the server accepts, without the query", async () => {
    window.history.replaceState(null, "", "/admin/work/x?tab=1#body");
    answers["GET items"] = refuse(401);
    await expect(useAdminApi().lists()).rejects.toThrow();
    const sent = new URL(String(assign.mock.calls[0]![0]), "http://localhost").searchParams.get("redirect");
    expect(sent).toBe("/admin/work/x");
    expect(safeAdminRedirect(sent)).toBe("/admin/work/x");
  });

  it("redirects when the token request is the one refused", async () => {
    answers["GET session"] = refuse(401);
    await expect(useAdminApi().saveDraft(POST_REF, INPUT)).rejects.toMatchObject({ statusCode: 401 });
    expect(assign).toHaveBeenCalledTimes(1);
  });

  it("redirects once for calls that fail together", async () => {
    answers["GET items"] = refuse(401);
    answers["GET items/about"] = refuse(401);
    answers[PUT_DRAFT] = refuse(401);
    const api = useAdminApi();
    await Promise.allSettled([api.lists(), api.item({ type: "about" }), api.saveDraft(POST_REF, INPUT)]);
    expect(assign).toHaveBeenCalledTimes(1);
  });

  // The author can answer the browser's question with "stay".
  it("redirects again for a later call", async () => {
    answers["GET items"] = refuse(401);
    const api = useAdminApi();
    await expect(api.lists()).rejects.toThrow();
    await expect(api.lists()).rejects.toThrow();
    expect(assign).toHaveBeenCalledTimes(2);
  });

  it.each([403, 404, 500])("a %i does not redirect", async (status) => {
    answers["GET items"] = refuse(status);
    await expect(useAdminApi().lists()).rejects.toMatchObject({ statusCode: status });
    expect(assign).not.toHaveBeenCalled();
  });
});

describe("items", () => {
  it("reads the lists and one item", async () => {
    const about = { ...ITEM, ref: { type: "about" } };
    answers["GET items"] = () => ({ work: [], writing: [] });
    answers["GET items/about"] = () => about;
    expect(await useAdminApi().lists()).toEqual({ work: [], writing: [] });
    expect(await useAdminApi().item({ type: "about" })).toEqual(about);
  });

  it("creates an item with its title and the author's date, and returns it", async () => {
    answers[CREATE_ITEM] = reply(201, ITEM);
    expect(await useAdminApi().create("writing", POST_REF.slug, NEW_ITEM)).toEqual(ITEM);
    expect(callsTo(CREATE_ITEM)[0]!.body).toEqual({ title: "Hello", today: "2026-03-01" });
  });

  it("throws the 409 of a slug that is taken", async () => {
    answers[CREATE_ITEM] = reply(409, { ok: false, reason: "exists" });
    await expect(useAdminApi().create("writing", POST_REF.slug, NEW_ITEM)).rejects.toMatchObject({ statusCode: 409 });
  });

  it("deletes an item and tells the caller that the purge failed", async () => {
    answers[DELETE_ITEM] = () => ({ ok: true, purge: "failed" });
    expect(await useAdminApi().remove("writing", POST_REF.slug)).toEqual({ ok: true, purge: "failed" });
  });

  it.each([404, 500])("throws a %i of a delete", async (status) => {
    answers[DELETE_ITEM] = refuse(status);
    await expect(useAdminApi().remove("writing", POST_REF.slug)).rejects.toMatchObject({ statusCode: status });
  });
});

describe("saveDraft", () => {
  it("returns the new stamp and the issues", async () => {
    answers[PUT_DRAFT] = () => ({ ok: true, draftUpdatedAt: 6, issues: ISSUES });
    expect(await useAdminApi().saveDraft(POST_REF, INPUT)).toEqual({ ok: true, draftUpdatedAt: 6, issues: ISSUES });
  });

  it("resolves a 409 save as conflict", async () => {
    answers[PUT_DRAFT] = reply(409, { ok: false, reason: "conflict" });
    expect(await useAdminApi().saveDraft(POST_REF, INPUT)).toEqual({ ok: false, reason: "conflict" });
  });

  it("resolves a 404 as not-found", async () => {
    answers[PUT_DRAFT] = reply(404, { ok: false, reason: "not-found" });
    expect(await useAdminApi().saveDraft(POST_REF, INPUT)).toEqual({ ok: false, reason: "not-found" });
  });

  it("throws for a body the server refuses", async () => {
    answers[PUT_DRAFT] = reply(400, { issues: [{ path: ["data"], message: "too long" }] });
    await expect(useAdminApi().saveDraft(POST_REF, INPUT)).rejects.toMatchObject({ statusCode: 400 });
  });
});

describe("discard", () => {
  it.each([
    [5, "5"],
    [null, "null"],
  ])("sends the base %s in the query and resolves ok", async (base, sent) => {
    let query: unknown;
    answers[DELETE_DRAFT] = (event) => {
      query = getQuery(event);
      return { ok: true };
    };
    expect(await useAdminApi().discard(POST_REF, base)).toBe("ok");
    expect(query).toEqual({ base: sent });
  });

  it("resolves a 409 discard as conflict", async () => {
    answers[DELETE_DRAFT] = reply(409, { ok: false, reason: "conflict" });
    expect(await useAdminApi().discard(POST_REF, 5)).toBe("conflict");
  });

  it.each([400, 404, 500])("throws for a %i", async (status) => {
    answers[DELETE_DRAFT] = refuse(status);
    await expect(useAdminApi().discard(POST_REF, 5)).rejects.toMatchObject({ statusCode: status });
  });
});

describe("publish and purge", () => {
  it("publishes with the base and returns the answer", async () => {
    answers[PUBLISH] = () => ({ ok: true, publishedAt: 9, purge: "not-configured" });
    expect(await useAdminApi().publish(POST_REF, 5)).toEqual({ ok: true, publishedAt: 9, purge: "not-configured" });
    expect(callsTo(PUBLISH)[0]!.body).toEqual({ base: 5 });
  });

  it("resolves a 422 with its issues", async () => {
    answers[PUBLISH] = reply(422, { issues: ISSUES });
    expect(await useAdminApi().publish(POST_REF, null)).toEqual({ ok: false, status: 422, issues: ISSUES });
  });

  it.each(["conflict", "no-draft"])("resolves a 409 with its reason, %s", async (reason) => {
    answers[PUBLISH] = reply(409, { ok: false, reason });
    expect(await useAdminApi().publish(POST_REF, 5)).toEqual({ ok: false, status: 409, reason });
  });

  it.each([401, 403, 404, 500])("resolves a %i, which has no reason", async (status) => {
    answers[PUBLISH] = refuse(status);
    expect(await useAdminApi().publish(POST_REF, 5)).toStrictEqual({ ok: false, status });
  });

  it("resolves the status of a refused token request", async () => {
    answers["GET session"] = refuse(401);
    expect(await useAdminApi().publish(POST_REF, 5)).toEqual({ ok: false, status: 401 });
    expect(callsTo(PUBLISH)).toEqual([]);
  });

  it("purge posts to /api/admin/purge", async () => {
    answers["POST purge"] = () => ({ purge: "failed" });
    expect(await useAdminApi().purge()).toEqual({ purge: "failed" });
    expect(callsTo("POST purge")).toHaveLength(1);
  });
});

describe("preview", () => {
  it("returns the rendered body", async () => {
    answers["POST preview"] = () => ({ type: "minimark", value: [["p", {}, "Hi"]] });
    expect(await useAdminApi().preview("Hi")).toEqual({ type: "minimark", value: [["p", {}, "Hi"]] });
    expect(callsTo("POST preview")[0]!.body).toEqual({ bodyMd: "Hi" });
  });

  // 422 is Markdown that cannot render, 400 is Markdown over the size limit.
  it.each([422, 400])("reports a %i preview as issues instead of throwing", async (status) => {
    answers["POST preview"] = reply(status, { issues: ISSUES });
    expect(await useAdminApi().preview("Hi")).toEqual({ ok: false, issues: ISSUES });
  });

  it("throws for an error without issues", async () => {
    answers["POST preview"] = refuse(500);
    await expect(useAdminApi().preview("Hi")).rejects.toMatchObject({ statusCode: 500 });
  });
});

describe("upload", () => {
  it("sends the raw bytes with the file's type", async () => {
    const bytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x00, 0xff]);
    let sent: { type: string | null; bytes: number[] } | undefined;
    answers["POST media"] = async (event) => {
      sent = { type: event.headers.get("content-type"), bytes: [...((await readRawBody(event, false)) ?? [])] };
      return { key: "a.png", url: "/media/a.png" };
    };
    expect(await useAdminApi().upload(new Blob([bytes], { type: "image/png" }))).toEqual({ key: "a.png", url: "/media/a.png" });
    expect(sent).toEqual({ type: "image/png", bytes: [...bytes] });
  });

  it.each([413, 415])("throws a %i", async (status) => {
    answers["POST media"] = refuse(status);
    await expect(useAdminApi().upload(new Blob(["x"]))).rejects.toMatchObject({ statusCode: status });
  });
});

describe("no answer at all", () => {
  it.each([
    ["saveDraft", () => useAdminApi().saveDraft(POST_REF, INPUT)],
    ["publish", () => useAdminApi().publish(POST_REF, 5)],
    ["discard", () => useAdminApi().discard(POST_REF, 5)],
    ["preview", () => useAdminApi().preview("Hi")],
    ["signOut", () => useAdminApi().signOut()],
  ])("%s throws", async (_name, call) => {
    // The browser's own error for a dropped connection.
    vi.spyOn(globalThis, "fetch").mockRejectedValue(new TypeError("Failed to fetch"));
    await expect(call()).rejects.toThrow("Failed to fetch");
    expect(assign).not.toHaveBeenCalled();
  });
});

describe("the time limit", () => {
  let limits: number[];
  let runOut: () => void;
  /** Rejects when the signal ends, at once when it has already, as fetch does. */
  const until = (signal: AbortSignal | null | undefined, reject: (reason: unknown) => void) => {
    if (signal?.aborted) reject(signal.reason);
    signal?.addEventListener("abort", () => reject(signal.reason));
  };
  /** An answer whose headers come and whose body does not. */
  const halfAnswer = (signal: AbortSignal | null | undefined) =>
    new Response(new ReadableStream({ start: (body) => void until(signal, (reason) => body.error(reason)) }), {
      headers: { "content-type": "application/json" },
    });
  const SESSION = { login: "me", csrf: "token-1" };

  beforeEach(async () => {
    await useAdminApi().session();
    limits = [];
    const controller = new AbortController();
    runOut = () => controller.abort(new DOMException("signal timed out", "TimeoutError"));
    vi.spyOn(AbortSignal, "timeout").mockImplementation((ms) => {
      limits.push(ms);
      return controller.signal;
    });
  });

  it.each([
    ["lists", 30_000, () => useAdminApi().lists()],
    ["item", 30_000, () => useAdminApi().item(POST_REF)],
    ["create", 30_000, () => useAdminApi().create("writing", "x", NEW_ITEM)],
    ["remove", 30_000, () => useAdminApi().remove("writing", "x")],
    ["saveDraft", 30_000, () => useAdminApi().saveDraft(POST_REF, INPUT)],
    ["publish", 30_000, () => useAdminApi().publish(POST_REF, 5)],
    ["discard", 30_000, () => useAdminApi().discard(POST_REF, 5)],
    ["purge", 30_000, () => useAdminApi().purge()],
    ["preview", 30_000, () => useAdminApi().preview("Hi")],
    ["upload", 300_000, () => useAdminApi().upload(new Blob(["x"]))],
  ] as const)("%s gives up after %i ms, as when no answer came", async (_name, ms, call) => {
    vi.spyOn(globalThis, "fetch").mockImplementation((_url, init) => new Promise((_, reject) => until(init?.signal, reject)));
    const failure = call().then(() => "answered", (error: unknown) => ({ status: statusOf(error) }));
    await vi.waitFor(() => expect(fetch).toHaveBeenCalledOnce());
    expect(limits).toEqual([ms]);
    runOut();
    expect(await failure).toEqual({ status: undefined });
    expect(assign).not.toHaveBeenCalled();
  });

  it("limits the session and the sign-out too", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation(async () => Response.json(SESSION));
    await useAdminApi().signOut();
    expect(limits).toEqual([30_000, 30_000]);
  });

  it("counts an answer that stops half way as none", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation(async (_url, init) => halfAnswer(init?.signal));
    const failure = useAdminApi().publish(POST_REF, 5).then(() => "answered", (error: unknown) => ({ status: statusOf(error) }));
    await vi.waitFor(() => expect(fetch).toHaveBeenCalledOnce());
    runOut();
    expect(await failure).toEqual({ status: undefined });
  });

  // $fetch sends a read a second time after a network error.
  it("covers the second try of a read", async () => {
    vi.spyOn(globalThis, "fetch")
      .mockRejectedValueOnce(new TypeError("Failed to fetch"))
      .mockImplementation((_url, init) => new Promise((_, reject) => until(init?.signal, reject)));
    const failure = useAdminApi().lists().then(() => "answered", (error: unknown) => ({ status: statusOf(error) }));
    await vi.waitFor(() => expect(fetch).toHaveBeenCalledTimes(2));
    expect(limits).toEqual([30_000]);
    runOut();
    expect(await failure).toEqual({ status: undefined });
  });
});

describe("signOut", () => {
  beforeEach(() => {
    answers["POST logout"] = () => ({ ok: true });
  });

  it("ends the session, forgets the token and loads the public site", async () => {
    await useAdminApi().session();
    await useAdminApi().signOut();
    expect(callsTo("POST logout")).toEqual([{ route: "POST logout", token: "token-1" }]);
    expect(assign.mock.calls).toEqual([["/"]]);

    answers["GET session"] = () => ({ login: "me", csrf: "token-2" });
    expect(await useAdminApi().session()).toEqual({ login: "me", csrf: "token-2" });
  });

  // The remembered token may be from before a sign-in in another tab.
  it("uses a fresh token", async () => {
    await useAdminApi().session();
    answers["GET session"] = () => ({ login: "me", csrf: "token-2" });
    await useAdminApi().signOut();
    expect(callsTo("POST logout").map((call) => call.token)).toEqual(["token-2"]);
  });

  it.each(["GET session", "POST logout"])("counts a 401 from %s as signed out", async (route) => {
    answers[route] = refuse(401);
    await useAdminApi().signOut();
    expect(assign.mock.calls).toEqual([["/"]]);
  });

  it.each([403, 500])("throws a %i and stays", async (status) => {
    answers["POST logout"] = refuse(status);
    await expect(useAdminApi().signOut()).rejects.toMatchObject({ statusCode: status });
    expect(assign).not.toHaveBeenCalled();
  });

  it.each([403, 500])("forgets the token after a %i", async (status) => {
    answers["POST logout"] = refuse(status);
    await expect(useAdminApi().signOut()).rejects.toMatchObject({ statusCode: status });
    answers["GET session"] = () => ({ login: "me", csrf: "token-2" });
    await useAdminApi().saveDraft(POST_REF, INPUT);
    expect(callsTo(PUT_DRAFT).map((call) => call.token)).toEqual(["token-2"]);
  });

  // An autosave that runs while the public site loads must not start a new sign-in.
  it("lets no later 401 take the page to sign-in", async () => {
    await useAdminApi().signOut();
    answers["GET session"] = refuse(401);
    await expect(useAdminApi().saveDraft(POST_REF, INPUT)).rejects.toMatchObject({ statusCode: 401 });
    expect(assign.mock.calls).toEqual([["/"]]);
  });

  it("redirects on a 401 again after a new sign-in", async () => {
    await useAdminApi().signOut();
    await useAdminApi().session();
    answers["GET items"] = refuse(401);
    await expect(useAdminApi().lists()).rejects.toThrow();
    expect(assign).toHaveBeenLastCalledWith("/admin/auth/login?redirect=%2Fadmin");
  });
});
