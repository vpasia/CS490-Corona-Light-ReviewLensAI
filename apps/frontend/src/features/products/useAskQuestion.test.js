import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiError } from '@/lib/api.js';

import { askQuestion, clearQaHistory, listQaHistory } from './productsApi.js';
import { useAskQuestion } from './useAskQuestion.js';

vi.mock('@/lib/firebase.js', () => ({ auth: {} }));
vi.mock('firebase/auth', () => ({ signOut: vi.fn() }));
vi.mock('./productsApi.js');

function deferred() {
  let resolve;
  const promise = new Promise((r) => {
    resolve = r;
  });
  return { promise, resolve };
}

describe('useAskQuestion', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    listQaHistory.mockResolvedValue({ data: [], count: 0, nextCursor: null });
  });

  it('loads saved exchanges for the selected analysis after reopening', async () => {
    listQaHistory.mockResolvedValue({
      data: [{ exchangeId: 'e1', question: 'Old Q', answer: 'Old A' }],
      count: 1,
      nextCursor: null,
    });
    const { result } = renderHook(() => useAskQuestion('p1'));
    await act(async () => {});
    expect(result.current.history).toMatchObject([{ question: 'Old Q', answer: 'Old A' }]);
  });
  it('keeps readable exchanges when a later history refresh fails', async () => {
    listQaHistory
      .mockResolvedValueOnce({
        data: [{ exchangeId: 'e1', question: 'Q', answer: 'A' }],
        nextCursor: null,
      })
      .mockRejectedValueOnce(new Error('offline'));
    const { result } = renderHook(() => useAskQuestion('p1'));
    await act(async () => {});
    await act(() => result.current.reloadHistory());
    expect(result.current.history).toHaveLength(1);
    expect(result.current.historyStatus).toBe('error');
  });

  it('starts idle', () => {
    const { result } = renderHook(() => useAskQuestion('p1'));
    expect(result.current.status).toBe('idle');
    expect(result.current.answer).toBe('');
  });

  it('sends the trimmed question for the active product and shows the answer', async () => {
    askQuestion.mockResolvedValue({ answer: 'Battery life is the top complaint.' });
    const { result } = renderHook(() => useAskQuestion('p1'));

    await act(() => result.current.ask('  What do people dislike?  '));

    expect(askQuestion).toHaveBeenCalledWith('p1', 'What do people dislike?');
    expect(result.current.status).toBe('success');
    expect(result.current.question).toBe('What do people dislike?');
    expect(result.current.answer).toBe('Battery life is the top complaint.');
  });

  it('shows loading while waiting', async () => {
    const pending = deferred();
    askQuestion.mockReturnValue(pending.promise);
    const { result } = renderHook(() => useAskQuestion('p1'));

    let call;
    act(() => {
      call = result.current.ask('Is it loud?');
    });
    expect(result.current.status).toBe('loading');

    await act(async () => {
      pending.resolve({ answer: 'No.' });
      await call;
    });
    expect(result.current.status).toBe('success');
  });

  it('does not send a blank question', async () => {
    const { result } = renderHook(() => useAskQuestion('p1'));

    let sent;
    await act(async () => {
      sent = await result.current.ask('   ');
    });

    expect(sent).toBe(false);
    expect(askQuestion).not.toHaveBeenCalled();
    expect(result.current.status).toBe('idle');
  });

  it('shows the server message on an API error', async () => {
    askQuestion.mockRejectedValue(
      new ApiError({ status: 409, code: 'NO_REVIEWS', message: 'Import reviews first.' }),
    );
    const { result } = renderHook(() => useAskQuestion('p1'));

    await act(() => result.current.ask('Any complaints?'));

    expect(result.current.status).toBe('error');
    expect(result.current.errorMessage).toBe('Import reviews first.');
  });

  it('shows a generic message on an unexpected error', async () => {
    askQuestion.mockRejectedValue(new Error('socket hang up'));
    const { result } = renderHook(() => useAskQuestion('p1'));

    await act(() => result.current.ask('Any complaints?'));

    expect(result.current.errorMessage).toBe(
      "We couldn't get an answer right now. Please try again.",
    );
  });

  it('clears the old answer when the product changes (S2-018)', async () => {
    askQuestion.mockResolvedValue({ answer: 'Answer about A' });
    const { result, rerender } = renderHook(({ id }) => useAskQuestion(id), {
      initialProps: { id: 'productA' },
    });

    await act(() => result.current.ask('Question about A'));
    expect(result.current.answer).toBe('Answer about A');

    rerender({ id: 'productB' });

    expect(result.current.status).toBe('idle');
    expect(result.current.answer).toBe('');
  });

  it('sends new questions to the new product after a switch (S2-018)', async () => {
    askQuestion.mockResolvedValue({ answer: 'ok' });
    const { result, rerender } = renderHook(({ id }) => useAskQuestion(id), {
      initialProps: { id: 'productA' },
    });

    rerender({ id: 'productB' });
    await act(() => result.current.ask('Anything?'));

    expect(askQuestion).toHaveBeenLastCalledWith('productB', 'Anything?');
  });

  it('ignores a late answer for the previous product (S2-019)', async () => {
    const slowA = deferred();
    askQuestion.mockReturnValueOnce(slowA.promise);
    const { result, rerender } = renderHook(({ id }) => useAskQuestion(id), {
      initialProps: { id: 'productA' },
    });

    let call;
    act(() => {
      call = result.current.ask('Question about A');
    });
    rerender({ id: 'productB' });

    await act(async () => {
      slowA.resolve({ answer: 'Answer about A' });
      await call;
    });

    expect(result.current.status).toBe('idle');
    expect(result.current.answer).toBe('');
  });

  it('ignores a late answer after the workspace unmounts', async () => {
    const slow = deferred();
    askQuestion.mockReturnValue(slow.promise);
    const { result, unmount } = renderHook(() => useAskQuestion('p1'));
    let call;
    act(() => {
      call = result.current.ask('Q');
    });
    unmount();
    await act(async () => {
      slow.resolve({ answer: 'A' });
      await call;
    });
    expect(listQaHistory).toHaveBeenCalledTimes(1);
  });

  it('ignores a late answer even after switching back to the same product (S2-019)', async () => {
    const slowA = deferred();
    askQuestion.mockReturnValueOnce(slowA.promise);
    const { result, rerender } = renderHook(({ id }) => useAskQuestion(id), {
      initialProps: { id: 'productA' },
    });

    let call;
    act(() => {
      call = result.current.ask('Old question');
    });
    rerender({ id: 'productB' });
    rerender({ id: 'productA' });

    await act(async () => {
      slowA.resolve({ answer: 'Stale answer' });
      await call;
    });

    expect(result.current.answer).toBe('');
  });

  it('keeps only the newest answer when two questions overlap', async () => {
    const first = deferred();
    const second = deferred();
    askQuestion.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);
    const { result } = renderHook(() => useAskQuestion('p1'));

    let call1;
    let call2;
    act(() => {
      call1 = result.current.ask('First');
    });
    act(() => {
      call2 = result.current.ask('Second');
    });

    await act(async () => {
      second.resolve({ answer: 'Second answer' });
      await call2;
      first.resolve({ answer: 'First answer' });
      await call1;
    });

    expect(result.current.answer).toBe('Second answer');
  });

  it('reset clears the answer', async () => {
    askQuestion.mockResolvedValue({ answer: 'Something' });
    const { result } = renderHook(() => useAskQuestion('p1'));

    await act(() => result.current.ask('Q'));
    act(() => result.current.reset());

    expect(result.current.status).toBe('idle');
    expect(result.current.answer).toBe('');
  });

  it('keeps the supporting evidence and matching review IDs from the answer (S3-013, S3-014)', async () => {
    const evidence = [{ reviewId: 'r1', rating: 2, theme: 'Battery', excerpt: 'died fast' }];
    askQuestion.mockResolvedValue({ answer: 'A', evidence, matchingReviewIds: ['r1', 'r2'] });
    const { result } = renderHook(() => useAskQuestion('p1'));

    await act(() => result.current.ask('Q'));

    expect(result.current.evidence).toEqual(evidence);
    expect(result.current.matchingReviewIds).toEqual(['r1', 'r2']);
  });

  it('uses empty lists when an answer has no evidence (S3-013, S3-014)', async () => {
    askQuestion.mockResolvedValue({ answer: 'Out of scope', outOfScope: true });
    const { result } = renderHook(() => useAskQuestion('p1'));

    await act(() => result.current.ask('Q'));

    expect(result.current.evidence).toEqual([]);
    expect(result.current.matchingReviewIds).toEqual([]);
  });

  it('clears saved history and the current answer after successful deletion', async () => {
    listQaHistory.mockResolvedValue({
      data: [{ exchangeId: 'e1', question: 'Old question', answer: 'Old answer' }],
      nextCursor: null,
    });
    askQuestion.mockResolvedValue({ answer: 'Current answer' });
    clearQaHistory.mockResolvedValue({});

    const { result } = renderHook(() => useAskQuestion('p1'));

    await act(async () => {});

    await act(async () => {
      await result.current.ask('Current question');
    });

    expect(result.current.answer).toBe('Current answer');

    let succeeded;
    await act(async () => {
      succeeded = await result.current.clearHistory();
    });

    expect(succeeded).toBe(true);
    expect(clearQaHistory).toHaveBeenCalledWith('p1');
    expect(result.current.history).toEqual([]);
    expect(result.current.historyStatus).toBe('ready');
    expect(result.current.status).toBe('idle');
    expect(result.current.question).toBe('');
    expect(result.current.answer).toBe('');
  });

  it('preserves history and the current answer when deletion fails', async () => {
    listQaHistory.mockResolvedValue({
      data: [{ exchangeId: 'e1', question: 'Old question', answer: 'Old answer' }],
      nextCursor: null,
    });
    askQuestion.mockResolvedValue({ answer: 'Current answer' });
    clearQaHistory.mockRejectedValue(new Error('Deletion failed'));

    const { result } = renderHook(() => useAskQuestion('p1'));

    await act(async () => {});

    await act(async () => {
      await result.current.ask('Current question');
    });

    let succeeded;
    await act(async () => {
      succeeded = await result.current.clearHistory();
    });

    expect(succeeded).toBe(false);
    expect(result.current.history).toEqual([
      { exchangeId: 'e1', question: 'Old question', answer: 'Old answer' },
    ]);
    expect(result.current.question).toBe('Current question');
    expect(result.current.answer).toBe('Current answer');
  });
});
