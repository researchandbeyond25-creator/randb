'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { assertPermission } from '@/lib/access/guard';
import { recordAudit } from '@/lib/access/audit';
import { normalizeSource, validateRedirect } from '@/lib/seo/redirects';
import { query, queryOne, transaction } from '@/lib/db';

/**
 * GP-07.2 — writes to the SEO workspace.
 *
 * Shared shape with the rest of GP-07: permission first, validate, write, audit. Two things
 * specific to this file:
 *
 *   * **Every path written here is same-site by construction.** The destination and
 *     canonical columns carry CHECK constraints that refuse an absolute URL, a
 *     protocol-relative `//host` and a `javascript:` scheme, and `validateRedirect` refuses
 *     them again with a readable message. An open redirect is not a bug class this
 *     registry can express.
 *   * **A change to metadata revalidates the affected pages.** Otherwise the owner edits a
 *     title, reloads the public page, sees the old one, and edits it again.
 */

const SEO = '/admin/seo';

function back(path: string, message: string): never {
  redirect(`${path}?error=${encodeURIComponent(message)}`);
}

function done(path: string, message: string, revalidate: string[] = []): never {
  for (const target of revalidate) revalidatePath(target);
  redirect(`${path}?saved=${encodeURIComponent(message)}`);
}

const text = (form: FormData, field: string, max: number) =>
  String(form.get(field) ?? '')
    .trim()
    .slice(0, max);
const on = (form: FormData, field: string) => form.get(field) === 'on';

// ---------------- Site defaults ----------------

export async function saveSeoDefaults(form: FormData) {
  const actor = await assertPermission('seo.edit');

  // `same_as` is a list of profile URLs. Only https is accepted, and each is stored as
  // given: these end up in a published Organization document, so a wrong one is a public
  // claim about which accounts belong to this business.
  const sameAs = String(form.get('same_as') ?? '')
    .split(/[\n,]/)
    .map((value) => value.trim())
    .filter(Boolean);
  const bad = sameAs.find((url) => !/^https:\/\/[^\s]+$/.test(url));
  if (bad) back(`${SEO}/defaults`, `"${bad.slice(0, 60)}" is not an https address.`);
  if (sameAs.length > 10) back(`${SEO}/defaults`, 'Ten profile links is enough; keep the ones that matter.');

  const ogMediaId = Number(form.get('og_media_id')) || null;

  await query(
    `UPDATE seo_defaults
        SET title_suffix_bn = $1, title_suffix_en = $2,
            description_bn = $3, description_en = $4,
            og_media_id = $5,
            organization_name = $6, organization_legal_name = $7,
            organization_email = $8, organization_phone = $9, organization_area = $10,
            same_as = $11::jsonb, structured_data_enabled = $12,
            updated_by = $13, updated_at = now()
      WHERE id`,
    [
      text(form, 'title_suffix_bn', 120),
      text(form, 'title_suffix_en', 120),
      text(form, 'description_bn', 320),
      text(form, 'description_en', 320),
      ogMediaId,
      text(form, 'organization_name', 200),
      text(form, 'organization_legal_name', 200),
      text(form, 'organization_email', 200),
      text(form, 'organization_phone', 60),
      text(form, 'organization_area', 200),
      JSON.stringify(sameAs),
      on(form, 'structured_data_enabled'),
      actor.id,
    ],
  );

  await recordAudit({
    identity: actor,
    action: 'seo.defaults_save',
    resourceType: 'seo_defaults',
    resourceId: 'site',
    summary: `Site SEO defaults updated; structured data ${on(form, 'structured_data_enabled') ? 'on' : 'off'}, ${sameAs.length} profile link${sameAs.length === 1 ? '' : 's'}.`,
  });
  // Every page carries the suffix and may carry the default description, so the whole
  // public tree is revalidated rather than guessing which pages changed.
  done(`${SEO}/defaults`, 'Site defaults saved. Public pages will show them on the next request.', ['/', '/en']);
}

