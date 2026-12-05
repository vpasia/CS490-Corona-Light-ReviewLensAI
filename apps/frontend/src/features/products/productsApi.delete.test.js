import { beforeEach, describe, expect, it, vi } from 'vitest';

import { apiRequest } from '../../lib/api.js';

import { deleteProduct } from './productsApi.js';

vi.mock('../../lib/api.js', async (importOriginal) => ({
  ...(await importOriginal()),
  apiRequest: vi.fn(),
}));
vi.mock('@/lib/firebase.js', () => ({ auth: {} }));
vi.mock('firebase/auth', () => ({ signOut: vi.fn() }));

describe('deleteProduct', () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it('sends a DELETE for that product and returns the deleted id', async () => {
    apiRequest.mockResolvedValue({ data: { productId: 'p 1' } });

    await expect(deleteProduct('p 1')).resolves.toEqual({ productId: 'p 1' });
    expect(apiRequest).toHaveBeenCalledWith('/api/products/p%201', { method: 'DELETE' });
  });

  it('returns null when the response has no data', async () => {
    apiRequest.mockResolvedValue({});

    await expect(deleteProduct('p1')).resolves.toBeNull();
  });
});
