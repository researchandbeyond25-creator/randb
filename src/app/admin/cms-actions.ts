'use server';

import { redirect } from 'next/navigation';
import { assertPermission } from '@/lib/access/guard';
import {
  createMediaFromUpload,
  createVideoReference,
  deleteMedia,
  replaceMediaFile,
  updateMedia,
} from '@/lib/cms/media';
import {
  publishPage,
  reorderSections,
  restoreDefaultSections,
  saveSection,
  setSectionEnabled,
  unpublishPage,
  type SectionProps,
} from '@/lib/cms/page';
import { archiveRecord, isPublishableTable, publishRecord, unpublishRecord } from '@/lib/cms/publish';
import { deleteRecord, duplicateRecord, getRecord, saveRecord } from '@/lib/cms/records';
import { revalidateChrome, revalidateHome, revalidateMedia, revalidateRecord } from '@/lib/cms/revalidate';
import { entityByKey } from '@/lib/cms/schema';
import { deleteCta, saveCta } from '@/lib/cms/cta';
import { publishSingleton, saveSingleton, SINGLETONS, unpublishSingleton } from '@/lib/cms/singletons';
import { deleteNavItem, saveNavItem } from '@/lib/cms/nav';
import { saveServiceExtras } from '@/lib/cms/services-extra';
import { deleteTechnology, saveTechnology } from '@/lib/cms/technologies';

/**
 * GP-04 — the server actions behind the CMS screens.
 *
 * Every one of them starts with a server-side permission check and ends with the cache invalidation the
 * change needs, because a publish that the public page does not pick up is the exact
 * failure this batch was commissioned to fix.
 *
 * The actions never take a table or column name from the request. A table arrives as
 * an entity key that must resolve in the schema registry, and the columns come from
 * that entity's field descriptions — so a crafted form cannot reach a table the CMS
 * does not manage.
 */

const flash = (path: string, params: Record<string, string>) => {
  const qs = new URLSearchParams(params).toString();
  redirect(qs ? `${path}?${qs}` : path);
};

const idOf = (form: FormData) => Number(form.get('id')) || 0;
const str = (form: FormData, key: string) => String(form.get(key) ?? '');

// ===========================================================================
// Media library
// ===========================================================================

export async function uploadMedia(form: FormData) {
  await assertPermission('media.manage');
  const file = form.get('file');
  if (!(file instanceof File) || file.size === 0) {
    flash('/admin/media', { error: 'Choose a file to upload.' });
    return;
  }

  const result = await createMediaFromUpload({
    file,
    folder: str(form, 'folder'),
    title: str(form, 'title'),
    alt_bn: str(form, 'alt_bn'),
    alt_en: str(form, 'alt_en'),
    caption_bn: str(form, 'caption_bn'),
    caption_en: str(form, 'caption_en'),
  });

  if (!result.ok) {
    flash('/admin/media', { error: result.error });
    return;
  }
  flash(`/admin/media/${result.id}`, { saved: 'uploaded' });
}

export async function addVideoMedia(form: FormData) {
  await assertPermission('media.manage');
  const result = await createVideoReference({
    url: str(form, 'external_url'),
    title: str(form, 'title'),
    alt_bn: str(form, 'alt_bn'),
    alt_en: str(form, 'alt_en'),
  });
  if (!result.ok) {
    flash('/admin/media', { error: result.error });
    return;
  }
  flash(`/admin/media/${result.id}`, { saved: 'added' });
}

export async function updateMediaDetails(form: FormData) {
  await assertPermission('media.manage');
  const id = idOf(form);
  if (!id) flash('/admin/media', { error: 'That media item no longer exists.' });

  await updateMedia(id, {
    title: str(form, 'title'),
    alt_bn: str(form, 'alt_bn'),
    alt_en: str(form, 'alt_en'),
    caption_bn: str(form, 'caption_bn'),
    caption_en: str(form, 'caption_en'),
    folder: str(form, 'folder'),
  });

  // ALT text and captions are copied into published snapshots at publication time, so
  // the public page keeps the words it was published with until the record is
  // republished. The library is the single place to correct them for future
  // publications, and the detail screen says so.
  revalidateMedia(id);
  flash(`/admin/media/${id}`, { saved: '1' });
}

