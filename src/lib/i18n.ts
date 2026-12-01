// All fixed text of the public website, in Bangla and English.
// Content that changes often (services, testimonials, FAQs, contact details, About text)
// is edited in the admin panel instead — see src/lib/settings.ts and the database.

export const LANGS = ['bn', 'en'] as const;
export type Lang = (typeof LANGS)[number];
export const DEFAULT_LANG: Lang = 'bn';

export const LANG_NAMES: Record<Lang, string> = { bn: 'বাংলা', en: 'English' };

export function isLang(value: unknown): value is Lang {
  return value === 'bn' || value === 'en';
}

/** URL of the home page in a language: Bangla lives at "/", English at "/en". */
export function homePath(lang: Lang): string {
  return lang === 'bn' ? '/' : '/en';
}

/** Returns the text in the wanted language, or the other language when that one is empty. */
export function pick(lang: Lang, bn: string | null | undefined, en: string | null | undefined): string {
  const first = (lang === 'bn' ? bn : en)?.trim();
  const second = (lang === 'bn' ? en : bn)?.trim();
  return first || second || '';
}

export function pickList(lang: Lang, bn: string[] | null | undefined, en: string[] | null | undefined): string[] {
  const first = (lang === 'bn' ? bn : en) ?? [];
  const second = (lang === 'bn' ? en : bn) ?? [];
  return first.length ? first : second;
}

