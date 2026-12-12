import type { PublishableTable } from './publish';

/**
 * GP-04 — one description per business entity, from which the admin module is built.
 *
 * Why a description rather than ten hand-written editors: there are ten entities with
 * the same lifecycle, the same bilingual rule, the same media handling and the same
 * SEO block. Written by hand that is ten chances for them to drift — one screen that
 * forgets the unsaved-changes marker, one that labels a toggle differently, one whose
 * delete does not ask. Described once, every module gets the same behaviour and the
 * same look, which is exactly what the GP-03 design system is for.
 *
 * The description is also the contract the Page Builder reads: a section may only
 * offer a property a component actually implements, and the definitions here are what
 * "actually implements" is checked against.
 *
 * Hand-written screens remain hand-written: the media library, the page builder, hero,
 * navigation, CTA and footer are each shaped differently enough that describing them
 * would cost more than writing them.
 */

export type FieldType =
  | 'text'
  | 'textarea'
  | 'list'
  | 'tags'
  | 'bool'
  | 'int'
  | 'select'
  | 'media'
  | 'media-list'
  | 'facts'
  | 'cta'
  /** An array of ids from another entity. */
  | 'relation'
  /** A single id from another entity, or none. */
  | 'relation-one'
  | 'date'
  | 'slug'
  | 'url'
  | 'links';

export type Field = {
  type: FieldType;
  /** Base column name. A bilingual field maps to `${name}_bn` and `${name}_en`. */
  name: string;
  label: string;
  bilingual?: boolean;
  required?: boolean;
  hint?: string;
  rows?: number;
  max?: number;
  options?: { value: string; label: string }[];
  /** For `relation`: which entity's ids this holds. */
  target?: 'services' | 'products' | 'projects';
  /** For `media` and `media-list`: what may be chosen. */
  accept?: 'image' | 'document' | 'video';
  /** For `slug`: which field to derive a suggestion from. */
  from?: string;
};

export type FieldGroup = {
  title: string;
  description?: string;
  fields: Field[];
};

export type ListColumn = {
  name: string;
  label: string;
  /** Rendered as the row's link text. Exactly one per entity. */
  primary?: boolean;
  optional?: boolean;
};

export type EntityDef = {
  /** URL segment under /admin, and the key used everywhere else. */
  key: string;
  table: PublishableTable;
  singular: string;
  plural: string;
  description: string;
  /** Unique, URL-safe, shared across both languages. */
  hasSlug: boolean;
  hasFeatured: boolean;
  hasSeo: boolean;
  /** Public collection route, when one exists. */
  publicPath?: string;
  groups: FieldGroup[];
  listColumns: ListColumn[];
};

// ---------------------------------------------------------------------------
// Reusable blocks
// ---------------------------------------------------------------------------

const seoGroup = (what: string): FieldGroup => ({
  title: 'Search and sharing',
  description: `How this ${what} appears in search results and when its link is shared. Leave a field empty to fall back to the page default.`,
  fields: [
    { type: 'text', name: 'seo_title', label: 'Search title', bilingual: true, max: 70 },
    { type: 'textarea', name: 'seo_description', label: 'Search description', bilingual: true, rows: 2, max: 170 },
    { type: 'text', name: 'seo_canonical', label: 'Canonical URL', hint: 'Only when this page duplicates another address.' },
    { type: 'media', name: 'seo_og_media_id', label: 'Social sharing image', accept: 'image' },
    {
      type: 'bool',
      name: 'seo_noindex',
      label: 'Keep out of search engines',
      hint: 'Stays on the website and keeps working; search engines are asked not to list it.',
    },
  ],
});

const PLACEMENT_FIELDS: Field[] = [
  { type: 'int', name: 'sort_order', label: 'Display order', hint: 'Lower numbers come first.' },
  { type: 'bool', name: 'is_featured', label: 'Feature this', hint: 'Promotes it into the section’s featured slot.' },
];

// ---------------------------------------------------------------------------
// Entities
// ---------------------------------------------------------------------------