export async function replaceMedia(form: FormData) {
  await assertPermission('media.manage');
  const id = idOf(form);
  const file = form.get('file');
  if (!id || !(file instanceof File) || file.size === 0) {
    flash(`/admin/media/${id || ''}`, { error: 'Choose a replacement file.' });
    return;
  }
  const result = await replaceMediaFile(id, file);
  if (!result.ok) {
    flash(`/admin/media/${id}`, { error: result.error });
    return;
  }
  revalidateMedia(id);
  flash(`/admin/media/${id}`, { saved: 'replaced' });
}

export async function removeMedia(form: FormData) {
  await assertPermission('media.manage');
  const id = idOf(form);
  const result = await deleteMedia(id);
  if (!result.ok) {
    flash(`/admin/media/${id}`, { error: result.error });
    return;
  }
  revalidateHome();
  flash('/admin/media', { deleted: '1' });
}

// ===========================================================================
// Page builder
// ===========================================================================

const PAGE = '/admin/pages/home';

export async function saveHomeSection(form: FormData) {
  await assertPermission('content.edit');
  const key = str(form, 'key');

  const props: Partial<SectionProps> = {
    align: str(form, 'align') as SectionProps['align'],
    width: str(form, 'width') as SectionProps['width'],
    columns: Number(form.get('columns')) as SectionProps['columns'],
    background: str(form, 'background') as SectionProps['background'],
    padding: str(form, 'padding') as SectionProps['padding'],
    hide_on_mobile: form.get('hide_on_mobile') === 'on',
    hide_on_desktop: form.get('hide_on_desktop') === 'on',
    source: str(form, 'source') as SectionProps['source'],
    category: str(form, 'category'),
    empty_fallback: form.get('empty_fallback') === 'on',
    limit: Number(form.get('limit')) || 0,
    sort: str(form, 'sort') as SectionProps['sort'],
    manual_ids: str(form, 'manual_ids')
      .split(/[\s,]+/)
      .map(Number)
      .filter((n) => Number.isInteger(n) && n > 0),
  };

  try {
    await saveSection(key, {
      enabled: form.get('enabled') === 'on',
      variant: str(form, 'variant'),
      heading: {
        kicker_bn: str(form, 'heading_kicker_bn'),
        kicker_en: str(form, 'heading_kicker_en'),
        title_bn: str(form, 'heading_title_bn'),
        title_en: str(form, 'heading_title_en'),
        lead_bn: str(form, 'heading_lead_bn'),
        lead_en: str(form, 'heading_lead_en'),
      },
      props,
    });
  } catch {
    flash(PAGE, { error: 'That is not a section of this page.' });
    return;
  }
  flash(`${PAGE}/${key}`, { saved: '1' });
}

export async function toggleHomeSection(form: FormData) {
  await assertPermission('content.edit');
  try {
    await setSectionEnabled(str(form, 'key'), str(form, 'to') === 'on');
  } catch {
    flash(PAGE, { error: 'That is not a section of this page.' });
    return;
  }
  flash(PAGE, { saved: 'visibility' });
}

export async function reorderHomeSections(form: FormData) {
  await assertPermission('content.edit');
  const order = str(form, 'order')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  await reorderSections(order);
  flash(PAGE, { saved: 'order' });
}

/**
 * GP-07 acceptance: publishing is `content.publish`, not `content.edit`.
 *
 * The registry has always carried both, and the Content Manager preset holds both, so no
 * role's authority changes here. What changed is that the separate permission now means
 * something: a role granted editing without publishing can draft and cannot put anything on
 * the public website. Before this it granted nothing at all, which is worse than not having
 * it — an owner reading the roles screen would have believed they had withheld publishing.
 */
