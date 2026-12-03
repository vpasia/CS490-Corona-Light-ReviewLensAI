import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, afterEach, beforeEach, vi } from 'vitest';

import ReviewSummaryCard from './ReviewSummaryCard.jsx';
import { reviewsToCSV } from './reviewCSV.js';

vi.mock('./reviewCSV.js', () => ({
  reviewsToCSV: vi.fn(() => '"rating","title","text","reviewerName","sourceReviewId"\n'),
}));

const reviews = [
  { reviewId: 'r1', text: 'a', rating: 5 },
  { reviewId: 'r2', text: 'b', rating: 5 },
  { reviewId: 'r3', text: 'c', rating: 4 },
  { reviewId: 'r4', text: 'd', rating: 3 },
  { reviewId: 'r5', text: 'e', rating: 1 },
];
const summary = { reviewCount: 5, averageRating: 3.6 };

describe('ReviewSummaryCard', () => {
  it('shows the review count and average rating', () => {
    render(<ReviewSummaryCard reviews={reviews} summary={summary} />);

    expect(screen.getByRole('heading', { name: 'Review summary' })).toBeInTheDocument();
    expect(screen.getByText('Total reviews').nextElementSibling).toHaveTextContent('5');
    expect(screen.getByText('3.6 out of 5')).toBeInTheDocument();
  });

  it('shows how many reviews gave each star rating', () => {
    render(<ReviewSummaryCard reviews={reviews} summary={summary} />);

    const items = within(screen.getByRole('list', { name: 'Ratings breakdown' })).getAllByRole(
      'listitem',
    );

    expect(items).toHaveLength(5);
    expect(items[0]).toHaveTextContent('5 stars');
    expect(items[0]).toHaveTextContent('2');
    expect(items[1]).toHaveTextContent('4 stars');
    expect(items[3]).toHaveTextContent('2 stars');
    expect(items[4]).toHaveTextContent('1 star');
  });

  it('shows nothing when there are no reviews', () => {
    const { container } = render(
      <ReviewSummaryCard reviews={[]} summary={{ reviewCount: 0, averageRating: null }} />,
    );

    expect(container).toBeEmptyDOMElement();
  });

  it('uses the summary supplied by the saved dataset response', () => {
    render(
      <ReviewSummaryCard reviews={reviews} summary={{ reviewCount: 5, averageRating: 4.25 }} />,
    );

    expect(screen.getByText('4.3 out of 5')).toBeInTheDocument();
  });
});

describe('ReviewSummaryCard CSV export', () => {
  let createObjectURLSpy;
  let revokeObjectURLSpy;

  beforeEach(() => {
    vi.clearAllMocks();
    createObjectURLSpy = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:mock-url');
    revokeObjectURLSpy = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
  });

  afterEach(() => {
    createObjectURLSpy.mockRestore();
    revokeObjectURLSpy.mockRestore();
  });

  it('exports CSV using a slugified productName and revokes the object URL', async () => {
    const user = userEvent.setup();
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});

    render(
      <ReviewSummaryCard
        reviews={reviews}
        summary={summary}
        productName="  Echo   Dot 5th Gen  "
      />,
    );

    await user.click(screen.getByRole('button', { name: 'Export Reviews To CSV' }));

    expect(reviewsToCSV).toHaveBeenCalledWith(reviews);
    expect(createObjectURLSpy).toHaveBeenCalledWith(expect.any(Blob));
    expect(clickSpy).toHaveBeenCalledTimes(1);
    expect(revokeObjectURLSpy).toHaveBeenCalledWith('blob:mock-url');

    clickSpy.mockRestore();
  });
  
  it('falls back to export-reviews.csv when productName is omitted', async () => {
    const user = userEvent.setup();
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    const appendChildSpy = vi.spyOn(document.body, 'appendChild');

    render(<ReviewSummaryCard reviews={reviews} summary={summary} />);

    await user.click(screen.getByRole('button', { name: 'Export Reviews To CSV' }));

    const anchor = appendChildSpy.mock.calls.find(
      ([node]) => node instanceof HTMLAnchorElement,
    )?.[0];
    expect(anchor?.getAttribute('download')).toBe('export-reviews.csv');
    expect(revokeObjectURLSpy).toHaveBeenCalledWith('blob:mock-url');

    clickSpy.mockRestore();
    appendChildSpy.mockRestore();
  });
});