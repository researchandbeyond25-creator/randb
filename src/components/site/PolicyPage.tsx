import type { Metadata } from 'next';
import { campaignQuery, type PageQuery } from '@/lib/campaign';
import { getSettings } from '@/lib/data';
import { homePath, type Lang } from '@/lib/i18n';
import { publicContacts } from '@/lib/public-contacts';
import { publicSiteUrl } from '@/lib/site-url';

const policies = {
  bn: {
    privacy: {
      title: 'গোপনীয়তা নীতি',
      sections: [
        ['অনুসন্ধানে কী তথ্য নেওয়া হয়', 'ফর্মে নাম, ইমেইল, ফোন, যোগাযোগের পছন্দ, সেবা, বাজেট, ঐচ্ছিক সময়সীমা ও প্রজেক্টের বিবরণ নেওয়া হয়। অপব্যবহার ঠেকাতে কনফিগার করা থাকলে আইপি ঠিকানা ব্যবহার ও সংরক্ষণ করা হতে পারে।'],
        ['তথ্য কী কাজে লাগে', 'রিসার্চ অ্যান্ড বেয়ন্ড অনুরোধ পর্যালোচনা, পরামর্শ, ফলো-আপ এবং কোটেশন আলোচনার জন্য তথ্য ব্যবহার করে। অনুরোধ ডাটাবেসে থাকে এবং অনুমোদিত অ্যাডমিন তা দেখতে পারেন। ইমেইল চালু থাকলে মেইল সেবা প্রশাসকের নোটিফিকেশন ও গ্রাহকের নিশ্চিতকরণ বার্তা প্রক্রিয়া করে।'],
        ['আপনার সঙ্গে যোগাযোগ', 'আপনার দেওয়া ইমেইল, ফোন বা হোয়াটসঅ্যাপে প্রজেক্ট নিয়ে যোগাযোগ করা হয়। ফর্ম জমা দিলে একটি নিশ্চিতকরণ ইমেইল যেতে পারে এবং অফিসিয়াল ইনবক্সে একটি নোটিফিকেশন যায়। কোনো বিপণন তালিকায় আপনাকে যোগ করা হয় না।'],
        ['তথ্য কোথায় প্রক্রিয়া হয়', 'ওয়েবসাইটটি হোস্টিংগারের ম্যানেজড হোস্টিংয়ে (ভারত) চলে এবং অনুসন্ধানগুলো এইভেন-পরিচালিত পোস্টগ্রেসকিউএল ডাটাবেসে (সিঙ্গাপুর) যাচাই করা টিএলএস সংযোগের মাধ্যমে সংরক্ষিত হয়। ইমেইল যায় কনফিগার করা মেইল সরবরাহকারীর মাধ্যমে। অর্থাৎ আপনার তথ্য বাংলাদেশের বাইরে প্রক্রিয়া ও সংরক্ষিত হতে পারে।'],
        ['গবেষণা তথ্য ও গোপনীয়তা', 'এই ফর্মে ফাইল নেওয়া হয় না। প্রজেক্টের প্রাথমিক বিবরণে ব্যক্তিকে শনাক্ত করা যায় এমন গবেষণা তথ্য, পাসওয়ার্ড বা সংবেদনশীল তথ্য দেবেন না। প্রয়োজনে অনুমতি, তথ্য পাঠানোর পদ্ধতি ও গোপনীয়তার শর্ত আলাদাভাবে ঠিক করুন। এই সাইট বিজ্ঞাপন প্ল্যাটফর্মে ফর্মের তথ্য পাঠায় না।'],
        ['তথ্য কত দিন রাখা হয়', 'অনুসন্ধান ও সংশ্লিষ্ট যোগাযোগ প্রজেক্টের আলোচনা ও হিসাব সংরক্ষণের প্রয়োজন পর্যন্ত রাখা হয়। নির্দিষ্ট সময়সীমা মালিকের অনুমোদনের পর, চূড়ান্ত প্রকাশের আগে এখানে উল্লেখ করা হবে।'],
        ['গোপনীয়তা-সংক্রান্ত অনুরোধ', 'আপনার তথ্য সম্পর্কে জানতে, সংশোধন বা মুছে ফেলার অনুরোধ করতে নিচের ঠিকানায় যোগাযোগ করুন অথবা যোগাযোগের ফর্ম ব্যবহার করুন। সম্ভব হলে রেফারেন্স নম্বর দিন।'],
      ],
    },
    terms: {
      title: 'সেবার শর্তাবলি',
      sections: [
        ['পরামর্শ ও কোটেশন', 'ফর্ম জমা দিলে পরামর্শের অনুরোধ তৈরি হয়। এটি কোনো চুক্তি নয় এবং এতে কোনো মূল্য নির্ধারিত হয় না। কাজের পরিধি, ডেলিভারি, সময়সীমা ও মূল্য প্রতিটি প্রজেক্টের জন্য আলাদাভাবে লিখিতভাবে সম্মত হলে অর্ডার নিশ্চিত হয়।'],
        ['পেমেন্ট, পরিবর্তন ও বাতিল', 'কাজ শুরু হওয়ার আগে পেমেন্টের পদ্ধতি, সংশোধনের পরিধি এবং বাতিল বা প্রযোজ্য ফেরতের শর্ত লিখিত প্রজেক্ট চুক্তিতে ঠিক করা হয়। এই ওয়েবসাইটে কোনো অনলাইন পেমেন্ট নেওয়া হয় না।'],
        ['গ্রাহকের দায়িত্ব', 'সঠিক তথ্য দিন এবং প্রজেক্টের জন্য শেয়ার করা ডেটা বা উপকরণ ব্যবহারের অনুমতি নিশ্চিত করুন। প্রতিষ্ঠান, প্রকাশক ও গবেষণা নৈতিকতার প্রযোজ্য নিয়ম অনুসরণ করুন।'],
        ['গবেষণার সততা', 'পরামর্শে গবেষণার পদ্ধতি, বিশ্লেষণ ও ফলাফল বোঝার সহায়তা অন্তর্ভুক্ত হতে পারে। গবেষণার লেখকত্ব ও জমা দেওয়ার দায়িত্ব আপনার। গ্রেড, প্রকাশনা, গবেষণার ফল বা পরিসংখ্যানগত তাৎপর্যের নিশ্চয়তা দেওয়া হয় না। প্রশ্ন থাকলে যোগাযোগের ফর্ম ব্যবহার করুন।'],
        ['গোপনীয়তা', 'প্রজেক্টের তথ্য সম্মত সহায়তা দেওয়ার কাজেই ব্যবহার করা হয়। প্রয়োজন হলে পারস্পরিক গোপনীয়তার শর্ত প্রজেক্ট চুক্তিতে যোগ করা যায়।'],
      ],
    },
  },
  en: {
    privacy: {
      title: 'Privacy Policy',
      sections: [
        ['What the inquiry form collects', 'The form asks for your name, email, phone, contact preference, service, budget, optional deadline and project description. When configured, the service may use and store an IP address for abuse prevention.'],
        ['How inquiry information is used', 'Research & Beyond uses inquiries for review, consultation, follow-up and quotation discussions. Inquiries are stored in a database and available to authorized admins. When email is configured, the mail provider processes the admin notification and client confirmation.'],
        ['How we contact you', 'We reply about your project using the email, phone or WhatsApp number you provide. Sending the form may trigger a confirmation email to you and a notification to our official inbox. You are not added to any marketing list.'],
        ['Where your information is processed', 'The website runs on Hostinger managed hosting in India, and inquiries are stored in an Aiven-managed PostgreSQL database in Singapore over a verified TLS connection. Email is delivered through the configured mail provider. Your information may therefore be processed and stored outside Bangladesh.'],
        ['Research data and confidentiality', 'The form accepts text only. Leave identifiable research data, passwords and sensitive material out of the initial inquiry. Discuss permissions, transfer and confidentiality before sharing any necessary material. This site does not send inquiry details to advertising platforms.'],
        ['How long information is kept', 'Inquiries and related correspondence are kept for as long as the project discussion and our record-keeping require. The specific retention period will be stated here once the business owner has approved it, before final publication.'],
        ['Privacy requests', 'Use the contact details below, or the contact form, to ask about your information or request a correction or deletion. Include your reference number if available.'],
      ],
    },
    terms: {
      title: 'Terms of Service',
      sections: [
        ['Consultation and quotation', 'Sending the form requests a consultation. It is not a contract and it sets no price. An order is confirmed only after both parties agree in writing on the scope, deliverables, timing and price for that specific project.'],
        ['Payment, changes and cancellation', 'Payment arrangements, revisions, cancellation and any applicable refunds are agreed in the written project agreement before work starts. This website takes no online payments.'],
        ['Customer responsibilities', 'Provide accurate information and obtain permission to use any data or materials supplied for the project. Follow your institution’s, publisher’s and applicable research ethics requirements.'],
        ['Academic and research integrity', 'Support may cover methods, analysis and interpreting results. Authorship and submission remain your responsibility. Grades, publication, research outcomes and statistical significance are never guaranteed. Use the contact form for questions.'],
        ['Confidentiality', 'Project information is used only to provide the agreed support. Mutual confidentiality terms can be added to the project agreement where a project requires them.'],
      ],
    },
  },
};

type Policy = 'privacy' | 'terms';

export function policyMetadata(lang: Lang, policy: Policy): Metadata {
  return { title: `${policies[lang][policy].title} (${lang === 'bn' ? 'খসড়া' : 'draft'}) | Research & Beyond`, robots: { index: false, follow: true } };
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
        <a className="inline-flex min-h-11 items-center underline" lang={other} href={`${other === 'en' ? '/en' : ''}/${policy}${campaign}`}>{other === 'en' ? 'English' : 'বাংলা'}</a>
      </nav>
      <h1 className="mt-6 text-3xl font-bold text-heading sm:text-4xl">{title}</h1>
      <p className="mt-4 rounded-lg border border-line bg-surface p-4">{lang === 'bn' ? 'খসড়া। চূড়ান্ত প্রকাশের আগে ব্যবসার মালিকের অনুমোদন প্রয়োজন।' : 'Draft for review. Final publication requires approval from the business owner.'}</p>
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
