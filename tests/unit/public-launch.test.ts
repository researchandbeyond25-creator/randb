import { describe, expect, it } from 'vitest';
import { campaignQuery } from '@/lib/campaign';
import { publicContacts } from '@/lib/public-contacts';
import { withDefaults } from '@/lib/settings';

describe('public campaign links', () => {
  it('keeps only bounded, single-valued campaign parameters', () => {
    expect(campaignQuery({
      utm_source: ' facebook ', utm_medium: 'paid social', utm_campaign: ['one', 'two'],
      utm_content: 'x'.repeat(151), utm_term: 'analysis', email: 'private@example.test',
    })).toBe('?utm_source=facebook&utm_medium=paid+social&utm_term=analysis');
    expect(campaignQuery({ utm_source: '\u0000facebook' })).toBe('');
  });
});

/** Every contact destination the site can publish. Identity text is not a channel. */
const CHANNEL_KEYS = [
  'contact_email', 'phone', 'whatsapp_number', 'telegram_username',
  'facebook_url', 'linkedin_url', 'youtube_url', 'business_address',
] as const;

const channels = (settings: Parameters<typeof publicContacts>[0]) => {
  const contacts = publicContacts(settings);
  return CHANNEL_KEYS.map((key) => contacts[key]);
};

describe('public contact settings', () => {
  it('hides unapproved and placeholder contact details', () => {
    expect(channels(withDefaults({ contact_email: 'team@business.co', business_address: 'Somewhere' })))
      .toEqual(Array(CHANNEL_KEYS.length).fill(''));
    expect(channels(withDefaults({
      publish_contacts: 'yes', contact_email: 'info@example.com', phone: '+880 1XXX-XXXXXX',
      whatsapp_number: '8801XXXXXXXXX', facebook_url: 'https://facebook.com.evil.test/page',
    }))).toEqual(Array(CHANNEL_KEYS.length).fill(''));
  });

  it('publishes the approved business configuration and keeps unavailable channels hidden', () => {
    const contacts = publicContacts(withDefaults({
      publish_contacts: 'yes',
      company_name_en: 'Research & Beyond',
      company_name_bn: 'রিসার্চ অ্যান্ড বেয়ন্ড',
      tagline_en: 'Bridging cutting-edge research with next-gen IT, AI & data-driven solutions.',
      contact_email: 'researchandbeyond.25@gmail.com',
      phone: '+8801841500542',
      whatsapp_number: '8801841500542',
      business_address: 'Dhanmondi, Dhaka, Bangladesh',
      business_hours: '24/7',
      facebook_url: 'https://www.facebook.com/ResearchAndBeyond',
      linkedin_url: 'https://www.linkedin.com/company/research-beyond25',
    }));
    expect(contacts).toMatchObject({
      company_name_en: 'Research & Beyond',
      company_name_bn: 'রিসার্চ অ্যান্ড বেয়ন্ড',
      tagline_en: 'Bridging cutting-edge research with next-gen IT, AI & data-driven solutions.',
      contact_email: 'researchandbeyond.25@gmail.com',
      phone: '+8801841500542',
      whatsapp_number: '+8801841500542',
      business_address: 'Dhanmondi, Dhaka, Bangladesh',
      business_hours: '24/7',
      facebook_url: 'https://www.facebook.com/ResearchAndBeyond',
      linkedin_url: 'https://www.linkedin.com/company/research-beyond25',
    });
    // Channels the business does not offer must stay hidden.
    expect(contacts.telegram_username).toBe('');
    expect(contacts.youtube_url).toBe('');
  });

  it('normalizes approved international channels and social URLs', () => {
    const contacts = publicContacts(withDefaults({
      publish_contacts: 'yes', contact_email: 'team@business.co', phone: '+880 1712-345678',
      whatsapp_number: '8801712345678', telegram_username: '@research_team',
      facebook_url: 'https://www.facebook.com/researchteam',
    }));
    expect(contacts).toMatchObject({
      contact_email: 'team@business.co', phone: '+8801712345678', whatsapp_number: '+8801712345678',
      telegram_username: 'research_team', facebook_url: 'https://www.facebook.com/researchteam',
    });
  });
});