const bn = {
  meta: {
    title: 'Research & Beyond — একাডেমিক রিসার্চ, ডেটা অ্যানালিসিস ও মেশিন লার্নিং',
    description:
      'গবেষক, শিক্ষার্থী ও প্রফেশনালদের জন্য রিসার্চ কনসালটেন্সি, স্ট্যাটিস্টিক্যাল ডেটা অ্যানালিসিস, মেশিন লার্নিং ও বিহেভিয়ারাল/মার্কেট রিসার্চ সলিউশন।',
    ogDescription: 'একাডেমিক রিসার্চ, ডেটা অ্যানালিসিস ও মেশিন লার্নিং সলিউশন এক ঠিকানায়।',
  },
  skipToForm: 'সরাসরি ফর্মে যান',
  nav: {
    services: 'সার্ভিস',
    process: 'যেভাবে কাজ হয়',
    about: 'আমাদের সম্পর্কে',
    reviews: 'মতামত',
    faq: 'সাধারণ প্রশ্ন',
    cta: 'পরামর্শের অনুরোধ করুন',
    ctaShort: 'রিকোয়ারমেন্ট পাঠান',
    home: 'Research & Beyond — শুরুতে ফিরে যান',
    main: 'প্রধান মেনু',
    mobile: 'মোবাইল মেনু',
    open: 'মেনু খুলুন',
    close: 'মেনু বন্ধ করুন',
  },
  switches: {
    language: 'ভাষা বদলান',
    theme: 'ডার্ক বা লাইট থিম বদলান',
  },
  hero: {
    pill: (responseTime: string) => responseTime ? `${responseTime} রিপ্লাই পাবেন` : 'প্রজেক্ট নিয়ে আলোচনা',
    titleA: 'গবেষণা পরামর্শ, পরিসংখ্যান ও ডেটা বিশ্লেষণ',
    titleB: 'আপনার প্রজেক্টের জন্য',
    lead: 'গবেষণার পদ্ধতি, পরিসংখ্যান বিশ্লেষণ, মেশিন লার্নিং বা বাজার গবেষণা নিয়ে সহায়তা দরকার? কাজের পরিধি, মূল্য ও সময়সীমা নিয়ে আলোচনার জন্য প্রজেক্টের বিবরণ পাঠান।',
    primaryCta: 'পরামর্শের অনুরোধ করুন',
    secondaryCta: 'সেবাগুলো দেখুন',
    figureLabel: 'SHAP summary plot — কোন ফ্যাক্টর ফলাফলকে কতটা প্রভাবিত করে',
    figureCaption: 'Explainable AI: SHAP প্লটে দেখা যায়, কোন ফ্যাক্টর ফলাফলকে কতটা বাড়ায় বা কমায়।',
  },
  assurances: [
    {
      title: 'গবেষণার পদ্ধতি',
      text: 'গবেষণার প্রশ্ন অনুযায়ী পদ্ধতি ও বিশ্লেষণের বিকল্পগুলো নিয়ে আলোচনা করুন।',
    },
    {
      title: 'ডেটা শেয়ারিং',
      text: 'প্রাথমিক আলোচনায় সংবেদনশীল তথ্য বাদ দিন। প্রয়োজনে পরে তথ্য ভাগ করার পদ্ধতি ঠিক করুন।',
    },
    {
      title: 'কাজের পরিধি ও সময়সীমা',
      text: 'কাজ শুরু করার আগে কোটেশন ও সময়সীমা নিয়ে আলোচনা করুন।',
    },
  ],
  services: {
    title: 'আমাদের সার্ভিস',
    lead: 'যে সার্ভিসটি দরকার সেটি বেছে নিন — ফর্মে সার্ভিসটি আগে থেকেই নির্বাচিত থাকবে।',
    request: 'এই সেবা নিয়ে কথা বলুন',
    priceFrom: (price: string) => `${price} থেকে`,
    pricePerProject: 'প্রজেক্ট অনুযায়ী মূল্য',
  },
  process: {
    title: 'যেভাবে কাজ হয়',
    lead: 'রিকোয়ারমেন্ট পাঠানো থেকে ডেলিভারি পর্যন্ত চারটি ধাপ।',
    steps: [
      {
        title: 'রিকোয়ারমেন্ট পাঠান',
        text: 'ফর্মে প্রজেক্টের ধরন, বাজেট, ডেডলাইন ও সংক্ষিপ্ত বিবরণ লিখুন। সংবেদনশীল তথ্য বাদ দিন।',
      },
      {
        title: 'আলোচনা ও কোটেশন',
        text: 'আমরা রিকোয়ারমেন্ট রিভিউ করে যোগাযোগ করি এবং কাজের স্কোপ, মূল্য ও টাইমলাইন জানাই।',
      },
      {
        title: 'কাজ শুরু',
        text: 'কাজের পরিধি ও শর্তে উভয় পক্ষ সম্মত হলে কাজ শুরু হয়।',
      },
      {
        title: 'ডেলিভারি ও সংশোধন',
        text: 'ডেলিভারি ও সংশোধনের পরিধি প্রজেক্টের চুক্তিতে ঠিক করুন।',
      },
    ],
  },
  about: {
    title: 'রিসার্চ অ্যান্ড বেয়ন্ড সম্পর্কে',
    qualityTitle: 'আলোচনার বিষয়',
    quality: [
      'গবেষণার প্রশ্ন ও উপযুক্ত পদ্ধতি',
      'ডেটা, বিশ্লেষণের পরিধি ও সীমাবদ্ধতা',
      'ফলাফল কীভাবে ব্যাখ্যা ও উপস্থাপন করবেন',
    ],
  },
  reviews: {
    title: 'ক্লায়েন্ট ও গবেষকদের মতামত',
    prev: 'আগের রিভিউ',
    next: 'পরের রিভিউ',
    region: 'রিভিউ তালিকা — পাশে স্ক্রল করুন',
    rating: (n: string) => `রেটিং: ৫-এর মধ্যে ${n}`,
    goTo: (n: string) => `${n} নম্বর রিভিউ দেখুন`,
    pause: 'স্লাইড থামান',
    play: 'স্লাইড চালু করুন',
  },
  faq: {
    title: 'সাধারণ প্রশ্ন',
    lead: 'রিকোয়ারমেন্ট পাঠানোর আগে যে প্রশ্নগুলো সবচেয়ে বেশি আসে।',
    more: 'উত্তর পাননি? সরাসরি জিজ্ঞেস করুন।',
    moreCta: 'WhatsApp-এ প্রশ্ন করুন',
  },
  inquiry: {
    title: 'প্রজেক্ট রিকোয়ারমেন্ট পাঠান',
    lead: 'কী ধরনের সাহায্য দরকার তা জানান। প্রজেক্টের পরিধি, মূল্য ও সময়সীমা নিয়ে আলোচনা করা যাবে।',
    pointFiles: 'আপলোড করা ফাইলের কোনো পাবলিক লিংক থাকে না — শুধু আমাদের টিম দেখতে পায়।',
    pointRef: 'ফর্ম জমা হলে রেফারেন্স নম্বরটি এই পেজেই দেখাবে।',
    whatsappPrompt: 'ফর্ম পূরণ করতে না চাইলে সরাসরি মেসেজ দিন।',
    whatsappCta: 'WhatsApp-এ কথা বলুন',
    name: 'আপনার নাম',
    email: 'ইমেইল',
    phone: 'ফোন / WhatsApp নম্বর',
    contactMethod: 'যোগাযোগের পছন্দের মাধ্যম',
    service: 'প্রজেক্টের ধরন',
    servicePlaceholder: 'সার্ভিস বেছে নিন',
    serviceOther: 'অন্য কিছু / নিশ্চিত নই',
    budget: 'আনুমানিক বাজেট',
    budgetPlaceholder: 'বাজেট রেঞ্জ বেছে নিন',
    deadline: 'কাঙ্ক্ষিত ডেডলাইন',
    description: 'প্রজেক্টের সংক্ষিপ্ত বিবরণ',
    descriptionPlaceholder: 'প্রজেক্ট ও প্রয়োজনীয় সহায়তা সংক্ষেপে লিখুন। গোপন বা ব্যক্তিকে শনাক্ত করা যায় এমন গবেষণা তথ্য দেবেন না।',
    files: 'ডেটাসেট বা ডকুমেন্ট (ঐচ্ছিক)',
    filesHint: (maxFiles: string, maxMb: string) =>
      `ফাইল বেছে নিতে ক্লিক করুন — সর্বোচ্চ ${maxFiles}টি ফাইল, মোট ${maxMb} MB পর্যন্ত`,
    removeFile: (name: string) => `${name} বাদ দিন`,
    submit: 'পরামর্শের অনুরোধ করুন',
    sending: 'পাঠানো হচ্ছে…',
    note: 'এই ফর্ম দিয়ে পরামর্শের অনুরোধ করা হয়। অর্ডার নিশ্চিত করা বা পেমেন্টের জন্য আলাদা সম্মতি লাগবে।',
    successTitle: 'রিকোয়ারমেন্ট আমরা পেয়েছি',
    successBody: 'এই রেফারেন্স নম্বরটি সংরক্ষণ করুন।',
    successRef: 'আপনার রেফারেন্স নম্বর',
    again: 'আরেকটি রিকোয়ারমেন্ট পাঠান',
    errorGeneric: 'রিকোয়ারমেন্ট জমা দেওয়া যায়নি। আবার চেষ্টা করুন।',
    errorNetwork: 'সংযোগে সমস্যা হয়েছে। জমা হয়েছে কি না নিশ্চিত না হলে আবার পাঠানোর আগে কিছুক্ষণ অপেক্ষা করুন।',
  },
  footer: {
    blurb: 'গবেষণা পরামর্শ, পরিসংখ্যান বিশ্লেষণ, মেশিন লার্নিং ও বাজার গবেষণা।',
    sections: 'পেজের অংশ',
    contact: 'যোগাযোগ',
    sendRequirement: 'রিকোয়ারমেন্ট পাঠান',
    rights: 'সর্বস্বত্ব সংরক্ষিত।',
    navLabel: 'ফুটার মেনু',
  },
  whatsapp: {
    fab: 'WhatsApp-এ মেসেজ দিন',
    prefill: 'আসসালামু আলাইকুম, আমি একটি প্রজেক্ট নিয়ে কথা বলতে চাই।',
  },
  validation: {
    name: 'আপনার নাম লিখুন',
    nameLong: 'নাম অনেক বড় হয়ে গেছে',
    email: 'সঠিক ইমেইল ঠিকানা লিখুন',
    phone: 'ফোন বা WhatsApp নম্বর লিখুন',
    phoneLong: 'নম্বরটি আবার দেখুন',
    phoneChars: 'নম্বরে শুধু সংখ্যা, +, - বা স্পেস ব্যবহার করুন',
    contactMethod: 'যোগাযোগের মাধ্যম বেছে নিন',
    service: 'সার্ভিস বেছে নিন',
    budget: 'আনুমানিক বাজেট বেছে নিন',
    deadline: 'সঠিক তারিখ দিন',
    descriptionShort: 'প্রজেক্ট সম্পর্কে অন্তত কয়েক লাইন লিখুন (২০ অক্ষরের বেশি)',
    descriptionLong: 'বিবরণ ৫০০০ অক্ষরের মধ্যে রাখুন',
  },
  api: {
    throttled: 'অল্প সময়ে অনেকবার চেষ্টা করা হয়েছে। কিছুক্ষণ পর আবার চেষ্টা করুন।',
    unreadable: 'ফর্মটি পড়া যায়নি। আবার চেষ্টা করুন।',
    fixFields: 'ফর্মের কিছু তথ্য ঠিক করতে হবে।',
    saveFailed: 'রিকোয়ারমেন্ট জমা দেওয়া যায়নি। আবার চেষ্টা করুন।',
    tooManyFiles: (max: string) => `সর্বোচ্চ ${max}টি ফাইল যুক্ত করা যাবে`,
    tooBig: (mb: string) => `ফাইলগুলোর মোট সাইজ ${mb} MB-এর মধ্যে রাখুন`,
    badType: (name: string) => `"${name}" ফাইলের ধরন গ্রহণযোগ্য নয়`,
  },
  email: {
    subject: (ref: string) => `আপনার রিকোয়ারমেন্ট পেয়েছি — ${ref}`,
    greeting: (name: string) => `প্রিয় ${name},`,
    received: 'রিসার্চ অ্যান্ড বেয়ন্ডে আপনার প্রজেক্ট রিকোয়ারমেন্ট আমরা পেয়েছি। আপনার রেফারেন্স নম্বর:',
    next: (responseTime: string) =>
      `আমাদের টিম আপনার রিকোয়ারমেন্ট রিভিউ করে ${responseTime ? responseTime + ' ' : ''}আপনার সাথে যোগাযোগ করবে এবং স্কোপ, মূল্য ও টাইমলাইন জানাবে।`,
    service: 'সার্ভিস',
    budget: 'বাজেট',
    deadline: 'ডেডলাইন',
    reply: 'কিছু যোগ করতে চাইলে এই ইমেইলের রিপ্লাই দিন এবং রেফারেন্স নম্বরটি উল্লেখ করুন।',
    signoff: 'ধন্যবাদান্তে,',
    team: 'রিসার্চ অ্যান্ড বেয়ন্ড টিম',
  },
};