export const PRODUCT: EntityDef = {
  key: 'products',
  table: 'products',
  singular: 'Product',
  plural: 'Products',
  description: 'Software, tools and reusable solutions Research & Beyond owns.',
  hasSlug: true,
  hasFeatured: true,
  hasSeo: true,
  publicPath: '/products',
  listColumns: [
    { name: 'name_en', label: 'Product', primary: true },
    { name: 'category', label: 'Category' },
    { name: 'availability', label: 'Availability' },
    { name: 'sort_order', label: 'Order', optional: true },
  ],
  groups: [
    {
      title: 'Identity',
      fields: [
        { type: 'text', name: 'name', label: 'Product name', bilingual: true, required: true, max: 120 },
        { type: 'slug', name: 'slug', label: 'Web address', from: 'name_en', required: true },
        { type: 'text', name: 'category', label: 'Category', max: 60 },
        { type: 'text', name: 'tagline', label: 'One-line tagline', bilingual: true, max: 160 },
      ],
    },
    {
      title: 'Description',
      fields: [
        { type: 'textarea', name: 'description', label: 'Description', bilingual: true, required: true, rows: 5 },
        { type: 'list', name: 'features', label: 'Features', bilingual: true, hint: 'The card shows the first four.' },
        { type: 'list', name: 'benefits', label: 'Benefits', bilingual: true, hint: 'The featured panel shows the first five.' },
        { type: 'tags', name: 'tech_stack', label: 'Technology used', hint: 'Not translated — tool names stay as they are.' },
      ],
    },
    {
      title: 'Media',
      fields: [
        { type: 'media', name: 'logo_media_id', label: 'Product logo', accept: 'image' },
        { type: 'media', name: 'cover_media_id', label: 'Cover image', accept: 'image' },
        { type: 'media-list', name: 'gallery_media_ids', label: 'Screenshot gallery', accept: 'image' },
        { type: 'media', name: 'demo_video_media_id', label: 'Demonstration video', accept: 'video' },
      ],
    },
    {
      title: 'Availability and price',
      description:
        'Nothing is sold through this website. A price is shown as information; the call to action always opens a conversation.',
      fields: [
        {
          type: 'select',
          name: 'availability',
          label: 'Availability',
          options: [
            { value: 'available', label: 'Available' },
            { value: 'beta', label: 'Beta' },
            { value: 'coming-soon', label: 'Coming soon' },
            { value: 'retired', label: 'Retired' },
          ],
        },
        {
          type: 'select',
          name: 'pricing_model',
          label: 'Pricing model',
          options: [
            { value: 'custom-quote', label: 'Quoted per client' },
            { value: 'free', label: 'Free' },
            { value: 'one-time', label: 'One-time' },
            { value: 'subscription', label: 'Subscription' },
          ],
        },
        {
          type: 'bool',
          name: 'price_visible',
          label: 'Show the price publicly',
          hint: 'When off, the price is hidden and the button asks for a quotation instead.',
        },
        { type: 'text', name: 'price_label', label: 'Price', bilingual: true, max: 80 },
      ],
    },
    {
      title: 'Links and actions',
      fields: [
        { type: 'url', name: 'demo_url', label: 'Demo address' },
        { type: 'url', name: 'website_url', label: 'Product website' },
        { type: 'cta', name: 'primary_cta_id', label: 'Primary button' },
        { type: 'cta', name: 'secondary_cta_id', label: 'Secondary button' },
      ],
    },
    {
      title: 'Related content',
      fields: [
        { type: 'relation', name: 'related_product_ids', label: 'Related products', target: 'products' },
        { type: 'relation', name: 'related_service_ids', label: 'Related services', target: 'services' },
      ],
    },
    { title: 'Placement', fields: PLACEMENT_FIELDS },
    seoGroup('product'),
  ],
};

