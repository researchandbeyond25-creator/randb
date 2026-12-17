import { describe, expect, it } from 'vitest';
import {
  PLACEHOLDERS,
  placeholdersIn,
  renderTemplate,
  sanitizeHeaderValue,
  unknownPlaceholders,
  validateTemplate,
  type TemplateContext,
} from '@/lib/comms/template';

/**
 * GP-07.3 — the template renderer.
 *
 * These are the properties that keep an editable template from becoming a way to run code,
 * inject a header or send a customer somebody else's markup. They need no database.
 */

const context: TemplateContext = {
  lead_name: 'A. Example',
  ref_code: 'RB-2026-0001',
  service_title: 'Statistical analysis',
  message: 'Here is the detail you asked for.',
  sender_name: 'Owner',
  business_name: 'Research & Beyond',
};

describe('placeholder registry', () => {
  it('substitutes every approved placeholder', () => {
    const rendered = renderTemplate({
      subject: 'About {{ref_code}}',
      body: 'Dear {{lead_name}},\n\n{{message}}\n\n{{sender_name}}\n{{business_name}} — {{service_title}}',
      context,
    });
    expect(rendered.subject).toBe('About RB-2026-0001');
    expect(rendered.text).toContain('Dear A. Example,');
    expect(rendered.text).toContain('Here is the detail you asked for.');
    expect(rendered.unknown).toEqual([]);
  });

  it('leaves an unapproved placeholder in place and reports it', () => {
    const rendered = renderTemplate({ subject: 'Hi', body: 'Your number is {{client_phone}}.', context });
    expect(rendered.unknown).toEqual(['client_phone']);
    // Unreplaced, so the mistake is visible rather than silently rendering a gap.
    expect(rendered.text).toContain('{{client_phone}}');
  });

  it('refuses to save a template that uses one', () => {
    expect(validateTemplate({ subject: 'Hi', body: 'Your number is {{client_phone}}.' })).toMatch(
      /not an approved placeholder/,
    );
  });

  it('finds placeholders with surrounding whitespace and without repeats', () => {
    expect(placeholdersIn('{{ lead_name }} and {{lead_name}} and {{ref_code}}')).toEqual(['lead_name', 'ref_code']);
    expect(unknownPlaceholders('{{lead_name}} {{nope}}')).toEqual(['nope']);
  });

  it('has no placeholder for data a customer would not expect in every message', () => {
    for (const forbidden of ['phone', 'budget', 'deadline', 'description', 'email', 'password']) {
      expect(Object.keys(PLACEHOLDERS)).not.toContain(forbidden);
    }
  });
});

describe('header injection', () => {
  it('strips line breaks from a subject', () => {
    expect(sanitizeHeaderValue('Hello\r\nBcc: attacker@example.com')).toBe('Hello Bcc: attacker@example.com');
    expect(sanitizeHeaderValue('a b')).toBe('a b');
  });

  it('strips them from a value substituted into a subject', () => {
    const rendered = renderTemplate({
      subject: 'About {{ref_code}}',
      body: 'x',
      context: { ...context, ref_code: 'RB-1\nBcc: attacker@example.com' },
    });
    expect(rendered.subject).not.toContain('\n');
    expect(rendered.subject).toBe('About RB-1 Bcc: attacker@example.com');
  });

  it('refuses a stored subject containing a line break', () => {
    expect(validateTemplate({ subject: 'a\nb', body: 'x' })).toMatch(/line break/);
  });
});

describe('HTML part', () => {
  it('escapes a customer value rather than rendering it', () => {
    const rendered = renderTemplate({
      subject: 'Hi',
      body: 'Dear {{lead_name}},\n\nthanks.',
      context: { ...context, lead_name: '<script>alert(1)</script>' },
    });
    expect(rendered.html).not.toContain('<script>');
    expect(rendered.html).toContain('&lt;script&gt;');
    // The text part keeps the characters as typed: text is not markup.
    expect(rendered.text).toContain('<script>');
  });

  it('escapes the template text itself', () => {
    const rendered = renderTemplate({ subject: 'Hi', body: '5 < 6 & 7 > 6', context });
    expect(rendered.html).toContain('5 &lt; 6 &amp; 7 &gt; 6');
  });

  it('turns blank lines into paragraphs and single breaks into line breaks', () => {
    const rendered = renderTemplate({ subject: 'Hi', body: 'one\ntwo\n\nthree', context });
    expect(rendered.html).toContain('one<br />two');
    expect((rendered.html.match(/<p /g) ?? []).length).toBe(2);
  });

  it('refuses a template body containing a script-like tag', () => {
    expect(validateTemplate({ subject: 'Hi', body: '<script>alert(1)</script>' })).toMatch(/plain text/);
    expect(validateTemplate({ subject: 'Hi', body: '<iframe src="x"></iframe>' })).toMatch(/plain text/);
  });
});

describe('control characters', () => {
  it('removes them from the body', () => {
    const rendered = renderTemplate({
      subject: 'Hi',
      body: 'Dear {{lead_name}}',
      context: { ...context, lead_name: 'A\u0000B\u0007C' },
    });
    expect(rendered.text).toBe('Dear ABC');
  });
});

describe('empty values', () => {
  it('reports a registry placeholder the context could not fill', () => {
    const rendered = renderTemplate({
      subject: 'About {{service_title}}',
      body: '{{message}}',
      context: { ...context, service_title: '' },
    });
    expect(rendered.empty).toContain('service_title');
  });
});
