import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { beforeEach, expect, it, vi } from 'vitest';

import HomePage from './HomePage.jsx';
import { createComparison, listComparisons } from '../comparisons/comparisonsApi.js';

const shared = vi.hoisted(() => ({
  products: [],
  status: 'ready',
}));
vi.mock('../auth/useAuth.js', () => ({
  useAuth: () => ({ user: { email: 'fake@example.test' }, logout: vi.fn() }),
}));
vi.mock('./useSharedProducts.js', () => ({
  useSharedProducts: () => ({ ...shared, error: null, refresh: vi.fn(), retry: vi.fn() }),
}));
vi.mock('./AddProductForm.jsx', () => ({ default: () => <div>Add product form</div> }));
vi.mock('../comparisons/comparisonsApi.js', () => ({
  createComparison: vi.fn(),
  listComparisons: vi.fn(),
}));

beforeEach(() => {
  shared.products = [];
  shared.status = 'ready';
  createComparison.mockReset();
  listComparisons.mockReset();
  listComparisons.mockResolvedValue([]);
});

it('explains that two analyses are needed before creating a comparison', () => {
  shared.products = [
    { productId: 'A', productName: 'Headphones', platform: 'amazon', amazonUrl: 'fake' },
  ];
  render(
    <MemoryRouter>
      <HomePage />
    </MemoryRouter>,
  );
  expect(screen.getByText(/Add another analysis to create a comparison/)).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Create comparison' })).not.toBeInTheDocument();
});

it('opens the creation form with two owned analyses', async () => {
  const user = userEvent.setup();
  shared.products = [
    { productId: 'A', productName: 'Headphones', platform: 'amazon', amazonUrl: 'fake-a' },
    { productId: 'B', productName: 'Speaker', platform: 'amazon', amazonUrl: 'fake-b' },
  ];
  render(
    <MemoryRouter>
      <HomePage />
    </MemoryRouter>,
  );
  await user.click(screen.getByRole('button', { name: 'Create comparison' }));
  expect(screen.getByRole('dialog', { name: 'Create comparison' })).toBeInTheDocument();
  expect(screen.getAllByRole('option', { name: 'Headphones' })).toHaveLength(2);
  expect(screen.getAllByRole('option', { name: 'Speaker' })).toHaveLength(2);
});

it('confirms the saved comparison by name', async () => {
  const user = userEvent.setup();
  shared.products = [
    { productId: 'A', productName: 'Headphones', platform: 'amazon', amazonUrl: 'fake-a' },
    { productId: 'B', productName: 'Speaker', platform: 'amazon', amazonUrl: 'fake-b' },
  ];
  createComparison.mockResolvedValue({
    comparisonId: 'C1',
    name: 'Pair',
    firstAnalysisId: 'A',
    secondAnalysisId: 'B',
  });
  render(
    <MemoryRouter>
      <HomePage />
    </MemoryRouter>,
  );
  await user.click(screen.getByRole('button', { name: 'Create comparison' }));
  await user.type(screen.getByRole('textbox', { name: 'Comparison name' }), 'Pair');
  await user.selectOptions(screen.getByRole('combobox', { name: 'First analysis' }), 'A');
  await user.selectOptions(screen.getByRole('combobox', { name: 'Second analysis' }), 'B');
  await user.click(screen.getByRole('button', { name: 'Save comparison' }));
  expect(await screen.findByRole('status')).toHaveTextContent('Saved “Pair”.');
  expect(screen.queryByRole('dialog', { name: 'Create comparison' })).not.toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Open comparison' })).toHaveAttribute(
    'href',
    '/comparisons/C1',
  );
  expect(listComparisons).toHaveBeenCalledTimes(2);
});

it('lists saved comparisons under the Comparisons heading', async () => {
  shared.products = [
    { productId: 'A', productName: 'Headphones', platform: 'amazon', amazonUrl: 'fake-a' },
    { productId: 'B', productName: 'Speaker', platform: 'amazon', amazonUrl: 'fake-b' },
  ];
  listComparisons.mockResolvedValue([
    { comparisonId: 'C1', name: 'Audio pair', firstAnalysisId: 'A', secondAnalysisId: 'B' },
  ]);
  render(
    <MemoryRouter>
      <HomePage />
    </MemoryRouter>,
  );
  const link = await screen.findByRole('link', { name: /Audio pair/ });
  expect(link).toHaveAttribute('href', '/comparisons/C1');
  expect(link).toHaveTextContent('Headphones vs Speaker');
});