export const PROJECT: EntityDef = {
  key: 'projects',
  table: 'projects',
  singular: 'Project',
  plural: 'Projects',
  description: 'Work Research & Beyond has actually completed.',
  hasSlug: true,
  hasFeatured: true,
  hasSeo: true,
  publicPath: '/projects',
  listColumns: [
    { name: 'title_en', label: 'Project', primary: true },
    { name: 'category', label: 'Category' },
    { name: 'sector_en', label: 'Sector', optional: true },
    { name: 'sort_order', label: 'Order', optional: true },
  ],
  groups: [
    {
      title: 'Identity',
      fields: [
        { type: 'text', name: 'title', label: 'Project name', bilingual: true, required: true, max: 140 },
        { type: 'slug', name: 'slug', label: 'Web address', from: 'title_en', required: true },
        {
          type: 'select',
          name: 'category',
          label: 'Category',
          options: [
            { value: 'website', label: 'Website' },
            { value: 'software', label: 'Software' },
            { value: 'research', label: 'Research' },
            { value: 'data-analysis', label: 'Data analysis' },
            { value: 'ai-ml', label: 'AI and machine learning' },
            { value: 'automation', label: 'Automation' },
            { value: 'digital-solution', label: 'Digital solution' },
          ],
        },
        { type: 'textarea', name: 'summary', label: 'Short summary', bilingual: true, required: true, rows: 3 },
        { type: 'date', name: 'completed_on', label: 'Completed on' },
      ],
    },
    {
      title: 'Client confidentiality',
      description:
        'A client name is published only with written permission. Without it the website shows the sector instead, and the name never leaves this screen.',
      fields: [
        {
          type: 'bool',
          name: 'client_permission',
          label: 'The client has given written permission to be named',
          hint: 'Leave this off and the name below is never sent to a public page.',
        },
        { type: 'text', name: 'client_name', label: 'Client name', max: 120 },
        { type: 'text', name: 'sector', label: 'Sector shown instead', bilingual: true, required: true, max: 80 },
      ],
    },
    {
      title: 'The work',
      description: 'These fill the project’s own page. Leave any of them empty and that part is left out.',
      fields: [
        { type: 'textarea', name: 'overview', label: 'Overview', bilingual: true, rows: 4 },
        { type: 'textarea', name: 'requirement', label: 'What the client needed', bilingual: true, rows: 4 },
        { type: 'textarea', name: 'challenge', label: 'The challenge', bilingual: true, rows: 4 },
        { type: 'textarea', name: 'approach', label: 'Our approach', bilingual: true, rows: 4 },
        { type: 'textarea', name: 'solution', label: 'The solution', bilingual: true, rows: 4 },
        { type: 'list', name: 'deliverables', label: 'Deliverables', bilingual: true },
        { type: 'tags', name: 'tech_tags', label: 'Technology used' },
      ],
    },
    {
      title: 'Results',
      description:
        'Only figures you can evidence. Until you confirm they are verified, the website labels them as reported by us rather than as measured facts.',
      fields: [
        { type: 'facts', name: 'results', label: 'Result figures' },
        { type: 'bool', name: 'results_verified', label: 'These figures are verified and the client has approved them' },
      ],
    },
    {
      title: 'Media and links',
      fields: [
        { type: 'media', name: 'cover_media_id', label: 'Cover image', accept: 'image' },
        { type: 'media-list', name: 'gallery_media_ids', label: 'Gallery', accept: 'image' },
        { type: 'media', name: 'video_media_id', label: 'Video', accept: 'video' },
        { type: 'url', name: 'live_url', label: 'Live project address' },
      ],
    },
    {
      title: 'Related content',
      fields: [
        { type: 'relation', name: 'related_service_ids', label: 'Related services', target: 'services' },
        { type: 'relation', name: 'related_product_ids', label: 'Related products', target: 'products' },
      ],
    },
    { title: 'Placement', fields: PLACEMENT_FIELDS },
    seoGroup('project'),
  ],
};

