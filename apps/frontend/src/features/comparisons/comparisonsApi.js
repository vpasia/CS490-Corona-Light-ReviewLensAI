import { apiRequest } from '@/lib/api.js';

export async function createComparison({ name, firstAnalysisId, secondAnalysisId }) {
  const response = await apiRequest('/api/comparisons', {
    method: 'POST',
    body: { name, firstAnalysisId, secondAnalysisId },
  });
  return response.data;
}

export async function listComparisons() {
  const response = await apiRequest('/api/comparisons');
  return Array.isArray(response?.data) ? response.data : [];
}

export async function getComparison(comparisonId) {
  const response = await apiRequest(`/api/comparisons/${encodeURIComponent(comparisonId)}`);
  return response?.data ?? null;
}

export async function deleteComparison(comparisonId) {
  await apiRequest(`/api/comparisons/${encodeURIComponent(comparisonId)}`, { method: 'DELETE' });
}
