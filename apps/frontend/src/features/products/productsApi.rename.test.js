import { beforeEach, describe, expect, it, vi } from 'vitest';

import { apiRequest } from '../../lib/api.js';

import { renameProduct } from './productsApi.js';

vi.mock('../../lib/api.js', async (importOriginal) => ({
  ...(await importOriginal()),
  apiRequest: vi.fn(),
}));
vi.mock('@/lib/firebase.js', () => ({ auth: {} }));
vi.mock('firebase/auth', () => ({ signOut: vi.fn() }));

describe('renameProduct', () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it('sends a PATCH with only the new name and returns the result', async () => {
    apiRequest.mockResolvedValue({ data: { productId: 'p 1', productName: 'New name' } });

    await expect(renameProduct('p 1', 'New name')).resolves.toEqual({
      productId: 'p 1',
      productName: 'New name',
    });
    expect(apiRequest).toHaveBeenCalledWith('/api/products/p%201', {
      method: 'PATCH',
      body: { productName: 'New name' },
    });
  });

  it('returns null when the response has no data', async () => {
    apiRequest.mockResolvedValue({});

    await expect(renameProduct('p1', 'New name')).resolves.toBeNull();
  });
});