export const CASE_STUDY: EntityDef = {
  key: 'case-studies',
  table: 'case_studies',
  singular: 'Case study',
  plural: 'Case studies',
  description: 'Evidence-based accounts of a project, or independent research.',
  hasSlug: true,
  hasFeatured: true,
  hasSeo: true,
  publicPath: '/case-studies',
  listColumns: [
    { name: 'title_en', label: 'Case study', primary: true },
    { name: 'project_id', label: 'Project' },
    { name: 'sort_order', label: 'Order', optional: true },
  ],
  groups: [
    {
      title: 'Identity',
      fields: [
        { type: 'text', name: 'title', label: 'Title', bilingual: true, required: true, max: 140 },
        { type: 'slug', name: 'slug', label: 'Web address', from: 'title_en', required: true },
        { type: 'textarea', name: 'summary', label: 'Short summary', bilingual: true, rows: 3 },
      ],
    },
    {
      title: 'Source',
      description:
        'Link a project and this case study reads its title, client, sector, cover and technology from that project, so the two can never tell different stories. Leave it unlinked for independent research.',
      fields: [{ type: 'relation-one', name: 'project_id', label: 'Project this narrates', target: 'projects' }],
    },
    {
      title: 'The narrative',
      fields: [
        { type: 'textarea', name: 'problem', label: 'The problem', bilingual: true, rows: 4 },
        { type: 'textarea', name: 'methodology', label: 'Research or technical method', bilingual: true, rows: 4 },
        { type: 'textarea', name: 'implementation', label: 'How it was implemented', bilingual: true, rows: 4 },
        { type: 'textarea', name: 'solution', label: 'The solution', bilingual: true, rows: 4 },
      ],
    },
    {
      title: 'Outcomes',
      fields: [
        { type: 'facts', name: 'outcomes', label: 'Outcome figures' },
        { type: 'bool', name: 'outcomes_verified', label: 'These outcomes are verified' },
        { type: 'textarea', name: 'evidence_note', label: 'How they were verified', bilingual: true, rows: 2 },
      ],
    },
    {
      title: 'Media and actions',
      fields: [
        { type: 'media', name: 'cover_media_id', label: 'Cover image', accept: 'image' },
        { type: 'media-list', name: 'visual_media_ids', label: 'Supporting visuals', accept: 'image' },
        { type: 'cta', name: 'primary_cta_id', label: 'Call to action' },
      ],
    },
    {
      title: 'Related content',
      fields: [
        { type: 'relation', name: 'related_project_ids', label: 'Related projects', target: 'projects' },
        { type: 'relation', name: 'related_service_ids', label: 'Related services', target: 'services' },
      ],
    },
    { title: 'Placement', fields: PLACEMENT_FIELDS },
    seoGroup('case study'),
  ],
};

export const INDUSTRY: EntityDef = {
  key: 'industries',
  table: 'industries',
  singular: 'Customer group',
  plural: 'Industries and customers',
  description: 'The audiences the business serves, and what each of them needs.',
  hasSlug: true,
  hasFeatured: true,
  hasSeo: false,
  listColumns: [
    { name: 'name_en', label: 'Customer group', primary: true },
    { name: 'sort_order', label: 'Order', optional: true },
  ],
  groups: [
    {
      title: 'Identity',
      fields: [
        { type: 'text', name: 'name', label: 'Name', bilingual: true, required: true, max: 100 },
        { type: 'slug', name: 'slug', label: 'Web address', from: 'name_en', required: true },
        { type: 'textarea', name: 'summary', label: 'Summary', bilingual: true, rows: 3 },
        { type: 'text', name: 'icon', label: 'Icon name', max: 40 },
      ],
    },
    {
      title: 'What they need',
      description: 'Only capabilities the business can actually deliver today.',
      fields: [{ type: 'list', name: 'needs', label: 'Typical needs', bilingual: true }],
    },
    {
      title: 'Media and actions',
      fields: [
        { type: 'media', name: 'cover_media_id', label: 'Image', accept: 'image' },
        { type: 'cta', name: 'primary_cta_id', label: 'Call to action' },
      ],
    },
    {
      title: 'Related content',
      fields: [
        { type: 'relation', name: 'related_service_ids', label: 'Relevant services', target: 'services' },
        { type: 'relation', name: 'related_project_ids', label: 'Relevant projects', target: 'projects' },
      ],
    },
    { title: 'Placement', fields: PLACEMENT_FIELDS },
  ],
};

