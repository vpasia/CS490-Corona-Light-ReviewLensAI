import { Link } from 'react-router';

import { ErrorState } from '@/components/ui/error-state';
import { Skeleton } from '@/components/ui/skeleton';

import { formatSavedDate } from './comparisonMetrics.js';

const MISSING_ANALYSIS = 'Unavailable analysis';

export default function SavedComparisonsList({
  status,
  comparisons,
  errorMessage,
  onRetry,
  products,
}) {
  if (status === 'loading') {
    return (
      <div role="status" aria-label="Loading your comparisons" className="flex flex-col gap-3">
        <Skeleton className="h-16 w-full" />
        <Skeleton className="h-16 w-full" />
      </div>
    );
  }

  if (status === 'error') {
    return <ErrorState message={errorMessage} onRetry={onRetry} />;
  }

  if (comparisons.length === 0) {
    return <p className="text-sm text-[#6B6B6B]">You haven’t saved any comparisons yet.</p>;
  }

  const namesById = new Map(products.map((product) => [product.productId, product.productName]));

  return (
    <ul aria-label="Saved comparisons" className="flex flex-col gap-3">
      {comparisons.map((comparison) => {
        const first = namesById.get(comparison.firstAnalysisId) ?? MISSING_ANALYSIS;
        const second = namesById.get(comparison.secondAnalysisId) ?? MISSING_ANALYSIS;
        const savedOn = formatSavedDate(comparison.createdAt);
        return (
          <li key={comparison.comparisonId}>
            <Link
              to={`/comparisons/${encodeURIComponent(comparison.comparisonId)}`}
              className="flex flex-col gap-1 rounded-lg border border-[#E5E5E5] p-4 hover:bg-[#F7F7F8]"
            >
              <span className="truncate text-base font-medium text-[#1F1F1F]">
                {comparison.name}
              </span>
              <span className="truncate text-sm text-[#6B6B6B]">
                {first} vs {second}
              </span>
              {savedOn && <span className="text-xs text-[#6B6B6B]">Saved {savedOn}</span>}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
