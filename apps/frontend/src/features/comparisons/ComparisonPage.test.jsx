import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { beforeEach, expect, it, vi } from 'vitest';

import { ApiError } from '@/lib/api.js';

import { getProduct, listQaHistory, listReviews } from '../products/productsApi.js';
import ComparisonPage from './ComparisonPage.jsx';
import SavedComparisonsList from './SavedComparisonsList.jsx';
import { deleteComparison, getComparison, listComparisons } from './comparisonsApi.js';
import { useComparisons } from './useComparisons.js';

vi.mock('@/lib/firebase.js', () => ({ auth: {} }));
vi.mock('firebase/auth', () => ({ signOut: vi.fn() }));
vi.mock('../products/productsApi.js');
vi.mock('./comparisonsApi.js');

const comparison = {
  comparisonId: 'C1',
  name: 'Audio pair',
  firstAnalysisId: 'A',
  secondAnalysisId: 'B',
  createdAt: '2026-03-01T12:00:00.000Z',
};
const products = {
  A: { productId: 'A', productName: 'Headphones', platform: 'amazon' },
  B: { productId: 'B', productName: 'Speaker', platform: 'amazon' },
};
const ratings = (...values) => values.map((rating, index) => ({ reviewId: `r${index}`, rating }));
const ready = (reviews) => ({ reviews, status: 'ready', summary: null });
const notFound = () => new ApiError({ status: 404, code: 'NOT_FOUND', message: 'Not found.' });

function ComparisonList() {
  const { retry, ...list } = useComparisons();
  return <SavedComparisonsList {...list} onRetry={retry} products={Object.values(products)} />;
}

function renderPage(id = 'C1', start = `/comparisons/${id}`) {
  return render(
    <MemoryRouter initialEntries={[start]}>
      <Routes>
        <Route path="/" element={<ComparisonList />} />
        <Route path="/comparisons/:comparisonId" element={<ComparisonPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  vi.resetAllMocks();
  getComparison.mockResolvedValue(comparison);
  listQaHistory.mockResolvedValue({ data: [], nextCursor: null });
  getProduct.mockImplementation(async (id) => products[id]);
  listReviews.mockImplementation(async (id) =>
    id === 'A' ? ready(ratings(5, 5, 4)) : ready(ratings(3, 2)),
  );
});

it('shows both analyses side by side with their key differences', async () => {
  renderPage();
  expect(screen.getByRole('status', { name: 'Loading comparison' })).toBeInTheDocument();
  expect(await screen.findByRole('heading', { level: 1, name: 'Audio pair' })).toBeInTheDocument();
  expect(screen.getByText('Saved Mar 1, 2026')).toBeInTheDocument();
  expect(getComparison).toHaveBeenCalledWith('C1');

  const first = screen.getByRole('region', { name: 'Headphones' });
  expect(within(first).getByText('4.7 out of 5')).toBeInTheDocument();
  expect(within(first).getByText('100%')).toBeInTheDocument();
  expect(within(first).getByRole('link', { name: 'Open this analysis' })).toHaveAttribute(
    'href',
    '/products/A/overview',
  );
  const second = screen.getByRole('region', { name: 'Speaker' });
  expect(within(second).getByText('2.5 out of 5')).toBeInTheDocument();
  expect(
    within(second).getByRole('list', { name: 'Speaker ratings breakdown' }),
  ).toBeInTheDocument();

  const differences = screen.getByRole('region', { name: 'Key differences' });
  expect(differences).toHaveTextContent(
    'Headphones is rated 2.2 stars higher on average (4.7 vs 2.5).',
  );
  expect(differences).toHaveTextContent('Headphones has more saved reviews (3 vs 2).');
});

it('shows a not-found state for a missing or foreign comparison', async () => {
  getComparison.mockRejectedValue(notFound());
  renderPage('OTHER');
  expect(await screen.findByText('Comparison not found')).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Back to your products' })).toHaveAttribute('href', '/');
  expect(getProduct).not.toHaveBeenCalled();
});

it('keeps the rest of the page when one analysis was deleted', async () => {
  getProduct.mockImplementation(async (id) => {
    if (id === 'B') throw notFound();
    return products[id];
  });
  listQaHistory.mockResolvedValue({
    data: [{ exchangeId: 'e1', question: 'Is it comfortable?', answer: 'Yes, on long trips.' }],
    nextCursor: null,
  });
  renderPage();
  const second = await screen.findByRole('region', { name: 'Second analysis' });
  expect(second).toHaveTextContent('No longer available.');
  expect(await screen.findByText('Yes, on long trips.')).toBeInTheDocument();
  expect(listQaHistory).toHaveBeenCalledWith('A', null);
  expect(listQaHistory.mock.calls.map(([id]) => id)).toEqual(['A']);
  expect(screen.getByRole('region', { name: 'Headphones' })).toHaveTextContent('4.7 out of 5');
  expect(screen.getByRole('region', { name: 'Key differences' })).toHaveTextContent(
    'Both analyses need saved reviews before their differences can be shown.',
  );
});

it.each([
  ['expired', 'Saved reviews have expired and need reimporting'],
  ['notImported', 'Reviews haven’t been imported for this analysis yet.'],
])('asks to import reviews when the dataset is %s', async (datasetStatus, message) => {
  listReviews.mockImplementation(async (id) =>
    id === 'A' ? ready(ratings(5)) : { reviews: [], status: datasetStatus, summary: null },
  );
  renderPage();
  const second = await screen.findByRole('region', { name: 'Speaker' });
  expect(second).toHaveTextContent(message);
  expect(
    within(second).getByRole('link', { name: 'Open analysis to import reviews' }),
  ).toHaveAttribute('href', '/products/B/overview');
});

it('shows an error and loads again on retry', async () => {
  const user = userEvent.setup();
  getComparison.mockRejectedValueOnce(new Error('offline'));
  renderPage();
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'We couldn’t load this comparison right now.',
  );
  await user.click(screen.getByRole('button', { name: 'Try again' }));
  expect(await screen.findByRole('heading', { level: 1, name: 'Audio pair' })).toBeInTheDocument();
});