export async function publishHomePage() {
  const admin = await assertPermission('content.publish');
  await publishPage(admin.id);
  revalidateHome();
  flash(PAGE, { saved: 'published' });
}

export async function unpublishHomePage() {
  await assertPermission('content.publish');
  await unpublishPage();
  revalidateHome();
  flash(PAGE, { saved: 'unpublished' });
}

export async function resetHomePage() {
  await assertPermission('content.edit');
  await restoreDefaultSections();
  flash(PAGE, { saved: 'reset' });
}

// ===========================================================================
// Singletons — hero, navigation, footer, final call to action
// ===========================================================================

export async function saveSiteSingleton(form: FormData) {
  await assertPermission('content.edit');
  const key = str(form, 'singleton');
  const def = SINGLETONS.find((s) => s.key === key);
  if (!def) {
    flash('/admin', { error: 'Unknown screen.' });
    return;
  }
  const result = await saveSingleton(def, form);
  if (!result.ok) {
    flash(def.path, { error: Object.values(result.errors)[0] ?? 'Check the form.' });
    return;
  }
  revalidateChrome();
  flash(def.path, { saved: '1' });
}

export async function publishSiteSingleton(form: FormData) {
  await assertPermission('content.publish');
  const def = SINGLETONS.find((s) => s.key === str(form, 'singleton'));
  if (!def) {
    flash('/admin', { error: 'Unknown screen.' });
    return;
  }
  await publishSingleton(def);
  revalidateChrome();
  flash(def.path, { saved: 'published' });
}

export async function unpublishSiteSingleton(form: FormData) {
  await assertPermission('content.publish');
  const def = SINGLETONS.find((s) => s.key === str(form, 'singleton'));
  if (!def) {
    flash('/admin', { error: 'Unknown screen.' });
    return;
  }
  await unpublishSingleton(def);
  revalidateChrome();
  flash(def.path, { saved: 'unpublished' });
}

// ===========================================================================
// Navigation
// ===========================================================================

export async function saveNavigationItem(form: FormData) {
  await assertPermission('content.edit');
  const id = idOf(form) || null;
  const result = await saveNavItem(id, form);
  if (!result.ok) {
    flash(id ? `/admin/pages/navigation/${id}` : '/admin/pages/navigation/new', {
      error: Object.values(result.errors)[0] ?? 'Check the form.',
    });
    return;
  }
  revalidateChrome();
  flash('/admin/pages/navigation', { saved: '1' });
}

export async function deleteNavigationItem(form: FormData) {
  await assertPermission('content.edit');
  await deleteNavItem(idOf(form));
  revalidateChrome();
  flash('/admin/pages/navigation', { deleted: '1' });
}

// ===========================================================================
// Content records
// ===========================================================================

function entityOr404(key: string) {
  const def = entityByKey(key);
  if (!def || !isPublishableTable(def.table)) {
    redirect('/admin?error=Unknown%20content%20type');
  }
  return def;
}

export async function saveContentRecord(form: FormData) {
  await assertPermission('content.edit');
  const def = entityOr404(str(form, 'entity'));
  const id = idOf(form) || null;
  const base = `/admin/content/${def.key}`;

  const result = await saveRecord(def, id, form);
  if (!result.ok) {
    flash(id ? `${base}/${id}` : `${base}/new`, { error: Object.values(result.errors)[0] ?? 'Check the form.' });
    return;
  }

  const row = await getRecord(def, result.id);
  revalidateRecord(def.table, (row?.slug as string | undefined) ?? null);
  flash(`${base}/${result.id}`, { saved: '1' });
}

export async function publishContentRecord(form: FormData) {
  await assertPermission('content.publish');
  const def = entityOr404(str(form, 'entity'));
  const id = idOf(form);
  await publishRecord(def.table, id);
  const row = await getRecord(def, id);
  revalidateRecord(def.table, (row?.slug as string | undefined) ?? null);
  flash(`/admin/content/${def.key}/${id}`, { saved: 'published' });
}