// ---------------- Per-route metadata ----------------

export async function saveSeoPage(form: FormData) {
  const actor = await assertPermission('seo.edit');
  const path = String(form.get('path') ?? '');
  const page = await queryOne<{ path: string; label: string }>('SELECT path, label FROM seo_pages WHERE path = $1', [
    path,
  ]);
  if (!page) back(`${SEO}/pages`, 'That route is no longer managed here.');

  const canonical = text(form, 'canonical', 300);
  if (canonical && !/^\/[A-Za-z0-9/_?=&.-]*$/.test(canonical)) {
    back(`${SEO}/pages/${encodeURIComponent(path)}`, 'A canonical must be a path on this site, such as /services.');
  }
  const priority = Number(form.get('sitemap_priority'));
  if (!Number.isFinite(priority) || priority < 0 || priority > 1) {
    back(`${SEO}/pages/${encodeURIComponent(path)}`, 'Sitemap priority must be between 0.0 and 1.0.');
  }

  const noindex = on(form, 'noindex');
  const inSitemap = on(form, 'in_sitemap');
  if (noindex && inSitemap) {
    back(
      `${SEO}/pages/${encodeURIComponent(path)}`,
      'A page cannot be both in the sitemap and hidden from search engines. The sitemap would ask a crawler to index a page that refuses.',
    );
  }

  await query(
    `UPDATE seo_pages
        SET title_bn = $2, title_en = $3, description_bn = $4, description_en = $5,
            og_title_bn = $6, og_title_en = $7, og_description_bn = $8, og_description_en = $9,
            og_media_id = $10, canonical = $11, noindex = $12, nofollow = $13,
            in_sitemap = $14, sitemap_priority = $15, updated_by = $16, updated_at = now()
      WHERE path = $1`,
    [
      path,
      text(form, 'title_bn', 120),
      text(form, 'title_en', 120),
      text(form, 'description_bn', 320),
      text(form, 'description_en', 320),
      text(form, 'og_title_bn', 120),
      text(form, 'og_title_en', 120),
      text(form, 'og_description_bn', 320),
      text(form, 'og_description_en', 320),
      Number(form.get('og_media_id')) || null,
      canonical,
      noindex,
      on(form, 'nofollow'),
      inSitemap,
      priority,
      actor.id,
    ],
  );

  await recordAudit({
    identity: actor,
    action: 'seo.page_save',
    resourceType: 'seo_page',
    resourceId: path,
    summary: `Metadata saved for ${page.label}. ${noindex ? 'Marked noindex. ' : ''}${inSitemap ? 'In the sitemap.' : 'Excluded from the sitemap.'}`,
  });
  done(`${SEO}/pages`, `${page.label} saved.`, [path, path === '/' ? '/en' : `/en${path}`, '/sitemap.xml']);
}

// ---------------- Redirects ----------------

