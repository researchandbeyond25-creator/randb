import { query, queryOne } from '../db';

/**
 * GP-04 — the tools inside a technology group.
 *
 * These are rows under their group rather than records of their own: a tool has no page,
 * no slug and no publication state. It follows its group — a published group shows the
 * tools it currently contains, so adding one does not require republishing the group.
 * That is why `getBusinessContent` reads `technologies` live while reading everything
 * else from snapshots, and it is stated there too.
 *
 * A logo is optional and deliberately unglamorous in the admin: the brief forbids
 * implying a partnership, certification or vendor endorsement, so the form says to add a
 * mark only where the owner holds the right to display it.
 */

export type TechnologyRow = {
  id: number;
  group_id: number;
  name: string;
  logo_media_id: number | null;
  description_bn: string;
  description_en: string;
  sort_order: number;
  is_featured: boolean;
  is_active: boolean;
};

export async function listTechnologies(groupId: number): Promise<TechnologyRow[]> {
  if (!Number.isInteger(groupId) || groupId <= 0) return [];
  return query<TechnologyRow>('SELECT * FROM technologies WHERE group_id = $1 ORDER BY sort_order, id', [groupId]);
}

export type SaveTechnologyResult = { ok: true } | { ok: false; error: string };

export async function saveTechnology(groupId: number, id: number | null, fd: FormData): Promise<SaveTechnologyResult> {
  const group = await queryOne<{ id: number }>('SELECT id FROM technology_groups WHERE id = $1', [groupId]);
  if (!group) return { ok: false, error: 'That technology group no longer exists.' };

  const name = String(fd.get('name') ?? '').trim().slice(0, 80);
  if (!name) return { ok: false, error: 'Enter the tool’s name.' };

  const logo = Number(fd.get('logo_media_id'));
  const values = [
    groupId,
    name,
    Number.isInteger(logo) && logo > 0 ? logo : null,
    String(fd.get('description_bn') ?? '').trim().slice(0, 300),
    String(fd.get('description_en') ?? '').trim().slice(0, 300),
    Number(fd.get('sort_order')) || 0,
    fd.get('is_featured') === 'on',
    fd.get('is_active') !== 'off',
  ];

  if (id) {
    await query(
      `UPDATE technologies
          SET group_id=$1, name=$2, logo_media_id=$3, description_bn=$4, description_en=$5,
              sort_order=$6, is_featured=$7, is_active=$8, updated_at=now()
        WHERE id=$9`,
      [...values, id],
    );
  } else {
    await query(
      `INSERT INTO technologies (group_id, name, logo_media_id, description_bn, description_en, sort_order, is_featured, is_active)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
      values,
    );
  }
  return { ok: true };
}

export async function deleteTechnology(id: number): Promise<void> {
  await query('DELETE FROM technologies WHERE id = $1', [id]);
}
