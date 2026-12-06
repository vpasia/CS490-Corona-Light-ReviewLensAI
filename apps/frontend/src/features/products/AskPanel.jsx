import { CircleAlert, LoaderCircle } from 'lucide-react';
import { useState } from 'react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { StarRating } from '@/components/ui/star-rating';

import { ReviewItem } from './SavedReviewsList.jsx';

import { ConfirmDialog } from '@/components/ui/confirm-dialog';

// Used for answers given with an earlier review dataset. A review can keep its ID after a
// reimport but change its text, so those answers must not look up today's reviews: the saved
// quotes and ratings still show, but reviewer names and "Show matching reviews" are hidden.
const NO_CURRENT_REVIEWS = new Map();

function Unavailable({ reviewsStatus }) {
  if (reviewsStatus === 'loading') {
    return <p className="text-sm text-[#6B6B6B]">Checking for saved reviews…</p>;
  }
  if (reviewsStatus === 'error') {
    return (
      <p className="text-sm text-[#6B6B6B]">
        Saved reviews couldn’t be loaded, so questions aren’t available right now.
      </p>
    );
  }
  return (
    <p className="text-sm text-[#6B6B6B]">
      No reviews have been imported for this product yet. Import reviews before asking ReviewLens
      questions.
    </p>
  );
}

