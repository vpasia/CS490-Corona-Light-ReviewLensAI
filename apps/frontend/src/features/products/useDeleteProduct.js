import { useCallback, useState } from 'react';

import { ApiError } from '@/lib/api.js';

import { deleteProduct } from './productsApi.js';

const DELETE_ERROR_MESSAGE = 'We couldn\u2019t delete that product right now. Please try again.';
const IDLE_STATE = { status: 'idle', errorMessage: '' };

export function useDeleteProduct() {
  const [state, setState] = useState(IDLE_STATE);

  // Resolves true when the product was deleted, false when it failed (message is in the state).
  const remove = useCallback(async (productId) => {
    setState({ status: 'loading', errorMessage: '' });

    try {
      await deleteProduct(productId);
      setState(IDLE_STATE);
      return true;
    } catch (error) {
      setState({
        status: 'error',
        errorMessage: error instanceof ApiError ? error.message : DELETE_ERROR_MESSAGE,
      });
      return false;
    }
  }, []);

  const reset = useCallback(() => setState(IDLE_STATE), []);

  return { ...state, remove, reset };
}
