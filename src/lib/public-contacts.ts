import type { SiteSettings } from './settings';

export function contactEmail(value = ''): string {
  const email = value.trim();
  const domain = email.split('@')[1]?.toLowerCase();
  return /^[a-z0-9._%+-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i.test(email) &&
    domain && !/(^|\.)(example\.(com|net|org)|localhost|test|invalid|example)$/.test(domain) ? email : '';
}

function phoneNumber(value: string, plusRequired: boolean): string {
  const compact = value.trim().replace(/[ ().-]/g, '');
  const international = plusRequired ? compact : compact.startsWith('+') ? compact : `+${compact}`;
  return /^\+[1-9]\d{6,14}$/.test(international) ? international : '';
}

function socialUrl(value: string, domain: string): string {
  try {
    const url = new URL(value.trim());
    if (url.protocol === 'https:' && !url.username && !url.password && !url.port &&
        (url.hostname === domain || url.hostname === `www.${domain}`) && url.pathname.length > 1) {
      return url.href;
    }
  } catch {
    // An empty or malformed setting leaves this channel hidden.
  }
  return '';
}

/** Plain business text shown as-is. Trimmed and bounded; React escapes the output. */
function plainText(value = '', max = 200): string {
  return value.replace(/\s+/g, ' ').trim().slice(0, max);
}

export function publicContacts(settings: SiteSettings) {
  const verified = settings.publish_contacts?.trim().toLowerCase() === 'yes';
  const telegram = (settings.telegram_username || '').trim().replace(/^@/, '');
  return {
    company_name_en: plainText(settings.company_name_en, 80),
    company_name_bn: plainText(settings.company_name_bn, 80),
    tagline_en: plainText(settings.tagline_en, 200),
    tagline_bn: plainText(settings.tagline_bn, 200),
    // A street address is a contact destination, so it waits for the same approval.
    business_address: verified ? plainText(settings.business_address, 160) : '',
    business_hours: plainText(settings.business_hours, 80),
    contact_email: verified ? contactEmail(settings.contact_email) : '',
    phone: verified ? phoneNumber(settings.phone || '', true) : '',
    whatsapp_number: verified ? phoneNumber(settings.whatsapp_number || '', false) : '',
    telegram_username: verified && /^[a-z][a-z0-9_]{4,31}$/i.test(telegram) ? telegram : '',
    facebook_url: verified ? socialUrl(settings.facebook_url || '', 'facebook.com') : '',
    linkedin_url: verified ? socialUrl(settings.linkedin_url || '', 'linkedin.com') : '',
    youtube_url: verified ? socialUrl(settings.youtube_url || '', 'youtube.com') : '',
  };
}
