import { expect, request, test, type APIRequestContext, type BrowserContext, type Page } from '@playwright/test';
import { adminCookies } from './helpers/session';
import { captureProjectOnly } from './helpers/project';
import { act, createDraft, removeCreated, type Created } from './helpers/cms';
import { requireIsolation } from './helpers/isolation';

/**
 * GP-04 §11 — the new public pages, at every width, in both languages and both themes.
 *
 * The site has no owner-authored products, projects or case studies yet, so the
 * collection and detail pages would otherwise be verified empty. This spec publishes
 * one clearly labelled synthetic record of each kind, checks the pages that then exist,
 * and deletes the records again. Every record's name begins "GP-04 TEST" and its web
 * address begins `gp04-test-`; the teardown matches on those identifiers only.
 *
 * What is asserted on each page: no horizontal overflow at the viewport width, exactly
 * one first-level heading, the document language matches the page's language, and the
 * published footer is present. Those are the failures that make a page unusable rather
 * than merely imperfect, and they can be measured rather than judged.
 */

const MARK = 'GP-04 TEST';
const SLUGS = {
  product: 'gp04-test-rwd-product',
  project: 'gp04-test-rwd-project',
  caseStudy: 'gp04-test-rwd-case-study',
};

const WIDTHS = [360, 768, 1280, 1920] as const;
const THEMES = ['light', 'dark'] as const;

/** Every new public page, by language prefix. */
function pagesFor(prefix: '' | '/en'): string[] {
  return [
    `${prefix}/services`,
    `${prefix}/products`,
    `${prefix}/products/${SLUGS.product}`,
    `${prefix}/projects`,
    `${prefix}/projects/${SLUGS.project}`,
    `${prefix}/case-studies`,
    `${prefix}/case-studies/${SLUGS.caseStudy}`,
  ];
}

// GP-06 §04.B: this spec creates and publishes CMS records, so it needs a disposable namespace.
test.beforeAll(async () => { await requireIsolation(() => test.skip()); });

test.describe('GP-04 public pages', () => {
  // One project only: these are layout measurements at explicit viewport sizes, so
  // running them again under the mobile project would re-measure the same widths.
  captureProjectOnly();
  test.describe.configure({ mode: 'serial', timeout: 180_000 });

  let context: BrowserContext;
  let page: Page;
  let anon: APIRequestContext;
  const created: Created[] = [];

  test.beforeAll(async ({ browser, baseURL }) => {
    const cookies = await adminCookies(browser, baseURL);
    context = await browser.newContext({ baseURL });
    await context.addCookies(cookies);
    page = await context.newPage();
    anon = await request.newContext({ baseURL });

    const publish = async (
      entity: Created['entity'],
      fields: Record<string, string>,
    ): Promise<void> => {
      const id = await createDraft(page, entity, fields);
      created.push({ entity, id });
      await act(page, 'Publish', 'On the website');
    };

    await publish('products', {
      name_bn: `${MARK} পণ্য`,
      name_en: `${MARK} Product`,
      slug: SLUGS.product,
      tagline_bn: `${MARK} — পরীক্ষামূলক`,
      tagline_en: `${MARK} — synthetic test record, not a real product`,
      description_bn: 'পরীক্ষামূলক বিবরণ। এটি প্রকৃত পণ্যের তথ্য নয়।',
      description_en:
        'A synthetic description long enough to wrap across several lines on a narrow screen, which is what makes an overflow measurement meaningful at 360 pixels.',
    });
    await publish('projects', {
      title_bn: `${MARK} প্রকল্প`,
      title_en: `${MARK} Project`,
      slug: SLUGS.project,
      summary_bn: 'পরীক্ষামূলক সারসংক্ষেপ।',
      summary_en: 'A synthetic summary, long enough to wrap on a narrow screen.',
      sector_bn: `${MARK} খাত`,
      sector_en: `${MARK} Sector`,
    });
    await publish('case-studies', {
      title_bn: `${MARK} কেস স্টাডি`,
      title_en: `${MARK} Case Study`,
      slug: SLUGS.caseStudy,
      summary_bn: 'পরীক্ষামূলক সারসংক্ষেপ।',
      summary_en: 'A synthetic summary, long enough to wrap on a narrow screen.',
    });
  });

  test.afterAll(async () => {
    await removeCreated(page, created, MARK);
    await anon?.dispose();
    await context?.close();
  });

  test('every new page is reachable once published', async () => {
    for (const path of [...pagesFor(''), ...pagesFor('/en')]) {
      const res = await anon.get(path, { failOnStatusCode: false });
      expect(res.status(), path).toBe(200);
    }
  });

  for (const width of WIDTHS) {
    for (const theme of THEMES) {
      test(`${width}px ${theme} — both languages lay out without overflow`, async () => {
        const visitor = await context.browser()!.newContext({
          baseURL: page.url(),
          viewport: { width, height: 900 },
          colorScheme: theme,
          reducedMotion: 'reduce',
        });
        const view = await visitor.newPage();
        try {
          for (const [prefix, lang] of [['', 'bn'], ['/en', 'en']] as const) {
            for (const path of pagesFor(prefix)) {
              await view.goto(path, { waitUntil: 'load' });

              // The document must declare the language it is actually written in,
              // or a screen reader reads Bangla with English pronunciation rules.
              await expect(view.locator('html'), path).toHaveAttribute('lang', lang);

              // One h1 per page: the page's own title, not the site's.
              await expect(view.locator('h1'), path).toHaveCount(1);

              // Nothing may push the page sideways. One pixel of tolerance absorbs
              // sub-pixel rounding in the layout engine.
              const overflow = await view.evaluate(
                () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
              );
              expect(overflow, `${path} at ${width}px overflows by ${overflow}px`).toBeLessThanOrEqual(1);

              // The published footer, which carries the legal links, is on every page.
              await expect(view.locator('footer'), path).toBeVisible();
            }
          }
        } finally {
          await visitor.close();
        }
      });
    }
  }

  test('a detail page links back to its collection and offers a way to make contact', async () => {
    const view = await context.browser()!.newContext({ baseURL: page.url() });
    const p = await view.newPage();
    try {
      await p.goto(`/en/products/${SLUGS.product}`, { waitUntil: 'load' });
      await expect(p.locator('a[href="/en/products"]').first()).toBeVisible();
      // Every detail page ends in a conversation, not a checkout.
      await expect(p.locator('a[href*="#inquiry"]').first()).toBeVisible();
      expect(await p.locator('body').innerText()).not.toMatch(/add to cart|buy now|checkout/i);
    } finally {
      await view.close();
    }
  });
});
