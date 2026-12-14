import { publicContacts } from '@/lib/public-contacts';
import { whatsappLink } from '@/lib/format';
import { getDict, type Lang } from '@/lib/i18n';
import { resolveSections } from '@/lib/content/sections';
import { applySectionData, type SectionPropsByKey } from '@/lib/content/section-data';
import { EMPTY_BUSINESS_CONTENT, type BusinessContent, type SectionConfig, type SectionKey } from '@/lib/content/types';
import type { LandingData } from '@/lib/types';
import type { SectionRow } from '@/lib/cms/page';
import type { Conversion } from '@/lib/crm/capture';
import type { SectionPresentation } from './presentation';
import Footer, { type FooterContent, type FooterLink } from './Footer';
import Header, { type HeaderLink } from './Header';
import type { HeroContent } from './Hero';
import MotionProvider from './MotionProvider';
import WhatsappButton from './WhatsappButton';
import { renderSection } from './BusinessSections';

/**
 * The whole public page in one language.
 *
 * GP-02B: the section order is no longer a hand-written sequence of JSX. The registry
 * resolves which sections are enabled AND have real content, and the page renders that
 * list. Two consequences worth stating:
 *
 *   - A section with nothing to show never reaches the page, so the public site cannot
 *     display a heading above empty space.
 *   - Reordering or disabling a section becomes a data change, which is what the future
 *     Homepage Section Manager (GP-03/GP-04) will edit.
 *
 * `business` defaults to the empty bundle, so a site with no published records renders
 * exactly the sections it has content for. The isolated showcase preview passes
 * populated fixtures through this exact path.
 *
 * GP-04: `sectionRows` is the Page Builder's configuration — order, visibility, heading
 * overrides, layout properties and data-source rules. Omitted, the page falls back to
 * the registry defaults, which is what an unpublished homepage renders. The properties
 * are applied in two places and nowhere else: the data-source rules narrow the content
 * before rendering, and the presentation properties are handed to the section
 * component, which applies them to its own element.
 */
export default function LandingView({
  lang,
  data,
  campaign,
  conversion,
  business = EMPTY_BUSINESS_CONTENT,
  sections,
  sectionRows,
  chrome,
  hero,
}: {
  lang: Lang;
  data: LandingData;
  campaign: string;
  /** GP-05: the call to action the visitor arrived from, already resolved. */
  conversion?: Conversion;
  business?: BusinessContent;
  sections?: SectionConfig[];
  /** GP-04 Page Builder configuration. Omitted, the registry defaults apply. */
  sectionRows?: SectionRow[];
  /** GP-04 published hero content. Omitted, the built-in positioning copy is used. */
  hero?: HeroContent | null;
  /** GP-04 header, footer and navigation, as published. Each part falls back on its own. */
  chrome?: {
    headerLinks?: HeaderLink[];
    footerLinks?: FooterLink[];
    legalLinks?: FooterLink[];
    footer?: FooterContent | null;
  };
}) {
  const t = getDict(lang);
  const { settings } = data;
  const contacts = publicContacts(settings);
  const whatsappUrl = contacts.whatsapp_number ? whatsappLink(contacts.whatsapp_number, t.whatsapp.prefill) : '';

  const dataProps: SectionPropsByKey = {};
  const presentation = new Map<SectionKey, SectionPresentation>();
  for (const row of sectionRows ?? []) {
    dataProps[row.key] = row.props;
    presentation.set(row.key, {
      kicker: lang === 'bn' ? row.heading_kicker_bn || row.heading_kicker_en : row.heading_kicker_en || row.heading_kicker_bn,
      title: lang === 'bn' ? row.heading_title_bn || row.heading_title_en : row.heading_title_en || row.heading_title_bn,
      lead: lang === 'bn' ? row.heading_lead_bn || row.heading_lead_en : row.heading_lead_en || row.heading_lead_bn,
      align: row.props.align,
      width: row.props.width,
      columns: row.props.columns,
      background: row.props.background,
      padding: row.props.padding,
      hideOnMobile: row.props.hide_on_mobile,
      hideOnDesktop: row.props.hide_on_desktop,
    });
  }

  const selected = applySectionData(business, data, dataProps);
  const config = sections ?? (sectionRows?.length ? sectionRows.map((r) => ({ key: r.key, enabled: r.enabled, sort_order: r.sort_order })) : undefined);

  const order = resolveSections(selected.business, selected.landing, config);
  const props = {
    lang,
    landing: selected.landing,
    business: selected.business,
    campaign,
    conversion,
    whatsappUrl,
    whatsappAvailable: Boolean(contacts.whatsapp_number),
    telegramAvailable: Boolean(contacts.telegram_username),
    hero,
  };

  // Chrome is rendered by the shell; the loop only covers content sections.
  const announcement = order.includes('announcement')
    ? renderSection('announcement', props, presentation.get('announcement'))
    : null;
  const body = order.filter((key) => key !== 'announcement' && key !== 'header' && key !== 'footer');

  return (
    <div lang={lang}>
      <a
        href="#inquiry"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[60] focus:rounded-lg focus:bg-white focus:px-4 focus:py-2 focus:font-semibold focus:text-navy-900"
      >
        {t.skipToForm}
      </a>
      <MotionProvider />
      {announcement}
      <Header lang={lang} campaign={campaign} links={chrome?.headerLinks} />
      <main className="page-clip">
        {body.map((key) => (
          <div key={key} data-section={key} className="contents">
            {renderSection(key, props, presentation.get(key))}
          </div>
        ))}
      </main>
      <Footer
        lang={lang}
        settings={contacts}
        campaign={campaign}
        content={chrome?.footer}
        links={chrome?.footerLinks}
        legalLinks={chrome?.legalLinks}
      />
      {whatsappUrl ? <WhatsappButton url={whatsappUrl} label={t.whatsapp.fab} /> : null}
    </div>
  );
}

