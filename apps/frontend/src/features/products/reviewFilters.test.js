import { describe, expect, it } from 'vitest';

import {
  EMPTY_FILTERS,
  describeFilters,
  filterReviews,
  hasActiveFilters,
  parseReviewDate,
  validateFilters,
} from './reviewFilters.js';

const reviews = [
  { reviewId: 'a', rating: 1, reviewDate: 'January 5, 2026' },
  { reviewId: 'b', rating: 2, reviewDate: '2026-02-10' },
  { reviewId: 'c', rating: 3, reviewDate: 'Reviewed in the United States on March 15, 2026' },
  { reviewId: 'd', rating: 4, reviewDate: '2026-04-20' },
  { reviewId: 'e', rating: 5 },
];

function ids(list) {
  return list.map((review) => review.reviewId);
}

function apply(filters) {
  return ids(filterReviews(reviews, { ...EMPTY_FILTERS, ...filters }));
}

describe('parseReviewDate', () => {
  it('understands the date formats reviews arrive in', () => {
    expect(parseReviewDate('2026-02-10')).toBe('2026-02-10');
    expect(parseReviewDate('January 5, 2026')).toBe('2026-01-05');
    expect(parseReviewDate('Reviewed in the United States on March 15, 2026')).toBe('2026-03-15');
  });

  it('returns null when there is no usable date', () => {
    expect(parseReviewDate(undefined)).toBeNull();
    expect(parseReviewDate('')).toBeNull();
    expect(parseReviewDate('sometime last year')).toBeNull();
    expect(parseReviewDate('Smarch 5, 2026')).toBeNull();
    expect(parseReviewDate('2026-13-40')).toBeNull();
  });
});

describe('filterReviews', () => {
  it('returns every review when no filter is set', () => {
    expect(apply({})).toEqual(['a', 'b', 'c', 'd', 'e']);
  });

  it('keeps reviews at or above the minimum rating', () => {
    expect(apply({ minRating: '4' })).toEqual(['d', 'e']);
  });

  it('keeps reviews at or below the maximum rating', () => {
    expect(apply({ maxRating: '2' })).toEqual(['a', 'b']);
  });

  it('combines minimum and maximum into an inclusive range', () => {
    expect(apply({ minRating: '2', maxRating: '3' })).toEqual(['b', 'c']);
  });

  it('uses an inclusive date range and leaves out reviews with no date', () => {
    expect(apply({ startDate: '2026-02-10', endDate: '2026-03-15' })).toEqual(['b', 'c']);
    expect(apply({ startDate: '2026-03-01' })).toEqual(['c', 'd']);
    expect(apply({ endDate: '2026-01-31' })).toEqual(['a']);
  });

  it('requires a review to match every filter (AND)', () => {
    expect(apply({ minRating: '3', endDate: '2026-03-31' })).toEqual(['c']);
  });

  it('returns an empty list when nothing matches', () => {
    expect(apply({ minRating: '5', startDate: '2026-01-01' })).toEqual([]);
  });

  it('does not change the original reviews', () => {
    const before = JSON.stringify(reviews);
    filterReviews(reviews, { ...EMPTY_FILTERS, minRating: '5' });
    expect(JSON.stringify(reviews)).toBe(before);
    expect(reviews).toHaveLength(5);
  });
});

describe('filter helpers', () => {
  it('knows when any filter is active', () => {
    expect(hasActiveFilters(EMPTY_FILTERS)).toBe(false);
    expect(hasActiveFilters({ ...EMPTY_FILTERS, endDate: '2026-01-01' })).toBe(true);
  });

  it('flags ranges that are backwards', () => {
    expect(validateFilters({ ...EMPTY_FILTERS, minRating: '4', maxRating: '2' }).rating).not.toBe(
      '',
    );
    expect(
      validateFilters({ ...EMPTY_FILTERS, startDate: '2026-05-01', endDate: '2026-01-01' }).date,
    ).not.toBe('');
    expect(validateFilters({ ...EMPTY_FILTERS, minRating: '3', maxRating: '3' })).toEqual({
      rating: '',
      date: '',
    });
  });

  it('describes the active filters in plain words', () => {
    expect(describeFilters({ ...EMPTY_FILTERS, minRating: '4', maxRating: '5' })).toEqual([
      '4 to 5 stars',
    ]);
    expect(describeFilters({ ...EMPTY_FILTERS, minRating: '4' })).toEqual(['4 stars and up']);
    expect(describeFilters({ ...EMPTY_FILTERS, maxRating: '2' })).toEqual(['2 stars and below']);
    expect(
      describeFilters({ ...EMPTY_FILTERS, startDate: '2026-01-01', endDate: '2026-02-01' }),
    ).toEqual(['2026-01-01 to 2026-02-01']);
    expect(describeFilters({ ...EMPTY_FILTERS, startDate: '2026-01-01' })).toEqual([
      'On or after 2026-01-01',
    ]);
    expect(describeFilters({ ...EMPTY_FILTERS, endDate: '2026-02-01' })).toEqual([
      'On or before 2026-02-01',
    ]);
  });
});
