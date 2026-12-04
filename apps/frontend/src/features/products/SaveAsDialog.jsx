import { useEffect, useRef, useState } from 'react';

import { Button } from '@/components/ui/button';
import { FormAlert } from '@/components/ui/form-alert';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { ApiError } from '@/lib/api.js';

import { copyAnalysis } from './productsApi.js';

export default function SaveAsDialog({ productId, productName, onClose, onSaved }) {
  const inputRef = useRef(null);
  const [name, setName] = useState(`${productName} copy`);
  const [nameError, setNameError] = useState('');
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  function validate(value) {
    const trimmed = value.trim();
    if (!trimmed) return 'Enter an analysis name.';
    if (trimmed.length > 200) return 'Use 200 characters or fewer.';
    return '';
  }

  async function submit(event) {
    event.preventDefault();
    const error = validate(name);
    setNameError(error);
    if (error) {
      inputRef.current?.focus();
      return;
    }
    setSubmitting(true);
    setFormError('');
    try {
      const result = await copyAnalysis(productId, name.trim());
      onSaved(result.productId);
    } catch (failure) {
      const detail =
        failure instanceof ApiError ? failure.details?.find((item) => item.field === 'name') : null;
      if (detail) setNameError(detail.message);
      else
        setFormError(
          failure instanceof ApiError
            ? failure.message
            : 'Could not save this copy. Please try again.',
        );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      onKeyDown={(event) => {
        if (event.key === 'Escape' && !submitting) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="save-as-title"
        className="w-full max-w-md rounded-2xl bg-white p-6 shadow-lg"
      >
        <h2 id="save-as-title" className="mb-4 text-lg font-semibold">
          Save as a separate analysis
        </h2>
        <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
          <FormField label="Analysis name" htmlFor="copy-name" error={nameError}>
            <Input
              id="copy-name"
              ref={inputRef}
              value={name}
              disabled={submitting}
              onChange={(event) => {
                setName(event.target.value);
                if (!validate(event.target.value)) setNameError('');
              }}
              onBlur={() => setNameError(validate(name))}
              aria-invalid={Boolean(nameError)}
            />
          </FormField>
          <FormAlert message={formError} />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" disabled={submitting} onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting ? 'Saving…' : 'Save copy'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
