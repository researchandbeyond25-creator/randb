// Editable site settings (Admin → Settings). Values are stored in the `settings` table;
// anything not saved yet falls back to the default below.
// Keys ending in _bn / _en are the Bangla and English versions of the same text.

export type SettingField = {
  key: string;
  label: string;
  group: 'identity' | 'contact' | 'social' | 'about' | 'stats';
  defaultValue: string;
  help?: string;
  multiline?: boolean;
};

const SAMPLE_HELP = 'Sample number — replace with your real figure, or leave empty to hide. Type digits in English (150+); the Bangla page shows ১৫০+ automatically.';

export const SETTING_FIELDS: SettingField[] = [
  // Business identity. These are ordinary rows in the `settings` table, so the
  // approved company details are configurable without a schema change.
  { key: 'company_name_en', group: 'identity', label: 'Company name — English', defaultValue: 'Research & Beyond' },
  { key: 'company_name_bn', group: 'identity', label: 'Company name — Bangla', defaultValue: 'রিসার্চ অ্যান্ড বেয়ন্ড' },
  {
    key: 'tagline_en',
    group: 'identity',
    label: 'Tagline — English',
    defaultValue: '',
    help: 'Shown under the footer logo. Leave empty to keep the standard description.',
  },
  {
    key: 'tagline_bn',
    group: 'identity',
    label: 'Tagline — Bangla',
    defaultValue: '',
    help: 'Leave empty to keep the standard Bangla description.',
  },
  { key: 'contact_email', group: 'contact', label: 'Official email (shown on the site)', defaultValue: '' },
  {
    key: 'business_address',
    group: 'contact',
    label: 'Business address',
    defaultValue: '',
    help: 'Shown on the site and in the policies. Leave empty to hide.',
  },
  {
    key: 'business_hours',
    group: 'contact',
    label: 'Business hours',
    defaultValue: '',
    help: 'Example: 24/7, or Sun–Thu 10:00–18:00. Leave empty to hide.',
  },
  { key: 'phone', group: 'contact', label: 'Phone number (shown on the site)', defaultValue: '' },
  {
    key: 'whatsapp_number',
    group: 'contact',
    label: 'WhatsApp number',
    defaultValue: '',
    help: 'Country code + number, digits only. Example: 8801712345678',
  },
  {
    key: 'telegram_username',
    group: 'contact',
    label: 'Telegram username',
    defaultValue: '',
    help: 'Without the @ sign',
  },
  {
    key: 'response_time_bn',
    group: 'contact',
    label: 'Reply time promise — Bangla',
    defaultValue: '',
    help: 'Shown in the hero, next to the form and in the confirmation email.',
  },
  {
    key: 'response_time_en',
    group: 'contact',
    label: 'Reply time promise — English',
    defaultValue: '',
    help: 'Used in sentences such as "We reply within 24 hours".',
  },
  { key: 'publish_contacts', group: 'contact', label: 'Publish verified contact channels', defaultValue: '', help: 'Enter yes after checking each public channel.' },
  { key: 'publish_testimonials', group: 'about', label: 'Publish verified testimonials', defaultValue: '', help: 'Enter yes after verifying active reviews and obtaining permission to display them.' },
  { key: 'publish_stats', group: 'stats', label: 'Publish verified statistics', defaultValue: '', help: 'Enter yes only after verifying all displayed numbers.' },
  { key: 'facebook_url', group: 'social', label: 'Facebook page URL', defaultValue: '' },
  { key: 'linkedin_url', group: 'social', label: 'LinkedIn URL', defaultValue: '' },
  { key: 'youtube_url', group: 'social', label: 'YouTube URL', defaultValue: '' },
  {
    key: 'about_text_bn',
    group: 'about',
    label: 'About us text — Bangla',
    multiline: true,
    defaultValue:
      'রিসার্চ অ্যান্ড বেয়ন্ড গবেষণা পরামর্শ, পরিসংখ্যান ও ডেটা বিশ্লেষণ, মেশিন লার্নিং এবং আচরণগত ও বাজার গবেষণায় সহায়তা দেয়। কী ধরনের সহায়তা দরকার তা জানাতে পরামর্শের ফর্মটি ব্যবহার করুন।',
  },
  {
    key: 'about_text_en',
    group: 'about',
    label: 'About us text — English',
    multiline: true,
    defaultValue:
      'Research & Beyond offers research consultancy, statistical and data analysis, machine learning, and behavioral and market research. Use the consultation form to discuss your project and the type of support you need.',
  },
  { key: 'stat_1_value', group: 'stats', label: 'Stat 1 — number', defaultValue: '', help: SAMPLE_HELP },
  { key: 'stat_1_label_bn', group: 'stats', label: 'Stat 1 — label, Bangla', defaultValue: 'সম্পন্ন প্রজেক্ট' },
  { key: 'stat_1_label_en', group: 'stats', label: 'Stat 1 — label, English', defaultValue: 'Projects completed' },
  { key: 'stat_2_value', group: 'stats', label: 'Stat 2 — number', defaultValue: '', help: SAMPLE_HELP },
  { key: 'stat_2_label_bn', group: 'stats', label: 'Stat 2 — label, Bangla', defaultValue: 'বছরের অভিজ্ঞতা' },
  { key: 'stat_2_label_en', group: 'stats', label: 'Stat 2 — label, English', defaultValue: 'Years of experience' },
  { key: 'stat_3_value', group: 'stats', label: 'Stat 3 — number', defaultValue: '', help: SAMPLE_HELP },
  { key: 'stat_3_label_bn', group: 'stats', label: 'Stat 3 — label, Bangla', defaultValue: 'বিশ্ববিদ্যালয় ও প্রতিষ্ঠানের ক্লায়েন্ট' },
  { key: 'stat_3_label_en', group: 'stats', label: 'Stat 3 — label, English', defaultValue: 'University and company clients' },
];

export const SETTING_GROUPS: { id: SettingField['group']; title: string }[] = [
  { id: 'identity', title: 'Business identity' },
  { id: 'contact', title: 'Contact details' },
  { id: 'social', title: 'Social media' },
  { id: 'about', title: 'About section' },
  { id: 'stats', title: 'Numbers in the About section' },
];

export type SiteSettings = Record<string, string>;

export function withDefaults(saved: Record<string, string>): SiteSettings {
  const result: SiteSettings = {};
  for (const field of SETTING_FIELDS) {
    result[field.key] = field.key in saved ? saved[field.key] : field.defaultValue;
  }
  return result;
}
