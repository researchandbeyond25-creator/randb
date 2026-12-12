import type {
  BusinessContent,
  CaseStudy,
  Industry,
  Insight,
  MediaRef,
  Product,
  Project,
  TeamMember,
  TechnologyGroup,
} from '../content/types';
import { defaultCapabilities } from '../content/defaults';
import type { Lang } from '../i18n';

/**
 * GP-02B — SYNTHETIC FIXTURES FOR THE ISOLATED SHOWCASE PREVIEW.
 *
 * ============================================================================
 *  NONE OF THIS IS REAL.
 *
 *  Every product, project, case study, client, outcome figure, team member and
 *  article below is invented so the owner can see the proposed sections before
 *  the CMS exists. No real client, engagement or result is described here, and
 *  nothing in this file may ever be presented as the business's actual record.
 *
 *  This module is imported ONLY by the development-only preview route, which
 *  returns 404 in production and is excluded from indexing and the sitemap. It
 *  is never imported by the public homepage.
 * ============================================================================
 *
 * Fixtures are written at realistic content lengths — long project titles, full
 * paragraphs, five-item feature lists — because a preview built from short, tidy
 * strings hides exactly the layout problems a preview exists to catch.
 */

/** Marker shown on every synthetic card in the preview. */
export const SYNTHETIC_MARKER = 'SAMPLE';

/**
 * Inline SVG placeholders. Locally generated, no third-party asset, no network
 * request, no licence question. Each is a labelled gradient panel so the owner can
 * see composition and proportion without mistaking it for a real screenshot.
 */
