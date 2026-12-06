import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import ProductWorkspacePage from './ProductWorkspacePage.jsx';
import {
  getProduct,
  listIngestionRuns,
  listProducts,
  listReviews,
  renameProduct,
} from './productsApi.js';

vi.mock('@/lib/firebase.js', () => ({ auth: {} }));
vi.mock('firebase/auth', () => ({ signOut: vi.fn() }));
vi.mock('./productsApi.js');

const echoDot = {
  productId: 'p1',
  productName: 'Echo Dot',
  platform: 'amazon',
  amazonUrl: 'https://www.amazon.com/dp/B0ABCDEF12',
};

describe('ProductWorkspacePage rename', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    listProducts.mockResolvedValue([echoDot]);
    listReviews.mockResolvedValue({ reviews: [], status: 'notImported', summary: null });
    listIngestionRuns.mockResolvedValue([]);
  });

  it('renames from the page heading and reloads the product from the backend', async () => {
    getProduct
      .mockResolvedValueOnce(echoDot)
      .mockResolvedValue({ ...echoDot, productName: 'Kitchen speaker' });
    renameProduct.mockResolvedValue({ productId: 'p1', productName: 'Kitchen speaker' });
    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={['/products/p1/overview']}>
        <Routes>
          <Route path="/products/:productId/overview" element={<ProductWorkspacePage />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(await screen.findByRole('heading', { name: 'Echo Dot' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Rename' }));
    const input = screen.getByLabelText('Product name');
    await user.clear(input);
    await user.type(input, 'Kitchen speaker');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    expect(await screen.findByRole('heading', { name: 'Kitchen speaker' })).toBeInTheDocument();
    expect(renameProduct).toHaveBeenCalledWith('p1', 'Kitchen speaker');
    await waitFor(() => expect(getProduct).toHaveBeenCalledTimes(2));
    expect(screen.getByRole('heading', { name: 'Kitchen speaker' })).toBeInTheDocument();
  });
});
