import { requirePermission } from '@/lib/access/guard';
import Flash from '@/components/admin/Flash';
import ServicesTable, { type ServiceRow } from '@/components/admin/tables/ServicesTable';
import { LinkButton, PageHeader } from '@/components/admin/kit/surfaces';
import { query } from '@/lib/db';
import { formatPrice } from '@/lib/format';
import type { Service } from '@/lib/types';

/** Which language versions of the description are filled in. */
function languages(service: Service): string {
  const bn = Boolean(service.summary_bn.trim());
  const en = Boolean(service.summary_en.trim());
  if (bn && en) return 'Bangla + English';
  if (bn) return 'Bangla only';
  if (en) return 'English only';
  return 'No description yet';
}

export default async function ServicesPage({
  searchParams,
}: {
  searchParams: Promise<{ saved?: string; deleted?: string }>;
}) {
  await requirePermission('content.view');
  const flash = await searchParams;
  const services = await query<Service>('SELECT * FROM services ORDER BY sort_order, id');

  const rows: ServiceRow[] = services.map((service) => ({
    id: service.id,
    title: service.title,
    sort_order: service.sort_order,
    is_active: service.is_active,
    price_label:
      service.starting_price !== null ? `From ${formatPrice(service.starting_price, 'en')}` : 'Per project',
    languages: languages(service),
    features: Math.max(service.features_bn.length, service.features_en.length),
  }));

  const visible = rows.filter((r) => r.is_active).length;

  return (
    <>
      <PageHeader
        title="Services"
        description="Service cards on the website and the choices in the request form."
        meta={
          <span className="text-muted text-[0.86rem]">
            {rows.length} service{rows.length === 1 ? '' : 's'} · {visible} shown on the website
          </span>
        }
        actions={
          <LinkButton href="/admin/services/new" variant="primary">
            Add service
          </LinkButton>
        }
      />
      <Flash {...flash} />
      <ServicesTable rows={rows} />
    </>
  );
}
