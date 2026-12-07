import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import SavedReviewsList, { REVIEWS_PAGE_SIZE } from './SavedReviewsList.jsx';

const fullReview = {
  reviewId: 'r1',
  text: 'Works great',
  rating: 5,
  title: 'Love it',
  reviewDate: '2026-10-01',
  isVerifiedPurchase: true,
};
const bareReview = { reviewId: 'r2', text: 'Meh', rating: 2 };

function manyReviews(count) {
  return Array.from({ length: count }, (_, index) => ({
    reviewId: `many-${index + 1}`,
    text: `Review number ${index + 1}`,
    rating: (index % 5) + 1,
  }));
}

function renderList(props) {
  return render(
    <SavedReviewsList status="ready" reviews={[]} errorMessage="" onRetry={vi.fn()} {...props} />,
  );
}

describe('SavedReviewsList', () => {
  it('shows placeholder rows while loading', () => {
    renderList({ status: 'loading' });

    expect(screen.getByRole('status', { name: 'Loading saved reviews' })).toBeInTheDocument();
  });

  it('shows each review’s text and rating', () => {
    renderList({ reviews: [fullReview, bareReview] });

    const list = screen.getByRole('list', { name: 'Saved reviews' });
    expect(within(list).getAllByRole('listitem')).toHaveLength(2);
    expect(screen.getByRole('heading', { name: 'Saved reviews (2)' })).toBeInTheDocument();
    expect(screen.getByText('Works great')).toBeInTheDocument();
    expect(screen.getByText('Meh')).toBeInTheDocument();
    expect(screen.getByText('Love it')).toBeInTheDocument();
    expect(screen.getByText('2026-10-01')).toBeInTheDocument();
    expect(screen.getAllByText('Verified purchase')).toHaveLength(1);
    expect(screen.getByRole('img', { name: 'Rated 5 out of 5' })).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Rated 2 out of 5' })).toBeInTheDocument();
  });

  it('leaves out details a review doesn’t have', () => {
    renderList({ reviews: [bareReview] });

    expect(screen.getByText('Meh')).toBeInTheDocument();
    expect(screen.queryByText(/undefined/)).not.toBeInTheDocument();
    expect(screen.queryByText('Verified purchase')).not.toBeInTheDocument();
  });

  it('shows review text literally', () => {
    renderList({ reviews: [{ ...bareReview, text: '<b>bold</b><script>x</script>' }] });

    expect(screen.getByText('<b>bold</b><script>x</script>')).toBeInTheDocument();
  });

  it('shows the empty state when there are no reviews', () => {
    renderList({ reviews: [] });

    expect(screen.getByText('No reviews imported')).toBeInTheDocument();
    expect(screen.getByText('Import reviews to see them here.')).toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('shows the error with Try again', async () => {
    const onRetry = vi.fn();
    const user = userEvent.setup();
    renderList({ status: 'error', errorMessage: 'Review data needs to be refreshed.', onRetry });

    expect(screen.getByText('Review data needs to be refreshed.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it('describes half-star ratings accurately', () => {
    renderList({ reviews: [{ ...bareReview, rating: 4.5 }] });

    expect(screen.getByRole('img', { name: 'Rated 4.5 out of 5' })).toBeInTheDocument();
  });

  it('shows the reviewer name when the review has one (S3-015)', () => {
    renderList({ reviews: [{ ...fullReview, reviewerName: 'Jordan P.' }] });

    expect(screen.getByText('Jordan P.')).toBeInTheDocument();
  });

  it('shows every review without paging when there are only a few (S3-015)', () => {
    renderList({ reviews: manyReviews(REVIEWS_PAGE_SIZE) });

    expect(screen.getAllByRole('listitem')).toHaveLength(REVIEWS_PAGE_SIZE);
    expect(screen.queryByText(/Showing/)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /more/ })).not.toBeInTheDocument();
  });

  it('shows the first page of a large dataset and the total (S3-015)', () => {
    renderList({ reviews: manyReviews(45) });

    expect(screen.getAllByRole('listitem')).toHaveLength(20);
    expect(screen.getByRole('heading', { name: 'Saved reviews (45)' })).toBeInTheDocument();
    expect(screen.getByText('Showing 20 of 45 reviews')).toBeInTheDocument();
    expect(screen.getByText('Review number 20')).toBeInTheDocument();
    expect(screen.queryByText('Review number 21')).not.toBeInTheDocument();
  });

  it('loads more reviews until the whole dataset is shown (S3-015)', async () => {
    const user = userEvent.setup();
    renderList({ reviews: manyReviews(45) });

    await user.click(screen.getByRole('button', { name: 'Show 20 more' }));
    expect(screen.getAllByRole('listitem')).toHaveLength(40);
    expect(screen.getByText('Showing 40 of 45 reviews')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Show 5 more' }));
    expect(screen.getAllByRole('listitem')).toHaveLength(45);
    expect(screen.getByText('Showing 45 of 45 reviews')).toBeInTheDocument();
    expect(screen.getByText('Review number 45')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /more/ })).not.toBeInTheDocument();
  });

  describe('filters (S3-016)', () => {
    const datedReviews = [
      { reviewId: 'f1', text: 'Awful', rating: 1, reviewDate: 'January 5, 2026' },
      { reviewId: 'f2', text: 'Not great', rating: 2, reviewDate: 'February 10, 2026' },
      { reviewId: 'f3', text: 'Pretty good', rating: 4, reviewDate: 'March 15, 2026' },
      { reviewId: 'f4', text: 'Perfect', rating: 5 },
    ];

    it('does not change the results until Apply is pressed', async () => {
      const user = userEvent.setup();
      renderList({ reviews: datedReviews });

      await user.selectOptions(screen.getByLabelText('Minimum rating'), '4');

      expect(screen.getAllByRole('listitem')).toHaveLength(4);
      expect(screen.getByText('You have changes that are not applied yet.')).toBeInTheDocument();
    });

    it('shows only matching reviews and the matching count after applying', async () => {
      const user = userEvent.setup();
      renderList({ reviews: datedReviews });

      await user.selectOptions(screen.getByLabelText('Minimum rating'), '4');
      await user.click(screen.getByRole('button', { name: 'Apply filters' }));

      expect(screen.getAllByRole('listitem')).toHaveLength(2);
      expect(screen.getByText('Pretty good')).toBeInTheDocument();
      expect(screen.queryByText('Awful')).not.toBeInTheDocument();
      expect(screen.getByRole('heading', { name: 'Saved reviews (2 of 4)' })).toBeInTheDocument();
      expect(screen.getByText('Active filters: 4 stars and up')).toBeInTheDocument();
    });

    it('combines rating and date filters', async () => {
      const user = userEvent.setup();
      renderList({ reviews: datedReviews });

      await user.selectOptions(screen.getByLabelText('Maximum rating'), '2');
      await user.type(screen.getByLabelText('Start date'), '2026-02-01');
      await user.click(screen.getByRole('button', { name: 'Apply filters' }));

      expect(screen.getAllByRole('listitem')).toHaveLength(1);
      expect(screen.getByText('Not great')).toBeInTheDocument();
    });

    it('cancel throws away pending changes without changing the results', async () => {
      const user = userEvent.setup();
      renderList({ reviews: datedReviews });

      await user.selectOptions(screen.getByLabelText('Minimum rating'), '5');
      await user.click(screen.getByRole('button', { name: 'Cancel' }));

      expect(screen.getByLabelText('Minimum rating')).toHaveValue('');
      expect(screen.getAllByRole('listitem')).toHaveLength(4);
    });

    it('clear filters returns to the complete dataset', async () => {
      const user = userEvent.setup();
      renderList({ reviews: datedReviews });

      await user.selectOptions(screen.getByLabelText('Maximum rating'), '1');
      await user.click(screen.getByRole('button', { name: 'Apply filters' }));
      expect(screen.getAllByRole('listitem')).toHaveLength(1);

      await user.click(screen.getByRole('button', { name: 'Clear filters' }));

      expect(screen.getAllByRole('listitem')).toHaveLength(4);
      expect(screen.getByRole('heading', { name: 'Saved reviews (4)' })).toBeInTheDocument();
      expect(screen.queryByText(/Active filters/)).not.toBeInTheDocument();
    });

    it('shows a no-match message, not an error, when nothing matches', async () => {
      const user = userEvent.setup();
      renderList({ reviews: datedReviews });

      await user.selectOptions(screen.getByLabelText('Minimum rating'), '5');
      await user.type(screen.getByLabelText('Start date'), '2026-01-01');
      await user.click(screen.getByRole('button', { name: 'Apply filters' }));

      expect(screen.getByText('No reviews match these filters')).toBeInTheDocument();
      expect(screen.queryByText(/couldn/)).not.toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Clear filters' })).toBeInTheDocument();
    });

    it('blocks a backwards rating range', async () => {
      const user = userEvent.setup();
      renderList({ reviews: datedReviews });

      await user.selectOptions(screen.getByLabelText('Minimum rating'), '4');
      await user.selectOptions(screen.getByLabelText('Maximum rating'), '2');

      expect(screen.getByRole('alert')).toHaveTextContent('Minimum rating must be');
      expect(screen.getByRole('button', { name: 'Apply filters' })).toBeDisabled();
    });

    it('hides date filters when no review has a date', () => {
      renderList({ reviews: [bareReview] });

      expect(screen.queryByLabelText('Start date')).not.toBeInTheDocument();
      expect(screen.getByText(/Date filters are unavailable/)).toBeInTheDocument();
    });

    it('pages through the filtered results, starting again from the first page', async () => {
      const user = userEvent.setup();
      renderList({ reviews: manyReviews(60) });

      await user.click(screen.getByRole('button', { name: 'Show 20 more' }));
      expect(screen.getAllByRole('listitem')).toHaveLength(40);

      await user.selectOptions(screen.getByLabelText('Minimum rating'), '4');
      await user.click(screen.getByRole('button', { name: 'Apply filters' }));

      expect(screen.getAllByRole('listitem')).toHaveLength(20);
      expect(screen.getByText('Showing 20 of 24 reviews')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Show 4 more' })).toBeInTheDocument();
    });
  });
});
