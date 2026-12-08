import { useCallback, useEffect, useState } from 'react';

import { ApiError } from '@/lib/api.js';

import { listComparisons } from './comparisonsApi.js';

const LOAD_ERROR_MESSAGE = 'We couldn’t load your comparisons right now. Please try again.';

export function useComparisons() {
  const [state, setState] = useState({ status: 'loading', comparisons: [], errorMessage: '' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let ignore = false;

    listComparisons()
      .then((comparisons) => {
        if (!ignore) {
          setState({ status: 'ready', comparisons, errorMessage: '' });
        }
      })
      .catch((error) => {
        if (!ignore) {
          setState({
            status: 'error',
            comparisons: [],
            errorMessage: error instanceof ApiError ? error.message : LOAD_ERROR_MESSAGE,
          });
        }
      });

    return () => {
      ignore = true;
    };
  }, [attempt]);

  // retry shows the loading skeleton again; refresh quietly reloads the list after a save.
  const retry = useCallback(() => {
    setState({ status: 'loading', comparisons: [], errorMessage: '' });
    setAttempt((current) => current + 1);
  }, []);
  const refresh = useCallback(() => setAttempt((current) => current + 1), []);

  return { ...state, retry, refresh };
}
