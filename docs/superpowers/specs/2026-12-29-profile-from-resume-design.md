# Profile facts from the resume: design

Approved by David on 2026-12-29.

## Why

The job title, employer, location and profile links were written into the code in several places, so editing the resume in `/admin` left them old.

## What

- The home terminal, the home "About" text, the About sidebar (role, company, location, "currently"), the social descriptions and the About page's structured data read the resume or the About summary.
- **Current job:** the resume entry whose end is `present`; a freelance one only when there is no other. Without one the employer is left out everywhere, and so is the sidebar's "currently" line.
- **Company name:** without its legal suffix (`Inc.`, `LLC`, ...) where people read it, in full in the structured data.
- The employer in the terminal links to `/resume`, because a link to one project would be wrong after a job change.

Stays fixed: the email, GitHub and LinkedIn links of the contact page, footer, mobile menu and home page (the structured data takes them from the resume), the name, the social image (`public/og/site.svg`, a drawing), "10+ years", the sidebar's skills, certificate, "learning" and "available for" lines, and the demo lines of the home page's resume teaser.

## Approaches

| Approach | Trade-off | Outcome |
| --- | --- | --- |
| **Read the resume, which every page loads already** | No new field to keep up to date, no extra request | **Chosen** |
| A "current role" field in the site settings | Freer wording, but a second place to forget | Rejected |
