import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';

import AnalysisSidebar from './AnalysisSidebar.jsx';

const products = [
  { productId: 'p1', productName: 'Echo Dot', platform: 'amazon' },
  { productId: 'p2', productName: 'Kindle', platform: 'amazon' },
];

function renderSidebar(props) {
  return render(
    <MemoryRouter>
      <AnalysisSidebar
        status="ready"
        products={products}
        activeProductId={null}
        onRetry={() => {}}
        onNavigate={() => {}}
        {...props}
      />
    </MemoryRouter>,
  );
}

describe('AnalysisSidebar', () => {
  it('lists each saved product by the name the user chose, linking to its workspace', () => {
    renderSidebar();

    expect(screen.getByRole('heading', { name: 'Products' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Echo Dot' })).toHaveAttribute(
      'href',
      '/products/p1/overview',
    );
    expect(screen.getByRole('link', { name: 'Kindle' })).toHaveAttribute(
      'href',
      '/products/p2/overview',
    );
  });

  it('highlights only the active product', () => {
    renderSidebar({ activeProductId: 'p2' });

    expect(screen.getByRole('link', { name: 'Kindle' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: 'Echo Dot' })).not.toHaveAttribute('aria-current');
  });

  it('truncates a long name visually but keeps the full name available', () => {
    const longName = 'A very long product name '.repeat(6).trim();
    renderSidebar({ products: [{ productId: 'p3', productName: longName }] });

    const link = screen.getByRole('link', { name: longName });
    expect(link).toHaveClass('truncate');
    expect(link).toHaveAttribute('title', longName);
  });

  it('shows a name containing HTML as plain text', () => {
    renderSidebar({ products: [{ productId: 'p4', productName: '<b>bold</b>' }] });

    expect(screen.getByText('<b>bold</b>')).toBeInTheDocument();
    expect(document.querySelector('b')).toBeNull();
  });

  it('offers New product and the logo as links to Home', () => {
    renderSidebar();

    expect(screen.getByRole('link', { name: 'New product' })).toHaveAttribute('href', '/');
    expect(screen.getByRole('link', { name: 'ReviewLens' })).toHaveAttribute('href', '/');
  });

  it('shows placeholders while loading', () => {
    renderSidebar({ status: 'loading', products: [] });

    expect(screen.getByRole('status', { name: 'Loading sidebar' })).toBeInTheDocument();
  });

  it('shows a hint when the user has no products yet', () => {
    renderSidebar({ products: [] });

    expect(screen.getByText('Products you add will appear here.')).toBeInTheDocument();
  });

  it('shows a plain-language error with Try again', async () => {
    const onRetry = vi.fn();
    const user = userEvent.setup();
    renderSidebar({ status: 'error', products: [], onRetry });

    expect(screen.getByText(/couldn’t load your products/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Try again' }));

    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it('tells the shell when a product is chosen so a mobile drawer can close', async () => {
    const onNavigate = vi.fn();
    const user = userEvent.setup();
    renderSidebar({ onNavigate });

    await user.click(screen.getByRole('link', { name: 'Kindle' }));

    expect(onNavigate).toHaveBeenCalledTimes(1);
  });
});
