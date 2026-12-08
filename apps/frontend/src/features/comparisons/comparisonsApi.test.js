import { beforeEach, expect, it, vi } from 'vitest';

import { apiRequest } from '../../lib/api.js';

import { deleteComparison, getComparison, listComparisons } from './comparisonsApi.js';

vi.mock('../../lib/api.js', async (importOriginal) => ({
  ...(await importOriginal()),
  apiRequest: vi.fn(),
}));
vi.mock('@/lib/firebase.js', () => ({ auth: {} }));
vi.mock('firebase/auth', () => ({ signOut: vi.fn() }));

beforeEach(() => {
  vi.resetAllMocks();
});

it('lists my saved comparisons', async () => {
  apiRequest.mockResolvedValue({ data: [{ comparisonId: 'C1', name: 'Pair' }] });
  await expect(listComparisons()).resolves.toEqual([{ comparisonId: 'C1', name: 'Pair' }]);
  expect(apiRequest).toHaveBeenCalledWith('/api/comparisons');
});

it('returns an empty list when the response has no data', async () => {
  apiRequest.mockResolvedValue({});
  await expect(listComparisons()).resolves.toEqual([]);
});

it('gets one comparison with an encoded ID', async () => {
  apiRequest.mockResolvedValue({ data: { comparisonId: 'C 1', name: 'Pair' } });
  await expect(getComparison('C 1')).resolves.toEqual({ comparisonId: 'C 1', name: 'Pair' });
  expect(apiRequest).toHaveBeenCalledWith('/api/comparisons/C%201');
});

it('deletes one comparison with an encoded ID', async () => {
  await deleteComparison('C 1');
  expect(apiRequest).toHaveBeenCalledWith('/api/comparisons/C%201', { method: 'DELETE' });
});
