// @vitest-environment nuxt
import { describe, it, expect, vi, beforeEach, afterEach, onTestFinished } from "vitest";
import { computed } from "vue";
import { mockNuxtImport, mountSuspended } from "@nuxt/test-utils/runtime";
import AboutView from "~/themes/departures-board/views/AboutView.vue";
import ContactView from "~/themes/departures-board/views/ContactView.vue";
import ResumeView from "~/themes/departures-board/views/ResumeView.vue";
import ErrorView from "~/themes/departures-board/views/ErrorView.vue";

// A plain anchor, so the click handlers under test are the only ones that can prevent default.
const linkStub = { props: ["to"], template: '<a :href="to"><slot /></a>' };

const mocks = vi.hoisted(() => ({
  clearError: vi.fn(),
  suggestion: { path: "/work", label: "work" } as { path: string; label: string } | null,
  resume: {
    value: {
      header: {
        name: "Ada Example",
        title: "Staff Engineer",
        subtitle: "Full-Stack Developer",
        location: "Atlanta, GA",
        email: "ada@example.com",
        github: "ada",
        linkedin: "ada-in",
      },
      contact: { email: "ada@example.com", github: "ada", linkedin: "ada-in" },
      summary: "Builds things.",
      experience: [
        { role: "Lead", company: "Acme", location: "Remote", start: "2021-05", end: "present", bullets: ["Shipped a"], tech: ["Vue", "Go"] },
        { role: "Dev", company: "Initech", location: "Atlanta, GA", start: "2018-01", end: "2021-02", bullets: ["Shipped b"], tech: ["PHP"] },
      ],
      education: [{ school: "Tech College", location: "Marietta, GA", degree: "AAS", field: "CIS", year: 2012 }],
      certifications: [{ name: "HIPAA Training", code: "H109", issued: "2019-07" }],
      skills: [{ group: "Languages", items: ["PHP", "Go"] }],
    },
  },
}));

mockNuxtImport("useResume", () => () => mocks.resume);
mockNuxtImport("clearError", () => mocks.clearError);
vi.mock("~/composables/useErrorSuggestion", () => ({
  useErrorSuggestion: () => ({
    suggestion: computed(() => mocks.suggestion),
    onLinkClick: (e: MouseEvent, to: string) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
      e.preventDefault();
      mocks.clearError({ redirect: to });
    },
  }),
}));

describe("departures board about", () => {
  it("renders a static board h1 and the about body", async () => {
    const about = { title: "About", body: { type: "minimark", value: [] } };
    const wrapper = await mountSuspended(AboutView, {
      props: { about },
      global: { stubs: { ContentBody: { template: "<p class='body'>Body</p>" } } },
    });
    expect(wrapper.get("h1 .sr-only").text()).toBe("About");
    expect(wrapper.get(".db-board").attributes("data-enter")).toBeUndefined();
    expect(wrapper.get(".prose .body").text()).toBe("Body");
    expect(wrapper.get("section").attributes("aria-labelledby")).toBe(wrapper.get("h1").attributes("id"));
  });
});

