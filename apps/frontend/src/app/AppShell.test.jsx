import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { useAuth } from '../features/auth/useAuth.js';
import HomePage from '../features/products/HomePage.jsx';
import ProductWorkspacePage from '../features/products/ProductWorkspacePage.jsx';
import {
  createProduct,
  getProduct,
  listIngestionRuns,
  listProducts,
  listReviews,
} from '../features/products/productsApi.js';
import AppShell from './AppShell.jsx';

vi.mock('@/lib/firebase.js', () => ({ auth: {} }));
vi.mock('firebase/auth', () => ({ signOut: vi.fn() }));
vi.mock('../features/auth/useAuth.js');
vi.mock('../features/products/productsApi.js');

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

function renderShell(path = '/', workspace = <p>Workspace screen</p>) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route element={<AppShell />}>
          <Route path="/" element={<HomePage />} />
          <Route path="/products/:productId/overview" element={workspace} />
        </Route>
      </Routes>
    </MemoryRouter>,
  );
}

describe('AppShell sidebar', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    useAuth.mockReturnValue({ user: { email: 'student@example.com' }, logout: vi.fn() });
    listProducts.mockResolvedValue([echoDot, kindle]);
  });

  it('shows a newly added product’s name in the sidebar without a page reload', async () => {
    listProducts.mockResolvedValueOnce([]).mockResolvedValue([echoDot]);
    createProduct.mockResolvedValue({ productId: 'p1' });
    const user = userEvent.setup();
    renderShell('/');

    const sidebar = screen.getByRole('navigation', { name: 'Saved products' });
    expect(
      await within(sidebar).findByText('Products you add will appear here.'),
    ).toBeInTheDocument();

    await user.type(screen.getByLabelText('Product name'), 'Echo Dot');
    await user.type(
      screen.getByLabelText('Amazon product link or ASIN'),
      'https://www.amazon.com/dp/B0ABCDEF12',
    );
    await user.click(screen.getByRole('button', { name: 'Add product' }));

    expect(await within(sidebar).findByRole('link', { name: 'Echo Dot' })).toBeInTheDocument();
    expect(createProduct).toHaveBeenCalledWith({
      productName: 'Echo Dot',
      amazonUrl: 'https://www.amazon.com/dp/B0ABCDEF12',
    });
  });

  it('highlights the product whose workspace is open', async () => {
    renderShell('/products/p2/overview');

    const sidebar = screen.getByRole('navigation', { name: 'Saved products' });
    expect(await within(sidebar).findByRole('link', { name: 'Kindle' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(within(sidebar).getByRole('link', { name: 'Echo Dot' })).not.toHaveAttribute(
      'aria-current',
    );
    expect(screen.getByText('Workspace screen')).toBeInTheDocument();
  });

  it('reopens a saved product from the sidebar with its persisted workspace data', async () => {
    getProduct.mockResolvedValue(echoDot);
    listReviews.mockResolvedValue({
      reviews: [{ reviewId: 'review-1', text: 'Sound is crisp', rating: 4 }],
      status: 'ready',
      summary: { reviewCount: 1, averageRating: 4 },
    });
    listIngestionRuns.mockResolvedValue([
      {
        ingestionRunId: 'run-1',
        status: 'succeeded',
        savedCount: 1,
        startedAt: { _seconds: 200, _nanoseconds: 0 },
      },
    ]);
    const user = userEvent.setup();
    renderShell('/', <ProductWorkspacePage />);

    const sidebar = screen.getByRole('navigation', { name: 'Saved products' });
    await user.click(await within(sidebar).findByRole('link', { name: 'Echo Dot' }));

    expect(await screen.findByRole('heading', { name: 'Echo Dot' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: echoDot.amazonUrl })).toHaveAttribute(
      'href',
      echoDot.amazonUrl,
    );
    expect(await screen.findByText('Sound is crisp')).toBeInTheDocument();
    expect(screen.getByText('Total reviews').nextElementSibling).toHaveTextContent('1');
    expect(await screen.findByText('Import succeeded')).toBeInTheDocument();
    expect(screen.getByText('1 review saved.')).toBeInTheDocument();
  });

  it('opens the drawer from the menu button and closes it after choosing a product', async () => {
    const user = userEvent.setup();
    renderShell('/products/p1/overview');

    const menuButton = screen.getByRole('button', { name: 'Menu' });
    expect(menuButton).toHaveAttribute('aria-expanded', 'false');

    await user.click(menuButton);
    expect(menuButton).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('button', { name: 'Close menu' })).toBeInTheDocument();

    await user.click(await screen.findByRole('link', { name: 'Kindle' }));

    expect(menuButton).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('button', { name: 'Close menu' })).not.toBeInTheDocument();
  });

  it('closes the drawer with the Escape key', async () => {
    const user = userEvent.setup();
    renderShell('/products/p1/overview');

    const menuButton = screen.getByRole('button', { name: 'Menu' });
    await user.click(menuButton);
    expect(menuButton).toHaveAttribute('aria-expanded', 'true');

    await user.keyboard('{Escape}');

    expect(menuButton).toHaveAttribute('aria-expanded', 'false');
  });
});
