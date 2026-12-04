import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import ProductWorkspacePage from './ProductWorkspacePage.jsx';
import { getProduct, listIngestionRuns, listProducts, listReviews } from './productsApi.js';

vi.mock('@/lib/firebase.js', () => ({ auth: {} }));
vi.mock('firebase/auth', () => ({ signOut: vi.fn() }));
vi.mock('./productsApi.js');

const productsById = {
  p1: {
    productId: 'p1',
    productName: 'First product',
    platform: 'amazon',
    amazonUrl: 'https://www.amazon.com/dp/B0AAAAAAA1',
  },
  p2: {
    productId: 'p2',
    productName: 'Second product',
    platform: 'amazon',
    amazonUrl: 'https://www.amazon.com/dp/B0BBBBBBB2',
  },
};
const succeededRun = {
  ingestionRunId: 'run-1',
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

describe('ProductWorkspacePage product switching', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    listProducts.mockResolvedValue(Object.values(productsById));
    getProduct.mockImplementation(async (id) => productsById[id]);
    listReviews.mockResolvedValue({ reviews: [], status: 'notImported', summary: null });
    listIngestionRuns.mockImplementation(async (id) => (id === 'p1' ? [succeededRun] : []));
  });

  it('shows the active product and lets the user switch to another one', async () => {
    const user = userEvent.setup();
    renderWorkspace();

    expect(await screen.findByRole('heading', { name: 'First product' })).toBeInTheDocument();
    expect(await screen.findByLabelText('Active product')).toHaveValue('p1');

    await user.selectOptions(screen.getByLabelText('Active product'), 'p2');

    expect(await screen.findByRole('heading', { name: 'Second product' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'First product' })).not.toBeInTheDocument();
    expect(await screen.findByLabelText('Active product')).toHaveValue('p2');
  });

  it('loads the new product’s own reviews and import status, not the previous one’s', async () => {
    const user = userEvent.setup();
    renderWorkspace();

    expect(await screen.findByText('Import succeeded')).toBeInTheDocument();
    await user.selectOptions(await screen.findByLabelText('Active product'), 'p2');

    expect(
      await screen.findByText('No import has been run for this product yet.'),
    ).toBeInTheDocument();
    expect(screen.queryByText('Import succeeded')).not.toBeInTheDocument();
    expect(listReviews).toHaveBeenCalledWith('p2');
    expect(listIngestionRuns).toHaveBeenCalledWith('p2');
  });

  it('filters only the active product reviews and starts fresh after switching (S3-016)', async () => {
    const reviewsById = {
      p1: [
        { reviewId: 'p1-r1', text: 'First product loved', rating: 5 },
        { reviewId: 'p1-r2', text: 'First product hated', rating: 1 },
      ],
      p2: [
        { reviewId: 'p2-r1', text: 'Second product loved', rating: 5 },
        { reviewId: 'p2-r2', text: 'Second product hated', rating: 1 },
      ],
    };
    listReviews.mockImplementation(async (id) => ({
      reviews: reviewsById[id],
      status: 'ready',
      summary: { reviewCount: 2, averageRating: 3 },
    }));
    const user = userEvent.setup();
    renderWorkspace();

    await user.selectOptions(await screen.findByLabelText('Minimum rating'), '5');
    await user.click(screen.getByRole('button', { name: 'Apply filters' }));

    expect(screen.getByText('First product loved')).toBeInTheDocument();
    expect(screen.queryByText('First product hated')).not.toBeInTheDocument();
    expect(screen.queryByText(/Second product (loved|hated)/)).not.toBeInTheDocument();

    await user.selectOptions(screen.getByLabelText('Active product'), 'p2');

    expect(await screen.findByText('Second product hated')).toBeInTheDocument();
    expect(screen.getByText('Second product loved')).toBeInTheDocument();
    expect(screen.queryByText(/First product (loved|hated)/)).not.toBeInTheDocument();
    expect(screen.getByLabelText('Minimum rating')).toHaveValue('');
    expect(screen.queryByText(/Active filters/)).not.toBeInTheDocument();
  });
});
