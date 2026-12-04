import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiError } from '@/lib/api.js';

import ProductWorkspacePage from './ProductWorkspacePage.jsx';
import { reviewsToCSV } from './reviewCSV.js';
import { getProduct, importReviews, listIngestionRuns, listReviews } from './productsApi.js';

vi.mock('@/lib/firebase.js', () => ({ auth: {} }));
vi.mock('firebase/auth', () => ({ signOut: vi.fn() }));
vi.mock('./productsApi.js');
vi.mock('./reviewCSV.js', { spy: true });

const product = {
  productId: 'p1',
  productName: 'Echo Dot',
  platform: 'amazon',
  amazonUrl: 'https://www.amazon.com/dp/B0ABCDEF12',
};
const failedRun = {
  ingestionRunId: 'run-1',
  status: 'failed',
  startedAt: { _seconds: 100, _nanoseconds: 0 },
  error: { code: 'UPSTREAM_PROVIDER_ERROR', message: 'Reviews could not be retrieved.' },
};
const succeededRun = {
  ingestionRunId: 'run-2',
  status: 'succeeded',
  reused: false,
  startedAt: { _seconds: 200, _nanoseconds: 0 },
  error: null,
};

function renderWorkspace() {
  return render(
    <MemoryRouter initialEntries={['/products/p1/overview']}>
      <Routes>
        <Route path="/products/:productId/overview" element={<ProductWorkspacePage />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('ProductWorkspacePage import status', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    getProduct.mockResolvedValue(product);
    listReviews.mockResolvedValue({ reviews: [], status: 'notImported', summary: null });
    listIngestionRuns.mockResolvedValue([]);
  });

  it('shows that nothing has been imported yet', async () => {
    renderWorkspace();

    expect(
      await screen.findByText('No import has been run for this product yet.'),
    ).toBeInTheDocument();
    expect(listIngestionRuns).toHaveBeenCalledWith('p1');
  });

  it('shows the newest saved import result without importing again', async () => {
    listIngestionRuns.mockResolvedValue([failedRun, succeededRun]);
    renderWorkspace();

    expect(await screen.findByText('Import succeeded')).toBeInTheDocument();
    expect(screen.queryByText('Import failed')).not.toBeInTheDocument();
    expect(importReviews).not.toHaveBeenCalled();
  });

  it('shows a failed import from the saved history', async () => {
    listIngestionRuns.mockResolvedValue([failedRun]);
    renderWorkspace();

    expect(await screen.findByText('Import failed')).toBeInTheDocument();
    expect(screen.getByText('Reviews could not be retrieved.')).toBeInTheDocument();
  });

  it('refreshes the status after a successful import', async () => {
    listIngestionRuns.mockResolvedValueOnce([]).mockResolvedValueOnce([succeededRun]);
    importReviews.mockResolvedValue({ savedCount: 1 });
    const user = userEvent.setup();
    renderWorkspace();

    await screen.findByText('No import has been run for this product yet.');
    await user.click(screen.getByRole('button', { name: 'Import reviews' }));

    expect(await screen.findByText('Import succeeded')).toBeInTheDocument();
    expect(listIngestionRuns).toHaveBeenCalledTimes(2);
  });

  it('refreshes an existing dataset and shows the promoted total and reviews', async () => {
    const oldReview = { reviewId: 'r1', text: 'Retained review', rating: 3 };
    const newReview = { reviewId: 'r2', text: 'New review', rating: 5 };
    listReviews
      .mockResolvedValueOnce({
        reviews: [oldReview],
        status: 'ready',
        summary: { reviewCount: 1, averageRating: 3 },
      })
      .mockResolvedValueOnce({
        reviews: [oldReview, newReview],
        status: 'ready',
        summary: { reviewCount: 2, averageRating: 4 },
      });
    listIngestionRuns
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([
        { ...succeededRun, operation: 'refresh', savedCount: 1, reviewCount: 2 },
      ]);
    importReviews.mockResolvedValue({ savedCount: 1, reviewCount: 2 });

    const user = userEvent.setup();
    renderWorkspace();
    await user.click(await screen.findByRole('button', { name: 'Refresh reviews' }));

    expect(importReviews).toHaveBeenCalledWith('p1', { refresh: true });
    expect(await screen.findByText('2 reviews in the current dataset.')).toBeInTheDocument();
    expect(await screen.findByText('New review')).toBeInTheDocument();
    expect(screen.getByText('Retained review')).toBeInTheDocument();
    expect(screen.getByText('4.0 out of 5')).toBeInTheDocument();
    const createUrl = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:reviews');
    const revokeUrl = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
    const download = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    try {
      await user.click(screen.getByRole('button', { name: 'Export Reviews To CSV' }));
      expect(reviewsToCSV).toHaveBeenCalledWith([oldReview, newReview]);
    } finally {
      createUrl.mockRestore();
      revokeUrl.mockRestore();
      download.mockRestore();
    }
  });

  it('refreshes the status after a failed import so the failure is visible', async () => {
    listIngestionRuns.mockResolvedValueOnce([]).mockResolvedValueOnce([failedRun]);
    importReviews.mockRejectedValue(
      new ApiError({
        status: 502,
        code: 'UPSTREAM_PROVIDER_ERROR',
        message: 'The review provider could not complete the import.',
      }),
    );
    const user = userEvent.setup();
    renderWorkspace();

    await screen.findByText('No import has been run for this product yet.');
    await user.click(screen.getByRole('button', { name: 'Import reviews' }));

    expect(await screen.findByText('Import failed')).toBeInTheDocument();
    expect(screen.getByText('Reviews could not be retrieved.')).toBeInTheDocument();
    expect(listIngestionRuns).toHaveBeenCalledTimes(2);
  });
});
