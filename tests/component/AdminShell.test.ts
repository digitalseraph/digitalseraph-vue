// @vitest-environment nuxt
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createError } from "h3";
import { Window } from "happy-dom";
import { mountSuspended, registerEndpoint } from "@nuxt/test-utils/runtime";
import AdminShell from "~/components/admin/AdminShell.vue";
import { useThemeStore } from "~/stores/theme";
import { THEME_PENDING_CLASS } from "~/themes/headScript";

const root = document.documentElement;
let sessionStatus = 200;
let logoutStatus = 200;
let logoutTokens: (string | null)[] = [];

registerEndpoint("/api/admin/session", () => {
  if (sessionStatus !== 200) throw createError({ statusCode: sessionStatus });
  return { login: "me", csrf: "csrf-token" };
});
registerEndpoint("/api/admin/logout", {
  method: "POST",
  handler: (event) => {
    logoutTokens.push(event.headers.get("x-csrf-token"));
    if (logoutStatus !== 200) throw createError({ statusCode: logoutStatus });
    return { ok: true };
  },
});

let wrapper: Awaited<ReturnType<typeof mountSuspended>>;
const mountShell = async (route = "/admin") => {
  wrapper = await mountSuspended(AdminShell, {
    route,
    slots: { default: () => "The page", status: () => "The status" },
  });
  return wrapper;
};
const button = (name: string) => wrapper.findAll("button").find((b) => b.text() === name)!;

beforeEach(() => {
  // Node's own localStorage shadows happy-dom's (see tests/unit/theme.test.ts).
  vi.stubGlobal("localStorage", new Window().localStorage);
  sessionStatus = 200;
  logoutStatus = 200;
  logoutTokens = [];
});

afterEach(() => {
  wrapper.unmount();
  root.removeAttribute("data-theme");
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("AdminShell", () => {
  it("removes theme-pending on mount", async () => {
    root.classList.add(THEME_PENDING_CLASS);
    await mountShell();
    expect(root.classList.contains(THEME_PENDING_CLASS)).toBe(false);
  });

  it("renders the skip link and the status slot", async () => {
    await mountShell();
    const skip = wrapper.find("a");
    expect(skip.text()).toBe("Skip to content");
    expect(skip.attributes("href")).toBe("#admin-main");
    expect(wrapper.find("main#admin-main").text()).toBe("The page");
    expect(wrapper.find("header").text()).toContain("The status");
  });

  it("marks only the current section with aria-current", async () => {
    await mountShell("/admin#writing");
    const current = wrapper.findAll('[aria-current="page"]');
    expect(current.map((link) => link.text())).toEqual(["Writing"]);
  });

  it("reads the stored mode on mount, and the button switches it", async () => {
    localStorage.setItem("ds-theme", "light");
    await mountShell();
    expect(useThemeStore().mode).toBe("light");
    await button("Dark mode").trigger("click");
    expect(useThemeStore().mode).toBe("dark");
    expect(localStorage.getItem("ds-theme")).toBe("dark");
    expect(button("Light mode").exists()).toBe(true);
  });
});

describe("Sign out", () => {
  const leave = () => vi.spyOn(window.location, "assign").mockImplementation(() => {});

  it("ends the session with the CSRF token, then leaves for the public site", async () => {
    const assign = leave();
    await mountShell();
    await button("Sign out").trigger("click");
    await vi.waitFor(() => expect(assign).toHaveBeenCalledWith("/"));
    expect(logoutTokens).toEqual(["csrf-token"]);
  });

  it("leaves too when the session has already ended", async () => {
    sessionStatus = 401;
    const assign = leave();
    await mountShell();
    await button("Sign out").trigger("click");
    await vi.waitFor(() => expect(assign).toHaveBeenCalledWith("/"));
  });

  it("says so and stays when it fails", async () => {
    logoutStatus = 500;
    const assign = leave();
    await mountShell();
    await button("Sign out").trigger("click");
    await vi.waitFor(() => expect(wrapper.find('[role="alert"]').text()).toBe("Sign out failed. Try again."));
    expect(assign).not.toHaveBeenCalled();
  });
});