it('shows an error when an analysis fails for a reason other than not found', async () => {
  listReviews.mockRejectedValue(
    new ApiError({ status: 500, code: 'INTERNAL', message: 'Reviews are unavailable.' }),
  );
  renderPage();
  expect(await screen.findByRole('alert')).toHaveTextContent('Reviews are unavailable.');
});


it('requires confirmation and leaves the comparison open on cancel', async () => {
  const user = userEvent.setup();
  renderPage();
  await user.click(await screen.findByRole('button', { name: 'Delete comparison' }));
  const dialog = screen.getByRole('alertdialog', { name: 'Delete comparison?' });
  expect(deleteComparison).not.toHaveBeenCalled();
  await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
  expect(dialog).not.toBeInTheDocument();
  expect(deleteComparison).not.toHaveBeenCalled();
  expect(screen.getByRole('heading', { name: 'Audio pair' })).toBeInTheDocument();
});

it('deletes a comparison with a missing analysis and fetches the list again', async () => {
  const user = userEvent.setup();
  getComparison.mockResolvedValue({ ...comparison, secondAnalysisId: null });
  listComparisons.mockResolvedValueOnce([comparison]).mockResolvedValueOnce([]);
  deleteComparison.mockResolvedValue();
  renderPage('C1', '/');

  const link = await screen.findByRole('link', { name: /Audio pair/ });
  await user.click(link);
  expect(await screen.findByText('No longer available.')).toBeInTheDocument();
  expect(getProduct).toHaveBeenCalledExactlyOnceWith('A');
  expect(listReviews).toHaveBeenCalledExactlyOnceWith('A');
  await user.click(screen.getByRole('button', { name: 'Delete comparison' }));
  const dialog = screen.getByRole('alertdialog');
  await user.click(within(dialog).getByRole('button', { name: 'Delete comparison' }));

  expect(await screen.findByText(/saved any comparisons yet/)).toBeInTheDocument();
  expect(screen.queryByRole('link', { name: /Audio pair/ })).not.toBeInTheDocument();
  expect(deleteComparison).toHaveBeenCalledExactlyOnceWith('C1');
  expect(listComparisons).toHaveBeenCalledTimes(2);
});

it('shows a deletion error and keeps the comparison visible', async () => {
  const user = userEvent.setup();
  deleteComparison.mockRejectedValue(new Error('offline'));
  renderPage();
  await user.click(await screen.findByRole('button', { name: 'Delete comparison' }));
  const dialog = screen.getByRole('alertdialog');
  await user.click(within(dialog).getByRole('button', { name: 'Delete comparison' }));

  expect(await within(dialog).findByRole('alert')).toHaveTextContent(
    'Could not delete this comparison. Please try again.',
  );
  expect(screen.getByRole('heading', { name: 'Audio pair' })).toBeInTheDocument();
  expect(within(dialog).getByRole('button', { name: 'Delete comparison' })).toBeEnabled();
  expect(listComparisons).not.toHaveBeenCalled();
});
