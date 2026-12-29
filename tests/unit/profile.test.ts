import { describe, expect, it } from "vitest";
import { personSchema, profileOf } from "~/utils/profile";
import type { ResumeItem } from "#shared/types/content";

const job = (company: string, end: string, freelance?: boolean) => ({
  role: "Engineer", company, location: "Here", start: "2020-01", end, bullets: [], tech: [], ...(freelance && { freelance }),
});
const resume = (experience: ReturnType<typeof job>[], location = "Marietta, GA (Remote)") => ({
  header: { name: "Ada", title: "Staff Engineer", location, email: "a@example.com", github: "ada", linkedin: "ada-l" },
  experience,
}) as unknown as ResumeItem;

describe("profileOf", () => {
  it("takes the title and location from the header and the employer from the job that has not ended", () => {
    expect(profileOf(resume([job("Old Co", "2024-01"), job("New Co, Inc.", "present")]))).toEqual({
      title: "Staff Engineer", location: "Marietta, GA (Remote)", company: "New Co", legalCompany: "New Co, Inc.",
    });
  });

  it("prefers a job over freelance work that also goes on", () => {
    expect(profileOf(resume([job("Side Co", "present", true), job("Main Co", "present")]))?.company).toBe("Main Co");
    expect(profileOf(resume([job("Side Co", "present", true)]))?.company).toBe("Side Co");
  });

  it("reads the end as an author types it", () => {
    expect(profileOf(resume([job("New Co", " Present ")]))?.company).toBe("New Co");
  });

  it("has no employer between jobs, and nothing without a resume", () => {
    expect(profileOf(resume([job("Old Co", "2024-01")]))).toMatchObject({ company: null, legalCompany: null });
    expect(profileOf(null)).toBeNull();
    expect(profileOf(undefined)).toBeNull();
  });

  it.each([
    ["Cox Communications, Inc.", "Cox Communications"],
    ["Libertas Funding LLC", "Libertas Funding"],
    ["Thrivee Inc.", "Thrivee"],
    ["Acme Corp.", "Acme"],
    ["Zinc", "Zinc"],
    ["Huddle, Inc. (GoFan)", "Huddle, Inc. (GoFan)"],
    ["Inc.", "Inc."],
  ])("shows %s as %s", (company, shown) => {
    expect(profileOf(resume([job(company, "present")]))?.company).toBe(shown);
  });
});

describe("personSchema", () => {
  it("describes the person as the resume does, with the employer's full name", () => {
    expect(personSchema(resume([job("New Co, Inc.", "present")]), "https://x.test/p.webp")).toMatchObject({
      "@type": "Person",
      image: "https://x.test/p.webp",
      jobTitle: "Staff Engineer",
      worksFor: { "@type": "Organization", name: "New Co, Inc." },
      address: { "@type": "PostalAddress", addressLocality: "Marietta", addressRegion: "GA", addressCountry: "US" },
      email: "mailto:a@example.com",
      sameAs: ["https://github.com/ada", "https://www.linkedin.com/in/ada-l"],
    });
  });

  it.each(["London, UK", "Toronto, ON", "Dublin, IE", "Remote, US", "Remote"])("gives no US address for %s", (location) => {
    expect(personSchema(resume([], location), "https://x.test/p.webp")).not.toHaveProperty("address");
  });

  it("leaves out what the resume does not say", () => {
    const person = personSchema(resume([], "Remote"), "https://x.test/p.webp");
    expect(person).not.toHaveProperty("worksFor");
    expect(person).not.toHaveProperty("address");
    const nobody = personSchema(null, "https://x.test/p.webp");
    expect(nobody).toMatchObject({ "@type": "Person", name: "David Miller" });
    for (const key of ["jobTitle", "worksFor", "address", "email", "sameAs"]) expect(nobody).not.toHaveProperty(key);
  });
});
