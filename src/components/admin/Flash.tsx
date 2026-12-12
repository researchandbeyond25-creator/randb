import { InlineMessage } from './kit/feedback';

/** What each `saved=` value means, so the confirmation names the action taken. */
const SAVED_MESSAGES: Record<string, string> = {
  published: 'Published. The website now shows it.',
  unpublished: 'Taken off the website. The draft is kept.',
  archived: 'Archived. It is off the website and out of the main list.',
  copied: 'Copied as a new draft. Nothing is on the website until you publish it.',
  uploaded: 'Uploaded to the media library.',
  added: 'Added to the media library.',
  // GP-04A-R: a replacement only reaches a published page when that record is
  // published again, so this no longer claims the website changed. Replacing the file
  // behind a live item is refused outright; see `replaceMediaFile`.
  replaced: 'The file has been replaced. Drafts using it show the new file; a published page shows it once that record is published again.',
  order: 'The new order has been saved as a draft. Publish the page to apply it.',
  visibility: 'Saved as a draft. Publish the page to apply it.',
  reset: 'Back to the standard layout, as a draft. Publish the page to apply it.',
};

/** Confirmation, or a refusal, after a redirect from a server action. */
export default function Flash({
  saved,
  deleted,
  error,
}: {
  saved?: string;
  deleted?: string;
  error?: string;
}) {
  if (error) {
    return (
      <InlineMessage tone="danger" className="mb-5">
        {error}
      </InlineMessage>
    );
  }
  if (!saved && !deleted) return null;
  return (
    <InlineMessage tone="success" className="mb-5">
      {deleted
        ? 'Deleted.'
        : (saved && SAVED_MESSAGES[saved]) || 'Changes saved. The website now shows the update.'}
    </InlineMessage>
  );
}
