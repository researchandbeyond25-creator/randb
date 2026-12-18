import {
  IconChat,
  IconClock,
  IconMail,
  IconPhone,
  IconPin,
  IconSend,
  socialIconFor,
} from "@/components/icons";
import { ConsentPreferencesButton } from "@/components/site/consent/ConsentBanner";
import { telegramLink, whatsappLink } from "@/lib/format";
import { getDict, homePath, type Lang } from "@/lib/i18n";
import type { Cta } from "@/lib/content/types";

/** One footer or legal link, as the Navigation Manager publishes it. */
export type FooterLink = { label: string; href: string };

/**
 * GP-04 — what the Footer screen can change.
 *
 * The closing block's wording and button, the tagline, the copyright line, the social
 * links, and the footer and legal menus. Business identity and contact details are not
 * here: they stay in Settings, which remains their single source, so the footer cannot
 * disagree with the rest of the site about the company's phone number.
 */
export type FooterContent = {
  tagline: string;
  closingTitle: string;
  closingLead: string;
  closingCta: Cta | null;
  copyright: string;
  socialLinks: FooterLink[];
};

/**
 * GP-02A composition.
 *
 * Before: three uneven columns (brand / nav / a single contact list that also carried
 * hours, address and the social row), then a thin legal strip. Contact, location and
 * social were all one undifferentiated stack.
 *
 * Now: a four-group business footer — brand, navigation, contact, and location & hours —
 * with the social row given its own labelled block and the legal strip restructured so
 * copyright and policy links sit on one baseline. A closing CTA band opens the footer, so
 * the last thing on the page is an action rather than a sitemap.
 *
 * Every value still comes from settings and is rendered only when present. No business
 * information is invented, and the publish gating is unchanged.
 */
