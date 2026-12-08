import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Link, MemoryRouter, Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiError } from '@/lib/api.js';

import ProductWorkspacePage from './ProductWorkspacePage.jsx';
import {
  clearQaHistory,
  copyAnalysis,
  getProduct,
  importReviews,
  listQaHistory,
  listReviews,
} from './productsApi.js';

vi.mock('@/lib/firebase.js', () => ({ auth: {} }));
vi.mock('firebase/auth', () => ({ signOut: vi.fn() }));
vi.mock('./productsApi.js');

const product = {
  productId: 'p1',
  productName: 'Echo Dot',
  platform: 'amazon',
  amazonUrl: 'https://www.amazon.com/dp/B0ABCDEF12',
};
const savedReview = { reviewId: 'r1', text: 'Sound is crisp', rating: 4 };
const readyDataset = {
  reviews: [savedReview],
  status: 'ready',
  summary: { reviewCount: 1, averageRating: 4 },
};
const emptyDataset = { reviews: [], status: 'notImported', summary: null };

function renderWorkspace() {
  return render(
    <MemoryRouter initialEntries={['/products/p1/overview']}>
      <Routes>
        <Route path="/" element={<p>Home screen</p>} />
        <Route path="/products/:productId/overview" element={<ProductWorkspacePage />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('ProductWorkspacePage', () => {
  it('saves a ready analysis under a new name and opens the copy', async () => {
    getProduct.mockImplementation(async (id) => ({
      ...product,
      productId: id,
      productName: id === 'p2' ? 'My copy' : 'Echo Dot',
    }));
    listReviews.mockResolvedValue(readyDataset);
    copyAnalysis.mockResolvedValue({ productId: 'p2' });
    renderWorkspace();
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Save as' }));
    const input = screen.getByRole('textbox', { name: 'Analysis name' });
    await user.clear(input);
    await user.type(input, 'My copy');
    await user.click(screen.getByRole('button', { name: 'Save copy' }));
    expect(copyAnalysis).toHaveBeenCalledWith('p1', 'My copy');
    expect(await screen.findByRole('heading', { name: 'My copy' })).toBeInTheDocument();
  });
  beforeEach(() => {
    vi.resetAllMocks();
    listReviews.mockResolvedValue(emptyDataset);
    listQaHistory.mockResolvedValue({
      data: [],
      count: 0,
      nextCursor: null,
    });
  });

  it('shows loading placeholders while the product loads', () => {
    getProduct.mockReturnValue(new Promise(() => {}));
    renderWorkspace();

    expect(screen.getByRole('status', { name: 'Loading product' })).toBeInTheDocument();
  });

  it('shows the active product’s name, platform, and source link', async () => {
    getProduct.mockResolvedValue(product);
    renderWorkspace();

    expect(await screen.findByRole('heading', { name: 'Echo Dot' })).toBeInTheDocument();
    expect(getProduct).toHaveBeenCalledWith('p1');
    expect(screen.getByText('Platform: Amazon')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: product.amazonUrl })).toHaveAttribute(
      'href',
      product.amazonUrl,
    );
    expect(screen.getByText('Ready to import reviews from Amazon.')).toBeInTheDocument();
  });

  it('shows a not-found screen when the product is missing or belongs to someone else', async () => {
    getProduct.mockRejectedValue(
      new ApiError({ status: 404, code: 'PRODUCT_NOT_FOUND', message: 'Product not found.' }),
    );
    renderWorkspace();

    expect(await screen.findByText('Product not found')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to your products' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Echo Dot' })).not.toBeInTheDocument();
  });

  it('offers Try again when the product cannot be loaded, then shows it', async () => {
    getProduct
      .mockRejectedValueOnce(
        new ApiError({
          status: 0,
          code: 'NETWORK_ERROR',
          message: 'We couldn’t reach the server. Check your connection and try again.',
        }),
      )
      .mockResolvedValueOnce(product);
    const user = userEvent.setup();
    renderWorkspace();

    expect(await screen.findByText(/couldn’t reach the server/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Try again' }));

    expect(await screen.findByRole('heading', { name: 'Echo Dot' })).toBeInTheDocument();
  });

  it('hides technical error text when something unexpected fails', async () => {
    getProduct.mockRejectedValue(new Error('TypeError: x is undefined at line 42'));
    renderWorkspace();

    expect(await screen.findByText(/couldn’t load this product/)).toBeInTheDocument();
    expect(screen.queryByText(/TypeError/)).not.toBeInTheDocument();
  });

  it('does not turn a non-web source into a clickable link', async () => {
    getProduct.mockResolvedValue({ ...product, amazonUrl: 'javascript:alert(1)' });
    renderWorkspace();

    expect(await screen.findByText(/javascript:alert\(1\)/)).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /javascript/ })).not.toBeInTheDocument();
  });

  it('shows progress and disables the button while reviews import', async () => {
    getProduct.mockResolvedValue(product);
    importReviews.mockReturnValue(new Promise(() => {}));
    const user = userEvent.setup();
    renderWorkspace();

    await user.click(await screen.findByRole('button', { name: 'Import reviews' }));

    expect(screen.getByText('Importing reviews from Amazon…')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Import reviews' })).toBeDisabled();
  });

  it('confirms how many reviews were imported', async () => {
    getProduct.mockResolvedValue(product);
    importReviews.mockResolvedValue({ savedCount: 12 });
    const user = userEvent.setup();
    renderWorkspace();

    await user.click(await screen.findByRole('button', { name: 'Import reviews' }));

    expect(await screen.findByText('Imported 12 reviews just now.')).toBeInTheDocument();
    expect(importReviews).toHaveBeenCalledWith('p1');
  });

  it('shows the import error and a Try again button when the import fails', async () => {
    getProduct.mockResolvedValue(product);
    importReviews.mockRejectedValue(
      new ApiError({
        status: 409,
        code: 'INGESTION_IN_PROGRESS',
        message: 'An import is already running for this product.',
      }),
    );
    const user = userEvent.setup();
    renderWorkspace();

    await user.click(await screen.findByRole('button', { name: 'Import reviews' }));

    expect(
      await screen.findByText('An import is already running for this product.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });

  it('says cached reviews were reused instead of claiming a new import', async () => {
    getProduct.mockResolvedValue(product);
    listReviews.mockResolvedValueOnce(emptyDataset).mockResolvedValue(readyDataset);
    importReviews.mockResolvedValue({ reused: true, savedCount: 0, reviewCount: 1 });
    const user = userEvent.setup();
    renderWorkspace();

    await user.click(await screen.findByRole('button', { name: 'Import reviews' }));

    expect(await screen.findByText('Using 1 cached review.')).toBeInTheDocument();
    expect(screen.queryByText(/just now/)).not.toBeInTheDocument();
    expect(await screen.findByText('4.0 out of 5')).toBeInTheDocument();
    expect(screen.getByText('Total reviews').nextElementSibling).toHaveTextContent('1');
  });

  it('still shows a plain message when the cached review count is missing', async () => {
    getProduct.mockResolvedValue(product);
    importReviews.mockResolvedValue({ reused: true, savedCount: 0 });
    const user = userEvent.setup();
    renderWorkspace();

    await user.click(await screen.findByRole('button', { name: 'Import reviews' }));

    expect(await screen.findByText('Using cached reviews.')).toBeInTheDocument();
  });

  it('shows reviews saved earlier without importing again', async () => {
    getProduct.mockResolvedValue(product);
    listReviews.mockResolvedValue(readyDataset);
    renderWorkspace();

    expect(await screen.findByText('Sound is crisp')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Rated 4 out of 5' })).toBeInTheDocument();
    expect(listReviews).toHaveBeenCalledWith('p1');
    expect(importReviews).not.toHaveBeenCalled();
  });

  it('refreshes the saved reviews after a successful import', async () => {
    getProduct.mockResolvedValue(product);
    listReviews.mockResolvedValueOnce(emptyDataset).mockResolvedValueOnce(readyDataset);
    importReviews.mockResolvedValue({ savedCount: 1 });
    const user = userEvent.setup();
    renderWorkspace();

    expect(await screen.findByText('No reviews imported')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Import reviews' }));

    expect(await screen.findByText('Sound is crisp')).toBeInTheDocument();
    expect(listReviews).toHaveBeenCalledTimes(2);
  });

  it('keeps the saved reviews when an import fails', async () => {
    getProduct.mockResolvedValue(product);
    listReviews.mockResolvedValue(readyDataset);
    importReviews.mockRejectedValue(
      new ApiError({
        status: 409,
        code: 'INGESTION_IN_PROGRESS',
        message: 'An import is already running for this product.',
      }),
    );
    const user = userEvent.setup();
    renderWorkspace();

    expect(await screen.findByText('Sound is crisp')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Refresh reviews' }));

    expect(
      await screen.findByText('An import is already running for this product.'),
    ).toBeInTheDocument();
    expect(screen.getByText('Sound is crisp')).toBeInTheDocument();
    expect(listReviews).toHaveBeenCalledTimes(1);
  });

  it('only loads reviews for the product being viewed', async () => {
    getProduct.mockResolvedValue(product);
    listReviews.mockResolvedValue(readyDataset);
    renderWorkspace();

    await screen.findByText('Sound is crisp');
    expect(listReviews.mock.calls).toEqual([['p1']]);
  });

  it('shows the reimport state for an expired dataset and clears it after import', async () => {
    getProduct.mockResolvedValue(product);
    listReviews
      .mockResolvedValueOnce({ reviews: [], status: 'expired', summary: null })
      .mockResolvedValueOnce(readyDataset);
    importReviews.mockResolvedValue({ reused: false, savedCount: 1, reviewCount: 1 });
    const user = userEvent.setup();
    renderWorkspace();

    expect(await screen.findByText('Reviews need reimporting')).toBeInTheDocument();
    expect(screen.queryByText('No reviews imported')).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Review summary' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Refresh reviews' }));
    expect(await screen.findByText('Sound is crisp')).toBeInTheDocument();
    expect(screen.queryByText('Reviews need reimporting')).not.toBeInTheDocument();
    expect(screen.getByText('4.0 out of 5')).toBeInTheDocument();
  });

  it('shows incomplete cache errors without old summary or expiry state', async () => {
    getProduct.mockResolvedValue(product);
    listReviews.mockRejectedValue(
      new ApiError({
        status: 503,
        code: 'REVIEW_CACHE_INCOMPLETE',
        message: 'Review data needs to be refreshed.',
      }),
    );
    renderWorkspace();

    expect(await screen.findByText('Review data needs to be refreshed.')).toBeInTheDocument();
    expect(screen.queryByText('Reviews need reimporting')).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Review summary' })).not.toBeInTheDocument();
  });

  it('clears the previous target dataset while the next target loads', async () => {
    getProduct.mockImplementation(async (id) => ({
      ...product,
      productId: id,
      productName: id === 'p1' ? 'First product' : 'Second product',
    }));
    listReviews.mockImplementation((id) =>
      id === 'p1' ? Promise.resolve(readyDataset) : new Promise(() => {}),
    );
    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={['/products/p1/overview']}>
        <Link to="/products/p2/overview">Next product</Link>
        <Routes>
          <Route path="/products/:productId/overview" element={<ProductWorkspacePage />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(await screen.findByText('Sound is crisp')).toBeInTheDocument();
    expect(screen.getByText('4.0 out of 5')).toBeInTheDocument();
    await user.click(screen.getByRole('link', { name: 'Next product' }));
    expect(await screen.findByRole('heading', { name: 'Second product' })).toBeInTheDocument();
    expect(screen.queryByText('Sound is crisp')).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Review summary' })).not.toBeInTheDocument();
    expect(screen.getByRole('status', { name: 'Loading saved reviews' })).toBeInTheDocument();
    expect(listReviews.mock.calls).toEqual([['p1'], ['p2']]);
  });

  it('summarizes the saved reviews for the active product', async () => {
    getProduct.mockResolvedValue(product);
    listReviews.mockResolvedValue({
      reviews: [
        { reviewId: 'r1', text: 'Great', rating: 5 },
        { reviewId: 'r2', text: 'Okay', rating: 3 },
      ],
      status: 'ready',
      summary: { reviewCount: 2, averageRating: 4 },
    });
    renderWorkspace();

    expect(await screen.findByText('4.0 out of 5')).toBeInTheDocument();
    expect(screen.getByText('Total reviews').nextElementSibling).toHaveTextContent('2');
  });

  it('passes productName to the review summary card for CSV export', async () => {
    const user = userEvent.setup();
    const createObjectURLSpy = vi
      .spyOn(URL, 'createObjectURL')
      .mockReturnValue('blob:workspace-csv');
    const revokeObjectURLSpy = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    const appendChildSpy = vi.spyOn(document.body, 'appendChild');

    getProduct.mockResolvedValue({ ...product, productName: 'Echo Dot' });
    listReviews.mockResolvedValue(readyDataset);
    renderWorkspace();

    await user.click(await screen.findByRole('button', { name: 'Export Reviews To CSV' }));

    const anchor = appendChildSpy.mock.calls.find(
      ([node]) => node instanceof HTMLAnchorElement,
    )?.[0];
    expect(anchor?.getAttribute('download')).toBe('echo-dot-reviews.csv');
    expect(revokeObjectURLSpy).toHaveBeenCalledWith('blob:workspace-csv');

    createObjectURLSpy.mockRestore();
    revokeObjectURLSpy.mockRestore();
    clickSpy.mockRestore();
    appendChildSpy.mockRestore();
  });

  it('renders the markdown export section and downloads a markdown summary', async () => {
    const user = userEvent.setup();
    const createObjectURLSpy = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:workspace-md');
    const revokeObjectURLSpy = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    const appendChildSpy = vi.spyOn(document.body, 'appendChild');

    getProduct.mockResolvedValue(product);
    listReviews.mockResolvedValue(readyDataset);
    renderWorkspace();

    await user.click(
      await screen.findByRole('button', { name: 'Download Markdown Summary' }),
    );

    const anchor = appendChildSpy.mock.calls.find(
      ([node]) => node instanceof HTMLAnchorElement,
    )?.[0];
    expect(anchor?.getAttribute('download')).toBe('echo-dot-analysis.md');
    expect(createObjectURLSpy).toHaveBeenCalledWith(expect.any(Blob));
    expect(revokeObjectURLSpy).toHaveBeenCalledWith('blob:workspace-md');
    expect(clickSpy).toHaveBeenCalled();

    createObjectURLSpy.mockRestore();
    revokeObjectURLSpy.mockRestore();
    clickSpy.mockRestore();
    appendChildSpy.mockRestore();
  });

  it('closes the clear history confirmation dialog after successful deletion', async () => {
    getProduct.mockResolvedValue(product);
    listReviews.mockResolvedValue(readyDataset);
    listQaHistory.mockResolvedValue({
      data: [{ exchangeId: 'e1', question: 'Old question', answer: 'Old answer' }],
      count: 1,
      nextCursor: null,
    });
    clearQaHistory.mockResolvedValue({
      data: { productId: 'p1', deletedCount: 1 },
    });

    const user = userEvent.setup();
    renderWorkspace();

    await screen.findByText('Old question');

    await user.click(screen.getByRole('button', { name: /clear q&a history/i }));

    expect(screen.getByRole('alertdialog')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Clear History' }));

    expect(await screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(screen.queryByText('Old question')).not.toBeInTheDocument();
    expect(clearQaHistory).toHaveBeenCalledWith('p1');
  });
});