export type Dict = typeof bn;

const en: Dict = {
  meta: {
    title: 'Research & Beyond — Research consultancy, statistical and data analysis',
    description:
      'Research consultancy, statistical data analysis, machine learning and behavioral/market research solutions for researchers, students and professionals.',
    ogDescription: 'Research consultancy, statistical and data analysis solutions in one place.',
  },
  skipToForm: 'Skip to the form',
  nav: {
    services: 'Services',
    process: 'How it works',
    about: 'About us',
    reviews: 'Reviews',
    faq: 'FAQ',
    cta: 'Request a consultation',
    ctaShort: 'Request a consultation',
    home: 'Research & Beyond — back to top',
    main: 'Main menu',
    mobile: 'Mobile menu',
    open: 'Open menu',
    close: 'Close menu',
  },
  switches: {
    language: 'Change language',
    theme: 'Switch between dark and light theme',
  },
  hero: {
    pill: (responseTime: string) => responseTime ? `We reply ${responseTime}` : 'Project consultations',
    titleA: 'Research consultancy, statistical and data analysis',
    titleB: 'for your project',
    lead: 'Get help with research methods, statistical analysis, machine learning or market research. Tell us about your project to discuss the scope, quotation and timeline.',
    primaryCta: 'Request a consultation',
    secondaryCta: 'Explore Services',
    figureLabel: 'SHAP summary plot — how much each factor affects the result',
    figureCaption: 'Explainable AI: a SHAP plot shows how much each factor pushes the result up or down.',
  },
  assurances: [
    {
      title: 'Research methods',
      text: 'Discuss methods and analysis options for your research question.',
    },
    {
      title: 'Data sharing',
      text: 'Keep sensitive data out of the initial inquiry. Discuss how to share any data needed later.',
    },
    {
      title: 'Scope and timeline',
      text: 'Discuss the quotation and timeline before agreeing to work.',
    },
  ],
  services: {
    title: 'Our services',
    lead: 'Choose the service you need — it will already be selected in the form.',
    request: 'Discuss this service',
    priceFrom: (price: string) => `From ${price}`,
    pricePerProject: 'Priced per project',
  },
  process: {
    title: 'How it works',
    lead: 'Four steps from sending your requirement to delivery.',
    steps: [
      {
        title: 'Send your requirement',
        text: 'Tell us the project type, budget, deadline and a short description in the form. Leave out sensitive details.',
      },
      {
        title: 'Discussion and quotation',
        text: 'We review the requirement, get in touch and tell you the scope, price and timeline.',
      },
      {
        title: 'Start the work',
        text: 'Work starts when both parties agree on the scope and terms.',
      },
      {
        title: 'Delivery and revisions',
        text: 'The project agreement defines the deliverables and any revisions.',
      },
    ],
  },
  about: {
    title: 'About Research & Beyond',
    qualityTitle: 'What to discuss',
    quality: [
      'Research questions and suitable methods',
      'Data, analysis scope and limitations',
      'How to interpret and present results',
    ],
  },
  reviews: {
    title: 'What clients and researchers say',
    prev: 'Previous review',
    next: 'Next review',
    region: 'Reviews — scroll sideways',
    rating: (n: string) => `Rating: ${n} out of 5`,
    goTo: (n: string) => `Show review ${n}`,
    pause: 'Pause slides',
    play: 'Play slides',
  },
  faq: {
    title: 'Frequently asked questions',
    lead: 'The questions we hear most before a requirement is sent.',
    more: 'Did not find your answer? Ask us directly.',
    moreCta: 'Ask on WhatsApp',
  },
  inquiry: {
    title: 'Send your project requirement',
    lead: 'Tell us what you need so we can discuss the scope, quotation and timeline.',
    pointFiles: 'Uploaded files have no public link — only our team can see them.',
    pointRef: 'Your reference number appears on this page after submission.',
    whatsappPrompt: 'Prefer not to fill in a form? Message us directly.',
    whatsappCta: 'Chat on WhatsApp',
    name: 'Your name',
    email: 'Email',
    phone: 'Phone / WhatsApp number',
    contactMethod: 'Preferred way to contact you',
    service: 'Project type',
    servicePlaceholder: 'Choose a service',
    serviceOther: 'Something else / not sure',
    budget: 'Estimated budget',
    budgetPlaceholder: 'Choose a budget range',
    deadline: 'Preferred deadline',
    description: 'Short description of the project',
    descriptionPlaceholder: 'Summarize your project and the help you need. Leave out confidential or identifying research data.',
    files: 'Dataset or document (optional)',
    filesHint: (maxFiles: string, maxMb: string) => `Click to choose files — up to ${maxFiles} files, ${maxMb} MB in total`,
    removeFile: (name: string) => `Remove ${name}`,
    submit: 'Request a consultation',
    sending: 'Sending…',
    note: 'This form requests a consultation. Order confirmation and payment are handled separately by agreement.',
    successTitle: 'We have received your requirement',
    successBody: 'Keep this reference number for follow-up.',
    successRef: 'Your reference number',
    again: 'Send another requirement',
    errorGeneric: 'The requirement could not be sent. Try again.',
    errorNetwork: 'The connection was interrupted. If you are unsure whether the inquiry went through, wait before trying again.',
  },
  footer: {
    blurb: 'Research consultancy, statistical analysis, machine learning and market research.',
    sections: 'On this page',
    contact: 'Contact',
    sendRequirement: 'Request a consultation',
    rights: 'All rights reserved.',
    navLabel: 'Footer menu',
  },
  whatsapp: {
    fab: 'Message us on WhatsApp',
    prefill: 'Hello, I would like to discuss a project.',
  },
  validation: {
    name: 'Enter your name',
    nameLong: 'The name is too long',
    email: 'Enter a valid email address',
    phone: 'Enter a phone or WhatsApp number',
    phoneLong: 'Check the number again',
    phoneChars: 'Use only digits, +, - or spaces in the number',
    contactMethod: 'Choose how we should contact you',
    service: 'Choose a service',
    budget: 'Choose an estimated budget',
    deadline: 'Enter a valid date',
    descriptionShort: 'Write at least a few lines about the project (more than 20 characters)',
    descriptionLong: 'Keep the description within 5000 characters',
  },
  api: {
    throttled: 'Too many attempts in a short time. Try again in a few minutes.',
    unreadable: 'The form could not be read. Try again.',
    fixFields: 'Some details in the form need fixing.',
    saveFailed: 'The inquiry could not be submitted. Please try again.',
    tooManyFiles: (max: string) => `You can attach up to ${max} files`,
    tooBig: (mb: string) => `Keep the total file size within ${mb} MB`,
    badType: (name: string) => `The file type of "${name}" is not accepted`,
  },
  email: {
    subject: (ref: string) => `We received your requirement — ${ref}`,
    greeting: (name: string) => `Dear ${name},`,
    received: 'We have received your project requirement at Research & Beyond. Your reference number:',
    next: (responseTime: string) =>
      `Our team will review your requirement and contact you${responseTime ? ` ${responseTime}` : ''} with the scope, price and timeline.`,
    service: 'Service',
    budget: 'Budget',
    deadline: 'Deadline',
    reply: 'To add anything, reply to this email and mention the reference number.',
    signoff: 'Regards,',
    team: 'The Research & Beyond team',
  },
};

const DICTS: Record<Lang, Dict> = { bn, en };

export function getDict(lang: Lang): Dict {
  return DICTS[lang];
}

/** Keywords in the moving strip under the hero. Tool and method names stay in English in both languages. */
export const MARQUEE_ITEMS = [
  'Thesis Consultancy',
  'SPSS',
  'Statistical Analysis',
  'Python',
  'Machine Learning',
  'Explainable AI',
  'Survey Research',
  'SHAP',
  'Market Research',
  'Manuscript Support',
];
