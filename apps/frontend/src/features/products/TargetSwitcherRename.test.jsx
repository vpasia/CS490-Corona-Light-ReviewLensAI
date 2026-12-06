import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import AppShell from '../../app/AppShell.jsx';
import EditableProductTitle from './EditableProductTitle.jsx';
import { listProducts, renameProduct } from './productsApi.js';
import TargetSwitcher from './TargetSwitcher.jsx';

vi.mock('@/lib/firebase.js', () => ({ auth: {} }));
vi.mock('firebase/auth', () => ({ signOut: vi.fn() }));
vi.mock('./productsApi.js');

const echoDot = {
  productId: 'p1',
  productName: 'Echo Dot',
  platform: 'amazon',
  amazonUrl: 'https://www.amazon.com/dp/B0ABCDEF12',
};

const kindle = {
  productId: 'p2',
  productName: 'Kindle',
  platform: 'amazon',
  amazonUrl: 'https://www.amazon.com/dp/B0ZYXWVU98',
};

function Page() {
  return (
    <>
      <EditableProductTitle product={echoDot} />
      <TargetSwitcher currentProductId="p1" />
    </>
  );
}

describe('TargetSwitcher after a rename', () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it('updates the selected dropdown option after renaming a product', async () => {
    const renamed = { ...echoDot, productName: 'Kitchen speaker' };

    listProducts.mockResolvedValueOnce([echoDot, kindle]).mockResolvedValueOnce([renamed, kindle]);

    renameProduct.mockResolvedValue(renamed);

    const user = userEvent.setup();

    render(
      <MemoryRouter initialEntries={['/products/p1/overview']}>
        <Routes>
          <Route element={<AppShell />}>
            <Route path="/products/:productId/overview" element={<Page />} />
          </Route>
        </Routes>
      </MemoryRouter>,
    );

    const select = await screen.findByLabelText('Active product');

    expect(select).toHaveValue('p1');
    expect(screen.getByRole('option', { name: 'Echo Dot' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Rename' }));

    const input = screen.getByLabelText('Product name');
    await user.clear(input);
    await user.type(input, 'Kitchen speaker');

    await user.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => {
      expect(select).toHaveValue('p1');
      expect(screen.getByRole('option', { name: 'Kitchen speaker' })).toBeInTheDocument();
      expect(screen.queryByRole('option', { name: 'Echo Dot' })).not.toBeInTheDocument();
    });

    expect(screen.getByRole('option', { name: 'Kindle' })).toBeInTheDocument();
    expect(listProducts).toHaveBeenCalledTimes(2);
  });
});
