import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import ProductWorkspacePage from './ProductWorkspacePage.jsx';
import {
  getProduct,
  listIngestionRuns,
  listProducts,
  listQaHistory,
  listReviews,
} from './productsApi.js';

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
    listQaHistory.mockResolvedValue({ data: [], count: 0, nextCursor: null });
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

  it('restores each analysis history with newer exchanges at the bottom (S3-007)', async () => {
    const histories = {
      p1: [
        {
          exchangeId: 'p1-first',
          question: 'First product: what do buyers like?',
          answer: 'They like the battery.',
          outOfScope: false,
          datasetVersion: 'v1',
          createdAt: '2026-01-01T00:00:00.000Z',
        },
        {
          exchangeId: 'p1-second',
          question: 'First product: what do buyers dislike?',
          answer: 'They dislike the weight.',
          outOfScope: false,
          datasetVersion: 'v1',
          createdAt: '2026-01-02T00:00:00.000Z',
        },
      ],
      p2: [
        {
          exchangeId: 'p2-first',
          question: 'Second product: is setup easy?',
          answer: 'Buyers say setup is easy.',
          outOfScope: false,
          datasetVersion: 'v1',
          createdAt: '2026-01-01T00:00:00.000Z',
        },
      ],
    };
    listQaHistory.mockImplementation(async (id) => ({
      data: histories[id],
      count: histories[id].length,
      nextCursor: null,
    }));
    const user = userEvent.setup();
    renderWorkspace();

    expect(await screen.findByText('They dislike the weight.')).toBeInTheDocument();
    expect(
      screen.getAllByText(/^First product: what do buyers/).map((node) => node.textContent),
    ).toEqual(['First product: what do buyers like?', 'First product: what do buyers dislike?']);
    expect(screen.getByText('First product: what do buyers like?').parentElement).toHaveTextContent(
      'They like the battery.',
    );
    expect(
      screen.getByText('First product: what do buyers dislike?').parentElement,
    ).toHaveTextContent('They dislike the weight.');
    expect(screen.queryByText('Second product: is setup easy?')).not.toBeInTheDocument();

    await user.selectOptions(await screen.findByLabelText('Active product'), 'p2');

    expect(await screen.findByText('Second product: is setup easy?')).toBeInTheDocument();
    expect(screen.getByText('Buyers say setup is easy.')).toBeInTheDocument();
    expect(screen.queryByText(/^First product: what do buyers/)).not.toBeInTheDocument();

    await user.selectOptions(await screen.findByLabelText('Active product'), 'p1');

    expect(await screen.findByText('They dislike the weight.')).toBeInTheDocument();
    expect(
      screen.getAllByText(/^First product: what do buyers/).map((node) => node.textContent),
    ).toEqual(['First product: what do buyers like?', 'First product: what do buyers dislike?']);
    expect(screen.getByText('First product: what do buyers like?').parentElement).toHaveTextContent(
      'They like the battery.',
    );
    expect(
      screen.getByText('First product: what do buyers dislike?').parentElement,
    ).toHaveTextContent('They dislike the weight.');
    expect(screen.queryByText('Second product: is setup easy?')).not.toBeInTheDocument();
    expect(listQaHistory).toHaveBeenCalledWith('p1', null);
    expect(listQaHistory).toHaveBeenCalledWith('p2', null);
  });

  it('keeps the selected analysis history when an earlier request finishes late (S3-007)', async () => {
    let finishFirstHistory;
    const firstHistory = new Promise((resolve) => {
      finishFirstHistory = resolve;
    });
    listQaHistory.mockImplementation((id) =>
      id === 'p1'
        ? firstHistory
        : Promise.resolve({
            data: [
              {
                exchangeId: 'p2-first',
                question: 'Second product: what is included?',
                answer: 'A charger is included.',
                outOfScope: false,
                datasetVersion: 'v1',
                createdAt: '2026-01-01T00:00:00.000Z',
              },
            ],
            count: 1,
            nextCursor: null,
          }),
    );
    const user = userEvent.setup();
    renderWorkspace();

    expect(listQaHistory).toHaveBeenCalledWith('p1', null);
    await user.selectOptions(await screen.findByLabelText('Active product'), 'p2');
    expect(await screen.findByText('Second product: what is included?')).toBeInTheDocument();

    await act(async () => {
      finishFirstHistory({
        data: [
          {
            exchangeId: 'p1-first',
            question: 'First product: stale question',
            answer: 'This belongs only to the first product.',
            outOfScope: false,
            datasetVersion: 'v1',
            createdAt: '2026-01-01T00:00:00.000Z',
          },
        ],
        count: 1,
        nextCursor: null,
      });
    });

    expect(screen.getByText('Second product: what is included?')).toBeInTheDocument();
    expect(screen.queryByText('First product: stale question')).not.toBeInTheDocument();
  });
});
