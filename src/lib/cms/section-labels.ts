import type { SectionKey } from '../content/types';

/**
 * GP-04 — the owner-facing name of each section, and where its content comes from.
 *
 * Kept beside the capability table rather than in a page component, because the Page
 * Builder, the preview and the section properties screen all name the same sections and
 * must name them identically.
 */
export const SECTION_LABELS: Record<SectionKey, string> = {
  announcement: 'Announcement bar',
  header: 'Header',
  hero: 'Hero',
  capabilities: 'Capability strip',
  services: 'Services',
  products: 'Products',
  projects: 'Projects',
  'case-studies': 'Case studies',
  industries: 'Industries',
  technology: 'Technology',
  'why-us': 'Why us',
  process: 'How we work',
  about: 'About and team',
  testimonials: 'Testimonials',
  insights: 'Knowledge and insights',
  faq: 'Frequently asked questions',
  consultation: 'Consultation form',
  'final-cta': 'Closing call to action',
  footer: 'Footer',
};

export const SECTION_SOURCES: Record<SectionKey, string> = {
  announcement: 'Announcements',
  header: 'Navigation',
  hero: 'Hero screen',
  capabilities: 'Capabilities, with the standard three as a fallback',
  services: 'Services',
  products: 'Products',
  projects: 'Projects',
  'case-studies': 'Case studies',
  industries: 'Industries',
  technology: 'Technology groups; the tool marquee until the first group is published',
  'why-us': 'Why us',
  process: 'Standard copy',
  about: 'Business settings, statistics and Team',
  testimonials: 'Testimonials',
  insights: 'Not yet available',
  faq: 'Frequently asked questions',
  consultation: 'Services and Business settings',
  'final-cta': 'Closing call to action screen',
  footer: 'Footer screen and Navigation',
};
