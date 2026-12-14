import type { Page } from '@playwright/test';

/**
 * GP-03 — customer-data masking for admin screenshot evidence.
 *
 * The admin panel renders real local inquiry records: names, emails, phone numbers and
 * message bodies. The GP-03 brief forbids exposing customer information in screenshots
 * or reports, so every admin shot runs through this before the capture.
 *
 * Masking happens in the page, in three layers, so it does not depend on any one of
 * them being right:
 *
 *   1. Explicit markers. Anything carrying `data-customer` is replaced outright. New
 *      GP-03 components mark their customer-bearing cells, so this is the primary path.
 *   2. Column inference. In any table, the cells under a header named Client, Name,
 *      Email, Phone, Contact or Message are replaced. This covers the pre-GP-03
 *      markup used for the BEFORE captures, which has no markers.
 *   3. Pattern replacement over the remaining text nodes: email addresses and long
 *      digit runs. This catches a record rendered outside a table — an inquiry detail
 *      page, for instance.
 *
 * Reference codes, service titles, budget ranges, statuses and timestamps are left
 * alone: they are business data, not customer identity, and they are what the layout
 * evidence needs to show.
 */

const MASKED_HEADERS = [
  'client',
  'name',
  'customer',
  'contact',
  'email',
  'phone',
  'mobile',
  'message',
  'requirement',
  'details',
];

export async function maskCustomerData(page: Page) {
  await page.evaluate((headerNames: string[]) => {
    const BLOCK = '████████████';

    const redact = (el: Element) => {
      if (el.getAttribute('data-masked') === 'true') return;
      el.setAttribute('data-masked', 'true');
      el.textContent = BLOCK;
      (el as HTMLElement).style.color = 'var(--rb-subtle, #6b7280)';
      (el as HTMLElement).style.letterSpacing = '-0.05em';
    };

    // 1. Explicit markers.
    document.querySelectorAll('[data-customer]').forEach(redact);

    // 2. Column inference, for markup without markers.
    document.querySelectorAll('table').forEach((table) => {
      const heads = Array.from(table.querySelectorAll('thead th'));
      const targets = heads
        .map((th, i) => [i, (th.textContent ?? '').trim().toLowerCase()] as const)
        .filter(([, label]) => headerNames.some((h) => label === h || label.includes(h)))
        .map(([i]) => i);
      if (targets.length === 0) return;
      table.querySelectorAll('tbody tr').forEach((tr) => {
        const cells = Array.from(tr.children);
        for (const i of targets) if (cells[i]) redact(cells[i]);
      });
    });

    // Definition lists are how the inquiry detail page renders a record.
    document.querySelectorAll('dt').forEach((dt) => {
      const label = (dt.textContent ?? '').trim().toLowerCase();
      if (!headerNames.some((h) => label === h || label.includes(h))) return;
      const dd = dt.nextElementSibling;
      if (dd && dd.tagName === 'DD') redact(dd);
    });

    // 3. Pattern replacement over whatever text is left.
    //
    // A phone number is a run of 10 or more digits once separators are stripped. The
    // date-shape guard keeps "2026-12-11 14" — the head of a formatted timestamp —
    // from being mistaken for one, since timestamps are layout evidence worth keeping.
    //
    // The separator class is spaces and tabs, not `\s`: a line break is not part of a
    // phone number. `innerText` joins adjacent elements with one, so `\s` made a
    // reference code sitting above a count — "2611-0001" then "26" — read as a ten-digit
    // run that is neither a phone number nor one value.
    const isPhone = (m: string) => !/^\d{4}-\d{2}-\d{2}/.test(m) && m.replace(/\D/g, '').length >= 10;

    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    const edits: Array<[Text, string]> = [];
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const text = node.nodeValue ?? '';
      if (!text.trim()) continue;
      const next = text
        .replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, 'masked@example.com')
        .replace(/\+?\d[\d \t-]{8,}\d/g, (m) => (isPhone(m) ? '+880 1XXXXXXXXX' : m));
      if (next !== text) edits.push([node as Text, next]);
    }
    for (const [node, value] of edits) node.nodeValue = value;
  }, MASKED_HEADERS);
}

/**
 * Asserts that no email address or long digit run survived masking. A failure means a
 * screen renders customer data in a shape the mask does not cover, and the capture must
 * not be published until the mask is extended.
 */
export async function assertNoCustomerData(page: Page) {
  return page.evaluate(() => {
    const text = document.body.innerText;
    const leaks: string[] = [];
    for (const m of text.matchAll(/[\w.+-]+@[\w-]+\.[\w.-]+/g)) {
      if (m[0] !== 'masked@example.com') leaks.push(m[0]);
    }
    // Spaces and tabs only, never a line break: see the note in maskCustomerData.
    for (const m of text.matchAll(/\+?\d[\d \t-]{8,}\d/g)) {
      if (/^\d{4}-\d{2}-\d{2}/.test(m[0]) || m[0].replace(/\D/g, '').length < 10) continue;
      if (!m[0].includes('XXXX')) leaks.push(m[0]);
    }
    return leaks;
  });
}
