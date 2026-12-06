import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { getProduct } from './productsApi.js';
import { useProduct } from './useProduct.js';

vi.mock('@/lib/firebase.js', () => ({ auth: {} }));
vi.mock('firebase/auth', () => ({ signOut: vi.fn() }));
vi.mock('./productsApi.js');

describe('useProduct refresh', () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it('reloads the product in place without going back to loading', async () => {
    getProduct
      .mockResolvedValueOnce({ productId: 'p1', productName: 'Echo Dot' })
      .mockResolvedValueOnce({ productId: 'p1', productName: 'Kitchen speaker' });
    const { result } = renderHook(() => useProduct('p1'));
    await waitFor(() => expect(result.current.status).toBe('ready'));

    act(() => result.current.refresh());

    expect(result.current.status).toBe('ready');
    expect(result.current.product.productName).toBe('Echo Dot');
    await waitFor(() => expect(result.current.product.productName).toBe('Kitchen speaker'));
    expect(getProduct).toHaveBeenCalledTimes(2);
  });
});
