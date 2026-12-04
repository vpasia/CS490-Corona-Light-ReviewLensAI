import { CircleAlert, LoaderCircle } from 'lucide-react';

import { Button } from '@/components/ui/button';

function pluralize(count, singular, plural) {
  return count === 1 ? singular : plural;
}

function describeSuccess({ importedCount, reused, reviewCount }) {
  if (reused) {
    return reviewCount === null
      ? 'Using cached reviews.'
      : `Using ${reviewCount} cached ${pluralize(reviewCount, 'review', 'reviews')}.`;
  }
  if (importedCount === null) {
    return 'Reviews imported just now.';
  }
  return `Imported ${importedCount} ${pluralize(importedCount, 'review', 'reviews')} just now.`;
}

function ImportStatus({
  status,
  importedCount,
  reused,
  reviewCount,
  errorMessage,
  refreshing,
  canRefresh,
}) {
  if (status === 'loading') {
    return (
      <p className="flex items-center gap-2 text-[#6B6B6B]">
        <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
        {refreshing ? 'Refreshing reviews from Amazon' : 'Importing reviews from Amazon'}…
      </p>
    );
  }

  if (status === 'success') {
    if (refreshing) {
      return (
        <p className="text-[#16A34A]">Reviews refreshed. {reviewCount} saved for this analysis.</p>
      );
    }
    return (
      <p className="text-[#16A34A]">{describeSuccess({ importedCount, reused, reviewCount })}</p>
    );
  }

  if (status === 'error') {
    return (
      <p role="alert" className="flex items-start gap-2 text-[#DC2626]">
        <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
        {errorMessage}
      </p>
    );
  }

  return (
    <p className="text-[#6B6B6B]">
      {canRefresh
        ? 'Ready to refresh reviews from Amazon.'
        : 'Ready to import reviews from Amazon.'}
    </p>
  );
}

export default function ImportReviewsPanel({
  status,
  importedCount,
  reused,
  reviewCount,
  errorMessage,
  onImport,
  canRefresh,
  refreshing,
}) {
  return (
    <section
      aria-labelledby="import-heading"
      className="flex flex-col gap-4 rounded-lg border border-[#E5E5E5] p-6"
    >
      <div className="flex flex-col gap-1">
        <h2 id="import-heading" className="text-lg font-semibold text-[#1F1F1F]">
          Reviews
        </h2>
        <p className="text-sm text-[#6B6B6B]">
          {canRefresh
            ? 'Fetch updates and keep the reviews already saved.'
            : 'Import Amazon reviews to analyze this product.'}
        </p>
      </div>

      <div aria-live="polite" className="text-sm">
        <ImportStatus
          status={status}
          canRefresh={canRefresh}
          refreshing={refreshing}
          importedCount={importedCount}
          reused={reused}
          reviewCount={reviewCount}
          errorMessage={errorMessage}
        />
      </div>

      <Button className="h-10 w-fit px-4" disabled={status === 'loading'} onClick={onImport}>
        {status === 'error' ? 'Try again' : canRefresh ? 'Refresh reviews' : 'Import reviews'}
      </Button>
    </section>
  );
}