export const TECHNOLOGY_GROUP: EntityDef = {
  key: 'technology',
  table: 'technology_groups',
  singular: 'Technology group',
  plural: 'Technology and expertise',
  description: 'Groups of tools, with what the team uses them for.',
  hasSlug: false,
  hasFeatured: false,
  hasSeo: false,
  listColumns: [
    { name: 'name_en', label: 'Group', primary: true },
    { name: 'key', label: 'Key' },
    { name: 'sort_order', label: 'Order', optional: true },
  ],
  groups: [
    {
      title: 'Group',
      description:
        'Describe what the team builds with these tools. Do not describe a partnership, certification or official status unless you hold one.',
      fields: [
        { type: 'text', name: 'key', label: 'Key', required: true, max: 40, hint: 'Lower case, no spaces. Used internally.' },
        { type: 'text', name: 'name', label: 'Group name', bilingual: true, required: true, max: 80 },
        { type: 'textarea', name: 'summary', label: 'What these are used for', bilingual: true, rows: 3 },
      ],
    },
    { title: 'Placement', fields: [PLACEMENT_FIELDS[0]] },
  ],
};

export const WHY_US: EntityDef = {
  key: 'why-us',
  table: 'why_us_points',
  singular: 'Differentiator',
  plural: 'Why Research & Beyond',
  description: 'What sets the business apart. Claims only, no invented statistics.',
  hasSlug: false,
  hasFeatured: false,
  hasSeo: false,
  listColumns: [
    { name: 'title_en', label: 'Point', primary: true },
    { name: 'sort_order', label: 'Order', optional: true },
  ],
  groups: [
    {
      title: 'The point',
      description: 'No guarantees you cannot honour, and no figures you cannot evidence.',
      fields: [
        { type: 'text', name: 'title', label: 'Title', bilingual: true, required: true, max: 90 },
        { type: 'textarea', name: 'text', label: 'Explanation', bilingual: true, rows: 3 },
        { type: 'text', name: 'icon', label: 'Icon name', max: 40 },
        { type: 'media', name: 'media_id', label: 'Image', accept: 'image' },
      ],
    },
    { title: 'Placement', fields: [PLACEMENT_FIELDS[0]] },
  ],
};

export const TEAM: EntityDef = {
  key: 'team',
  table: 'team_members',
  singular: 'Team member',
  plural: 'Team',
  description: 'Profiles shown in the About section.',
  hasSlug: false,
  hasFeatured: false,
  hasSeo: false,
  listColumns: [
    { name: 'name', label: 'Name', primary: true },
    { name: 'role_en', label: 'Role' },
    { name: 'sort_order', label: 'Order', optional: true },
  ],
  groups: [
    {
      title: 'Profile',
      description: 'Publish a person’s photograph, biography or credentials only with their agreement.',
      fields: [
        { type: 'text', name: 'name', label: 'Name', required: true, max: 100 },
        { type: 'text', name: 'role', label: 'Role', bilingual: true, max: 100 },
        { type: 'textarea', name: 'bio', label: 'Biography', bilingual: true, rows: 4 },
        { type: 'media', name: 'photo_media_id', label: 'Photograph', accept: 'image' },
      ],
    },
    {
      title: 'Expertise',
      fields: [
        { type: 'list', name: 'expertise', label: 'Areas of expertise', bilingual: true },
        { type: 'list', name: 'qualifications', label: 'Qualifications', bilingual: true, hint: 'Only credentials that can be evidenced.' },
        { type: 'links', name: 'links', label: 'Professional links' },
      ],
    },
    { title: 'Placement', fields: [PLACEMENT_FIELDS[0]] },
  ],
};

export const CAPABILITY: EntityDef = {
  key: 'capabilities',
  table: 'capabilities',
  singular: 'Capability',
  plural: 'Business pillars',
  description: 'The Research, Intelligence and Technology strip under the hero.',
  hasSlug: false,
  hasFeatured: false,
  hasSeo: false,
  listColumns: [
    { name: 'title_en', label: 'Capability', primary: true },
    { name: 'pillar', label: 'Pillar' },
    { name: 'sort_order', label: 'Order', optional: true },
  ],
  groups: [
    {
      title: 'Capability',
      fields: [
        {
          type: 'select',
          name: 'pillar',
          label: 'Pillar',
          options: [
            { value: 'research', label: 'Research — Knowledge and discovery' },
            { value: 'intelligence', label: 'Intelligence — Data and AI' },
            { value: 'technology', label: 'Technology — Software and innovation' },
          ],
        },
        { type: 'text', name: 'title', label: 'Title', bilingual: true, required: true, max: 100 },
        { type: 'textarea', name: 'summary', label: 'Summary', bilingual: true, rows: 3 },
        { type: 'text', name: 'icon', label: 'Icon name', max: 40 },
      ],
    },
    { title: 'Placement', fields: [PLACEMENT_FIELDS[0]] },
  ],
};