function placeholder(id: string, label: string, from: string, to: string, frame: MediaRef['frame'] = 'none'): MediaRef {
  // Type is kept small and centred so it survives the crop when a frame uses a
  // tighter aspect ratio than the artwork. A diagonal hatch keeps the panel legible
  // as a placeholder even when the caption is cropped out entirely.
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="750" viewBox="0 0 1200 750">
    <defs>
      <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="${from}"/><stop offset="1" stop-color="${to}"/>
      </linearGradient>
      <pattern id="h" width="28" height="28" patternTransform="rotate(45)" patternUnits="userSpaceOnUse">
        <rect width="28" height="28" fill="none"/>
        <line x1="0" y1="0" x2="0" y2="28" stroke="#ffffff" stroke-opacity="0.10" stroke-width="10"/>
      </pattern>
    </defs>
    <rect width="1200" height="750" fill="url(#g)"/>
    <rect width="1200" height="750" fill="url(#h)"/>
    <g font-family="system-ui,sans-serif" text-anchor="middle">
      <text x="600" y="368" font-size="30" font-weight="700" fill="#ffffff" fill-opacity="0.95">${label}</text>
      <text x="600" y="406" font-size="19" fill="#ffffff" fill-opacity="0.72">Sample placeholder</text>
    </g>
  </svg>`;
  return {
    id,
    url: `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`,
    alt: `${label} — sample placeholder image, not a real screenshot`,
    frame,
    width: 1200,
    height: 750,
  };
}

// ---------------------------------------------------------------------------
// Products
// ---------------------------------------------------------------------------

function products(lang: Lang): Product[] {
  const bn = lang === 'bn';
  return [
    {
      id: 1,
      slug: 'sample-survey-platform',
      name: bn ? '[নমুনা] সার্ভে ও ডেটা কালেকশন প্ল্যাটফর্ম' : '[Sample] Survey and data collection platform',
      tagline: bn ? 'মাঠপর্যায়ের ডেটা সংগ্রহ থেকে বিশ্লেষণ পর্যন্ত' : 'From field collection through to analysis',
      description: bn
        ? 'এটি একটি নমুনা রেকর্ড। প্রশ্নপত্র তৈরি, অফলাইন ডেটা সংগ্রহ, ভ্যালিডেশন ও সরাসরি পরিসংখ্যানিক বিশ্লেষণে রপ্তানি — একটি সম্পূর্ণ সার্ভে ওয়ার্কফ্লো একটি জায়গায়।'
        : 'This is a sample record. Questionnaire design, offline field collection, validation rules and direct export into statistical analysis — a complete survey workflow in one place.',
      category: bn ? 'ডেটা কালেকশন' : 'Data collection',
      logo: null,
      cover: placeholder('p1-cover', 'Product cover', '#0b4fd8', '#7a2ff2', 'browser'),
      gallery: [
        placeholder('p1-g1', 'Questionnaire builder', '#0b4fd8', '#2f8bff', 'browser'),
        placeholder('p1-g2', 'Field app', '#7a2ff2', '#b45cff', 'phone'),
      ],
      demoVideo: placeholder('p1-v', 'Product walkthrough', '#13202f', '#2f4a6d'),
      features: bn
        ? ['ড্র্যাগ-অ্যান্ড-ড্রপ প্রশ্নপত্র বিল্ডার', 'অফলাইন ডেটা সংগ্রহ ও সিঙ্ক', 'রিয়েল-টাইম ভ্যালিডেশন রুল', 'এনুমারেটর ব্যবস্থাপনা', 'SPSS ও CSV রপ্তানি']
        : ['Drag-and-drop questionnaire builder', 'Offline collection with background sync', 'Real-time validation rules', 'Enumerator management', 'Export to SPSS and CSV'],
      benefits: bn
        ? ['ডেটা এন্ট্রির সময় উল্লেখযোগ্যভাবে কমে', 'হাতে লেখা ফর্মের ভুল এড়ানো যায়', 'বিশ্লেষণ শুরু করা যায় সংগ্রহ শেষ হওয়ার দিনই']
        : ['Cuts the data-entry step out entirely', 'Removes transcription errors from paper forms', 'Analysis can begin the day collection closes'],
      techStack: ['Next.js', 'PostgreSQL', 'Python', 'pandas'],
      availability: 'beta',
      pricingModel: 'custom-quote',
      priceLabel: bn ? 'কোটেশন অনুযায়ী' : 'Priced per quotation',
      ctas: [
        { intent: 'product-demo', label: bn ? 'ডেমো রিকোয়েস্ট করুন' : 'Request a demo', href: '#inquiry', variant: 'primary' },
        { intent: 'explore-product', label: bn ? 'বিস্তারিত' : 'Learn more', href: '#products', variant: 'link' },
      ],
      isFeatured: true,
    },
    {
      id: 2,
      slug: 'sample-analysis-toolkit',
      name: bn ? '[নমুনা] স্ট্যাটিস্টিক্যাল রিপোর্ট টুলকিট' : '[Sample] Statistical reporting toolkit',
      tagline: bn ? 'বিশ্লেষণ থেকে প্রকাশযোগ্য টেবিল' : 'Analysis to publication-ready tables',
      description: bn
        ? 'এটি একটি নমুনা রেকর্ড। পরিসংখ্যানিক ফলাফল থেকে জার্নাল-ফরম্যাটের টেবিল ও চার্ট তৈরি করার রিইউজেবল টুলকিট।'
        : 'This is a sample record. A reusable toolkit that turns statistical output into journal-format tables and figures.',
      category: bn ? 'বিশ্লেষণ' : 'Analysis',
      logo: null,
      cover: placeholder('p2-cover', 'Reporting toolkit', '#f08a1c', '#ff6a3d', 'browser'),
      gallery: [],
      demoVideo: null,
      features: bn
        ? ['APA ও জার্নাল টেবিল ফরম্যাট', 'রিপ্রোডিউসিবল আউটপুট', 'চার্ট টেমপ্লেট']
        : ['APA and journal table formats', 'Reproducible output', 'Figure templates'],
      benefits: bn ? ['ফরম্যাটিংয়ে সময় বাঁচে'] : ['Removes the formatting pass entirely'],
      techStack: ['Python', 'R', 'LaTeX'],
      availability: 'coming-soon',
      pricingModel: 'one-time',
      priceLabel: bn ? 'এককালীন মূল্য' : 'One-time price',
      ctas: [{ intent: 'product-demo', label: bn ? 'আগ্রহ জানান' : 'Register interest', href: '#inquiry', variant: 'secondary' }],
      isFeatured: false,
    },
    {
      id: 3,
      slug: 'sample-dashboard',
      name: bn ? '[নমুনা] রিসার্চ ড্যাশবোর্ড' : '[Sample] Research dashboard',
      tagline: bn ? 'চলমান গবেষণার অগ্রগতি এক জায়গায়' : 'Live view of a running study',
      description: bn
        ? 'এটি একটি নমুনা রেকর্ড। চলমান গবেষণার নমুনা সংগ্রহ, রেসপন্স রেট ও ডেটা কোয়ালিটি একসঙ্গে দেখার ড্যাশবোর্ড।'
        : 'This is a sample record. A dashboard showing sample accrual, response rate and data quality for a study in progress.',
      category: bn ? 'মনিটরিং' : 'Monitoring',
      logo: null,
      cover: placeholder('p3-cover', 'Research dashboard', '#0e7490', '#2f8bff', 'browser'),
      gallery: [],
      demoVideo: null,
      features: bn ? ['রেসপন্স রেট ট্র্যাকিং', 'ডেটা কোয়ালিটি ফ্ল্যাগ'] : ['Response-rate tracking', 'Data-quality flags'],
      benefits: [],
      techStack: ['Next.js', 'PostgreSQL'],
      availability: 'available',
      pricingModel: 'subscription',
      priceLabel: bn ? 'সাবস্ক্রিপশন' : 'Subscription',
      ctas: [{ intent: 'product-demo', label: bn ? 'ডেমো দেখুন' : 'View demo', href: '#inquiry', variant: 'secondary' }],
      isFeatured: false,
    },
  ];
}

// ---------------------------------------------------------------------------
// Projects
// ---------------------------------------------------------------------------

function projects(lang: Lang): Project[] {
  const bn = lang === 'bn';
  const cat = (k: Project['category']) =>
    (bn
      ? { website: 'ওয়েবসাইট ডেভেলপমেন্ট', software: 'সফটওয়্যার ডেভেলপমেন্ট', research: 'রিসার্চ প্রজেক্ট', 'data-analysis': 'ডেটা ও পরিসংখ্যান বিশ্লেষণ', 'ai-ml': 'এআই ও মেশিন লার্নিং', automation: 'বিজনেস অটোমেশন', 'digital-solution': 'ডিজিটাল সলিউশন' }
      : { website: 'Website development', software: 'Software development', research: 'Research project', 'data-analysis': 'Statistical and data analysis', 'ai-ml': 'AI and machine learning', automation: 'Business automation', 'digital-solution': 'Digital solution' })[k];

  return [
    {
      id: 1,
      slug: 'sample-churn-model',
      title: bn
        ? '[নমুনা] গ্রাহক ধরে রাখার পূর্বাভাস মডেল ও ব্যাখ্যাযোগ্য এআই রিপোর্ট'
        : '[Sample] Customer retention prediction model with an explainable AI report',
      summary: bn
        ? 'এটি একটি নমুনা প্রজেক্ট। ঐতিহাসিক লেনদেনের ডেটা থেকে কোন গ্রাহক চলে যেতে পারেন তা আগাম চিহ্নিত করার মডেল, সঙ্গে প্রতিটি পূর্বাভাসের কারণ ব্যাখ্যা করা SHAP রিপোর্ট।'
        : 'This is a sample project. A model that flags which customers are likely to leave, built on historical transaction data, with a SHAP report explaining the reasoning behind every prediction.',
      category: 'ai-ml',
      categoryLabel: cat('ai-ml'),
      clientName: null,
      sector: bn ? 'খুচরা বিক্রয়' : 'Retail',
      completedOn: '2026',
      cover: placeholder('pr1', 'Model dashboard', '#0b4fd8', '#7a2ff2', 'browser'),
      gallery: [],
      video: placeholder('pr1-v', 'Walkthrough', '#13202f', '#2f4a6d'),
      techTags: ['Python', 'scikit-learn', 'SHAP', 'PostgreSQL'],
      liveUrl: null,
      results: [
        { label: bn ? 'নমুনা' : 'Sample', value: bn ? '১২ মাস' : '12 months' },
        { label: bn ? 'ফিচার' : 'Features', value: '38' },
        { label: bn ? 'মডেল' : 'Model', value: 'Gradient boosting' },
      ],
      resultsVerified: false,
      relatedServiceIds: [],
      isFeatured: true,
    },
    {
      id: 2,
      slug: 'sample-institute-site',
      title: bn ? '[নমুনা] গবেষণা প্রতিষ্ঠানের ওয়েবসাইট ও প্রকাশনা আর্কাইভ' : '[Sample] Research institute website and publication archive',
      summary: bn
        ? 'এটি একটি নমুনা প্রজেক্ট। দ্বিভাষিক ওয়েবসাইট, প্রকাশনা আর্কাইভ ও গবেষক প্রোফাইল ব্যবস্থাপনা।'
        : 'This is a sample project. A bilingual website with a searchable publication archive and researcher profile management.',
      category: 'website',
      categoryLabel: cat('website'),
      clientName: null,
      sector: bn ? 'শিক্ষা ও গবেষণা' : 'Education and research',
      completedOn: '2025',
      cover: placeholder('pr2', 'Institute website', '#0e7490', '#2f8bff', 'browser'),
      gallery: [],
      video: null,
      techTags: ['Next.js', 'PostgreSQL', 'TypeScript'],
      liveUrl: null,
      results: [],
      resultsVerified: false,
      relatedServiceIds: [],
      isFeatured: false,
    },
    {
      id: 3,
      slug: 'sample-survey-analysis',
      title: bn ? '[নমুনা] জাতীয় পর্যায়ের জরিপের পরিসংখ্যানিক বিশ্লেষণ' : '[Sample] Statistical analysis of a national-scale survey',
      summary: bn
        ? 'এটি একটি নমুনা প্রজেক্ট। ওয়েট প্রয়োগ, ইনফারেনশিয়াল টেস্ট ও রিগ্রেশন বিশ্লেষণসহ সম্পূর্ণ রিপোর্ট।'
        : 'This is a sample project. Weighting, inferential tests and regression analysis, delivered as a full written report.',
      category: 'data-analysis',
      categoryLabel: cat('data-analysis'),
      clientName: null,
      sector: bn ? 'উন্নয়ন সংস্থা' : 'Development sector',
      completedOn: '2025',
      cover: placeholder('pr3', 'Analysis report', '#f08a1c', '#ff6a3d'),
      gallery: [],
      video: null,
      techTags: ['SPSS', 'R', 'Stata'],
      liveUrl: null,
      results: [],
      resultsVerified: false,
      relatedServiceIds: [],
      isFeatured: false,
    },
    {
      id: 4,
      slug: 'sample-automation',
      title: bn ? '[নমুনা] রিপোর্ট তৈরির প্রক্রিয়া অটোমেশন' : '[Sample] Reporting workflow automation',
      summary: bn
        ? 'এটি একটি নমুনা প্রজেক্ট। প্রতি মাসে হাতে তৈরি রিপোর্টের প্রক্রিয়া স্বয়ংক্রিয় করা।'
        : 'This is a sample project. Automating a monthly reporting process that was previously assembled by hand.',
      category: 'automation',
      categoryLabel: cat('automation'),
      clientName: null,
      sector: bn ? 'ব্যবসা' : 'Business services',
      completedOn: '2026',
      cover: placeholder('pr4', 'Automation flow', '#7a2ff2', '#b45cff'),
      gallery: [],
      video: null,
      techTags: ['Python', 'Airflow'],
      liveUrl: null,
      results: [],
      resultsVerified: false,
      relatedServiceIds: [],
      isFeatured: false,
    },
  ];
}

// ---------------------------------------------------------------------------
// Case studies, industries, technology, team, insights
// ---------------------------------------------------------------------------

function caseStudies(lang: Lang): CaseStudy[] {
  const bn = lang === 'bn';
  return [
    {
      id: 1,
      slug: 'sample-case-churn',
      title: bn ? '[নমুনা] পূর্বাভাস মডেল থেকে সিদ্ধান্ত পর্যন্ত' : '[Sample] From a prediction model to an actual decision',
      projectId: 1,
      problem: bn
        ? 'এটি একটি নমুনা কেস স্টাডি। প্রতিষ্ঠানটি জানত গ্রাহক কমছে, কিন্তু কারা এবং কেন চলে যাচ্ছেন তা জানার উপায় ছিল না।'
        : 'This is a sample case study. The organisation knew customers were leaving but had no way to see which ones, or why.',
      methodology: bn
        ? 'বারো মাসের লেনদেনের ডেটা থেকে ফিচার তৈরি, শ্রেণিবিন্যাস মডেল প্রশিক্ষণ এবং SHAP দিয়ে প্রতিটি পূর্বাভাসের ব্যাখ্যা।'
        : 'Feature engineering over twelve months of transaction data, a classification model, and SHAP to explain each individual prediction.',
      solution: bn
        ? 'ঝুঁকিপূর্ণ গ্রাহকের তালিকা ও প্রতিটি ক্ষেত্রে কোন ফ্যাক্টর সবচেয়ে বেশি প্রভাব ফেলছে তার ব্যাখ্যা।'
        : 'A ranked at-risk list, each entry showing which factors drove that particular prediction.',
      implementation: bn
        ? 'মাসিক ব্যাচে মডেল চালানো এবং ফলাফল বিদ্যমান রিপোর্টিং প্রক্রিয়ায় যুক্ত করা।'
        : 'The model runs as a monthly batch and its output feeds the existing reporting process.',
      outcomes: [
        { label: bn ? 'মডেল AUC' : 'Model AUC', value: '0.000' },
        { label: bn ? 'পর্যালোচিত গ্রাহক' : 'Accounts scored', value: '0' },
      ],
      outcomesVerified: false,
      cover: placeholder('cs1', 'Case study', '#0b4fd8', '#7a2ff2'),
      visuals: [],
      isFeatured: true,
    },
  ];
}

function industries(lang: Lang): Industry[] {
  const bn = lang === 'bn';
  const rows: [string, string, string, string[]][] = bn
    ? [
        ['শিক্ষার্থী', 'থিসিস, ডিজারটেশন ও কোর্স প্রজেক্টে পদ্ধতি ও বিশ্লেষণ সহায়তা।', 'team', ['মেথডোলজি গাইডেন্স', 'ডেটা বিশ্লেষণ', 'লেখার কাঠামো']],
        ['গবেষক', 'প্রকাশনার জন্য বিশ্লেষণ, পুনঃবিশ্লেষণ ও ম্যানুস্ক্রিপ্ট সহায়তা।', 'research', ['পরিসংখ্যানিক পর্যালোচনা', 'জার্নাল ফরম্যাটিং', 'রিভিউয়ার রেসপন্স']],
        ['প্রতিষ্ঠান ও ব্যবসা', 'বাজার গবেষণা, ডেটা বিশ্লেষণ ও ডিজিটাল সমাধান।', 'general', ['বাজার গবেষণা', 'ড্যাশবোর্ড', 'অটোমেশন']],
      ]
    : [
        ['Students', 'Methodology and analysis support for theses, dissertations and course projects.', 'team', ['Methodology guidance', 'Data analysis', 'Structuring the write-up']],
        ['Researchers', 'Analysis, re-analysis and manuscript support for publication.', 'research', ['Statistical review', 'Journal formatting', 'Responding to reviewers']],
        ['Institutions and businesses', 'Market research, data analysis and digital solutions.', 'general', ['Market research', 'Dashboards', 'Automation']],
      ];
  return rows.map(([name, summary, icon, needs], i) => ({
    id: i + 1,
    slug: `sample-industry-${i + 1}`,
    name: `[${bn ? 'নমুনা' : 'Sample'}] ${name}`,
    summary,
    icon,
    needs,
  }));
}

function technologies(lang: Lang): TechnologyGroup[] {
  const bn = lang === 'bn';
  return [
    {
      id: 1,
      name: bn ? 'পরিসংখ্যান ও বিশ্লেষণ' : 'Statistics and analysis',
      summary: bn ? 'জরিপ ও পরীক্ষামূলক ডেটার বিশ্লেষণে যা ব্যবহার করা হয়।' : 'What we use on survey and experimental data.',
      items: ['SPSS', 'R', 'Stata', 'Python', 'pandas'].map((name) => ({ name, logo: null })),
    },
    {
      id: 2,
      name: bn ? 'মেশিন লার্নিং ও এআই' : 'Machine learning and AI',
      summary: bn ? 'মডেল তৈরি ও ফলাফল ব্যাখ্যার জন্য।' : 'For building models and explaining what they produce.',
      items: ['scikit-learn', 'PyTorch', 'SHAP', 'XGBoost'].map((name) => ({ name, logo: null })),
    },
    {
      id: 3,
      name: bn ? 'সফটওয়্যার ও ডেটা' : 'Software and data',
      summary: bn ? 'বিশ্লেষণকে ব্যবহারযোগ্য সিস্টেমে রূপ দিতে।' : 'For turning analysis into something people can use.',
      items: ['Next.js', 'TypeScript', 'PostgreSQL', 'Docker'].map((name) => ({ name, logo: null })),
    },
  ];
}

function team(lang: Lang): TeamMember[] {
  const bn = lang === 'bn';
  return [
    {
      id: 1,
      name: bn ? '[নমুনা] প্রোফাইল এক' : '[Sample] Profile one',
      role: bn ? 'রিসার্চ কনসালট্যান্ট' : 'Research consultant',
      bio: bn
        ? 'এটি একটি নমুনা প্রোফাইল। প্রকৃত টিম প্রোফাইল মালিক নিজে যুক্ত করবেন।'
        : 'This is a sample profile. Real team profiles are added by the owner.',
      qualifications: bn ? ['নমুনা যোগ্যতা'] : ['Sample qualification'],
      photo: placeholder('t1', 'Photo', '#0b4fd8', '#2f8bff'),
      links: [],
    },
    {
      id: 2,
      name: bn ? '[নমুনা] প্রোফাইল দুই' : '[Sample] Profile two',
      role: bn ? 'ডেটা সায়েন্টিস্ট' : 'Data scientist',
      bio: bn ? 'এটি একটি নমুনা প্রোফাইল।' : 'This is a sample profile.',
      qualifications: [],
      photo: null,
      links: [],
    },
  ];
}

function insights(lang: Lang): Insight[] {
  const bn = lang === 'bn';
  return [
    {
      id: 1,
      slug: 'sample-article-1',
      title: bn ? '[নমুনা] কেন p-value একা যথেষ্ট নয়' : '[Sample] Why a p-value on its own is not enough',
      excerpt: bn
        ? 'এটি একটি নমুনা লেখা। প্রভাবের আকার ও কনফিডেন্স ইন্টারভাল কেন সমান গুরুত্বপূর্ণ।'
        : 'This is a sample article. Why effect size and confidence intervals matter just as much.',
      category: bn ? 'পরিসংখ্যান' : 'Statistics',
      published_on: '2026',
      reading_minutes: 6,
      cover: placeholder('i1', 'Article', '#0e7490', '#2f8bff'),
      href: '#insights',
    },
    {
      id: 2,
      slug: 'sample-article-2',
      title: bn ? '[নমুনা] ব্যাখ্যাযোগ্য এআই কী এবং কেন দরকার' : '[Sample] What explainable AI is, and why it matters',
      excerpt: bn ? 'এটি একটি নমুনা লেখা।' : 'This is a sample article.',
      category: bn ? 'এআই' : 'AI',
      published_on: '2026',
      reading_minutes: 4,
      cover: null,
      href: '#insights',
    },
    {
      id: 3,
      slug: 'sample-article-3',
      title: bn ? '[নমুনা] জরিপের নমুনা আকার নির্ধারণ' : '[Sample] Choosing a survey sample size',
      excerpt: bn ? 'এটি একটি নমুনা লেখা।' : 'This is a sample article.',
      category: bn ? 'পদ্ধতি' : 'Methods',
      published_on: '2025',
      reading_minutes: 8,
      cover: null,
      href: '#insights',
    },
  ];
}

// ---------------------------------------------------------------------------
// Preview states
// ---------------------------------------------------------------------------

export type ShowcaseState = 'populated' | 'single' | 'empty';

/**
 * Builds a synthetic bundle for one preview state.
 *
 *   populated  every section at multi-item length,
 *   single     one record per section, to check the degenerate grid cases,
 *   empty      nothing published, which should hide every record-backed section.
 */
export function showcaseContent(lang: Lang, state: ShowcaseState = 'populated'): BusinessContent {
  const bn = lang === 'bn';
  const base: BusinessContent = {
    announcement: {
      id: 'sample-announcement',
      message: bn
        ? '[নমুনা] এটি একটি ঘোষণা বারের উদাহরণ।'
        : '[Sample] This is an example of the announcement bar.',
      cta: { intent: 'consultation', label: bn ? 'বিস্তারিত' : 'Learn more', href: '#inquiry' },
      starts_at: null,
      ends_at: null,
      dismissible: true,
    },
    capabilities: defaultCapabilities(lang),
    serviceCategories: [],
    products: products(lang),
    projects: projects(lang),
    caseStudies: caseStudies(lang),
    industries: industries(lang),
    technologies: technologies(lang),
    team: team(lang),
    insights: insights(lang),
    whyUs: [
      { title: bn ? '[নমুনা] পদ্ধতিগত স্বচ্ছতা' : '[Sample] Methodological transparency', text: bn ? 'প্রতিটি সিদ্ধান্তের কারণ লিখিতভাবে জানানো হয়।' : 'Every methodological choice is written down and explained.', icon: 'shield' },
      { title: bn ? '[নমুনা] নির্ধারিত সময়' : '[Sample] Agreed timelines', text: bn ? 'কাজ শুরুর আগেই সময়সীমা ঠিক করা হয়।' : 'Timelines are agreed before work begins.', icon: 'clock' },
      { title: bn ? '[নমুনা] সরাসরি যোগাযোগ' : '[Sample] Direct contact', text: bn ? 'যিনি কাজ করছেন তাঁর সঙ্গেই কথা বলবেন।' : 'You talk to the person doing the work.', icon: 'team' },
      { title: bn ? '[নমুনা] পুনরুৎপাদনযোগ্য কাজ' : '[Sample] Reproducible work', text: bn ? 'কোড ও ধাপ সংরক্ষণ করা হয়।' : 'Code and steps are kept so the work can be re-run.', icon: 'check' },
    ],
    processSteps: [
      { id: 1, title: bn ? '[নমুনা] রিকোয়ারমেন্ট পাঠান' : '[Sample] Send your requirement', text: bn ? 'প্রজেক্টের ধরন, বাজেট ও ডেডলাইন লিখুন।' : 'Tell us the project type, budget and deadline.' },
      { id: 2, title: bn ? '[নমুনা] আলোচনা ও কোটেশন' : '[Sample] Discussion and quotation', text: bn ? 'স্কোপ, মূল্য ও টাইমলাইন জানানো হয়।' : 'We confirm the scope, price and timeline.' },
      { id: 3, title: bn ? '[নমুনা] কাজ শুরু' : '[Sample] Start the work', text: bn ? 'শর্তে সম্মত হলে কাজ শুরু হয়।' : 'Work starts once the terms are agreed.' },
      { id: 4, title: bn ? '[নমুনা] পর্যালোচনা' : '[Sample] Review', text: bn ? 'মাঝপথে অগ্রগতি দেখানো হয়।' : 'Progress is shown partway through.' },
      { id: 5, title: bn ? '[নমুনা] ডেলিভারি' : '[Sample] Delivery', text: bn ? 'চুক্তি অনুযায়ী ডেলিভারি দেওয়া হয়।' : 'Delivered as the agreement defines.' },
      { id: 6, title: bn ? '[নমুনা] সংশোধন' : '[Sample] Revisions', text: bn ? 'সংশোধনের পরিধি চুক্তিতে ঠিক করা থাকে।' : 'The revision scope is set in the agreement.' },
    ],
    finalCta: {
      title: bn ? '[নমুনা] আপনার প্রজেক্ট নিয়ে আলোচনা করুন' : '[Sample] Let us talk about your project',
      lead: bn ? 'এটি ফাইনাল সিটিএ ব্যান্ডের উদাহরণ।' : 'This is an example of the closing CTA band.',
      ctas: [{ intent: 'consultation', label: bn ? 'পরামর্শের অনুরোধ করুন' : 'Request a consultation', href: '#inquiry', variant: 'primary' }],
    },
  };

  if (state === 'empty') {
    return {
      announcement: null,
      capabilities: defaultCapabilities(lang),
      serviceCategories: [],
      products: [],
      projects: [],
      caseStudies: [],
      industries: [],
      technologies: [],
      team: [],
      insights: [],
      whyUs: [],
      processSteps: [],
      finalCta: null,
    };
  }

  if (state === 'single') {
    return {
      ...base,
      products: base.products.slice(0, 1),
      projects: base.projects.slice(0, 1),
      caseStudies: base.caseStudies.slice(0, 1),
      industries: base.industries.slice(0, 1),
      technologies: base.technologies.slice(0, 1),
      team: base.team.slice(0, 1),
      insights: base.insights.slice(0, 1),
      whyUs: base.whyUs.slice(0, 1),
      processSteps: base.processSteps.slice(0, 1),
    };
  }

  return base;
}
