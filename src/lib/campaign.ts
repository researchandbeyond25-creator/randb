const keys = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term'] as const;
export type PageQuery = Record<string, string | string[] | undefined>;

export function campaignQuery(query: PageQuery): string {
  const result = new URLSearchParams();
  for (const key of keys) {
    const value = query[key]?.toString().trim();
    if (typeof query[key] === 'string' && value && value.length <= 150 && !/[\u0000-\u001f\u007f]/u.test(value)) {
      result.set(key, value);
    }
  }
  const encoded = result.toString();
  return encoded ? `?${encoded}` : '';
}
