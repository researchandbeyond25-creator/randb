import type { Metadata } from 'next';
import { campaignQuery, type PageQuery } from '@/lib/campaign';
import { getSettings } from '@/lib/data';
import { homePath, type Lang } from '@/lib/i18n';
import { publicContacts } from '@/lib/public-contacts';
import { publicSiteUrl } from '@/lib/site-url';

type Policy = 'privacy' | 'terms';

/** Date the owner-approved policy rules below were published. Bump it when the rules change. */
const UPDATED = '2026-12-03';

/** Policy paths, so canonicals, language alternates and the sitemap cannot drift apart. */
export function policyPath(lang: Lang, policy: Policy): string {
  return `${lang === 'en' ? '/en' : ''}/${policy}`;
}

const policies = {
  bn: {
    privacy: {
      title: 'গোপনীয়তা নীতি',
      sections: [
        ['অনুসন্ধানে কী তথ্য নেওয়া হয়', 'ফর্মে নাম, ইমেইল, ফোন, যোগাযোগের পছন্দ, সেবা, বাজেট, ঐচ্ছিক সময়সীমা ও প্রজেক্টের বিবরণ নেওয়া হয়। এই ফর্মে কোনো ফাইল সংযুক্ত করা যায় না। আপনি কোন ধরনের অনুরোধ করেছেন — পরামর্শ, কোটেশন, ডেমো ইত্যাদি — এবং কোন সেবা, প্রোডাক্ট, প্রজেক্ট বা কেস স্টাডি দেখছিলেন, তা-ও সংরক্ষণ করা হয়। অপব্যবহার ঠেকাতে কনফিগার করা থাকলে আইপি ঠিকানা ব্যবহার ও সংরক্ষণ করা হতে পারে; এটি শুধু অপব্যবহার ঠেকানোর কাজেই ব্যবহৃত হয়, কখনোই আপনার পরিচয় হিসেবে নয়।'],
        ['তথ্য কী কাজে লাগে', 'রিসার্চ অ্যান্ড বেয়ন্ড অনুরোধ পর্যালোচনা, পরামর্শ, ফলো-আপ এবং কোটেশন আলোচনার জন্য তথ্য ব্যবহার করে। অনুরোধ ডাটাবেসে থাকে এবং অনুমোদিত অ্যাডমিন তা দেখতে পারেন। ইমেইল চালু থাকলে মেইল সেবা প্রশাসকের নোটিফিকেশন ও গ্রাহকের নিশ্চিতকরণ বার্তা প্রক্রিয়া করে।'],
        ['আপনার সঙ্গে যোগাযোগ', 'আপনার দেওয়া ইমেইল, ফোন বা হোয়াটসঅ্যাপে প্রজেক্ট নিয়ে যোগাযোগ করা হয়। ফর্ম জমা দিলে একটি নিশ্চিতকরণ ইমেইল যেতে পারে এবং অফিসিয়াল ইনবক্সে একটি নোটিফিকেশন যায়। আমরা সপ্তাহের সাত দিন, ২৪ ঘণ্টা অনুসন্ধান গ্রহণ করি এবং সাধারণত ২৪ ঘণ্টার মধ্যে উত্তর দিই — এটি প্রত্যাশিত সময়, কোনো নিশ্চিত সেবা-স্তরের প্রতিশ্রুতি নয়। কোনো বিপণন তালিকায় আপনাকে যোগ করা হয় না।'],
        ['তথ্য কোথায় প্রক্রিয়া হয়', 'ওয়েবসাইটটি হোস্টিংগারের ম্যানেজড হোস্টিংয়ে (ভারত) চলে এবং অনুসন্ধানগুলো এইভেন-পরিচালিত পোস্টগ্রেসকিউএল ডাটাবেসে (সিঙ্গাপুর) যাচাই করা টিএলএস সংযোগের মাধ্যমে সংরক্ষিত হয়। প্রশাসকের আপলোড করা ফাইলের জন্য ক্লাউডফ্লেয়ার আর২-এর একটি প্রাইভেট বাকেট কনফিগার করা আছে; পাবলিক ফর্ম থেকে কোনো ফাইল নেওয়া হয় না। ইমেইল যায় কনফিগার করা মেইল সরবরাহকারীর মাধ্যমে। অর্থাৎ আপনার তথ্য বাংলাদেশের বাইরে প্রক্রিয়া ও সংরক্ষিত হতে পারে।'],
        ['কুকি ও ট্র্যাকিং', 'এই সাইটে কোনো অ্যানালিটিক্স, বিজ্ঞাপন বা তৃতীয় পক্ষের ট্র্যাকিং স্ক্রিপ্ট নেই। একটিই কুকি ব্যবহার করা হয় — অ্যাডমিন লগইনের সেশন কুকি, যা শুধু প্রশাসকের ব্রাউজারে বসে। আপনার থিমের পছন্দ আপনার নিজের ব্রাউজারেই (লোকাল স্টোরেজে) থাকে, সার্ভারে পাঠানো হয় না। আপনি যদি utm প্যারামিটারসহ কোনো লিংকে আসেন, সেই পাঁচটি মান আপনার অনুসন্ধানের সঙ্গে সংরক্ষিত হয় — সঙ্গে যে সাইট থেকে এসেছেন তার নাম এবং আপনি যে পৃষ্ঠায় এসেছিলেন ও যেখান থেকে ফর্ম জমা দিয়েছেন সেই পৃষ্ঠাগুলোর পথ — যাতে আমরা বুঝতে পারি আমাদের কোন প্রচার আপনার কাছে পৌঁছেছে। লিংকের “?”-এর পরের কোনো অংশ রাখা হয় না, কোনো দর্শনার্থী শনাক্তকারী বা প্রোফাইল তৈরি করা হয় না, এর জন্য কোনো কুকি বসানো হয় না, এবং এসব তথ্য কোনো বিজ্ঞাপন প্ল্যাটফর্মে পাঠানো হয় না।'],
        ['গবেষণা তথ্য ও গোপনীয়তা', 'এই ফর্মে ফাইল নেওয়া হয় না। প্রজেক্টের প্রাথমিক বিবরণে ব্যক্তিকে শনাক্ত করা যায় এমন গবেষণা তথ্য, পাসওয়ার্ড বা সংবেদনশীল তথ্য দেবেন না। প্রয়োজনে অনুমতি, তথ্য পাঠানোর পদ্ধতি ও গোপনীয়তার শর্ত আলাদাভাবে ঠিক করুন। গ্রাহকের তথ্য গোপন রাখা আমাদের দায়িত্ব এবং তা শুধু সম্মত কাজের জন্যই ব্যবহার করা হয়।'],
        ['তথ্য কত দিন রাখা হয়', 'যে অনুসন্ধান প্রজেক্টে রূপ নেয় না, তা সর্বোচ্চ ১২ মাস রাখা হয়; এরপর তা মুছে ফেলা হয়। গ্রাহকের প্রজেক্টের তথ্য চুক্তি ও প্রযোজ্য আইনি প্রয়োজন অনুসারে সংরক্ষিত থাকে।'],
        ['মেয়াদ শেষে মুছে ফেলার পদ্ধতি', 'এখন এই ১২ মাসের সীমা স্বয়ংক্রিয়ভাবে কার্যকর হয় না — কোনো স্বয়ংক্রিয় ডিলিশন প্রক্রিয়া চালু নেই। অনুমোদিত প্রশাসক অ্যাডমিন প্যানেল থেকে নিয়মিত পর্যালোচনা করে মেয়াদোত্তীর্ণ অনুসন্ধান মুছে ফেলেন। অর্থাৎ এটি একটি পরিচালনাগত দায়িত্ব, কোনো কারিগরি নিশ্চয়তা নয়।'],
        ['গোপনীয়তা-সংক্রান্ত অনুরোধ', 'আপনার তথ্য সম্পর্কে জানতে, সংশোধন বা মুছে ফেলার অনুরোধ করতে নিচের ঠিকানায় যোগাযোগ করুন অথবা যোগাযোগের ফর্ম ব্যবহার করুন। সম্ভব হলে রেফারেন্স নম্বর দিন।'],
      ],
    },
    terms: {
      title: 'সেবার শর্তাবলি',
      sections: [
        ['পরামর্শ ও কোটেশন', 'ফর্ম জমা দিলে পরামর্শের অনুরোধ তৈরি হয়। এটি কোনো চুক্তি নয় এবং এতে কোনো মূল্য নির্ধারিত হয় না। কাজের পরিধি, ডেলিভারি, সময়সীমা ও মূল্য প্রতিটি প্রজেক্টের জন্য আলাদাভাবে লিখিতভাবে সম্মত হলে অর্ডার নিশ্চিত হয়।'],
        ['পেমেন্ট ও অগ্রিম', 'পেমেন্ট হয় অনুমোদিত কোটেশনের ভিত্তিতে। অগ্রিম প্রয়োজন কি না এবং কত — তা প্রতিটি প্রজেক্টের আলাদা চুক্তিতে ঠিক হয়। এই ওয়েবসাইটে কোনো অনলাইন পেমেন্ট নেওয়া হয় না এবং কোনো কার্ড বা ব্যাংকের তথ্য এখানে সংগ্রহ করা হয় না।'],
        ['পরিবর্তন, বাতিল ও ফেরত', 'সংশোধনের পরিধি, বাতিলের শর্ত এবং প্রযোজ্য ফেরত সম্মত প্রজেক্টের শর্ত অনুসারে নির্ধারিত হয়। কাজ শুরু হওয়ার আগেই এই শর্তগুলো লিখিতভাবে ঠিক করা হয়।'],
        ['সময় ও সাড়া দেওয়া', 'অনুসন্ধান সপ্তাহের সাত দিন, ২৪ ঘণ্টা গ্রহণ করা হয়। সাধারণত ২৪ ঘণ্টার মধ্যে উত্তর দেওয়া হয়। এটি প্রত্যাশিত সময়, নিশ্চিত সেবা-স্তরের প্রতিশ্রুতি নয়।'],
        ['গ্রাহকের দায়িত্ব', 'সঠিক তথ্য দিন এবং প্রজেক্টের জন্য শেয়ার করা ডেটা বা উপকরণ ব্যবহারের অনুমতি নিশ্চিত করুন। প্রতিষ্ঠান, প্রকাশক ও গবেষণা নৈতিকতার প্রযোজ্য নিয়ম অনুসরণ করুন।'],
        ['গবেষণার সততা', 'পরামর্শে গবেষণার পদ্ধতি, বিশ্লেষণ ও ফলাফল বোঝার সহায়তা অন্তর্ভুক্ত হতে পারে। তথ্য বা ফলাফল বানানো বা বিকৃত করা হয় না, এবং এমন অনুরোধ গ্রহণ করা হয় না। গবেষণার লেখকত্ব ও জমা দেওয়ার দায়িত্ব আপনার। গ্রেড, প্রকাশনা, গবেষণার ফল বা পরিসংখ্যানগত তাৎপর্যের নিশ্চয়তা দেওয়া হয় না।'],
        ['গোপনীয়তা', 'প্রজেক্টের তথ্য সম্মত সহায়তা দেওয়ার কাজেই ব্যবহার করা হয় এবং গোপন রাখা হয়। প্রয়োজন হলে পারস্পরিক গোপনীয়তার শর্ত প্রজেক্ট চুক্তিতে যোগ করা যায়।'],
      ],
    },
  },
  en: {
    privacy: {
      title: 'Privacy Policy',
      sections: [
        ['What the inquiry form collects', 'The form asks for your name, email, phone, contact preference, service, budget, optional deadline and project description. It accepts no file attachments. It also records which kind of request you chose — a consultation, a quotation, a demonstration and so on — and which service, product, project or case study you were looking at. When configured, the service may use and store an IP address for abuse prevention; it is used for abuse prevention only and never as your identity.'],
        ['How inquiry information is used', 'Research & Beyond uses inquiries for review, consultation, follow-up and quotation discussions. Inquiries are stored in a database and available to authorized admins. When email is configured, the mail provider processes the admin notification and client confirmation.'],
        ['How we contact you', 'We reply about your project using the email, phone or WhatsApp number you provide. Sending the form may trigger a confirmation email to you and a notification to our official inbox. We accept inquiries 24/7 and typically reply within 24 hours — that is our expected response time, not a guaranteed service level. You are not added to any marketing list.'],
        ['Where your information is processed', 'The website runs on Hostinger managed hosting in India, and inquiries are stored in an Aiven-managed PostgreSQL database in Singapore over a verified TLS connection. A private Cloudflare R2 bucket is configured for files uploaded by admins; the public form accepts no files. Email is delivered through the configured mail provider. Your information may therefore be processed and stored outside Bangladesh.'],
        ['Cookies and tracking', 'This site runs no analytics, advertising or third-party tracking scripts. It sets one cookie: the admin login session cookie, which is only ever set in an administrator’s browser. Your theme preference stays in your own browser’s local storage and is not sent to the server. If you arrive on a link carrying utm parameters, those five values are stored with your inquiry, together with the name of the site that referred you and the paths of the page you arrived on and the page you submitted from, so we can tell which of our own marketing reached you. Nothing after the “?” in a link is kept, no visitor identifier or profile is created, no cookie is set for this, and none of it is reported back to an advertising platform.'],
        ['Research data and confidentiality', 'The form accepts text only. Leave identifiable research data, passwords and sensitive material out of the initial inquiry. Discuss permissions, transfer and confidentiality before sharing any necessary material. Keeping client information confidential is our obligation, and it is used only for the agreed work.'],
        ['How long information is kept', 'Inquiries that do not become projects are kept for up to 12 months and are then deleted. Client project data is retained for as long as the contract and applicable legal requirements require.'],
        ['How deletion is actually carried out', 'That 12-month limit is not enforced automatically today — no scheduled deletion job runs. Authorized admins review inquiries in the admin panel and delete expired ones. It is therefore an operational responsibility we carry, not a technical guarantee.'],
        ['Privacy requests', 'Use the contact details below, or the contact form, to ask about your information or request a correction or deletion. Include your reference number if available.'],
      ],
    },
    terms: {
      title: 'Terms of Service',
      sections: [
        ['Consultation and quotation', 'Sending the form requests a consultation. It is not a contract and it sets no price. An order is confirmed only after both parties agree in writing on the scope, deliverables, timing and price for that specific project.'],
        ['Payment and advance', 'Payment is based on the approved quotation. Whether an advance is required, and how much, is set in the individual project agreement. This website takes no online payments and collects no card or bank details.'],
        ['Changes, cancellation and refunds', 'The scope of revisions, cancellation and any applicable refunds follow the agreed project terms, settled in writing before work starts.'],
        ['Availability and response time', 'We accept inquiries 24/7 and typically reply within 24 hours. This is an expected response time, not a guaranteed service level.'],
        ['Customer responsibilities', 'Provide accurate information and obtain permission to use any data or materials supplied for the project. Follow your institution’s, publisher’s and applicable research ethics requirements.'],
        ['Academic and research integrity', 'Support may cover methods, analysis and interpreting results. We do not fabricate or falsify data or findings, and we decline requests to do so. Authorship and submission remain your responsibility. Grades, publication, research outcomes and statistical significance are never guaranteed.'],
        ['Confidentiality', 'Project information is kept confidential and used only to provide the agreed support. Mutual confidentiality terms can be added to the project agreement where a project requires them.'],
      ],
    },
  },
};

