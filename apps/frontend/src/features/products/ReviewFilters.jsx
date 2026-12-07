import { useState } from 'react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

import {
  EMPTY_FILTERS,
  describeFilters,
  hasActiveFilters,
  sameFilters,
  validateFilters,
} from './reviewFilters.js';

const RATING_OPTIONS = [1, 2, 3, 4, 5];
const SELECT_CLASS =
  'h-10 w-full rounded-lg border border-[#E5E5E5] bg-white px-3 text-sm text-[#1F1F1F] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4F46E5]';
const LABEL_CLASS = 'text-sm font-medium text-[#1F1F1F]';

function RatingSelect({ id, label, value, onChange }) {
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className={LABEL_CLASS}>
        {label}
      </label>
      <select
        id={id}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className={SELECT_CLASS}
      >
        <option value="">Any</option>
        {RATING_OPTIONS.map((star) => (
          <option key={star} value={String(star)}>
            {star} {star === 1 ? 'star' : 'stars'}
          </option>
        ))}
      </select>
    </div>
  );
}

function DateInput({ id, label, value, onChange }) {
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className={LABEL_CLASS}>
        {label}
      </label>
      <Input id={id} type="date" value={value} onChange={(event) => onChange(event.target.value)} />
    </div>
  );
}

export default function ReviewFilters({ applied, datesAvailable, onApply }) {
  const [draft, setDraft] = useState(applied);

  const errors = validateFilters(draft);
  const isValid = !errors.rating && !errors.date;
  const isDirty = !sameFilters(draft, applied);
  const isActive = hasActiveFilters(applied);

  function update(field, value) {
    setDraft((current) => ({ ...current, [field]: value }));
  }

  function handleSubmit(event) {
    event.preventDefault();
    if (isValid && isDirty) {
      onApply(draft);
    }
  }

  function handleCancel() {
    setDraft(applied);
  }

  function handleClear() {
    setDraft(EMPTY_FILTERS);
    onApply(EMPTY_FILTERS);
  }

  return (
    <form
      aria-label="Filter reviews"
      onSubmit={handleSubmit}
      className="flex flex-col gap-4 rounded-lg bg-[#F7F7F8] p-4"
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <RatingSelect
          id="filter-min-rating"
          label="Minimum rating"
          value={draft.minRating}
          onChange={(value) => update('minRating', value)}
        />
        <RatingSelect
          id="filter-max-rating"
          label="Maximum rating"
          value={draft.maxRating}
          onChange={(value) => update('maxRating', value)}
        />
        {datesAvailable && (
          <>
            <DateInput
              id="filter-start-date"
              label="Start date"
              value={draft.startDate}
              onChange={(value) => update('startDate', value)}
            />
            <DateInput
              id="filter-end-date"
              label="End date"
              value={draft.endDate}
              onChange={(value) => update('endDate', value)}
            />
          </>
        )}
      </div>

      {!datesAvailable && (
        <p className="text-xs text-[#6B6B6B]">
          Date filters are unavailable because these reviews have no dates.
        </p>
      )}
      {errors.rating && (
        <p role="alert" className="text-sm text-[#DC2626]">
          {errors.rating}
        </p>
      )}
      {errors.date && (
        <p role="alert" className="text-sm text-[#DC2626]">
          {errors.date}
        </p>
      )}
      {isDirty && isValid && (
        <p className="text-xs text-[#6B6B6B]">You have changes that are not applied yet.</p>
      )}

      <div className="flex flex-wrap gap-2">
        <Button type="submit" className="h-10 px-4" disabled={!isValid || !isDirty}>
          Apply filters
        </Button>
        <Button
          type="button"
          variant="outline"
          className="h-10 px-4"
          disabled={!isDirty}
          onClick={handleCancel}
        >
          Cancel
        </Button>
        {isActive && (
          <Button type="button" variant="ghost" className="h-10 px-4" onClick={handleClear}>
            Clear filters
          </Button>
        )}
      </div>

      {isActive && (
        <p aria-live="polite" className="text-sm font-medium text-[#4F46E5]">
          Active filters: {describeFilters(applied).join(' · ')}
        </p>
      )}
    </form>
  );
}