describe("departures board contact", () => {
  const writeText = vi.fn();
  beforeEach(() => {
    vi.useFakeTimers();
    writeText.mockReset();
    vi.stubGlobal("navigator", { ...navigator, clipboard: { writeText } });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("shows the email as a mailto link plus GitHub and LinkedIn", async () => {
    const wrapper = await mountSuspended(ContactView);
    expect(wrapper.get("h1 .sr-only").text()).toBe("Contact");
    expect(wrapper.get("section").attributes("aria-labelledby")).toBe(wrapper.get("h1").attributes("id"));
    expect(wrapper.get('a[href="mailto:ada@example.com"]').text()).toBe("ada@example.com");
    expect(wrapper.get('a[href="https://github.com/ada"]').text()).toBe("GitHub");
    expect(wrapper.get('a[href="https://linkedin.com/in/ada-in"]').text()).toBe("LinkedIn");
  });

  it("copies the email and says Copied in an always-mounted live region for 2s", async () => {
    writeText.mockResolvedValue(undefined);
    const wrapper = await mountSuspended(ContactView);
    const live = wrapper.get(".db-contact__status");
    expect(live.attributes("aria-live")).toBe("polite");
    expect(live.text()).toBe("");
    await wrapper.get("button.m-btn").trigger("click");
    await vi.advanceTimersByTimeAsync(0);
    expect(writeText).toHaveBeenCalledWith("ada@example.com");
    expect(live.text()).toBe("Copied");
    await vi.advanceTimersByTimeAsync(2000);
    expect(live.text()).toBe("");
  });

  it("stays silent when the clipboard write fails", async () => {
    writeText.mockRejectedValue(new Error("denied"));
    const wrapper = await mountSuspended(ContactView);
    await wrapper.get("button.m-btn").trigger("click");
    await vi.advanceTimersByTimeAsync(0);
    expect(wrapper.get(".db-contact__status").text()).toBe("");
  });
});

describe("departures board résumé", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("has the name as h1, one timetable row per role, a dl of skills and the print view", async () => {
    const wrapper = await mountSuspended(ResumeView);
    const doc = wrapper.get(".db-resume");
    expect(doc.classes()).toContain("print:hidden");
    expect(doc.get("h1 .sr-only").text()).toBe("Ada Example");
    const roles = doc.findAll(".db-resume__role");
    expect(roles).toHaveLength(2);
    expect(roles[0]!.classes()).toContain("db-row--2");
    expect(roles[0]!.find("a").exists()).toBe(false);
    expect(roles[0]!.get("h3").text()).toContain("Lead");
    expect(roles[0]!.text()).toContain("May 2021");
    expect(roles[0]!.text()).toContain("present");
    expect(roles[0]!.text()).toContain("Remote");
    expect(doc.findAll("h2 .sr-only").map((h) => h.text())).toEqual(["Summary", "Experience", "Skills", "Education", "Certifications"]);
    for (const section of doc.findAll("section")) {
      expect(section.attributes("aria-labelledby")).toBe(section.get("h2").attributes("id"));
    }
    expect(doc.get("dl dt").text()).toBe("Languages");
    expect(doc.get('a[href="mailto:ada@example.com"]').exists()).toBe(true);
    expect(wrapper.find(".print-view").exists()).toBe(true);
  });

  it.each([
    ["Full-Stack Developer", "Staff Engineer, Full-Stack Developer", "Staff Engineer · Full-Stack Developer"],
    [undefined, "Staff Engineer", "Staff Engineer"],
    ["", "Staff Engineer", "Staff Engineer"],
  ])("shows the title with the subtitle %j, on the page and in print", async (subtitle, onPage, inPrint) => {
    const before = mocks.resume.value;
    onTestFinished(() => void (mocks.resume.value = before));
    mocks.resume.value = { ...before, header: { ...before.header, subtitle: subtitle! } };
    const wrapper = await mountSuspended(ResumeView);
    expect(wrapper.get(".db-resume__title").element.textContent).toBe(onPage);
    expect(wrapper.get(".print-view .title").element.textContent).toBe(inPrint);
  });

  it("prints from the Download PDF button", async () => {
    const print = vi.fn();
    vi.stubGlobal("print", print);
    const wrapper = await mountSuspended(ResumeView);
    await wrapper.get("button.m-btn").trigger("click");
    expect(wrapper.get("button.m-btn").text()).toBe("Download PDF");
    expect(print).toHaveBeenCalled();
  });
});

describe("departures board error", () => {
  beforeEach(() => mocks.clearError.mockClear());

  it("has its own skip link and main landmark, one h1 and an aria-hidden status code", async () => {
    const wrapper = await mountSuspended(ErrorView, { props: { error: { statusCode: 404 } } });
    expect(wrapper.find("main#main").exists()).toBe(true);
    expect(wrapper.findAll("h1")).toHaveLength(1);
    expect(wrapper.get("h1 .sr-only").text()).toBe("This page doesn't exist.");
    expect(wrapper.get("a.db-skip").attributes("href")).toBe("#main");
    expect(wrapper.get(".db-error__status").attributes("aria-hidden")).toBe("true");
  });

  it("uses the error message, else a fallback, for other statuses", async () => {
    const withMessage = await mountSuspended(ErrorView, { props: { error: { statusCode: 500, message: "Boom" } } });
    expect(withMessage.get("h1 .sr-only").text()).toBe("Boom");
    const without = await mountSuspended(ErrorView, { props: { error: { statusCode: 500 } } });
    expect(without.get("h1 .sr-only").text()).toBe("Something went wrong.");
  });

  it("links a 404 to the suggested path, and a ctrl-click is not prevented", async () => {
    const wrapper = await mountSuspended(ErrorView, { props: { error: { statusCode: 404 } }, global: { stubs: { NuxtLink: linkStub } } });
    const link = wrapper.get('a[href="/work"].db-error__suggest');
    expect(link.text()).toContain("Did you mean");
    const plain = new MouseEvent("click", { button: 0, cancelable: true, bubbles: true });
    link.element.dispatchEvent(plain);
    expect(plain.defaultPrevented).toBe(true);
    expect(mocks.clearError).toHaveBeenCalledWith({ redirect: "/work" });
    mocks.clearError.mockClear();
    const ctrl = new MouseEvent("click", { button: 0, ctrlKey: true, cancelable: true, bubbles: true });
    link.element.dispatchEvent(ctrl);
    expect(ctrl.defaultPrevented).toBe(false);
    expect(mocks.clearError).not.toHaveBeenCalled();
  });

  it("omits the suggestion for non-404 statuses and links Home, Work and Writing", async () => {
    const wrapper = await mountSuspended(ErrorView, { props: { error: { statusCode: 500 } } });
    expect(wrapper.find(".db-error__suggest").exists()).toBe(false);
    const hrefs = wrapper.findAll(".db-error__links a").map((a) => a.attributes("href"));
    expect(hrefs).toEqual(["/", "/work", "/writing"]);
  });
});
