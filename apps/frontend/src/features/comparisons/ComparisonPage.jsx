import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';

import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';

import { EmptyState } from '@/components/ui/empty-state';
import { ErrorState } from '@/components/ui/error-state';
import { Skeleton } from '@/components/ui/skeleton';
import { StarRating } from '@/components/ui/star-rating';

import { STAR_VALUES } from '../products/reviewSummary.js';
import { useAskQuestion } from '../products/useAskQuestion.js';
import { describeDifferences, formatSavedDate } from './comparisonMetrics.js';
import { deleteComparison } from './comparisonsApi.js';
import { useComparison } from './useComparison.js';

const PLATFORM_LABELS = { amazon: 'Amazon' };

function BackLink() {
  return (
    <Link to="/" className="text-sm text-[#4F46E5] hover:underline">
      Back to your products
    </Link>
  );
}

function OpenAnalysisLink({ productId, children }) {
  return (
    <Link
      to={`/products/${encodeURIComponent(productId)}/overview`}
      className="text-sm text-[#4F46E5] hover:underline"
    >
      {children}
    </Link>
  );
}

function RatingsBreakdown({ label, metrics }) {
  return (
    <ul aria-label={label} className="flex flex-col gap-2">
      {STAR_VALUES.map((star) => {
        const starCount = metrics.distribution[star];
        const percent = Math.round((starCount / metrics.count) * 100);
        return (
          <li key={star} className="flex items-center gap-3 text-sm">
            <span className="w-14 text-[#6B6B6B]">
              {star} {star === 1 ? 'star' : 'stars'}
            </span>
            <div className="h-2 flex-1 rounded-full bg-[#F7F7F8]" aria-hidden="true">
              <div className="h-2 rounded-full bg-[#4F46E5]" style={{ width: `${percent}%` }} />
            </div>
            <span className="w-8 text-right text-[#1F1F1F]">{starCount}</span>
          </li>
        );
      })}
    </ul>
  );
}

