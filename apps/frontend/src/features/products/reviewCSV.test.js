import { describe, expect, it } from 'vitest';

import { reviewsToCSV } from './reviewCSV.js';

describe('reviewsToCSV', () => {
  it('formats reviews with headers and quoted fields in column order', () => {
    const csv = reviewsToCSV([
      {
        rating: 5,
        title: 'Great speaker',
        text: 'Sound is crisp',
        reviewerName: 'Alex',
        sourceReviewId: 'rev-1',
      },
    ]);

    expect(csv).toBe(
      [
        'rating,title,text,reviewerName,sourceReviewId',
        '"5","Great speaker","Sound is crisp","Alex","rev-1"',
      ].join('\n'),
    );
  });

  it('escapes double quotes and handles missing or null fields as empty strings', () => {
    const csv = reviewsToCSV([
      {
        rating: 4,
        title: 'Says "hi"',
        text: null,
        reviewerName: undefined,
      },
    ]);

    expect(csv).toBe(
      ['rating,title,text,reviewerName,sourceReviewId', '"4","Says ""hi""","","",""'].join('\n'),
    );
  });

  it('returns only the header row when given an empty array', () => {
    expect(reviewsToCSV([])).toBe('rating,title,text,reviewerName,sourceReviewId');
  });
});