/** The published policy text, exposed so the approved business rules can be regression-tested. */
export function policySections(lang: Lang, policy: Policy): readonly string[][] {
  return policies[lang][policy].sections;
}

export function policyMetadata(lang: Lang, policy: Policy): Metadata {
  const origin = publicSiteUrl()?.origin;
  return {
    title: `${policies[lang][policy].title} | Research & Beyond`,
    alternates: origin ? {
      canonical: policyPath(lang, policy),
      languages: {
        bn: policyPath('bn', policy),
        en: policyPath('en', policy),
        'x-default': policyPath('bn', policy),
      },
    } : undefined,
  };
}

export default async function PolicyPage({ lang, policy, query }: { lang: Lang; policy: Policy; query: PageQuery }) {
  const campaign = campaignQuery(query);
  const other = lang === 'bn' ? 'en' : 'bn';
  const { title, sections } = policies[lang][policy];

  // Business identity comes from the approved CMS settings, so the policies and the
  // rest of the site cannot drift apart. Unapproved values stay hidden.
  const contacts = publicContacts(await getSettings());
  const companyName = (lang === 'bn' ? contacts.company_name_bn : contacts.company_name_en) || contacts.company_name_en;
  const identity = [
    companyName,
    contacts.business_address,
    contacts.contact_email,
    contacts.phone,
    publicSiteUrl()?.host ?? '',
  ].filter(Boolean);

  return (
    <main className="mx-auto max-w-3xl px-5 py-12 sm:px-8">
      <nav aria-label={lang === 'bn' ? 'পেজের লিংক' : 'Page links'} className="flex flex-wrap justify-between gap-4">
        <a className="inline-flex min-h-11 items-center underline" href={homePath(lang) + campaign}>{lang === 'bn' ? 'মূল পেজ' : 'Home'}</a>
        <a className="inline-flex min-h-11 items-center underline" lang={other} href={policyPath(other, policy) + campaign}>{other === 'en' ? 'English' : 'বাংলা'}</a>
      </nav>
      <h1 className="mt-6 text-3xl font-bold text-heading sm:text-4xl">{title}</h1>
      <p className="mt-3 text-sm text-muted">
        {lang === 'bn' ? 'সর্বশেষ হালনাগাদ: ' : 'Last updated: '}
        <time dateTime={UPDATED}>{UPDATED}</time>
      </p>
      {sections.map(([heading, body]) => (
        <section key={heading} className="mt-7">
          <h2 className="text-xl font-semibold text-heading">{heading}</h2>
          <p className="mt-2 leading-relaxed">{body}</p>
        </section>
      ))}
      {identity.length > 0 && (
        <section className="mt-7">
          <h2 className="text-xl font-semibold text-heading">{lang === 'bn' ? 'এই সেবা পরিচালনা করে' : 'Who operates this service'}</h2>
          <address className="mt-2 not-italic leading-relaxed">
            {identity.map((line) => (
              <span key={line} className="block">{line}</span>
            ))}
          </address>
        </section>
      )}
      <a className="btn-primary mt-8" href={homePath(lang) + campaign + '#inquiry'}>{lang === 'bn' ? 'যোগাযোগের ফর্ম' : 'Contact form'}</a>
    </main>
  );
}