export const ANNOUNCEMENT: EntityDef = {
  key: 'announcements',
  table: 'announcements',
  singular: 'Announcement',
  plural: 'Announcements',
  description: 'The bar above the header. Shown only inside its scheduled window.',
  hasSlug: false,
  hasFeatured: false,
  hasSeo: false,
  listColumns: [
    { name: 'message_en', label: 'Message', primary: true },
    { name: 'starts_at', label: 'From', optional: true },
    { name: 'ends_at', label: 'Until', optional: true },
  ],
  groups: [
    {
      title: 'Message',
      fields: [
        { type: 'text', name: 'message', label: 'Message', bilingual: true, required: true, max: 160 },
        { type: 'cta', name: 'cta_id', label: 'Button' },
        { type: 'bool', name: 'dismissible', label: 'A visitor can dismiss it' },
      ],
    },
    {
      title: 'Schedule',
      description: 'Leave both empty to show it for as long as it is published.',
      fields: [
        { type: 'date', name: 'starts_at', label: 'Show from' },
        { type: 'date', name: 'ends_at', label: 'Stop showing after' },
      ],
    },
    { title: 'Placement', fields: [PLACEMENT_FIELDS[0]] },
  ],
};

/**
 * GP-04A FIX-04 — the "How it works" steps.
 *
 * The one section whose wording used to be compiled into the application. Described
 * here rather than given its own screen so it inherits the lifecycle every other
 * entity has: draft, preview, publish, unpublish, reorder, add and remove.
 *
 * No icon and no image: the section draws its own numbered nodes, and the number comes
 * from the step's position, so there is nothing to choose. The band's layout adapts to
 * however many steps are published rather than assuming four.
 */
export const PROCESS_STEP: EntityDef = {
  key: 'process',
  table: 'process_steps',
  singular: 'Process step',
  plural: 'How it works',
  description:
    'The numbered steps in the “How it works” band. The number on each step comes from its order. Up to four share one row; more than that wrap.',
  hasSlug: false,
  hasFeatured: false,
  hasSeo: false,
  listColumns: [
    { name: 'title_en', label: 'Step', primary: true },
    { name: 'sort_order', label: 'Order', optional: true },
  ],
  groups: [
    {
      title: 'The step',
      description:
        'Describe what happens at this stage and what the client has to do. Keep it to what the business actually commits to.',
      fields: [
        { type: 'text', name: 'title', label: 'Step title', bilingual: true, required: true, max: 90 },
        {
          type: 'textarea',
          name: 'text',
          label: 'What happens at this step',
          bilingual: true,
          rows: 3,
          max: 320,
        },
      ],
    },
    { title: 'Placement', fields: [PLACEMENT_FIELDS[0]] },
  ],
};

/** Every described entity, in the order they appear in the admin. */
export const ENTITIES: EntityDef[] = [
  PRODUCT,
  PROJECT,
  CASE_STUDY,
  INDUSTRY,
  TECHNOLOGY_GROUP,
  WHY_US,
  PROCESS_STEP,
  TEAM,
  CAPABILITY,
  ANNOUNCEMENT,
];

export function entityByKey(key: string): EntityDef | undefined {
  return ENTITIES.find((e) => e.key === key);
}

/** Every column a field writes to, in order. */
export function fieldColumns(field: Field): string[] {
  return field.bilingual ? [`${field.name}_bn`, `${field.name}_en`] : [field.name];
}

export function allFields(def: EntityDef): Field[] {
  return def.groups.flatMap((g) => g.fields);
}
