export const EMPTY_FILTERS = { minRating: '', maxRating: '', startDate: '', endDate: '' };

const MONTHS = [
  'january',
  'february',
  'march',
  'april',
  'may',
  'june',
  'july',
  'august',
  'september',
  'october',
  'november',
  'december',
];

function toDateKey(year, month, day) {
  if (month < 1 || month > 12 || day < 1 || day > 31) {
    return null;
  }
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

// Turns a review's date text into "YYYY-MM-DD" so dates can be compared, or null when the
// review has no usable date. Handles "2026-01-15", "January 15, 2026" and
// "Reviewed in the United States on January 15, 2026".
export function parseReviewDate(value) {
  if (typeof value !== 'string') {
    return null;
  }

  const iso = value.match(/(\d{4})-(\d{2})-(\d{2})/);
  if (iso) {
    return toDateKey(Number(iso[1]), Number(iso[2]), Number(iso[3]));
  }

  const named = value.match(/([A-Za-z]+)\s+(\d{1,2}),?\s+(\d{4})/);
  if (named) {
    const month = MONTHS.indexOf(named[1].toLowerCase()) + 1;
    if (month > 0) {
      return toDateKey(Number(named[3]), month, Number(named[2]));
    }
  }

  return null;
}

export function hasActiveFilters(filters) {
  return Object.values(filters).some((value) => value !== '');
}

export function sameFilters(a, b) {
  return Object.keys(EMPTY_FILTERS).every((field) => a[field] === b[field]);
}

// Returns a new array with only the reviews that pass every active filter (AND).
// The original reviews array is never changed.
export function filterReviews(reviews, filters) {
  const min = filters.minRating === '' ? null : Number(filters.minRating);
  const max = filters.maxRating === '' ? null : Number(filters.maxRating);
  const { startDate, endDate } = filters;

  return reviews.filter((review) => {
    if (min !== null && !(review.rating >= min)) {
      return false;
    }
    if (max !== null && !(review.rating <= max)) {
      return false;
    }
    if (startDate || endDate) {
      const date = parseReviewDate(review.reviewDate);
      if (date === null) {
        return false;
      }
      if (startDate && date < startDate) {
        return false;
      }
      if (endDate && date > endDate) {
        return false;
      }
    }
    return true;
  });
}

export function validateFilters(filters) {
  const errors = { rating: '', date: '' };
  if (
    filters.minRating !== '' &&
    filters.maxRating !== '' &&
    Number(filters.minRating) > Number(filters.maxRating)
  ) {
    errors.rating = 'Minimum rating must be less than or equal to the maximum rating.';
  }
  if (filters.startDate && filters.endDate && filters.startDate > filters.endDate) {
    errors.date = 'Start date must be on or before the end date.';
  }
  return errors;
}

// Short, human-readable labels for the filters that are currently applied.
export function describeFilters(filters) {
  const labels = [];
  const { minRating, maxRating, startDate, endDate } = filters;

  if (minRating && maxRating) {
    labels.push(`${minRating} to ${maxRating} stars`);
  } else if (minRating) {
    labels.push(`${minRating} stars and up`);
  } else if (maxRating) {
    labels.push(`${maxRating} stars and below`);
  }

  if (startDate && endDate) {
    labels.push(`${startDate} to ${endDate}`);
  } else if (startDate) {
    labels.push(`On or after ${startDate}`);
  } else if (endDate) {
    labels.push(`On or before ${endDate}`);
  }

  return labels;
}
