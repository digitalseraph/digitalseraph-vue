import { SITE_URL } from "#shared/siteUrl";
import type { ResumeItem } from "#shared/types/content";

export interface Profile {
  title: string;
  location: string;
  /** The employer as people say it; null between jobs. */
  company: string | null;
  /** The employer as the resume has it. */
  legalCompany: string | null;
}

const LEGAL_SUFFIX = /(?<=\S),?\s+(?:Inc|LLC|Ltd|Corp|GmbH)\.?$/i;

/** The job that goes on now. Freelance work counts only when there is no other. */
function currentJob({ experience }: ResumeItem) {
  const current = experience.filter(({ end }) => end.trim().toLowerCase() === "present");
  return current.find(({ freelance }) => !freelance) ?? current[0];
}

/** What the resume says about now, for the pages that name the job outside the resume itself. */
export function profileOf(resume: ResumeItem | null | undefined): Profile | null {
  if (!resume) return null;
  const { title, location } = resume.header;
  const legalCompany = currentJob(resume)?.company ?? null;
  return { title, location, legalCompany, company: legalCompany?.replace(LEGAL_SUFFIX, "") ?? null };
}

const US_STATES = new Set((
  "AL AK AZ AR CA CO CT DE DC FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR " +
  "PA RI SC SD TN TX UT VT VA WA WV WI WY"
).split(" "));

/** "Marietta, GA (Remote)": a city and a US state. Any other form is left out rather than guessed. */
function addressOf(location: string) {
  const [, city, region] = /^([^,(]+),\s*([A-Z]{2})\b/.exec(location) ?? [];
  if (!city || !region || !US_STATES.has(region)) return null;
  return { "@type": "PostalAddress", addressLocality: city.trim(), addressRegion: region, addressCountry: "US" };
}

/** The About page's structured data. */
export function personSchema(resume: ResumeItem | null | undefined, image: string): Record<string, unknown> {
  const profile = profileOf(resume);
  const address = profile && addressOf(profile.location);
  return {
    "@context": "https://schema.org",
    "@type": "Person",
    name: "David Miller",
    url: SITE_URL,
    image,
    ...(profile && { jobTitle: profile.title }),
    ...(profile?.legalCompany && { worksFor: { "@type": "Organization", name: profile.legalCompany } }),
    ...(address && { address }),
    ...(resume && {
      email: `mailto:${resume.header.email}`,
      sameAs: [
        `https://github.com/${resume.header.github}`,
        `https://www.linkedin.com/in/${resume.header.linkedin}`,
      ],
    }),
    knowsAbout: [
      "Vue.js", "TypeScript", "PHP", "Laravel",
      "AWS", "Kubernetes", "Docker", "Node.js", "React",
    ],
  };
}
