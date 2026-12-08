import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { expect, it, vi } from 'vitest';

import SavedComparisonsList from './SavedComparisonsList.jsx';

const products = [
  { productId: 'A', productName: 'Headphones' },
  { productId: 'B', productName: 'Speaker' },
];

function renderList(props) {
  return render(
    <MemoryRouter>
      <SavedComparisonsList
        status="ready"
        comparisons={[]}
        errorMessage=""
        onRetry={vi.fn()}
        products={products}
        {...props}
      />
    </MemoryRouter>,
  );
}

it('shows a loading state', () => {
  renderList({ status: 'loading' });
  expect(screen.getByRole('status', { name: 'Loading your comparisons' })).toBeInTheDocument();
});

it('shows an error with a retry button', async () => {
  const user = userEvent.setup();
  const onRetry = vi.fn();
  renderList({ status: 'error', errorMessage: 'Server down', onRetry });
  expect(screen.getByRole('alert')).toHaveTextContent('Server down');
  await user.click(screen.getByRole('button', { name: 'Try again' }));
  expect(onRetry).toHaveBeenCalledTimes(1);
});

it('explains when nothing is saved yet', () => {
  renderList();
  expect(screen.getByText('You haven’t saved any comparisons yet.')).toBeInTheDocument();
});

it('links each saved comparison to its page with both analysis names', () => {
  renderList({
    comparisons: [
      {
        comparisonId: 'C1',
        name: 'Audio pair',
        firstAnalysisId: 'A',
        secondAnalysisId: 'B',
        createdAt: '2026-03-01T12:00:00.000Z',
      },
      { comparisonId: 'C2', name: 'Old pair', firstAnalysisId: 'A', secondAnalysisId: 'GONE' },
    ],
  });
  const links = screen.getAllByRole('link');
  expect(links[0]).toHaveAttribute('href', '/comparisons/C1');
  expect(links[0]).toHaveTextContent('Audio pair');
  expect(links[0]).toHaveTextContent('Headphones vs Speaker');
  expect(links[0]).toHaveTextContent('Saved Mar 1, 2026');
  expect(links[1]).toHaveTextContent('Headphones vs Unavailable analysis');
  expect(links[1]).not.toHaveTextContent('Saved');
});
