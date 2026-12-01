# Research & Beyond emergency launch 02

## A. Business readiness

- Verified the running workspace at `D:/office/research-and-beyond/v2/research-and-beyond` and tested the existing development server on port 3100.
- The Bangla and English pages now lead with research consultancy, statistical and data analysis, and a consultation CTA. The existing four-service CMS catalog remains the source of titles, descriptions, features and pricing. The pages retain their visual identity.
- Hid all four sample testimonials and unverified statistics, including 150+, 5+ and 20+. Removed default reply-time promises, absolute confidentiality and delivery claims, and instructions to attach files. Existing CMS records were preserved.
- Public contact channels require owner approval in CMS settings and a valid value. The footer and floating WhatsApp CTA hide unavailable channels. The inquiry form stays available when all direct channels are hidden.

## B. Lead generation

- The form describes a consultation request with a separate agreement for orders and payment. It marks required fields, defaults follow-up preference to email and hides unavailable messaging options. It displays the reference on screen without claiming email delivery. Public attachments remain disabled.
- Added an immediate submission guard, loading feedback, and success focus. Service CTAs still preselect the service. The mocked validation path focused the first invalid field.
- The five standard UTM parameters survive language switches, policy navigation and the inquiry request. Values are bounded, duplicate fields are ignored, and unrelated query parameters are omitted from generated links. Attribution is deferred beyond the request boundary because the current inquiry schema has no approved campaign fields. No advertising scripts, cookies or platform integrations were added.

## C. CMS and legal content

- Reviewed the existing services, testimonials, FAQs, settings and inquiry forms and their protected actions. Signed-out HTTP checks confirmed the login boundary. Signed-in CMS reads and live edits were outside this verification.
- The footer links to visibly marked, noindex privacy and service terms drafts at `/privacy`, `/terms`, `/en/privacy` and `/en/terms`. The drafts describe inquiry processing, contact and privacy requests, agreed data handling, research integrity, quotations and project-specific terms. They require owner approval before final publication. [OECD privacy principles reference](https://legalinstruments.oecd.org/en/instruments/OECD-LEGAL-0188)

## D. SEO and mobile

- Bangla and English now declare the correct language in the initial server HTML. Homepages retain localized metadata, Open Graph images and language alternates. Canonicals and sitemap use the configured `SITE_URL` and exclude campaign parameters. Robots rules disallow admin and API paths. Admin and draft policy routes are omitted from the sitemap.
- Increased language-switch touch targets and kept the existing responsive layout. A 390px headless Chrome smoke check passed with no horizontal overflow. The Facebook in-app browser was outside this check.

## E. Verification

- Application typecheck and test typecheck passed. Vitest passed 17 tests across six files, including the Prompt 01 baseline and new campaign/contact tests.
- The production build passed with isolated database and SMTP connection settings and the three previously documented upload filesystem tracing warnings.
- HTTP verified both homepages, the four draft routes, robots, sitemap, login page, protected admin redirects, and private files returning 401.
- Headless Chrome verified mobile menu, language switch, campaign and section retention, service preselection, mocked loading and validation feedback, duplicate prevention, reference confirmation, and footer links. The browser intercepted inquiry POSTs and blocked all other writes.

## F. Owner configuration checklist

- Enter a real monitored business inbox in `contact_email`, international phone in `phone`, and the business WhatsApp number in `whatsapp_number`. Provide the official `telegram_username`, `facebook_url`, `linkedin_url` and `youtube_url` where those channels are offered. Set `publish_contacts` to `yes` after checking each configured destination.
- Review active service summaries, features, any starting prices and FAQ answers in both languages. Approve any About copy in `about_text_bn` and `about_text_en`. Set `response_time_bn` and `response_time_en` only if the team can meet that response time.
- If publishing testimonials or statistics, verify the active reviews and permission to use them, and confirm the values and labels in `stat_1_*`, `stat_2_*` and `stat_3_*` before setting `publish_testimonials` or `publish_stats` to `yes`.
- Approve both legal drafts and supply the business identity and privacy request contact, actual retention and provider handling, and agreed payment, cancellation and refund language where applicable.
- Configure the final HTTPS `SITE_URL`, production database TLS and a strong session secret, trusted ingress and rate limiting, and a verified SMTP sender and `NOTIFY_EMAIL`. Keep `PUBLIC_UPLOADS_ENABLED` disabled and verify backup and recovery.

## G. Safety and changed files

- Routes and metadata changed in `src/app/(public)`, `src/app/en`, `src/app/admin/layout.tsx`, `src/app/robots.ts` and `src/app/sitemap.ts`. The shared root moved to `src/components/RootLayout.tsx`. Removed the conflicting static `public/robots.txt`.
- Public experience changed in `src/components/site/{Footer,Header,InquiryForm,LandingPage,LandingView,LangSwitch,PolicyPage}.tsx`, `src/lib/{boot-script,campaign,data,i18n,public-contacts,settings,site-url}.ts`, and the notification address fallback in `src/app/api/inquiries/route.ts`. Added `tests/unit/public-launch.test.ts` and this report.
- No dependencies changed. Existing database use was read-only. No real inquiries or email were sent. The real environment file, existing records, schema and database roles were untouched. No Git staging, commits, pushes, remotes, migrations, seeds or deployment occurred.

## H. Remaining launch blockers

- Owner approval of both legal drafts and configuration of a genuine, monitored business inbox.
- Production HTTPS, trusted ingress, backup and recovery, and end-to-end verification of admin login, lead persistence and email delivery on the selected hosting setup.

## I. Final status

**READY WITH LIMITATIONS**
