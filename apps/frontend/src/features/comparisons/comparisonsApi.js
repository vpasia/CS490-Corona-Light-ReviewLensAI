import { apiRequest } from '@/lib/api.js';

export async function createComparison({ name, firstAnalysisId, secondAnalysisId }) {
  const response = await apiRequest('/api/comparisons', {
    method: 'POST',
    body: { name, firstAnalysisId, secondAnalysisId },
  });
  return response.data;
}