export default function Footer({
  lang,
  settings,
  campaign,
  content,
  links,
  legalLinks,
}: {
  lang: Lang;
  settings: Record<string, string>;
  campaign: string;
  /** Published footer content. Omitted, the built-in wording is used. */
  content?: FooterContent | null;
  /** Published footer menu. Omitted, the built-in five links are used. */
  links?: FooterLink[];
  /** Published legal menu. Omitted, Privacy and Terms are used. */
  legalLinks?: FooterLink[];
}) {
  const t = getDict(lang);
  const nav =
    links && links.length
      ? links
      : [
          { href: "#services", label: t.nav.services },
          { href: "#process", label: t.nav.process },
          { href: "#about", label: t.nav.about },
          { href: "#faq", label: t.nav.faq },
          { href: "#inquiry", label: t.footer.sendRequirement },
        ];
  // Published social links take over as a set, not one by one: mixing a published list
  // with the settings fields would show the same profile twice.
  const socials =
    content?.socialLinks.length
      ? content.socialLinks.map((l) => ({ url: l.href, label: l.label }))
      : [
          { url: settings.facebook_url, label: "Facebook" },
          { url: settings.linkedin_url, label: "LinkedIn" },
          { url: settings.youtube_url, label: "YouTube" },
        ].filter(({ url }) => /^https?:\/\//i.test(url?.trim() ?? ""));

  const policyBase = lang === "en" ? "/en" : "";
  const companyName =
    (lang === "bn" ? settings.company_name_bn : settings.company_name_en) ||
    settings.company_name_en ||
    "Research & Beyond";
  // With no approved tagline in this language, keep the standard description.
  const tagline =
    content?.tagline.trim() ||
    (lang === "bn" ? settings.tagline_bn : settings.tagline_en) ||
    t.footer.blurb;

  const link =
    "group inline-flex items-center gap-2.5 text-white/70 transition-colors hover:text-white";
  const icon =
    "shrink-0 text-brand-cyan transition-transform duration-300 group-hover:scale-110";
  const groupTitle =
    "font-display text-step-xs font-semibold uppercase tracking-[0.16em] text-white/45";

  const hasLocation = Boolean(
    settings.business_address || settings.business_hours,
  );
  const hasContact = Boolean(
    settings.contact_email || settings.phone || settings.whatsapp_number,
  );
  // Only brand and navigation are always present; the grid tracks the groups that render.
  const optionalGroups = (hasContact ? 1 : 0) + (hasLocation ? 1 : 0);

  return (
    <footer className="bg-deep text-white">
      {/* Closing CTA: the page ends on an action, not a sitemap. */}
      <div className="border-b border-white/10">
        <div className="shell flex flex-col gap-5 py-10 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <p className="font-display text-step-xl font-semibold text-white">
              {content?.closingTitle.trim() || t.inquiry.title}
            </p>
            {content?.closingLead.trim() ? (
              <p className="mt-2 max-w-xl text-step-sm leading-relaxed text-white/65">
                {content.closingLead}
              </p>
            ) : null}
          </div>
          <a
            href={content?.closingCta?.href || homePath(lang) + campaign + "#inquiry"}
            className="btn-primary shrink-0"
          >
            {content?.closingCta?.label || t.nav.cta}
          </a>
        </div>
      </div>

      <div
        className={`shell grid gap-10 py-16 md:grid-cols-2 ${
          optionalGroups === 2
            ? "lg:grid-cols-[1.25fr_0.75fr_1fr_1fr]"
            : optionalGroups === 1
              ? "lg:grid-cols-[1.4fr_0.8fr_1fr]"
              : "lg:grid-cols-[1.6fr_1fr]"
        }`}
      >
        {/* 1 — brand */}
        <div data-reveal>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/brand/logo-full.png"
            alt={companyName}
            width={140}
            height={120}
            className="h-[6.5rem] w-auto"
            loading="lazy"
          />
          <p className="mt-5 max-w-sm text-step-sm leading-relaxed text-white/65">
            {tagline}
          </p>

          {socials.length > 0 && (
            <div className="mt-7">
              <h2 className={groupTitle}>{t.footer.follow}</h2>
              <ul className="mt-3 flex gap-2">
                {socials.map((social) => {
                  const SocialIcon = socialIconFor(social.url, social.label);
                  return (
                    <li key={social.label}>
                      <a
                        href={social.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={social.label}
                        title={social.label}
                        className="flex h-11 w-11 items-center justify-center rounded-full border border-white/20 text-white/75 transition-[transform,border-color,color] duration-300 hover:-translate-y-1 hover:border-brand-orange hover:text-white"
                      >
                        <SocialIcon size={18} />
                      </a>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </div>

        {/* 2 — navigation */}
        <nav
          data-reveal
          style={{ "--d": "80ms" } as React.CSSProperties}
          aria-label={t.footer.navLabel}
        >
          <h2 className={groupTitle}>{t.footer.sections}</h2>
          <ul className="mt-4 space-y-2.5 text-step-sm">
            {nav.map((item) => (
              <li key={item.href}>
                <a
                  href={item.href}
                  className="inline-flex min-h-9 items-center text-white/65 transition-[color,transform] duration-300 hover:translate-x-1 hover:text-white"
                >
                  {item.label}
                </a>
              </li>
            ))}
          </ul>
        </nav>

        {/* 3 — contact, only when the owner has published a channel */}
        {hasContact && (
          <div data-reveal style={{ "--d": "160ms" } as React.CSSProperties}>
            <h2 className={groupTitle}>{t.footer.contact}</h2>
            <ul className="mt-4 space-y-3 text-step-sm">
              {settings.contact_email && (
                <li>
                  <a href={`mailto:${settings.contact_email}`} className={link}>
                    <IconMail size={18} className={icon} />
                    {settings.contact_email}
                  </a>
                </li>
              )}
              {settings.phone && (
                <li>
                  <a
                    href={`tel:${settings.phone.replace(/\s/g, "")}`}
                    className={link}
                  >
                    <IconPhone size={18} className={icon} />
                    {settings.phone}
                  </a>
                </li>
              )}
              {settings.whatsapp_number && (
                <li>
                  <a
                    href={whatsappLink(settings.whatsapp_number)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={link}
                  >
                    <IconChat size={18} className={icon} />
                    WhatsApp
                  </a>
                </li>
              )}
              {settings.telegram_username && (
                <li>
                  <a
                    href={telegramLink(settings.telegram_username)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={link}
                  >
                    <IconSend size={18} className={icon} />
                    Telegram
                  </a>
                </li>
              )}
            </ul>
          </div>
        )}

        {/* 4 — location and hours, only when the owner has published either */}
        {hasLocation && (
          <div data-reveal style={{ "--d": "240ms" } as React.CSSProperties}>
            <h2 className={groupTitle}>{t.footer.visit}</h2>
            <ul className="mt-4 space-y-3 text-step-sm">
              {settings.business_address && (
                <li className="flex items-start gap-2.5 text-white/70">
                  <IconPin size={18} className={icon} />
                  <span>{settings.business_address}</span>
                </li>
              )}
              {settings.business_hours && (
                <li className="flex items-start gap-2.5 text-white/70">
                  <IconClock size={18} className={icon} />
                  <span>{settings.business_hours}</span>
                </li>
              )}
            </ul>
          </div>
        )}
      </div>

      {/* Legal strip: copyright and policies share one baseline. */}
      <div className="border-t border-white/10">
        <div className="shell flex flex-col gap-3 py-5 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-step-xs text-white/50">
            {content?.copyright.trim() ||
              `© ${new Date().getFullYear()} ${companyName}. ${t.footer.rights}`}
          </p>
          <nav
            className="flex flex-wrap gap-x-6 text-step-xs"
            aria-label={lang === "bn" ? "নীতি ও শর্ত" : "Policies"}
          >
            {(legalLinks && legalLinks.length
              ? legalLinks
              : [
                  {
                    href: policyBase + "/privacy" + campaign,
                    label: lang === "bn" ? "গোপনীয়তা নীতি" : "Privacy Policy",
                  },
                  {
                    href: policyBase + "/terms" + campaign,
                    label: lang === "bn" ? "সেবার শর্তাবলি" : "Terms of Service",
                  },
                ]
            ).map((item) => (
              <a
                key={item.href + item.label}
                className="inline-flex min-h-9 items-center text-white/60 underline transition-colors hover:text-white"
                href={item.href}
              >
                {item.label}
              </a>
            ))}
            <a
              className="inline-flex min-h-9 items-center text-white/60 underline transition-colors hover:text-white"
              href={policyBase + "/cookies" + campaign}
            >
              {lang === "bn" ? "কুকি নীতি" : "Cookie Policy"}
            </a>
            {/* GP-06.1: reopening the preferences is a requirement, not a convenience —
                a decision that cannot be changed is not a decision. */}
            <ConsentPreferencesButton
              label={t.consent.manage}
              className="inline-flex min-h-9 items-center text-white/60 underline transition-colors hover:text-white"
            />
          </nav>
        </div>
      </div>
    </footer>
  );
}
