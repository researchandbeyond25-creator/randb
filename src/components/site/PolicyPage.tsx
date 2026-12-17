import type { Metadata } from 'next';
import { campaignQuery, type PageQuery } from '@/lib/campaign';
import { getSettings } from '@/lib/data';
import { homePath, type Lang } from '@/lib/i18n';
import { publicContacts } from '@/lib/public-contacts';
import { publicSiteUrl } from '@/lib/site-url';
import { pageMetadata } from '@/lib/seo/metadata';

type Policy = 'privacy' | 'terms' | 'cookies';

/** Date the owner-approved policy rules below were published. Bump it when the rules change. */
const UPDATED = '2026-12-15';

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
        ['তথ্য কী কাজে লাগে', 'রিসার্চ অ্যান্ড বেয়ন্ড অনুরোধ পর্যালোচনা, পরামর্শ, ফলো-আপ এবং কোটেশন আলোচনার জন্য তথ্য ব্যবহার করে। অনুরোধ ডাটাবেসে থাকে এবং অনুমোদিত অ্যাডমিন তা দেখতে পারেন — কে কী দেখতে বা করতে পারবেন তা তাঁর দায়িত্ব অনুযায়ী সীমিত, এবং প্রশাসকের পদক্ষেপগুলো অভ্যন্তরীণ নিরীক্ষা-রেকর্ডে লেখা হয় (সেখানে আপনার বার্তা বা ব্যক্তিগত তথ্যের অনুলিপি রাখা হয় না)। ইমেইল চালু থাকলে মেইল সেবা প্রশাসকের নোটিফিকেশন ও গ্রাহকের নিশ্চিতকরণ বার্তা প্রক্রিয়া করে।'],
        ['আপনার সঙ্গে যোগাযোগ', 'আপনার দেওয়া ইমেইল, ফোন বা হোয়াটসঅ্যাপে প্রজেক্ট নিয়ে যোগাযোগ করা হয়। ফর্ম জমা দিলে একটি নিশ্চিতকরণ ইমেইল যেতে পারে এবং অফিসিয়াল ইনবক্সে একটি নোটিফিকেশন যায়। আমরা সপ্তাহের সাত দিন, ২৪ ঘণ্টা অনুসন্ধান গ্রহণ করি এবং সাধারণত ২৪ ঘণ্টার মধ্যে উত্তর দিই — এটি প্রত্যাশিত সময়, কোনো নিশ্চিত সেবা-স্তরের প্রতিশ্রুতি নয়। কোনো বিপণন তালিকায় আপনাকে যোগ করা হয় না।'],
        ['আমাদের পাঠানো উত্তর', 'অনুমোদিত কোনো প্রশাসক অ্যাডমিন প্যানেল থেকে আপনাকে ইমেইলে উত্তর দিলে প্যানেলে লেখা থাকে — কোন ঠিকানায়, কোন টেমপ্লেটে, কোন ভাষায় এবং কী বার্তা পাঠানো হয়েছিল, যাতে আপনাকে কী বলা হয়েছে তা দলের কাছে স্পষ্ট থাকে। এখানে মেইল সার্ভার বার্তাটি গ্রহণ করেছে কি না সেটিই লেখা হয়; বার্তাটি আপনার ইনবক্সে পৌঁছেছে তার প্রমাণ এটি নয়, এবং প্যানেলে তেমন দাবিও করা হয় না। এই রেকর্ড সর্বোচ্চ ৩৬ মাস রাখা হয়। প্যানেলে হোয়াটসঅ্যাপ বা ফোন লিংকে ক্লিক করলে শুধু আমাদের দিকে সেই অ্যাপটি খোলে — তাতে আপনার কাছে কোনো বার্তা যায় না। আপনাকে এখনো কোনো বিপণন তালিকায় যোগ করা হয় না এবং প্যানেল থেকে গণ-ইমেইল পাঠানোর কোনো ব্যবস্থা নেই।'],
        ['তথ্য কোথায় প্রক্রিয়া হয়', 'ওয়েবসাইটটি হোস্টিংগারের ম্যানেজড হোস্টিংয়ে (ভারত) চলে এবং অনুসন্ধানগুলো এইভেন-পরিচালিত পোস্টগ্রেসকিউএল ডাটাবেসে (সিঙ্গাপুর) যাচাই করা টিএলএস সংযোগের মাধ্যমে সংরক্ষিত হয়। প্রশাসকের আপলোড করা ফাইলের জন্য ক্লাউডফ্লেয়ার আর২-এর একটি প্রাইভেট বাকেট কনফিগার করা আছে; পাবলিক ফর্ম থেকে কোনো ফাইল নেওয়া হয় না। ইমেইল যায় কনফিগার করা মেইল সরবরাহকারীর মাধ্যমে। অর্থাৎ আপনার তথ্য বাংলাদেশের বাইরে প্রক্রিয়া ও সংরক্ষিত হতে পারে।'],
        ['কুকি ও ট্র্যাকিং', 'অপরিহার্য ছাড়া কিছুই আপনার অনুমতি ছাড়া চালু হয় না। অপরিহার্য হলো: প্রশাসকের লগইন সেশন কুকি (শুধু প্রশাসকের ব্রাউজারে) এবং আপনার সিদ্ধান্ত মনে রাখার কুকি — আপনি “না” বললেও সেটি মনে রাখার জন্যই এটি দরকার। আপনার থিমের পছন্দ আপনার নিজের ব্রাউজারেই থাকে। পরিমাপ ও বিজ্ঞাপন ঐচ্ছিক এবং শুরুতে বন্ধ; আপনি অনুমতি না দিলে কোনো দর্শনার্থী শনাক্তকারী তৈরি হয় না এবং কোনো তৃতীয় পক্ষকে কিছু পাঠানো হয় না। এই মুহূর্তে কোনো বিজ্ঞাপন প্ল্যাটফর্মের সংযোগ চালু করা নেই। আপনি যদি utm প্যারামিটারসহ কোনো লিংকে আসেন, সেই পাঁচটি মান আপনার অনুসন্ধানের সঙ্গে সংরক্ষিত হয় — সঙ্গে যে সাইট থেকে এসেছেন তার নাম এবং যে পৃষ্ঠাগুলো থেকে এসেছেন ও জমা দিয়েছেন তার পথ। এর জন্য কোনো কুকি বসে না। বিস্তারিত কুকি নীতিতে দেখুন।'],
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
    cookies: {
      title: 'কুকি নীতি',
      sections: [
        ['তিনটি ভাগ', 'কুকি ও অনুরূপ প্রযুক্তিকে আমরা তিন ভাগে রেখেছি: অপরিহার্য, পরিমাপ এবং বিজ্ঞাপন। অপরিহার্য ছাড়া বাকি দুটি শুরুতে বন্ধ থাকে এবং আপনি স্পষ্টভাবে অনুমতি না দিলে চালু হয় না। ব্রাউজ করতে থাকা, স্ক্রল করা, চুপ থাকা বা ব্যানার বন্ধ করাকে আমরা অনুমতি হিসেবে ধরি না।'],
        ['অপরিহার্য — সবসময় চালু', 'দুটি কুকি: প্রশাসকের লগইন সেশনের জন্য rb_admin_session, যা শুধু প্রশাসকের ব্রাউজারে বসে; এবং rb_consent, যা আপনার সিদ্ধান্ত মনে রাখে। rb_consent-এ একটি এলোমেলো রসিদ-নম্বর, আপনার দুটি উত্তর, কোন সংস্করণের বিবরণের বিপরীতে উত্তর দিয়েছেন এবং সময় থাকে। এটি সার্ভারের স্বাক্ষরযুক্ত, তাই বদলে দিলে অনুমতি হারায় — বাড়ে না। এতে আপনার নাম, ইমেইল বা আইপি ঠিকানা থাকে না। আপনার থিমের পছন্দ কুকি নয়, আপনার ব্রাউজারের লোকাল স্টোরেজে থাকে।'],
        ['পরিমাপ — আপনি অনুমতি দিলে', 'অনুমতি দিলে দুটি কুকি বসে: rb_vid (এলোমেলো দর্শনার্থী নম্বর) এবং rb_sid (এলোমেলো সেশন নম্বর)। এগুলো সম্পূর্ণ এলোমেলো — আপনার আইপি, ব্রাউজার, ডিভাইস বা স্ক্রিন থেকে তৈরি নয়, এবং অন্য কোনো ওয়েবসাইটে আপনাকে চেনা যায় না। এর সাহায্যে আমরা গুনি কোন পাতা দেখা হয়েছে, কোন বোতামে ক্লিক হয়েছে এবং আপনি কোন প্রচার থেকে এসেছেন। ৩০ মিনিট নিষ্ক্রিয় থাকলে সেশন শেষ হয়।'],
        ['যা কখনোই নেওয়া হয় না', 'ফর্মে আপনি যা লেখেন, নাম, ইমেইল, ফোন, গবেষণার প্রয়োজন, প্রজেক্টের বিবরণ, পাসওয়ার্ড, কীবোর্ডের চাপ, ক্লিপবোর্ড, পাতার লেখা বা লিংকের “?”-এর পরের অংশ — এর কিছুই পরিমাপের তথ্যে রাখা হয় না। স্ক্রিন রেকর্ডিং বা হিটম্যাপ নেই। ব্রাউজার, ক্যানভাস বা ডিভাইস ফিঙ্গারপ্রিন্টিং নেই। আইপি ঠিকানা কখনোই পরিচয় হিসেবে ব্যবহার করা হয় না।'],
        ['বিজ্ঞাপন — আপনি অনুমতি দিলে', 'বিজ্ঞাপন প্ল্যাটফর্মে রূপান্তরের তথ্য পাঠানোর ব্যবস্থা তৈরি করা আছে, কিন্তু এই মুহূর্তে কোনো সংযোগ চালু নেই — অর্থাৎ অনুমতি দিলেও এখন কোনো প্ল্যাটফর্মে কিছু পাঠানো হচ্ছে না। কোনো সংযোগ চালু করা হলে এই পাতাটি আগে হালনাগাদ করা হবে। চালু হলেও আপনার নাম, ইমেইল বা ফোন নম্বর কোনো বিজ্ঞাপন প্ল্যাটফর্মে পাঠানো হবে না।'],
        ['সিদ্ধান্ত বদলানো', 'যেকোনো সময় ফুটারের “কুকি সংক্রান্ত পছন্দ” থেকে সিদ্ধান্ত বদলানো যায়। ঐচ্ছিক সবকিছু বন্ধ করলে ভবিষ্যতের সংগ্রহ বন্ধ হয়, অপেক্ষমাণ কিছু থাকলে তা বাতিল হয়, এবং আপনার দর্শনার্থী ও সেশন নম্বরগুলো আমাদের ডাটাবেস থেকে মুছে ফেলা হয়।'],
        ['অনুমতি প্রত্যাহার ও তথ্য মুছে ফেলা — পার্থক্য', 'অনুমতি প্রত্যাহার ভবিষ্যতের জন্য কাজ করে এবং আমাদের কাছে থাকা ঐচ্ছিক শনাক্তকারী মুছে দেয়। এটি কোনো তৃতীয় পক্ষের কাছে আগে চলে যাওয়া তথ্য স্বয়ংক্রিয়ভাবে মুছে দেয় বলে আমরা দাবি করি না — সেটি আলাদা একটি অনুরোধ, যা গোপনীয়তা নীতির ঠিকানায় জানাতে হয়।'],
        ['কত দিন রাখা হয়', 'সিদ্ধান্তের রেকর্ড ৭৩০ দিন, দর্শনার্থী নম্বর ৪০০ দিন, সেশন ১৮০ দিন, ঘটনার হিসাব ১৮০ দিন। সিদ্ধান্ত নিজে ১৮০ দিন পর বা বিবরণ বদলালে আবার জিজ্ঞাসা করা হয়। এই সীমাগুলো প্রশাসক বদলাতে পারেন, নির্দিষ্ট সর্বোচ্চ সীমার মধ্যে।'],
        ['এই পাতাটি কী এবং কী নয়', 'এখানে এই ওয়েবসাইট আসলে যা করে তা-ই লেখা আছে। এটি কোনো আইনি মতামত নয় এবং এখানে GDPR, CCPA বা অন্য কোনো আইনের সঙ্গে সঙ্গতির দাবি করা হচ্ছে না।'],
      ],
    },
  },
  en: {
    privacy: {
      title: 'Privacy Policy',
      sections: [
        ['What the inquiry form collects', 'The form asks for your name, email, phone, contact preference, service, budget, optional deadline and project description. It accepts no file attachments. It also records which kind of request you chose — a consultation, a quotation, a demonstration and so on — and which service, product, project or case study you were looking at. When configured, the service may use and store an IP address for abuse prevention; it is used for abuse prevention only and never as your identity.'],
        ['How inquiry information is used', 'Research & Beyond uses inquiries for review, consultation, follow-up and quotation discussions. Inquiries are stored in a database and available to authorized admins — what each administrator can see and do is limited to their role, and administrator actions are written to an internal audit record, which holds no copy of your message or your personal details. When email is configured, the mail provider processes the admin notification and client confirmation.'],
        ['How we contact you', 'We reply about your project using the email, phone or WhatsApp number you provide. Sending the form may trigger a confirmation email to you and a notification to our official inbox. We accept inquiries 24/7 and typically reply within 24 hours — that is our expected response time, not a guaranteed service level. You are not added to any marketing list.'],
        ['Replies we send you', 'When an authorized administrator replies to you by email from the admin panel, the panel records that a message was sent, to which address, which template and language were used, and the text that was sent, so the team can see what you were told. What it records is what our mail server accepted — that is not proof the message reached your inbox, and nothing in the panel claims otherwise. These records are kept for up to 36 months. Clicking a WhatsApp or phone link in the panel only opens that app on our side; it sends you nothing by itself. You are still not added to any marketing list, and the panel has no way to send bulk email.'],
        ['Where your information is processed', 'The website runs on Hostinger managed hosting in India, and inquiries are stored in an Aiven-managed PostgreSQL database in Singapore over a verified TLS connection. A private Cloudflare R2 bucket is configured for files uploaded by admins; the public form accepts no files. Email is delivered through the configured mail provider. Your information may therefore be processed and stored outside Bangladesh.'],
        ['Cookies and tracking', 'Nothing beyond the strictly necessary runs without your permission. The strictly necessary are the admin login session cookie, which is only ever set in an administrator’s browser, and the cookie that remembers your own decision — which is needed precisely so that a “no” survives a reload. Your theme preference stays in your browser. Measurement and advertising are optional and start switched off: unless you allow them, no visitor identifier is created and nothing is sent to any third party. No advertising platform connection is switched on at present. If you arrive on a link carrying utm parameters, those five values are stored with your inquiry, together with the name of the referring site and the paths of the page you arrived on and submitted from; no cookie is set for that. The cookie policy sets all of this out in full.'],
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
    cookies: {
      title: 'Cookie Policy',
      sections: [
        ['Three categories', 'We group cookies and similar technologies into three: strictly necessary, analytics and marketing. The last two start switched off and stay off unless you explicitly allow them. We do not treat continued browsing, scrolling, silence or closing the banner as permission.'],
        ['Strictly necessary — always on', 'Two cookies. rb_admin_session carries an administrator’s login and is only ever set in an administrator’s browser. rb_consent remembers your own decision: it holds a random receipt number, your two answers, which version of the disclosures you answered against, and when. It is signed by the server, so editing it loses a permission rather than granting one. It contains no name, email or IP address. Your theme preference is not a cookie at all — it stays in your browser’s local storage.'],
        ['Analytics — only if you allow it', 'If you allow it, two cookies are set: rb_vid, a random visitor number, and rb_sid, a random session number. Both are entirely random. They are not derived from your IP address, browser, device or screen, and they cannot be used to recognise you on any other website. With them we count which pages were viewed, which buttons were clicked and which of our campaigns you arrived from. A session ends after 30 minutes without activity.'],
        ['What is never collected', 'Nothing you type into a form. No name, email, phone number, research requirement or project description. No passwords, keystrokes or clipboard contents. No page text, and nothing after the “?” in a link. There is no session recording and no heatmap. There is no browser, canvas or device fingerprinting. Your IP address is never used as your identity.'],
        ['Marketing — only if you allow it', 'The ability to report conversions to advertising platforms is built, but no connection is switched on at present: allowing marketing today therefore sends nothing to any platform. This page will be updated before any connection is switched on. Even then, your name, email address and phone number are not sent to an advertising platform.'],
        ['Changing your mind', 'Use “Cookie preferences” in the footer at any time. Turning everything optional off stops future collection, cancels anything pending, and deletes your visitor and session numbers from our database.'],
        ['Withdrawal and deletion are different things', 'Withdrawing permission works forwards and removes the optional identifiers we hold. We do not claim it automatically erases data that was sent to a third party earlier — that is a separate request, made through the contact details in the privacy policy.'],
        ['How long things are kept', 'Consent records 730 days, visitor numbers 400 days, sessions 180 days, event counts 180 days. The decision itself is asked again after 180 days, or sooner if the disclosures change materially. An administrator can adjust these limits within fixed maximums.'],
        ['What this page is and is not', 'This describes what the website actually does. It is not legal advice, and it claims no compliance with GDPR, CCPA or any other law.'],
      ],
    },
  },
};

/** The published policy text, exposed so the approved business rules can be regression-tested. */
export function policySections(lang: Lang, policy: Policy): readonly string[][] {
  return policies[lang][policy].sections;
}

/**
 * A legal page's metadata, through the SEO resolver.
 *
 * These pages are in `seo_pages` as managed routes, so the owner can set their title and
 * description, mark one noindex, or keep one out of the sitemap, without a developer. The
 * shipped heading remains the fallback.
 */
export function policyMetadata(lang: Lang, policy: Policy): Promise<Metadata> {
  return pageMetadata({
    lang,
    path: policyPath('bn', policy),
    fallbackTitle: policies[lang][policy].title,
  });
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
