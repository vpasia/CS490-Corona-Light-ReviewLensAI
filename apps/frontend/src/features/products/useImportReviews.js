import { useCallback, useState } from 'react';

import { ApiError } from '@/lib/api.js';

import { importReviews } from './productsApi.js';

const IMPORT_ERROR_MESSAGE = 'We couldn’t import reviews right now. Please try again.';
const IDLE_STATE = {
  status: 'idle',
  importedCount: null,
  refresh: false,
  reused: false,
  reviewCount: null,
  errorMessage: '',
};

function toCount(value) {
  return typeof value === 'number' ? value : null;
}

export function useImportReviews(productId) {
  const [state, setState] = useState(IDLE_STATE);

  const start = useCallback(
    async (refresh = false) => {
      setState({ ...IDLE_STATE, status: 'loading', refresh });

      try {
        const result = refresh
          ? await importReviews(productId, { refresh: true })
          : await importReviews(productId);
        setState({
          ...IDLE_STATE,
          status: 'success',
          refresh,
          importedCount: toCount(result?.savedCount),
          reused: result?.reused === true,
          reviewCount: toCount(result?.reviewCount),
        });
        return true;
      } catch (error) {
        setState({
          ...IDLE_STATE,
          status: 'error',
          refresh,
          errorMessage: error instanceof ApiError ? error.message : IMPORT_ERROR_MESSAGE,
        });
        return false;
      }
    },
    [productId],
  );

  return { ...state, start };
}
