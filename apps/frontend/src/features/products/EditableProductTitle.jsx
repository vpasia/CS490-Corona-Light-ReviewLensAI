import { useContext, useRef, useState } from 'react';

import { Button } from '@/components/ui/button';
import { FormAlert } from '@/components/ui/form-alert';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { ApiError } from '@/lib/api.js';

import { renameProduct } from './productsApi.js';
import { ProductsContext } from './productsContext.js';
import { validateProductName } from './validation.js';

const GENERIC_ERROR = 'We couldn\u2019t rename that product right now. Please try again.';

// The page title with an inline rename form. Renaming changes only the display name; the source
// link and the saved reviews are untouched.
export default function EditableProductTitle({ product, onRenamed }) {
  // Optional on purpose: inside the app shell the sidebar list is refreshed after a rename.
  const sharedProducts = useContext(ProductsContext);
  const inputRef = useRef(null);
  const [savedName, setSavedName] = useState(null);
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState('');
  const [fieldError, setFieldError] = useState('');
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Show the new name straight away, before the page has finished reloading the product.
  const title = savedName ?? product.productName;

  function startEditing() {
    setName(title);
    setFieldError('');
    setFormError('');
    setEditing(true);
  }

  function handleChange(event) {
    const value = event.target.value;
    setName(value);
    if (fieldError && !validateProductName(value)) {
      setFieldError('');
    }
  }

  function showFailure(error) {
    if (!(error instanceof ApiError)) {
      setFormError(GENERIC_ERROR);
      return;
    }
    const detail = (error.details ?? []).find((item) => item.field === 'productName');
    if (detail) {
      setFieldError(detail.message);
      return;
    }
    setFormError(error.message);
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setFormError('');

    const error = validateProductName(name);
    setFieldError(error);
    if (error) {
      inputRef.current?.focus();
      return;
    }

    const trimmed = name.trim();
    if (trimmed === title) {
      setEditing(false);
      return;
    }

    setSubmitting(true);
    try {
      await renameProduct(product.productId, trimmed);
      setSavedName(trimmed);
      setEditing(false);
      sharedProducts?.refresh();
      onRenamed?.();
    } catch (failure) {
      showFailure(failure);
    } finally {
      setSubmitting(false);
    }
  }

  function handleKeyDown(event) {
    if (event.key === 'Escape' && !submitting) {
      event.stopPropagation();
      setEditing(false);
    }
  }

  if (!editing) {
    return (
      <div className="flex items-start justify-between gap-4">
        <h1 className="text-2xl font-semibold text-[#1F1F1F]">{title}</h1>
        <Button variant="outline" className="h-10 shrink-0 px-4" onClick={startEditing}>
          Rename
        </Button>
      </div>
    );
  }

  return (
    <form
      onSubmit={handleSubmit}
      onKeyDown={handleKeyDown}
      noValidate
      className="flex flex-col gap-3"
    >
      <FormField label="Product name" htmlFor="rename-product-name" error={fieldError}>
        <Input
          id="rename-product-name"
          name="productName"
          autoComplete="off"
          autoFocus
          ref={inputRef}
          value={name}
          onChange={handleChange}
          disabled={submitting}
          aria-invalid={Boolean(fieldError)}
        />
      </FormField>

      <FormAlert message={formError} />

      <div className="flex gap-2">
        <Button
          type="button"
          variant="outline"
          className="h-10 px-4"
          disabled={submitting}
          onClick={() => setEditing(false)}
        >
          Cancel
        </Button>
        <Button type="submit" className="h-10 px-4" disabled={submitting}>
          {submitting ? 'Saving\u2026' : 'Save'}
        </Button>
      </div>
    </form>
  );
}