function SupportingEvidence({ evidence, reviewsById }) {
  if (evidence.length === 0) {
    return null;
  }

  return (
    <div className="flex flex-col gap-2">
      <h3 className="text-sm font-semibold text-[#1F1F1F]">Supporting evidence</h3>
      <ul aria-label="Supporting evidence" className="flex flex-col gap-2">
        {evidence.map((item) => {
          const review = reviewsById.get(item.reviewId);
          return (
            <li
              key={item.reviewId}
              className="flex flex-col gap-2 rounded-lg border border-[#E5E5E5] p-3 text-sm"
            >
              <blockquote className="break-words text-[#1F1F1F]">“{item.excerpt}”</blockquote>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#6B6B6B]">
                {typeof item.rating === 'number' && <StarRating rating={item.rating} />}
                {review?.reviewerName && <span>{review.reviewerName}</span>}
                {item.theme && <span>Theme: {item.theme}</span>}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function MatchingReviews({ matchingReviewIds, reviewsById, totalCount }) {
  const [open, setOpen] = useState(false);
  const matches = matchingReviewIds.map((id) => reviewsById.get(id)).filter(Boolean);

  if (matches.length === 0) {
    return null;
  }

  const noun = totalCount === 1 ? 'review' : 'reviews';

  return (
    <div className="flex flex-col items-start gap-3">
      <p className="text-sm text-[#6B6B6B]">
        ReviewLens found {matches.length} of {totalCount} saved {noun} relevant to this question.
      </p>
      <Button
        type="button"
        variant="outline"
        className="h-10 px-4"
        aria-expanded={open}
        onClick={() => setOpen((current) => !current)}
      >
        {open ? 'Hide matching reviews' : `Show matching reviews (${matches.length})`}
      </Button>
      {open && (
        <ul
          aria-label="Reviews matching this question"
          className="flex w-full flex-col rounded-lg border border-[#E5E5E5] p-4"
        >
          {matches.map((review) => (
            <ReviewItem key={review.reviewId} review={review} />
          ))}
        </ul>
      )}
    </div>
  );
}

function AnswerEvidence({ evidence = [], matchingReviewIds = [], reviewsById, totalCount }) {
  return (
    <>
      <SupportingEvidence evidence={evidence} reviewsById={reviewsById} />
      <MatchingReviews
        matchingReviewIds={matchingReviewIds}
        reviewsById={reviewsById}
        totalCount={totalCount}
      />
    </>
  );
}

function AnswerArea({
  status,
  question,
  answer,
  evidence,
  matchingReviewIds,
  reviewsById,
  totalCount,
  errorMessage,
}) {
  if (status === 'loading') {
    return (
      <p className="flex items-center gap-2 text-sm text-[#6B6B6B]">
        <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
        Analyzing reviews…
      </p>
    );
  }

  if (status === 'error') {
    return (
      <p role="alert" className="flex items-start gap-2 text-sm text-[#DC2626]">
        <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
        {errorMessage}
      </p>
    );
  }

  if (status === 'success') {
    return (
      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-2 rounded-lg bg-[#F5F5F5] p-4 text-sm">
          <p className="font-medium text-[#1F1F1F]">{question}</p>
          <p className="whitespace-pre-line text-[#1F1F1F]">{answer}</p>
        </div>
        <AnswerEvidence
          evidence={evidence}
          matchingReviewIds={matchingReviewIds}
          reviewsById={reviewsById}
          totalCount={totalCount}
        />
      </div>
    );
  }

  return null;
}

export default function AskPanel({
  productName,
  reviewsStatus,
  reviewCount,
  status,
  question,
  answer,
  evidence = [],
  matchingReviewIds = [],
  reviews = [],
  errorMessage,
  onAsk,
  onClearHistory,
  clearHistoryStatus,
  clearHistoryError,
  history = [],
  historyStatus = 'ready',
  onRetryHistory,
  currentDatasetVersion,
}) {
  const [draft, setDraft] = useState('');
  const [clearDialogOpen, setClearDialogOpen] = useState(false);
  const canAsk = reviewsStatus === 'ready' && reviewCount > 0;
  const isLoading = status === 'loading';
  const reviewsById = new Map(reviews.map((review) => [review.reviewId, review]));

  async function handleSubmit(event) {
    event.preventDefault();
    if (await onAsk(draft)) {
      setDraft('');
    }
  }

  return (
    <section
      aria-labelledby="ask-heading"
      className="flex flex-col gap-4 rounded-lg border border-[#E5E5E5] p-6"
    >
      <div className="flex flex-col gap-1">
        <h2 id="ask-heading" className="text-lg font-semibold text-[#1F1F1F]">
          Ask ReviewLens
        </h2>
        <p className="text-sm text-[#6B6B6B]">
          Answers use only the saved reviews for{' '}
          <span className="font-medium text-[#1F1F1F]">{productName}</span>.
        </p>
      </div>

      {historyStatus === 'error' && (
        <div role="alert" className="text-sm text-[#DC2626]">
          Couldn’t load previous questions.{' '}
          <Button type="button" onClick={onRetryHistory}>
            Try again
          </Button>
        </div>
      )}
      {historyStatus === 'loading' && (
        <p className="text-sm text-[#6B6B6B]">Loading previous questions…</p>
      )}
      {history.length > 0 && (
        <div className="flex justify-end">
          <Button
            type="button"
            variant="outline"
            onClick={() => setClearDialogOpen(true)}
            disabled={clearHistoryStatus === 'loading'}
          >
            {clearHistoryStatus === 'loading' ? 'Clearing...' : 'Clear Q&A History'}
          </Button>
        </div>
      )}
      {history.map((entry) => {
        const fromEarlierReviews = Boolean(
          currentDatasetVersion &&
          entry.datasetVersion &&
          entry.datasetVersion !== currentDatasetVersion,
        );
        return (
          <div key={entry.exchangeId} className="flex flex-col gap-4">
            <div className="flex flex-col gap-2 rounded-lg bg-[#F5F5F5] p-4 text-sm">
              <p className="font-medium text-[#1F1F1F]">{entry.question}</p>
              {entry.outOfScope && <span className="text-[#D97706]">Outside these reviews</span>}
              {fromEarlierReviews && (
                <span className="text-[#6B6B6B]">Answered using earlier reviews</span>
              )}
              <p className="whitespace-pre-line text-[#1F1F1F]">{entry.answer}</p>
            </div>
            <AnswerEvidence
              evidence={entry.evidence}
              matchingReviewIds={entry.matchingReviewIds}
              reviewsById={fromEarlierReviews ? NO_CURRENT_REVIEWS : reviewsById}
              totalCount={reviews.length}
            />
          </div>
        );
      })}

      {canAsk ? (
        <>
          <form onSubmit={handleSubmit} className="flex flex-col gap-2 sm:flex-row">
            <label htmlFor="ask-question" className="sr-only">
              Your question
            </label>
            <Input
              id="ask-question"
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              placeholder="What do customers complain about most?"
              disabled={isLoading}
            />
            <Button type="submit" className="h-10 px-4" disabled={isLoading || draft.trim() === ''}>
              Ask
            </Button>
          </form>

          <div aria-live="polite">
            <AnswerArea
              status={
                status === 'success' &&
                history.some((entry) => entry.question === question && entry.answer === answer)
                  ? 'idle'
                  : status
              }
              question={question}
              answer={answer}
              evidence={evidence}
              matchingReviewIds={matchingReviewIds}
              reviewsById={reviewsById}
              totalCount={reviews.length}
              errorMessage={errorMessage}
            />
          </div>
        </>
      ) : (
        <Unavailable reviewsStatus={reviewsStatus} />
      )}

      <ConfirmDialog
        open={clearDialogOpen}
        title="Clear Q&A History?"
        description="This will permanently delete all saved questions and answers for this analysis. Your analysis and imported reviews will remain untouched."
        confirmLabel="Clear History"
        loadingLabel="Clearing..."
        loading={clearHistoryStatus === 'loading'}
        errorMessage={clearHistoryError}
        onCancel={() => setClearDialogOpen(false)}
        onConfirm={async () => {
          const succeeded = await onClearHistory();
          if (succeeded) {
            setClearDialogOpen(false);
          }
        }}
      />
    </section>
  );
}