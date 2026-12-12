'use client';

import { useCallback, useRef, useState } from 'react';
import { ConfirmDialog } from './kit/Dialog';
import { IconTrash } from './icons';

/**
 * Submit button that asks for confirmation first. Place it inside a <form action={...}>.
 *
 * Replaces window.confirm, which cannot be styled, cannot be read in context by a
 * screen reader and looks like a browser warning rather than part of the panel. The
 * dialog this opens manages focus and returns it to this button on cancel.
 *
 * `confirmWord` turns on type-to-confirm for anything that cannot be undone.
 */
export default function DeleteButton({
  label = 'Delete',
  confirmText,
  title = 'Delete this item?',
  confirmWord,
}: {
  label?: string;
  confirmText: string;
  title?: string;
  confirmWord?: string;
}) {
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const button = useRef<HTMLButtonElement>(null);

  const submit = useCallback(() => {
    setPending(true);
    // requestSubmit runs the form's action, including its validation, exactly as a
    // real submit would — unlike form.submit(), which skips both.
    button.current?.form?.requestSubmit();
  }, []);

  return (
    <>
      <button ref={button} type="button" className="ad-btn ad-btn-danger" onClick={() => setOpen(true)}>
        <IconTrash size={15} />
        {label}
      </button>
      <ConfirmDialog
        open={open}
        onClose={() => setOpen(false)}
        onConfirm={submit}
        title={title}
        description={confirmText}
        confirmLabel={label}
        confirmWord={confirmWord}
        pending={pending}
      />
    </>
  );
}