function SavedQaHistory({ productId }) {
  const { history, historyStatus, reloadHistory } = useAskQuestion(productId);

  return (
    <div className="flex flex-col gap-2">
      <h3 className="font-semibold">Saved Q&A history</h3>
      {historyStatus === 'loading' && <p role="status">Loading Q&A history…</p>}
      {historyStatus === 'error' && (
        <ErrorState message="Could not load Q&A history." onRetry={reloadHistory} />
      )}
      {historyStatus === 'ready' && history.length === 0 && <p>No saved questions yet.</p>}
      {history.length > 0 && (
        <ul className="flex flex-col gap-3 text-sm">
          {history.map(({ exchangeId, question, answer }) => (
            <li key={exchangeId}>
              <p className="font-medium">{question}</p>
              <p className="whitespace-pre-wrap">{answer}</p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function DeleteComparisonButton({ comparisonId }) {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  async function confirmDelete() {
    setDeleting(true);
    setErrorMessage('');
    try {
      await deleteComparison(comparisonId);
    } catch {
      setErrorMessage('Could not delete this comparison. Please try again.');
      setDeleting(false);
      return;
    }
    // Home loads the saved comparisons when it mounts.
    navigate('/', { replace: true });
  }

  return (
    <>
      <Button
        type="button"
        variant="destructive"
        onClick={() => {
          setErrorMessage('');
          setOpen(true);
        }}
      >
        Delete comparison
      </Button>
      <ConfirmDialog
        open={open}
        title="Delete comparison?"
        description="This removes the saved comparison and keeps both source analyses."
        confirmLabel="Delete comparison"
        loading={deleting}
        errorMessage={errorMessage}
        onConfirm={confirmDelete}
        onCancel={() => setOpen(false)}
      />
    </>
  );
}

function AnalysisColumn({ side, position }) {
  const headingId = `comparison-${position}-heading`;

  if (side.status === 'unavailable') {
    return (
      <section aria-labelledby={headingId} className="rounded-lg border border-[#E5E5E5] p-6">
        <h2 id={headingId} className="text-lg font-semibold text-[#1F1F1F]">
          {position === 'first' ? 'First analysis' : 'Second analysis'}
        </h2>
        <p className="mt-2 text-sm text-[#6B6B6B]">
          No longer available.
        </p>
      </section>
    );
  }

  const { product } = side;
  return (
    <section
      aria-labelledby={headingId}
      className="flex flex-col gap-4 rounded-lg border border-[#E5E5E5] p-6"
    >
      <div className="flex flex-col gap-1">
        <h2 id={headingId} className="truncate text-lg font-semibold text-[#1F1F1F]">
          {product.productName}
        </h2>
        <span className="text-sm text-[#6B6B6B]">
          {PLATFORM_LABELS[product.platform] ?? product.platform}
        </span>
      </div>

      {side.status === 'needsReviews' ? (
        <div className="flex flex-col gap-2">
          <p className="text-sm text-[#6B6B6B]">
            {side.datasetStatus === 'expired'
              ? 'Saved reviews have expired and need reimporting before they can be compared.'
              : 'Reviews haven’t been imported for this analysis yet.'}
          </p>
          <OpenAnalysisLink productId={product.productId}>
            Open analysis to import reviews
          </OpenAnalysisLink>
        </div>
      ) : (
        <>
          <dl className="grid grid-cols-2 gap-4">
            <div className="flex flex-col gap-1">
              <dt className="text-sm text-[#6B6B6B]">Total reviews</dt>
              <dd className="text-2xl font-semibold text-[#1F1F1F]">{side.metrics.count}</dd>
            </div>
            <div className="flex flex-col gap-1">
              <dt className="text-sm text-[#6B6B6B]">Average rating</dt>
              <dd className="flex flex-col gap-1 text-[#1F1F1F]">
                <span className="text-2xl font-semibold">
                  {side.metrics.average.toFixed(1)} out of 5
                </span>
                <StarRating rating={Number(side.metrics.average.toFixed(1))} />
              </dd>
            </div>
            <div className="flex flex-col gap-1">
              <dt className="text-sm text-[#6B6B6B]">Positive (4–5 stars)</dt>
              <dd className="text-lg font-semibold text-[#16A34A]">
                {side.metrics.positivePercent}%
              </dd>
            </div>
            <div className="flex flex-col gap-1">
              <dt className="text-sm text-[#6B6B6B]">Negative (1–2 stars)</dt>
              <dd className="text-lg font-semibold text-[#DC2626]">
                {side.metrics.negativePercent}%
              </dd>
            </div>
          </dl>
          <RatingsBreakdown
            label={`${product.productName} ratings breakdown`}
            metrics={side.metrics}
          />
          <OpenAnalysisLink productId={product.productId}>Open this analysis</OpenAnalysisLink>
        </>
      )}
      <SavedQaHistory key={product.productId} productId={product.productId} />
    </section>
  );
}

export default function ComparisonPage() {
  const { comparisonId } = useParams();
  const { status, comparison, sides, errorMessage, retry } = useComparison(comparisonId);

  if (status === 'loading') {
    return (
      <main className="mx-auto flex max-w-4xl flex-col gap-8 px-4 py-12">
        <div role="status" aria-label="Loading comparison" className="flex flex-col gap-4">
          <Skeleton className="h-8 w-1/2" />
          <div className="grid gap-4 md:grid-cols-2">
            <Skeleton className="h-64 w-full" />
            <Skeleton className="h-64 w-full" />
          </div>
        </div>
      </main>
    );
  }

  if (status === 'notFound') {
    return (
      <main className="mx-auto flex max-w-4xl flex-col gap-8 px-4 py-12">
        <EmptyState
          title="Comparison not found"
          description="It may have been deleted, or it belongs to another account."
          action={<BackLink />}
        />
      </main>
    );
  }

  if (status === 'error') {
    return (
      <main className="mx-auto flex max-w-4xl flex-col gap-8 px-4 py-12">
        <ErrorState message={errorMessage} onRetry={retry} />
        <BackLink />
      </main>
    );
  }

  const [first, second] = sides;
  const bothReady = first.status === 'ready' && second.status === 'ready';
  const differences = bothReady ? describeDifferences(first, second) : [];
  const savedOn = formatSavedDate(comparison.createdAt);

  return (
    <main className="mx-auto flex max-w-4xl flex-col gap-8 px-4 py-12">
      <BackLink />
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-semibold text-[#1F1F1F]">{comparison.name}</h1>
          {savedOn && <p className="text-sm text-[#6B6B6B]">Saved {savedOn}</p>}
        </div>
        <DeleteComparisonButton key={comparisonId} comparisonId={comparisonId} />
      </header>

      <div className="grid gap-4 md:grid-cols-2">
        <AnalysisColumn side={first} position="first" />
        <AnalysisColumn side={second} position="second" />
      </div>

      <section
        aria-labelledby="differences-heading"
        className="flex flex-col gap-3 rounded-lg border border-[#E5E5E5] p-6"
      >
        <h2 id="differences-heading" className="text-lg font-semibold text-[#1F1F1F]">
          Key differences
        </h2>
        {bothReady ? (
          <ul className="flex list-disc flex-col gap-2 pl-5 text-sm text-[#1F1F1F]">
            {differences.map((difference) => (
              <li key={difference}>{difference}</li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-[#6B6B6B]">
            Both analyses need saved reviews before their differences can be shown.
          </p>
        )}
      </section>
    </main>
  );
}