export async function saveRedirect(form: FormData) {
  const actor = await assertPermission('seo.redirects');
  const id = Number(form.get('id')) || 0;
  const source = normalizeSource(String(form.get('source_path') ?? '').trim());
  const destination = String(form.get('destination') ?? '').trim();
  const statusCode = Number(form.get('status_code')) || 301;
  const note = text(form, 'note', 300);
  const enabled = on(form, 'is_enabled');

  if (![301, 302, 307, 308].includes(statusCode)) back(`${SEO}/redirects`, 'Choose permanent or temporary.');

  const problem = await validateRedirect({ id: id || undefined, source, destination });
  if (problem) back(`${SEO}/redirects`, problem);

  const existing = id
    ? await queryOne<{ source_path: string }>('SELECT source_path FROM url_redirects WHERE id = $1', [id])
    : null;
  if (id && !existing) back(`${SEO}/redirects`, 'That redirect no longer exists.');

  // The write and its revision entry go together: a redirect's history is how an owner
  // answers "why does this URL go there", and a history with gaps answers nothing.
  await transaction(async (db) => {
    if (id) {
      await db.query(
        `UPDATE url_redirects
            SET source_path = $2, destination = $3, status_code = $4, is_enabled = $5, note = $6,
                updated_by = $7, updated_at = now()
          WHERE id = $1`,
        [id, source, destination, statusCode, enabled, note, actor.id],
      );
    } else {
      const { rows } = await db.query<{ id: number }>(
        `INSERT INTO url_redirects (source_path, destination, status_code, is_enabled, note, created_by, updated_by)
         VALUES ($1, $2, $3, $4, $5, $6, $6) RETURNING id`,
        [source, destination, statusCode, enabled, note, actor.id],
      );
      form.set('id', String(rows[0].id));
    }
    await db.query(
      `INSERT INTO url_redirect_revisions (redirect_id, source_path, destination, status_code, is_enabled, operation, changed_by)
       VALUES ((SELECT id FROM url_redirects WHERE source_path = $1), $1, $2, $3, $4, $5, $6)`,
      [source, destination, statusCode, enabled, id ? 'updated' : 'created', actor.id],
    );
  });

  await recordAudit({
    identity: actor,
    action: id ? 'seo.redirect_update' : 'seo.redirect_create',
    resourceType: 'redirect',
    resourceId: source,
    summary: `${source} → ${destination} (${statusCode === 301 || statusCode === 308 ? 'permanent' : 'temporary'}, ${enabled ? 'enabled' : 'disabled'}).`,
  });
  done(`${SEO}/redirects`, `${source} now points at ${destination}.`);
}

export async function toggleRedirect(form: FormData) {
  const actor = await assertPermission('seo.redirects');
  const id = Number(form.get('id')) || 0;
  const row = await queryOne<{ source_path: string; is_enabled: boolean }>(
    'SELECT source_path, is_enabled FROM url_redirects WHERE id = $1',
    [id],
  );
  if (!row) back(`${SEO}/redirects`, 'That redirect no longer exists.');

  await query('UPDATE url_redirects SET is_enabled = NOT is_enabled, updated_by = $2, updated_at = now() WHERE id = $1', [
    id,
    actor.id,
  ]);
  await recordAudit({
    identity: actor,
    action: 'seo.redirect_toggle',
    resourceType: 'redirect',
    resourceId: row.source_path,
    summary: row.is_enabled ? 'Disabled.' : 'Enabled.',
  });
  done(`${SEO}/redirects`, `${row.source_path} is now ${row.is_enabled ? 'disabled' : 'enabled'}.`);
}

export async function deleteRedirect(form: FormData) {
  const actor = await assertPermission('seo.redirects');
  const id = Number(form.get('id')) || 0;
  const row = await queryOne<{ source_path: string; destination: string }>(
    'SELECT source_path, destination FROM url_redirects WHERE id = $1',
    [id],
  );
  if (!row) back(`${SEO}/redirects`, 'That redirect no longer exists.');

  // The revision history survives the row: its foreign key is ON DELETE SET NULL, so the
  // record of what this URL once did outlives the rule itself. A final "deleted" revision
  // is written first, inside the same transaction, so the history ends with the removal
  // rather than stopping without explanation.
  await transaction(async (db) => {
    await db.query(
      `INSERT INTO url_redirect_revisions (redirect_id, source_path, destination, status_code, is_enabled, operation, changed_by)
       SELECT id, source_path, destination, status_code, is_enabled, 'deleted', $2 FROM url_redirects WHERE id = $1`,
      [id, actor.id],
    );
    await db.query('DELETE FROM url_redirects WHERE id = $1', [id]);
  });
  await recordAudit({
    identity: actor,
    action: 'seo.redirect_delete',
    resourceType: 'redirect',
    resourceId: row.source_path,
    summary: `Removed; it pointed at ${row.destination}. The old URL will 404 again.`,
  });
  done(`${SEO}/redirects`, `${row.source_path} will now return "page not found" again.`);
}
