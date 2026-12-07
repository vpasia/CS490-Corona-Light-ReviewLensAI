import { describe, expect, it } from 'vitest';

import { describeAnalysis, describeDifferences, formatSavedDate } from './comparisonMetrics.js';

const ratings = (...values) => values.map((rating) => ({ rating }));

describe('describeAnalysis', () => {
  it('counts positive (4–5) and negative (1–2) shares, leaving 3 as neutral', () => {
    expect(describeAnalysis(ratings(5, 4, 3, 2))).toEqual({
      count: 4,
      average: 3.5,
      distribution: { 1: 0, 2: 1, 3: 1, 4: 1, 5: 1 },
      positivePercent: 50,
      negativePercent: 25,
    });
  });

  it('returns zero shares when there are no usable ratings', () => {
    expect(describeAnalysis([{ rating: null }])).toMatchObject({
      count: 0,
      average: null,
      positivePercent: 0,
      negativePercent: 0,
    });
  });
});

describe('describeDifferences', () => {
  const side = (name, values) => ({ name, metrics: describeAnalysis(ratings(...values)) });

  it('names the higher-rated analysis, the gap, the positive share and the larger dataset', () => {
    expect(describeDifferences(side('Headphones', [5, 5, 4]), side('Speaker', [3, 2]))).toEqual([
      'Headphones is rated 2.2 stars higher on average (4.7 vs 2.5).',
      'Headphones has a higher share of positive reviews (100% vs 0%).',
      'Headphones has more saved reviews (3 vs 2).',
    ]);
  });

  it('works whichever side is higher', () => {
    expect(describeDifferences(side('Speaker', [2]), side('Headphones', [4, 5]))).toEqual([
      'Headphones is rated 2.5 stars higher on average (4.5 vs 2.0).',
      'Headphones has a higher share of positive reviews (100% vs 0%).',
      'Headphones has more saved reviews (2 vs 1).',
    ]);
  });

  it('says when both are about the same and skips an equal review count', () => {
    expect(describeDifferences(side('A', [4, 5]), side('B', [5, 4]))).toEqual([
      'Both have about the same average rating (4.5 out of 5).',
      'Both have the same share of positive reviews (100%).',
    ]);
  });

  it('returns nothing when either side has no average', () => {
    expect(describeDifferences(side('A', []), side('B', [5]))).toEqual([]);
  });
});

describe('formatSavedDate', () => {
  it('formats an ISO date and ignores missing or broken values', () => {
    expect(formatSavedDate('2026-03-01T12:00:00.000Z')).toBe('Mar 1, 2026');
    expect(formatSavedDate(null)).toBe('');
    expect(formatSavedDate('not a date')).toBe('');
  });
});
