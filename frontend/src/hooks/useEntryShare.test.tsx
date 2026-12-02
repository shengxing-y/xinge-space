import { act, renderHook, waitFor } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { useEntryShare } from './useEntryShare';
it('a late failure from an older copy cannot replace a newer success', async () => {
  let rejectFirst: (reason: Error) => void = () => {};
  const first = new Promise<void>((_resolve, reject) => { rejectFirst = reject; });
  const writeText = vi.fn().mockReturnValueOnce(first).mockResolvedValueOnce(undefined);
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
  const { result } = renderHook(() => useEntryShare('page', 'home'));
  let oldRequest: Promise<void>;
  act(() => { oldRequest = result.current.copy(); });
  await act(async () => { await result.current.copy(); });
  await waitFor(() => expect(result.current.message).toContain('已复制'));
  await act(async () => { rejectFirst(new Error('late denied')); await oldRequest!; });
  expect(result.current.fallback).toBe('');
  expect(result.current.message).toContain('已复制');
});
