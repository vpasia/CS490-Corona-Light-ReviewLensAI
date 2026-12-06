import { useCallback, useEffect, useRef, useState } from 'react';

import { ApiError } from '@/lib/api';

import { askQuestion, clearQaHistory, listQaHistory } from './productsApi.js';

const ASK_ERROR_MESSAGE = "We couldn't get an answer right now. Please try again.";
const IDLE_STATE = {
  status: 'idle',
  question: '',
  answer: '',
  evidence: [],
  matchingReviewIds: [],
  errorMessage: '',
};

async function fetchAllHistory(productId) {
  const history = [];
  let cursor = null;
  do {
    const response = await listQaHistory(productId, cursor);
    history.push(...(response?.data ?? []));
    cursor = response?.nextCursor ?? null;
  } while (cursor);
  return history;
}

export function useAskQuestion(productId) {
  const [state, setState] = useState({ ...IDLE_STATE, productId });
  const latestRequest = useRef(0);
  const historyRequest = useRef(0);
  const [historyState, setHistoryState] = useState({ productId, status: 'loading', history: [] });

  const reloadHistory = useCallback(async () => {
    const requestId = ++historyRequest.current;
    setHistoryState((old) => ({
      productId,
      status: 'loading',
      history: old.productId === productId ? old.history : [],
    }));
    try {
      const history = await fetchAllHistory(productId);
      if (historyRequest.current !== requestId) return;
      setHistoryState({ productId, status: 'ready', history });
    } catch {
      if (historyRequest.current !== requestId) return;
      setHistoryState((old) => ({
        productId,
        status: 'error',
        history: old.productId === productId ? old.history : [],
      }));
    }
  }, [productId]);

  useEffect(() => {
    latestRequest.current += 1;
    const requestId = ++historyRequest.current;
    fetchAllHistory(productId).then(
      (history) => {
        if (historyRequest.current === requestId)
          setHistoryState({ productId, status: 'ready', history });
      },
      () => {
        if (historyRequest.current === requestId)
          setHistoryState({ productId, status: 'error', history: [] });
      },
    );
    return () => {
      historyRequest.current += 1;
      latestRequest.current += 1;
    };
  }, [productId]);

  const ask = useCallback(
    async (rawQuestion) => {
      const question = typeof rawQuestion === 'string' ? rawQuestion.trim() : '';
      if (!question) {
        return false;
      }

      latestRequest.current += 1;
      const requestId = latestRequest.current;
      setState({ ...IDLE_STATE, productId, status: 'loading', question });

      try {
        const result = await askQuestion(productId, question);
        if (latestRequest.current !== requestId) {
          return false;
        }
        const answer = typeof result?.answer === 'string' ? result.answer : '';
        const evidence = Array.isArray(result?.evidence) ? result.evidence : [];
        const matchingReviewIds = Array.isArray(result?.matchingReviewIds)
          ? result.matchingReviewIds
          : [];
        setState({
          ...IDLE_STATE,
          productId,
          status: 'success',
          question,
          answer,
          evidence,
          matchingReviewIds,
        });
        void reloadHistory();
        return true;
      } catch (error) {
        if (latestRequest.current !== requestId) {
          return false;
        }
        setState({
          ...IDLE_STATE,
          productId,
          status: 'error',
          question,
          errorMessage: error instanceof ApiError ? error.message : ASK_ERROR_MESSAGE,
        });
        return false;
      }
    },
    [productId, reloadHistory],
  );

  const reset = useCallback(() => {
    latestRequest.current += 1;
    setState({ ...IDLE_STATE, productId });
  }, [productId]);

  const clearHistory = useCallback(async () => {
    try {
      await clearQaHistory(productId);

      latestRequest.current += 1;
      historyRequest.current += 1;

      setState({ ...IDLE_STATE, productId });
      setHistoryState({ productId, status: 'ready', history: [] });

      return true;
    } catch {
      return false;
    }
  }, [productId]);

  const current = state.productId === productId ? state : IDLE_STATE;

  return {
    status: current.status,
    question: current.question,
    answer: current.answer,
    errorMessage: current.errorMessage,
    evidence: current.evidence,
    matchingReviewIds: current.matchingReviewIds,
    history: historyState.productId === productId ? historyState.history : [],
    historyStatus: historyState.productId === productId ? historyState.status : 'loading',
    reloadHistory,
    ask,
    reset,
    clearHistory,
  };
}
