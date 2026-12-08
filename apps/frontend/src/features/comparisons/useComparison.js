import { useCallback, useEffect, useState } from 'react';

import { ApiError } from '@/lib/api.js';

import { getProduct, listReviews } from '../products/productsApi.js';
import { describeAnalysis } from './comparisonMetrics.js';
import { getComparison } from './comparisonsApi.js';

const LOADING = { status: 'loading', comparison: null, sides: [], errorMessage: '' };
const LOAD_ERROR_MESSAGE = 'We couldn’t load this comparison right now. Please try again.';

// Loads one analysis through the normal product endpoints, which check ownership again.
async function loadSide(analysisId) {
  if (analysisId == null) return { status: 'unavailable' };
  try {
    const product = await getProduct(analysisId);
    if (product.archived === true || product.archivedAt != null) {
      return { analysisId, status: 'unavailable' };
    }
    const dataset = await listReviews(analysisId);
    if (dataset.status !== 'ready' || dataset.reviews.length === 0) {
      return { analysisId, status: 'needsReviews', product, datasetStatus: dataset.status };
    }
    return {
      analysisId,
      status: 'ready',
      product,
      name: product.productName,
      metrics: describeAnalysis(dataset.reviews),
    };
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) {
      return { analysisId, status: 'unavailable' };
    }
    throw error;
  }
}

async function loadComparison(comparisonId) {
  let comparison;
  try {
    comparison = await getComparison(comparisonId);
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) {
      return { ...LOADING, status: 'notFound' };
    }
    return { ...LOADING, status: 'error', errorMessage: errorMessage(error) };
  }
  try {
    const sides = await Promise.all([
      loadSide(comparison.firstAnalysisId),
      loadSide(comparison.secondAnalysisId),
    ]);
    return { status: 'ready', comparison, sides, errorMessage: '' };
  } catch (error) {
    return { ...LOADING, status: 'error', errorMessage: errorMessage(error) };
  }
}

function errorMessage(error) {
  return error instanceof ApiError ? error.message : LOAD_ERROR_MESSAGE;
}

export function useComparison(comparisonId) {
  // Each result remembers which comparison and attempt it belongs to, so switching
  // comparisons or retrying shows the loading state until the new result arrives.
  const [result, setResult] = useState({ key: null, state: LOADING });
  const [attempt, setAttempt] = useState(0);
  const key = `${comparisonId}:${attempt}`;

  useEffect(() => {
    let ignore = false;

    loadComparison(comparisonId).then((next) => {
      if (!ignore) {
        setResult({ key: `${comparisonId}:${attempt}`, state: next });
      }
    });

    return () => {
      ignore = true;
    };
  }, [comparisonId, attempt]);

  const retry = useCallback(() => setAttempt((current) => current + 1), []);
  const state = result.key === key ? result.state : LOADING;

  return { ...state, retry };
}