export async function unpublishContentRecord(form: FormData) {
  await assertPermission('content.publish');
  const def = entityOr404(str(form, 'entity'));
  const id = idOf(form);
  const row = await getRecord(def, id);
  await unpublishRecord(def.table, id);
  revalidateRecord(def.table, (row?.slug as string | undefined) ?? null);
  flash(`/admin/content/${def.key}/${id}`, { saved: 'unpublished' });
}

export async function archiveContentRecord(form: FormData) {
  await assertPermission('content.publish');
  const def = entityOr404(str(form, 'entity'));
  const id = idOf(form);
  const row = await getRecord(def, id);
  await archiveRecord(def.table, id);
  revalidateRecord(def.table, (row?.slug as string | undefined) ?? null);
  flash(`/admin/content/${def.key}`, { saved: 'archived' });
}

export async function duplicateContentRecord(form: FormData) {
  await assertPermission('content.edit');
  const def = entityOr404(str(form, 'entity'));
  const copy = await duplicateRecord(def, idOf(form));
  if (!copy) {
    flash(`/admin/content/${def.key}`, { error: 'That record could not be copied.' });
    return;
  }
  flash(`/admin/content/${def.key}/${copy}`, { saved: 'copied' });
}

export async function deleteContentRecord(form: FormData) {
  await assertPermission('content.edit');
  const def = entityOr404(str(form, 'entity'));
  const id = idOf(form);
  const row = await getRecord(def, id);
  await deleteRecord(def, id);
  revalidateRecord(def.table, (row?.slug as string | undefined) ?? null);
  flash(`/admin/content/${def.key}`, { deleted: '1' });
}

// ===========================================================================
// Tools inside a technology group
// ===========================================================================

export async function saveGroupTechnology(form: FormData) {
  await assertPermission('content.edit');
  const groupId = Number(form.get('group_id')) || 0;
  const id = Number(form.get('technology_id')) || null;
  const back = `/admin/content/technology/${groupId}`;

  const result = await saveTechnology(groupId, id, form);
  if (!result.ok) {
    flash(back, { error: result.error });
    return;
  }
  revalidateRecord('technology_groups', null);
  flash(back, { saved: '1' });
}

export async function removeGroupTechnology(form: FormData) {
  await assertPermission('content.edit');
  const groupId = Number(form.get('group_id')) || 0;
  await deleteTechnology(Number(form.get('technology_id')) || 0);
  revalidateRecord('technology_groups', null);
  flash(`/admin/content/technology/${groupId}`, { deleted: '1' });
}

// ===========================================================================
// Services — the GP-04 extension only
// ===========================================================================

export async function saveServiceDetail(form: FormData) {
  await assertPermission('content.edit');
  const id = idOf(form);
  const result = await saveServiceExtras(id, form);
  if (!result.ok) {
    flash(`/admin/services/${id}`, { error: Object.values(result.errors)[0] ?? 'Check the form.' });
    return;
  }
  revalidateRecord('services', str(form, 'slug'));
  flash(`/admin/services/${id}`, { saved: '1' });
}

// ===========================================================================
// Calls to action
// ===========================================================================

export async function saveCtaDefinition(form: FormData) {
  await assertPermission('content.edit');
  const id = idOf(form) || null;
  const result = await saveCta(id, form);
  if (!result.ok) {
    flash(id ? `/admin/ctas/${id}` : '/admin/ctas/new', {
      error: Object.values(result.errors)[0] ?? 'Check the form.',
    });
    return;
  }
  revalidateChrome();
  flash(`/admin/ctas/${result.id}`, { saved: '1' });
}

export async function deleteCtaDefinition(form: FormData) {
  await assertPermission('content.edit');
  await deleteCta(idOf(form));
  revalidateChrome();
  flash('/admin/ctas', { deleted: '1' });
}
