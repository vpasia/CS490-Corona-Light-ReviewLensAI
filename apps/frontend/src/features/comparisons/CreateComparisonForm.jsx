import { useEffect, useRef, useState } from 'react';

import { Button } from '@/components/ui/button';
import { FormAlert } from '@/components/ui/form-alert';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { ApiError } from '@/lib/api.js';

import { createComparison } from './comparisonsApi.js';

const SELECT_CLASS =
  'h-10 w-full rounded-lg border border-[#E5E5E5] bg-white px-3 text-sm text-[#1F1F1F] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4F46E5] disabled:opacity-50';

function validateName(value) {
  if (!value.trim()) return 'Enter a comparison name.';
  if (value.trim().length > 200) return 'Use 200 characters or fewer.';
  return '';
}

export default function CreateComparisonForm({ products, onClose, onSaved }) {
  const nameRef = useRef(null);
  const firstRef = useRef(null);
  const secondRef = useRef(null);
  const serverErrorFocus = useRef(null);
  const [name, setName] = useState('');
  const [firstAnalysisId, setFirstAnalysisId] = useState('');
  const [secondAnalysisId, setSecondAnalysisId] = useState('');
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => nameRef.current?.focus(), []);
  useEffect(() => {
    if (!submitting && serverErrorFocus.current) {
      const field = serverErrorFocus.current;
      serverErrorFocus.current = null;
      ({ name: nameRef, firstAnalysisId: firstRef, secondAnalysisId: secondRef })[
        field
      ]?.current?.focus();
    }
  }, [submitting, errors]);

  function validate() {
    return {
      name: validateName(name),
      firstAnalysisId: firstAnalysisId ? '' : 'Choose the first analysis.',
      secondAnalysisId:
        !secondAnalysisId || secondAnalysisId === firstAnalysisId
          ? 'Choose a different second analysis.'
          : '',
    };
  }

  async function submit(event) {
    event.preventDefault();
    if (submitting) return;
    const nextErrors = validate();
    setErrors(nextErrors);
    for (const [field, ref] of [
      ['name', nameRef],
      ['firstAnalysisId', firstRef],
      ['secondAnalysisId', secondRef],
    ]) {
      if (nextErrors[field]) {
        ref.current?.focus();
        return;
      }
    }
    setSubmitting(true);
    setFormError('');
    try {
      const saved = await createComparison({
        name: name.trim(),
        firstAnalysisId,
        secondAnalysisId,
      });
      onSaved(saved);
    } catch (error) {
      const fieldErrors = {};
      if (error instanceof ApiError) {
        for (const detail of error.details ?? []) {
          if (['name', 'firstAnalysisId', 'secondAnalysisId'].includes(detail.field))
            fieldErrors[detail.field] = detail.message;
        }
      }
      if (Object.keys(fieldErrors).length) {
        serverErrorFocus.current = ['name', 'firstAnalysisId', 'secondAnalysisId'].find(
          (field) => fieldErrors[field],
        );
        setErrors(fieldErrors);
      } else
        setFormError(
          error instanceof ApiError
            ? error.message
            : 'Could not save this comparison. Please try again.',
        );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="comparison-title"
        className="w-full max-w-md rounded-2xl bg-white p-6 shadow-lg"
      >
        <h2 id="comparison-title" className="mb-2 text-lg font-semibold">
          Create comparison
        </h2>
        <p className="mb-4 text-sm text-[#6B6B6B]">Both analyses need current imported reviews.</p>
        <form onSubmit={submit} noValidate className="flex flex-col gap-4">
          <FormField label="Comparison name" htmlFor="comparison-name" error={errors.name}>
            <Input
              id="comparison-name"
              ref={nameRef}
              value={name}
              disabled={submitting}
              onChange={(event) => {
                setName(event.target.value);
                if (!validateName(event.target.value))
                  setErrors((current) => ({ ...current, name: '' }));
              }}
              onBlur={() => setErrors((current) => ({ ...current, name: validateName(name) }))}
              aria-invalid={Boolean(errors.name)}
            />
          </FormField>
          <FormField label="First analysis" htmlFor="first-analysis" error={errors.firstAnalysisId}>
            <select
              id="first-analysis"
              ref={firstRef}
              className={SELECT_CLASS}
              value={firstAnalysisId}
              disabled={submitting}
              aria-invalid={Boolean(errors.firstAnalysisId)}
              onChange={(event) => {
                setFirstAnalysisId(event.target.value);
                setErrors((current) => ({ ...current, firstAnalysisId: '' }));
              }}
            >
              <option value="">Choose an analysis</option>
              {products.map((product) => (
                <option key={product.productId} value={product.productId}>
                  {product.productName}
                </option>
              ))}
            </select>
          </FormField>
          <FormField
            label="Second analysis"
            htmlFor="second-analysis"
            error={errors.secondAnalysisId}
          >
            <select
              id="second-analysis"
              ref={secondRef}
              className={SELECT_CLASS}
              value={secondAnalysisId}
              disabled={submitting}
              aria-invalid={Boolean(errors.secondAnalysisId)}
              onChange={(event) => {
                setSecondAnalysisId(event.target.value);
                if (event.target.value && event.target.value !== firstAnalysisId)
                  setErrors((current) => ({ ...current, secondAnalysisId: '' }));
              }}
            >
              <option value="">Choose an analysis</option>
              {products.map((product) => (
                <option key={product.productId} value={product.productId}>
                  {product.productName}
                </option>
              ))}
            </select>
          </FormField>
          <FormAlert message={formError} />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" disabled={submitting} onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting ? 'Saving…' : 'Save comparison'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
