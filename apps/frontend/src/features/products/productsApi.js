import { apiRequest } from '../../lib/api.js';

export async function createProduct({ productName, amazonUrl }) {
  const response = await apiRequest('/api/products', {
    method: 'POST',
    body: { productName, amazonUrl },
  });
  return response?.data ?? null;
}

export async function listProducts() {
  const response = await apiRequest('/api/products');
  return response?.data ?? [];
}

export async function getProduct(productId) {
  const response = await apiRequest(`/api/products/${encodeURIComponent(productId)}`);
  return response?.data ?? null;
}

export async function copyAnalysis(productId, name) {
  const response = await apiRequest(`/api/products/${encodeURIComponent(productId)}/copies`, {
    method: 'POST',
    body: { name },
  });
  return response?.data ?? null;
}

export async function listReviews(productId) {
  const response = await apiRequest(`/api/products/${encodeURIComponent(productId)}/reviews`);
  return {
    reviews: response?.data ?? [],
    status: response?.status ?? 'notImported',
    summary: response?.summary ?? null,
    datasetVersion: response?.datasetVersion ?? null,
  };
}

export async function listIngestionRuns(productId) {
  const response = await apiRequest(
    `/api/products/${encodeURIComponent(productId)}/ingestion-runs`,
  );
  return response?.data ?? [];
}

export async function importReviews(productId, { refresh = false } = {}) {
  const response = await apiRequest(
    `/api/products/${encodeURIComponent(productId)}/import-reviews`,
    { method: 'POST', ...(refresh && { body: { refresh: true } }) },
  );
  return response?.data ?? null;
}

export async function askQuestion(productId, question) {
  const response = await apiRequest(`/api/products/${encodeURIComponent(productId)}/analyze`, {
    method: 'POST',
    body: { question },
  });
  return response?.data ?? null;
}

export async function listQaHistory(productId, cursor = null) {
  const path = `/api/products/${encodeURIComponent(productId)}/qa-history`;
  return apiRequest(cursor ? `${path}?cursor=${encodeURIComponent(cursor)}` : path);
}

export async function clearQaHistory(productId) {
  return apiRequest(
    `/api/products/${encodeURIComponent(productId)}/qa-history`,
    { method: 'DELETE' },
  );
}

export async function deleteProduct(productId) {
  const response = await apiRequest(`/api/products/${encodeURIComponent(productId)}`, {
    method: 'DELETE',
  });
  return response?.data ?? null;
}

export async function renameProduct(productId, productName) {
  const response = await apiRequest(`/api/products/${encodeURIComponent(productId)}`, {
    method: 'PATCH',
    body: { productName },
  });
  return response?.data ?? null;
}
