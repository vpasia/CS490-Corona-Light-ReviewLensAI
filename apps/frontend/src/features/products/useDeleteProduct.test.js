import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiError } from '@/lib/api.js';

import { deleteProduct } from './productsApi.js';
import { useDeleteProduct } from './useDeleteProduct.js';

vi.mock('@/lib/firebase.js', () => ({ auth: {} }));
vi.mock('firebase/auth', () => ({ signOut: vi.fn() }));
vi.mock('./productsApi.js');

describe('useDeleteProduct', () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it('deletes the product and reports success', async () => {
    deleteProduct.mockResolvedValue({ productId: 'p1' });
    const { result } = renderHook(() => useDeleteProduct());

    let deleted;
    await act(async () => {
      deleted = await result.current.remove('p1');
    });

    expect(deleted).toBe(true);
    expect(deleteProduct).toHaveBeenCalledWith('p1');
    expect(result.current.status).toBe('idle');
    expect(result.current.errorMessage).toBe('');
  });

  it('is loading while the request is running', async () => {
    let finish;
    deleteProduct.mockReturnValue(
      new Promise((resolve) => {
        finish = resolve;
      }),
    );
    const { result } = renderHook(() => useDeleteProduct());

    let call;
    act(() => {
      call = result.current.remove('p1');
    });
    expect(result.current.status).toBe('loading');

    await act(async () => {
      finish({ productId: 'p1' });
      await call;
    });
    expect(result.current.status).toBe('idle');
  });

  it('shows the server message when the delete is refused', async () => {
    deleteProduct.mockRejectedValue(
      new ApiError({
        status: 409,
        code: 'INGESTION_IN_PROGRESS',
        message: 'Wait for the current review import to finish before deleting this product.',
      }),
    );
    const { result } = renderHook(() => useDeleteProduct());

    let deleted;
    await act(async () => {
      deleted = await result.current.remove('p1');
    });

    expect(deleted).toBe(false);
    expect(result.current.status).toBe('error');
    expect(result.current.errorMessage).toBe(
      'Wait for the current review import to finish before deleting this product.',
    );
  });

  it('hides technical details of an unexpected failure and can be reset', async () => {
    deleteProduct.mockRejectedValue(new Error('TypeError: boom'));
    const { result } = renderHook(() => useDeleteProduct());

    await act(async () => {
      await result.current.remove('p1');
    });
    expect(result.current.errorMessage).toBe(
      'We couldn\u2019t delete that product right now. Please try again.',
    );
    expect(result.current.errorMessage).not.toMatch(/TypeError/);

    act(() => result.current.reset());
    expect(result.current.status).toBe('idle');
    expect(result.current.errorMessage).toBe('');
  });
});
