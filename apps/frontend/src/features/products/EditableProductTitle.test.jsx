import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiError } from '@/lib/api.js';

import AppShell from '../../app/AppShell.jsx';
import EditableProductTitle from './EditableProductTitle.jsx';
import { listProducts, renameProduct } from './productsApi.js';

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

function renderTitle() {
  const onRenamed = vi.fn();
  render(<EditableProductTitle product={echoDot} onRenamed={onRenamed} />);
  return { onRenamed };
}

async function openRename(user) {
  await user.click(screen.getByRole('button', { name: 'Rename' }));
  return screen.getByLabelText('Product name');
}

async function typeName(user, input, value) {
  await user.clear(input);
  await user.type(input, value);
}

describe('EditableProductTitle', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    listProducts.mockResolvedValue([echoDot, kindle]);
  });

  it('shows the product name as the page heading with a Rename button', () => {
    renderTitle();

    expect(screen.getByRole('heading', { name: 'Echo Dot' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Rename' })).toBeInTheDocument();
  });

  it('opens a form filled with the current name', async () => {
    const user = userEvent.setup();
    renderTitle();

    const input = await openRename(user);

    expect(input).toHaveValue('Echo Dot');
    expect(screen.getByRole('button', { name: 'Save' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeInTheDocument();
  });

  it('saves the trimmed name, shows it straight away and tells the page', async () => {
    renameProduct.mockResolvedValue({ productId: 'p1', productName: 'Kitchen speaker' });
    const user = userEvent.setup();
    const { onRenamed } = renderTitle();

    const input = await openRename(user);
    await typeName(user, input, '  Kitchen speaker  ');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    expect(await screen.findByRole('heading', { name: 'Kitchen speaker' })).toBeInTheDocument();
    expect(renameProduct).toHaveBeenCalledWith('p1', 'Kitchen speaker');
    expect(onRenamed).toHaveBeenCalledTimes(1);
    expect(screen.queryByLabelText('Product name')).not.toBeInTheDocument();
  });

  it('saves with the Enter key', async () => {
    renameProduct.mockResolvedValue({ productId: 'p1', productName: 'Kitchen speaker' });
    const user = userEvent.setup();
    renderTitle();

    const input = await openRename(user);
    await typeName(user, input, 'Kitchen speaker');
    await user.keyboard('{Enter}');

    expect(await screen.findByRole('heading', { name: 'Kitchen speaker' })).toBeInTheDocument();
    expect(renameProduct).toHaveBeenCalledTimes(1);
  });

  it('asks for a name and does not call the backend when the field is empty', async () => {
    const user = userEvent.setup();
    renderTitle();

    const input = await openRename(user);
    await user.clear(input);
    await user.click(screen.getByRole('button', { name: 'Save' }));

    expect(screen.getByText('Enter a name for this product.')).toBeInTheDocument();
    expect(renameProduct).not.toHaveBeenCalled();
    expect(screen.getByLabelText('Product name')).toBeInTheDocument();
  });

  it('rejects a name longer than 200 characters', async () => {
    const user = userEvent.setup();
    renderTitle();

    const input = await openRename(user);
    fireEvent.change(input, { target: { value: 'a'.repeat(201) } });
    await user.click(screen.getByRole('button', { name: 'Save' }));

    expect(screen.getByText('Use 200 characters or fewer.')).toBeInTheDocument();
    expect(renameProduct).not.toHaveBeenCalled();
  });

  it('closes without calling the backend when the name did not change', async () => {
    const user = userEvent.setup();
    const { onRenamed } = renderTitle();

    await openRename(user);
    await user.click(screen.getByRole('button', { name: 'Save' }));

    expect(renameProduct).not.toHaveBeenCalled();
    expect(onRenamed).not.toHaveBeenCalled();
    expect(screen.getByRole('heading', { name: 'Echo Dot' })).toBeInTheDocument();
  });

  it('discards the typed name on Cancel and on Escape', async () => {
    const user = userEvent.setup();
    renderTitle();

    let input = await openRename(user);
    await typeName(user, input, 'Something else');
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.getByRole('heading', { name: 'Echo Dot' })).toBeInTheDocument();

    input = await openRename(user);
    expect(input).toHaveValue('Echo Dot');
    await typeName(user, input, 'Another name');
    await user.keyboard('{Escape}');

    expect(screen.getByRole('heading', { name: 'Echo Dot' })).toBeInTheDocument();
    expect(renameProduct).not.toHaveBeenCalled();
  });

  it('shows the backend field error under the field and keeps what was typed', async () => {
    renameProduct.mockRejectedValue(
      new ApiError({
        status: 400,
        code: 'VALIDATION_ERROR',
        message: 'Check the product name.',
        details: [{ field: 'productName', message: 'Use 200 characters or fewer.' }],
      }),
    );
    const user = userEvent.setup();
    renderTitle();

    const input = await openRename(user);
    await typeName(user, input, 'Kitchen speaker');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    expect(await screen.findByText('Use 200 characters or fewer.')).toBeInTheDocument();
    expect(screen.getByLabelText('Product name')).toHaveValue('Kitchen speaker');
  });

  it('shows the server message for other failures and hides technical details', async () => {
    renameProduct.mockRejectedValueOnce(
      new ApiError({ status: 404, code: 'PRODUCT_NOT_FOUND', message: 'Product not found.' }),
    );
    renameProduct.mockRejectedValueOnce(new Error('TypeError: boom'));
    const user = userEvent.setup();
    renderTitle();

    const input = await openRename(user);
    await typeName(user, input, 'Kitchen speaker');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('Product not found.')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText(/couldn\u2019t rename that product/)).toBeInTheDocument();
    expect(screen.queryByText(/TypeError/)).not.toBeInTheDocument();
  });

  it('shows progress and blocks the form while saving', async () => {
    renameProduct.mockReturnValue(new Promise(() => {}));
    const user = userEvent.setup();
    renderTitle();

    const input = await openRename(user);
    await typeName(user, input, 'Kitchen speaker');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    expect(screen.getByRole('button', { name: 'Saving\u2026' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeDisabled();
    expect(screen.getByLabelText('Product name')).toBeDisabled();
  });
});

describe('EditableProductTitle in the app shell', () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it('shows the new name in the sidebar after a rename', async () => {
    listProducts
      .mockResolvedValueOnce([echoDot, kindle])
      .mockResolvedValue([{ ...echoDot, productName: 'Kitchen speaker' }, kindle]);
    renameProduct.mockResolvedValue({ productId: 'p1', productName: 'Kitchen speaker' });
    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={['/products/p1/overview']}>
        <Routes>
          <Route element={<AppShell />}>
            <Route
              path="/products/:productId/overview"
              element={<EditableProductTitle product={echoDot} />}
            />
          </Route>
        </Routes>
      </MemoryRouter>,
    );
    const sidebar = screen.getByRole('navigation', { name: 'Saved products' });
    expect(await within(sidebar).findByRole('link', { name: 'Echo Dot' })).toBeInTheDocument();

    const input = await openRename(user);
    await typeName(user, input, 'Kitchen speaker');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    expect(
      await within(sidebar).findByRole('link', { name: 'Kitchen speaker' }),
    ).toBeInTheDocument();
    expect(within(sidebar).queryByRole('link', { name: 'Echo Dot' })).not.toBeInTheDocument();
    expect(within(sidebar).getByRole('link', { name: 'Kindle' })).toBeInTheDocument();
  });
});
