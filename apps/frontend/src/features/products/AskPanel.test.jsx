import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import AskPanel from './AskPanel.jsx';

function renderPanel(props = {}) {
  const onAsk = props.onAsk ?? vi.fn().mockResolvedValue(true);
  render(
    <AskPanel
      productName="Wireless Earbuds"
      reviewsStatus="ready"
      reviewCount={15}
      status="idle"
      question=""
      answer=""
      errorMessage=""
      {...props}
      onAsk={onAsk}
    />,
  );
  return { onAsk };
}

describe('AskPanel', () => {
  it('shows persisted history even when reviews are unavailable', () => {
    renderPanel({
      reviewsStatus: 'error',
      reviewCount: 0,
      history: [
        {
          exchangeId: 'e1',
          question: 'Earlier question',
          answer: 'Earlier answer',
          outOfScope: false,
          datasetVersion: 'v1',
        },
        {
          exchangeId: 'e2',
          question: 'Weather?',
          answer: 'Outside scope.',
          outOfScope: true,
          datasetVersion: 'v1',
        },
      ],
      currentDatasetVersion: 'v2',
    });
    expect(screen.getByText('Earlier question')).toBeInTheDocument();
    expect(screen.getByText('Earlier answer')).toBeInTheDocument();
    expect(screen.getByText('Weather?')).toBeInTheDocument();
    expect(screen.getByText('Outside these reviews')).toBeInTheDocument();
    expect(screen.getAllByText('Answered using earlier reviews')).toHaveLength(2);
    expect(screen.queryByLabelText('Your question')).not.toBeInTheDocument();
  });

  it('does not repeat the latest answer after it appears in saved history', () => {
    renderPanel({
      status: 'success',
      question: 'Q',
      answer: 'A',
      history: [{ exchangeId: 'e1', question: 'Q', answer: 'A', datasetVersion: 'v1' }],
      currentDatasetVersion: 'v1',
    });
    expect(screen.getAllByText('Q')).toHaveLength(1);
    expect(screen.getAllByText('A')).toHaveLength(1);
  });
  it('does not claim an older dataset while current reviews are still loading', () => {
    renderPanel({
      reviewsStatus: 'loading',
      reviewCount: 0,
      history: [{ exchangeId: 'e1', question: 'Q', answer: 'A', datasetVersion: 'v1' }],
      currentDatasetVersion: null,
    });
    expect(screen.getByText('A')).toBeInTheDocument();
    expect(screen.queryByText('Answered using earlier reviews')).not.toBeInTheDocument();
  });
  it('names the active product (S2-009, S2-018)', () => {
    renderPanel();
    expect(screen.getByText('Wireless Earbuds')).toBeInTheDocument();
  });

  it('sends the typed question and clears the box on success', async () => {
    const user = userEvent.setup();
    const { onAsk } = renderPanel();

    await user.type(screen.getByLabelText('Your question'), 'Is the battery good?');
    await user.click(screen.getByRole('button', { name: 'Ask' }));

    expect(onAsk).toHaveBeenCalledWith('Is the battery good?');
    expect(screen.getByLabelText('Your question')).toHaveValue('');
  });

  it('keeps the typed question when asking fails', async () => {
    const user = userEvent.setup();
    renderPanel({ onAsk: vi.fn().mockResolvedValue(false) });

    await user.type(screen.getByLabelText('Your question'), 'Is the battery good?');
    await user.click(screen.getByRole('button', { name: 'Ask' }));

    expect(screen.getByLabelText('Your question')).toHaveValue('Is the battery good?');
  });

  it('disables Ask until something is typed', async () => {
    const user = userEvent.setup();
    renderPanel();

    expect(screen.getByRole('button', { name: 'Ask' })).toBeDisabled();
    await user.type(screen.getByLabelText('Your question'), '   ');
    expect(screen.getByRole('button', { name: 'Ask' })).toBeDisabled();
  });

  it('shows a loading state and blocks a second question', () => {
    renderPanel({ status: 'loading', question: 'Is it loud?' });

    expect(screen.getByText('Analyzing reviews…')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Ask' })).toBeDisabled();
    expect(screen.getByLabelText('Your question')).toBeDisabled();
  });

  it('shows the question and answer', () => {
    renderPanel({
      status: 'success',
      question: 'Is it loud?',
      answer: 'Most reviewers say the sound is clear.',
    });

    expect(screen.getByText('Is it loud?')).toBeInTheDocument();
    expect(screen.getByText('Most reviewers say the sound is clear.')).toBeInTheDocument();
  });

  it('shows answer text as plain text, not HTML', () => {
    renderPanel({ status: 'success', question: 'Q', answer: '<img src=x onerror=alert(1)>' });

    expect(screen.getByText('<img src=x onerror=alert(1)>')).toBeInTheDocument();
    expect(document.querySelector('img')).toBeNull();
  });

  it('shows an error message', () => {
    renderPanel({ status: 'error', errorMessage: 'We couldn’t get an answer right now.' });

    expect(screen.getByRole('alert')).toHaveTextContent('We couldn’t get an answer right now.');
  });

  it('hides the question box when there are no reviews (S2-020)', () => {
    renderPanel({ reviewCount: 0 });

    expect(
      screen.getByText(/No reviews have been imported for this product yet/),
    ).toBeInTheDocument();
    expect(screen.queryByLabelText('Your question')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Ask' })).not.toBeInTheDocument();
  });

  it('hides the question box while reviews are still loading (S2-020)', () => {
    renderPanel({ reviewsStatus: 'loading', reviewCount: 0 });

    expect(screen.getByText('Checking for saved reviews…')).toBeInTheDocument();
    expect(screen.queryByLabelText('Your question')).not.toBeInTheDocument();
  });

  it('hides the question box when reviews failed to load (S2-020)', () => {
    renderPanel({ reviewsStatus: 'error', reviewCount: 0 });

    expect(screen.getByText(/Saved reviews couldn’t be loaded/)).toBeInTheDocument();
    expect(screen.queryByLabelText('Your question')).not.toBeInTheDocument();
  });

  describe('supporting evidence and matching reviews (S3-013, S3-014)', () => {
    const savedReviews = [
      {
        reviewId: 'r1',
        text: 'The battery died fast after a week.',
        rating: 2,
        reviewerName: 'Sam',
      },
      { reviewId: 'r2', text: 'Battery barely lasts an hour.', rating: 1 },
      { reviewId: 'r3', text: 'Sound is great.', rating: 5, reviewerName: 'Lee' },
    ];
    const answered = {
      status: 'success',
      question: 'How is the battery?',
      answer: '2 of 3 saved reviews directly address the question.',
      reviews: savedReviews,
    };

    it('shows quotes with their rating, reviewer and theme', () => {
      renderPanel({
        ...answered,
        evidence: [
          { reviewId: 'r1', rating: 2, theme: 'Battery life', excerpt: 'battery died fast' },
          { reviewId: 'r2', rating: 1, theme: 'Battery life', excerpt: 'barely lasts an hour' },
        ],
        matchingReviewIds: ['r1', 'r2'],
      });

      const quotes = within(screen.getByRole('list', { name: 'Supporting evidence' }));
      expect(quotes.getAllByRole('listitem')).toHaveLength(2);
      expect(quotes.getByText('“battery died fast”')).toBeInTheDocument();
      expect(quotes.getByRole('img', { name: 'Rated 2 out of 5' })).toBeInTheDocument();
      expect(quotes.getByText('Sam')).toBeInTheDocument();
      expect(quotes.getAllByText('Theme: Battery life')).toHaveLength(2);
    });

    it('shows no evidence section when the answer has none', () => {
      renderPanel({ ...answered, evidence: [], matchingReviewIds: [] });

      expect(screen.queryByText('Supporting evidence')).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /matching reviews/ })).not.toBeInTheDocument();
    });

    it('lets the user open and close the full matching reviews', async () => {
      const user = userEvent.setup();
      renderPanel({ ...answered, evidence: [], matchingReviewIds: ['r1', 'r2'] });

      expect(
        screen.getByText('ReviewLens found 2 of 3 saved reviews relevant to this question.'),
      ).toBeInTheDocument();
      expect(screen.queryByRole('list', { name: 'Reviews matching this question' })).toBeNull();

      await user.click(screen.getByRole('button', { name: 'Show matching reviews (2)' }));

      const matches = within(screen.getByRole('list', { name: 'Reviews matching this question' }));
      expect(matches.getAllByRole('listitem')).toHaveLength(2);
      expect(matches.getByText('The battery died fast after a week.')).toBeInTheDocument();
      expect(matches.queryByText('Sound is great.')).not.toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Hide matching reviews' })).toHaveAttribute(
        'aria-expanded',
        'true',
      );

      await user.click(screen.getByRole('button', { name: 'Hide matching reviews' }));
      expect(screen.queryByRole('list', { name: 'Reviews matching this question' })).toBeNull();
    });

    it('shows saved evidence on answers restored from history', async () => {
      const user = userEvent.setup();
      renderPanel({
        reviews: savedReviews,
        history: [
          {
            exchangeId: 'e1',
            question: 'Earlier battery question',
            answer: 'Earlier battery answer',
            datasetVersion: 'v1',
            evidence: [
              { reviewId: 'r2', rating: 1, theme: 'Battery life', excerpt: 'barely lasts an hour' },
            ],
            matchingReviewIds: ['r2'],
          },
        ],
      });

      const quotes = within(screen.getByRole('list', { name: 'Supporting evidence' }));
      expect(quotes.getByText('“barely lasts an hour”')).toBeInTheDocument();

      await user.click(screen.getByRole('button', { name: 'Show matching reviews (1)' }));
      const matches = within(screen.getByRole('list', { name: 'Reviews matching this question' }));
      expect(matches.getByText('Battery barely lasts an hour.')).toBeInTheDocument();
    });

    it('does not look up current reviews for answers from an earlier dataset', () => {
      renderPanel({
        reviews: savedReviews,
        currentDatasetVersion: 'v2',
        history: [
          {
            exchangeId: 'e1',
            question: 'Earlier battery question',
            answer: 'Earlier battery answer',
            datasetVersion: 'v1',
            evidence: [
              { reviewId: 'r1', rating: 2, theme: 'Battery life', excerpt: 'battery died fast' },
            ],
            matchingReviewIds: ['r1'],
          },
        ],
      });

      expect(screen.getByText('Answered using earlier reviews')).toBeInTheDocument();
      expect(screen.getByText('“battery died fast”')).toBeInTheDocument();
      expect(screen.queryByText('Sam')).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /matching reviews/ })).not.toBeInTheDocument();
      expect(screen.queryByText(/ReviewLens found/)).not.toBeInTheDocument();
    });

    it('only lists matches that exist in the saved reviews', async () => {
      const user = userEvent.setup();
      renderPanel({ ...answered, evidence: [], matchingReviewIds: ['r3', 'not-saved'] });

      await user.click(screen.getByRole('button', { name: 'Show matching reviews (1)' }));

      const matches = within(screen.getByRole('list', { name: 'Reviews matching this question' }));
      expect(matches.getAllByRole('listitem')).toHaveLength(1);
      expect(matches.getByText('Sound is great.')).toBeInTheDocument();
    });
  });
});
