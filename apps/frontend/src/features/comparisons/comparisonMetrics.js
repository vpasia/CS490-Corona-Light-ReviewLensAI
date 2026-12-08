import { summarizeReviews } from '../products/reviewSummary.js';

// Ratings of 4 or 5 count as positive and 1 or 2 as negative; 3 is neutral.
export function describeAnalysis(reviews) {
  const { count, average, distribution } = summarizeReviews(reviews);
  const percentOf = (amount) => (count === 0 ? 0 : Math.round((amount / count) * 100));
  return {
    count,
    average,
    distribution,
    positivePercent: percentOf(distribution[4] + distribution[5]),
    negativePercent: percentOf(distribution[1] + distribution[2]),
  };
}

// Averages closer than this are treated as the same rating.
const SAME_AVERAGE = 0.05;

export function describeDifferences(first, second) {
  const differences = [];
  if (first.metrics.average == null || second.metrics.average == null) {
    return differences;
  }

  const gap = first.metrics.average - second.metrics.average;
  if (Math.abs(gap) < SAME_AVERAGE) {
    differences.push(
      `Both have about the same average rating (${first.metrics.average.toFixed(1)} out of 5).`,
    );
  } else {
    const [higher, lower] = gap > 0 ? [first, second] : [second, first];
    differences.push(
      `${higher.name} is rated ${Math.abs(gap).toFixed(1)} stars higher on average ` +
        `(${higher.metrics.average.toFixed(1)} vs ${lower.metrics.average.toFixed(1)}).`,
    );
  }

  const positiveGap = first.metrics.positivePercent - second.metrics.positivePercent;
  if (positiveGap === 0) {
    differences.push(
      `Both have the same share of positive reviews (${first.metrics.positivePercent}%).`,
    );
  } else {
    const [higher, lower] = positiveGap > 0 ? [first, second] : [second, first];
    differences.push(
      `${higher.name} has a higher share of positive reviews ` +
        `(${higher.metrics.positivePercent}% vs ${lower.metrics.positivePercent}%).`,
    );
  }

  if (first.metrics.count !== second.metrics.count) {
    const [more, fewer] =
      first.metrics.count > second.metrics.count ? [first, second] : [second, first];
    differences.push(
      `${more.name} has more saved reviews (${more.metrics.count} vs ${fewer.metrics.count}).`,
    );
  }

  return differences;
}

export function formatSavedDate(iso) {
  if (!iso) {
    return '';
  }
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return '';
  }
  return date.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
}
