import type { Lang } from '@/lib/i18n';
import type { BusinessContent, SectionKey } from '@/lib/content/types';
import type { SectionPresentation } from './presentation';
import type { Conversion } from '@/lib/crm/capture';
import type { LandingData } from '@/lib/types';
import About from './About';
import Faq from './Faq';
import Hero, { type HeroContent } from './Hero';
import InquiryForm from './InquiryForm';
import Marquee from './Marquee';
import Process from './Process';
import Services from './Services';
import Testimonials from './Testimonials';
import AnnouncementBar from './business/AnnouncementBar';
import CapabilityStrip from './business/CapabilityStrip';
import CaseStudies from './business/CaseStudies';
import FinalCta from './business/FinalCta';
import Industries from './business/Industries';
import Insights from './business/Insights';
import ProductShowcase from './business/ProductShowcase';
import ProjectShowcase from './business/ProjectShowcase';
import TeamGrid from './business/TeamGrid';
import TechExpertise from './business/TechExpertise';
import WhyUs from './business/WhyUs';

/**
 * GP-02B — renders one section by key.
 *
 * The page iterates an ordered list of keys from the section registry and calls this
 * for each one, rather than hard-coding a sequence of JSX. That is what makes the
 * future Homepage Section Manager a data change: reordering, disabling or enabling a
 * section becomes a row edit, not a code edit.
 *
 * `header`, `footer` and the skip link stay in the page shell — they are chrome, not
 * content sections, and must not be reorderable.
 *
 * GP-04: a section may also carry `presentation` — the properties the owner set in the
 * Page Builder. Only the sections whose components read those properties receive them,
 * and `SECTION_CAPABILITIES` in `src/lib/cms/page.ts` lists exactly that set, so the
 * admin cannot offer a control this function would drop on the floor.
 */
export type SectionRenderProps = {
  lang: Lang;
  landing: LandingData;
  business: BusinessContent;
  campaign: string;
  /** GP-05: the conversion context the page was opened with, for the inquiry form. */
  conversion?: Conversion;
  whatsappUrl: string;
  whatsappAvailable: boolean;
  telegramAvailable: boolean;
  /** GP-04: published hero copy and buttons. Omitted, the built-in wording is used. */
  hero?: HeroContent | null;
};

export function renderSection(
  key: SectionKey,
  p: SectionRenderProps,
  presentation?: SectionPresentation,
): React.ReactNode {
  const { lang, landing, business } = p;

  switch (key) {
    case 'announcement':
      return <AnnouncementBar lang={lang} announcement={business.announcement} />;
    case 'hero':
      return <Hero lang={lang} responseTime={landing.responseTime} content={p.hero} />;
    case 'capabilities':
      return <CapabilityStrip lang={lang} capabilities={business.capabilities} presentation={presentation} />;
    case 'services':
      return <Services lang={lang} services={landing.services} presentation={presentation} />;
    case 'products':
      return <ProductShowcase lang={lang} products={business.products} presentation={presentation} />;
    case 'projects':
      return <ProjectShowcase lang={lang} projects={business.projects} presentation={presentation} />;
    case 'case-studies':
      return <CaseStudies lang={lang} caseStudies={business.caseStudies} presentation={presentation} />;
    case 'industries':
      return <Industries lang={lang} industries={business.industries} presentation={presentation} />;
    case 'technology':
      // The grouped showcase supersedes the marquee once real technology groups exist.
      return business.technologies.length > 0 ? (
        <TechExpertise lang={lang} groups={business.technologies} presentation={presentation} />
      ) : (
        <Marquee />
      );
    case 'why-us':
      return <WhyUs lang={lang} points={business.whyUs} presentation={presentation} />;
    case 'process':
      return <Process lang={lang} steps={business.processSteps} presentation={presentation} />;
    case 'about':
      return (
        <About lang={lang} aboutText={landing.aboutText} stats={landing.stats} presentation={presentation}>
          <TeamGrid lang={lang} team={business.team} />
        </About>
      );
    case 'testimonials':
      return <Testimonials lang={lang} testimonials={landing.testimonials} presentation={presentation} />;
    case 'insights':
      return <Insights lang={lang} insights={business.insights} presentation={presentation} />;
    case 'faq':
      return <Faq lang={lang} faqs={landing.faqs} whatsappUrl={p.whatsappUrl} presentation={presentation} />;
    case 'consultation':
      return (
        <InquiryForm
          lang={lang}
          services={landing.services}
          whatsappUrl={p.whatsappUrl}
          campaign={p.campaign}
          conversion={p.conversion}
          maxUploadMb={0}
          whatsappAvailable={p.whatsappAvailable}
          telegramAvailable={p.telegramAvailable}
        />
      );
    case 'final-cta':
      return <FinalCta lang={lang} content={business.finalCta} presentation={presentation} />;
    // Chrome, rendered by the page shell rather than the section loop.
    case 'header':
    case 'footer':
      return null;
    default:
      return null;
  }
}

