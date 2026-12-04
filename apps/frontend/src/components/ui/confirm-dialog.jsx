import { LoaderCircle } from 'lucide-react';
import { useId } from 'react';

import { Button } from '@/components/ui/button';
import { FormAlert } from '@/components/ui/form-alert';

// Modal confirmation for destructive actions (UX-33). Cancel is focused first so pressing Enter
// right away never deletes anything. While the action is running, every way to dismiss is blocked.
function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = 'Delete',
  loadingLabel = 'Deleting\u2026',
  cancelLabel = 'Cancel',
  loading = false,
  errorMessage = '',
  onConfirm,
  onCancel,
}) {
  const titleId = useId();
  const descriptionId = useId();

  if (!open) {
    return null;
  }

  function handleKeyDown(event) {
    if (event.key === 'Escape' && !loading) {
      event.stopPropagation();
      onCancel();
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      onKeyDown={handleKeyDown}
    >
      <div
        data-testid="dialog-backdrop"
        aria-hidden="true"
        className="absolute inset-0 bg-black/30"
        onClick={loading ? undefined : onCancel}
      />
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descriptionId}
        className="relative flex w-full max-w-md flex-col gap-4 rounded-2xl border border-[#E5E5E5] bg-white p-6 shadow-lg"
      >
        <h2 id={titleId} className="text-lg font-semibold text-[#1F1F1F]">
          {title}
        </h2>
        <p id={descriptionId} className="text-sm text-[#6B6B6B]">
          {description}
        </p>

        <FormAlert message={errorMessage} />

        <div className="flex justify-end gap-2">
          <Button
            variant="outline"
            className="h-10 px-4"
            autoFocus
            disabled={loading}
            onClick={onCancel}
          >
            {cancelLabel}
          </Button>
          <Button
            variant="destructive"
            className="h-10 px-4"
            disabled={loading}
            onClick={onConfirm}
          >
            {loading && <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />}
            {loading ? loadingLabel : confirmLabel}
          </Button>
        </div>
      </div>
    </div>
  );
}

export { ConfirmDialog };
