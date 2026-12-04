import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiError } from '@/lib/api.js';

import AppShell from '../../app/AppShell.jsx';
import DeleteProductButton from './DeleteProductButton.jsx';
import { deleteProduct, listProducts } from './productsApi.js';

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
const TITLE = 'Delete \u201CEcho Dot\u201D?';

// The real shell is used so the sidebar refresh after a delete is tested for real.
function renderApp() {
  return render(
    <MemoryRouter initialEntries={['/products/p1/overview']}>
      <Routes>
        <Route element={<AppShell />}>
          <Route path="/" element={<p>Home screen</p>} />
          <Route
            path="/products/:productId/overview"
            element={<DeleteProductButton product={echoDot} />}
          />
        </Route>
      </Routes>
    </MemoryRouter>,
  );
}

describe('DeleteProductButton', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    listProducts.mockResolvedValue([echoDot, kindle]);
  });

  it('asks for confirmation naming the product before deleting anything', async () => {
    const user = userEvent.setup();
    renderApp();

    await user.click(screen.getByRole('button', { name: 'Delete product' }));

    expect(await screen.findByRole('alertdialog', { name: TITLE })).toBeInTheDocument();
    expect(deleteProduct).not.toHaveBeenCalled();
  });

  it('does nothing when the user cancels', async () => {
    const user = userEvent.setup();
    renderApp();
    const sidebar = screen.getByRole('navigation', { name: 'Saved products' });

    await user.click(screen.getByRole('button', { name: 'Delete product' }));
    const dialog = await screen.findByRole('alertdialog', { name: TITLE });
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));

    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(deleteProduct).not.toHaveBeenCalled();
    expect(await within(sidebar).findByRole('link', { name: 'Echo Dot' })).toBeInTheDocument();
  });

  it('deletes the product, returns Home and removes it from the sidebar', async () => {
    listProducts.mockReset();
    listProducts.mockResolvedValueOnce([echoDot, kindle]).mockResolvedValue([kindle]);
    deleteProduct.mockResolvedValue({ productId: 'p1' });
    const user = userEvent.setup();
    renderApp();
    const sidebar = screen.getByRole('navigation', { name: 'Saved products' });
    expect(await within(sidebar).findByRole('link', { name: 'Echo Dot' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Delete product' }));
    const dialog = await screen.findByRole('alertdialog', { name: TITLE });
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    expect(await screen.findByText('Home screen')).toBeInTheDocument();
    expect(deleteProduct).toHaveBeenCalledWith('p1');
    await waitFor(() =>
      expect(within(sidebar).queryByRole('link', { name: 'Echo Dot' })).not.toBeInTheDocument(),
    );
    expect(within(sidebar).getByRole('link', { name: 'Kindle' })).toBeInTheDocument();
  });

  it('keeps the product and shows the reason when the delete is refused', async () => {
    deleteProduct.mockRejectedValue(
      new ApiError({
        status: 409,
        code: 'INGESTION_IN_PROGRESS',
        message: 'Wait for the current review import to finish before deleting this product.',
      }),
    );
    const user = userEvent.setup();
    renderApp();
    const sidebar = screen.getByRole('navigation', { name: 'Saved products' });

    await user.click(screen.getByRole('button', { name: 'Delete product' }));
    const dialog = await screen.findByRole('alertdialog', { name: TITLE });
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    expect(
      await within(dialog).findByText(/Wait for the current review import to finish/),
    ).toBeInTheDocument();
    expect(screen.queryByText('Home screen')).not.toBeInTheDocument();

    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(await within(sidebar).findByRole('link', { name: 'Echo Dot' })).toBeInTheDocument();
  });
});
