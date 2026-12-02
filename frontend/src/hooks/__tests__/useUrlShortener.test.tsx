import { StrictMode, type ReactNode } from 'react';
import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from '../../services/api';
import { useUrlShortener } from '../useUrlShortener';
import type { PagedUrlListResponse, ShortenUrlResponse } from '../../types/api';

vi.mock('../../services/api', () => ({
  api: {
    listAll: vi.fn(),
    shorten: vi.fn(),
    delete: vi.fn(),
  },
}));

const pageOne: PagedUrlListResponse = {
  urls: [{ alias: 'first', fullUrl: 'https://first.example', shortUrl: 'http://localhost/first' }],
  numPages: 2,
};
const pageTwo: PagedUrlListResponse = {
  urls: [{ alias: 'second', fullUrl: 'https://second.example', shortUrl: 'http://localhost/second' }],
  numPages: 2,
};
const StrictModeWrapper = ({ children }: { children: ReactNode }) => (
  <StrictMode>{children}</StrictMode>
);

describe('useUrlShortener pagination', () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it('fetches the selected server page and updates its rows', async () => {
    vi.mocked(api.listAll).mockImplementation(async (pageNum = 1) =>
      pageNum === 1 ? pageOne : pageTwo,
    );
    const { result } = renderHook(() => useUrlShortener());

    await waitFor(() => expect(result.current.urls).toEqual(pageOne.urls));
    act(() => result.current.changePage(2));
    await waitFor(() => expect(result.current.urls).toEqual(pageTwo.urls));

    expect(api.listAll).toHaveBeenLastCalledWith(2, 10);
    expect(result.current.page).toBe(2);
    expect(result.current.numPages).toBe(2);
  });

  it('sets busy during page fetches and blocks mutations until they finish', async () => {
    let finishFetch!: (response: PagedUrlListResponse) => void;
    vi.mocked(api.listAll)
      .mockResolvedValueOnce(pageOne)
      .mockReturnValueOnce(new Promise((resolve) => {
        finishFetch = resolve;
      }));
    const { result } = renderHook(() => useUrlShortener());

    await waitFor(() => expect(result.current.busy).toBe(false));
    act(() => result.current.changePage(2));
    await waitFor(() => expect(result.current.busy).toBe(true));
    act(() => result.current.changePage(1));
    expect(result.current.page).toBe(2);

    await act(async () => result.current.shorten('https://blocked.example'));
    expect(api.shorten).not.toHaveBeenCalled();

    finishFetch(pageTwo);
    await waitFor(() => expect(result.current.busy).toBe(false));
    expect(result.current.urls).toEqual(pageTwo.urls);
  });

  it('sets an error and clears loading and busy when fetching a page fails', async () => {
    vi.mocked(api.listAll).mockRejectedValue(new Error('List request failed'));
    const { result } = renderHook(() => useUrlShortener());

    await waitFor(() => expect(result.current.error).toBe('List request failed'));

    expect(result.current.loading).toBe(false);
    expect(result.current.busy).toBe(false);
  });

  it('ignores invalid page numbers and the currently selected page', async () => {
    vi.mocked(api.listAll).mockResolvedValue(pageOne);
    const { result } = renderHook(() => useUrlShortener());
    await waitFor(() => expect(result.current.loading).toBe(false));

    act(() => {
      result.current.changePage(0);
      result.current.changePage(3);
      result.current.changePage(1);
    });

    expect(result.current.page).toBe(1);
    expect(api.listAll).toHaveBeenCalledTimes(1);
  });

  it('refreshes the current page after deleting one of several rows', async () => {
    const pageWithTwoRows: PagedUrlListResponse = {
      urls: [
        ...pageOne.urls,
        { alias: 'another', fullUrl: 'https://another.example', shortUrl: 'http://localhost/another' },
      ],
      numPages: 1,
    };
    const refreshedPage: PagedUrlListResponse = { urls: [pageOne.urls[0]], numPages: 1 };
    vi.mocked(api.listAll)
      .mockResolvedValueOnce(pageWithTwoRows)
      .mockResolvedValueOnce(refreshedPage);
    vi.mocked(api.delete).mockResolvedValue(undefined);
    const { result } = renderHook(() => useUrlShortener());
    await waitFor(() => expect(result.current.urls).toEqual(pageWithTwoRows.urls));

    await act(async () => result.current.deleteUrl('another'));

    expect(api.listAll).toHaveBeenCalledTimes(2);
    expect(api.listAll).toHaveBeenLastCalledWith(1, 10);
    expect(result.current.urls).toEqual(refreshedPage.urls);
  });

  it('returns to the previous page when deleting the only row on the last page', async () => {
    vi.mocked(api.listAll).mockImplementation(async (pageNum = 1) =>
      pageNum === 1 ? pageOne : pageTwo,
    );
    vi.mocked(api.delete).mockResolvedValue(undefined);
    const { result } = renderHook(() => useUrlShortener());

    await waitFor(() => expect(result.current.urls).toEqual(pageOne.urls));
    act(() => result.current.changePage(2));
    await waitFor(() => expect(result.current.urls).toEqual(pageTwo.urls));

    await act(async () => result.current.deleteUrl('second'));
    await waitFor(() => expect(result.current.page).toBe(1));
    await waitFor(() => expect(api.listAll).toHaveBeenLastCalledWith(1, 10));
  });

  it('returns to page one after shortening from another page and clears the result on request', async () => {
    vi.mocked(api.listAll).mockImplementation(async (pageNum = 1) =>
      pageNum === 1 ? pageOne : pageTwo,
    );
    const created: ShortenUrlResponse = {
      alias: 'created',
      fullUrl: 'https://created.example',
      shortUrl: 'http://localhost/created',
    };
    vi.mocked(api.shorten).mockResolvedValue(created);
    const { result } = renderHook(() => useUrlShortener());
    await waitFor(() => expect(result.current.urls).toEqual(pageOne.urls));
    act(() => result.current.changePage(2));
    await waitFor(() => expect(result.current.urls).toEqual(pageTwo.urls));

    await act(async () => result.current.shorten(created.fullUrl));
    await waitFor(() => expect(result.current.page).toBe(1));
    await waitFor(() => expect(api.listAll).toHaveBeenLastCalledWith(1, 10));
    expect(result.current.lastCreated).toEqual(created);

    act(() => result.current.clearLastCreated());
    expect(result.current.lastCreated).toBeNull();
  });

  it('keeps the newest page response when an older request resolves later', async () => {
    let finishFirstRequest!: (response: PagedUrlListResponse) => void;
    vi.mocked(api.listAll)
      .mockReturnValueOnce(new Promise((resolve) => {
        finishFirstRequest = resolve;
      }))
      .mockResolvedValueOnce(pageTwo);
    const { result } = renderHook(() => useUrlShortener(), { wrapper: StrictModeWrapper });

    await waitFor(() => expect(result.current.urls).toEqual(pageTwo.urls));
    finishFirstRequest(pageOne);
    await waitFor(() => expect(result.current.busy).toBe(false));

    expect(result.current.urls).toEqual(pageTwo.urls);
  });

  it('sets the API error when deleting a URL fails', async () => {
    vi.mocked(api.listAll).mockResolvedValue(pageOne);
    vi.mocked(api.delete).mockRejectedValue(new Error('Delete failed'));
    const { result } = renderHook(() => useUrlShortener());
    await waitFor(() => expect(result.current.urls).toEqual(pageOne.urls));

    await act(async () => result.current.deleteUrl('first'));

    expect(result.current.error).toBe('Delete failed');
    expect(result.current.busy).toBe(false);
  });

  it('uses the fallback error message when delete rejects with a non-Error value', async () => {
    vi.mocked(api.listAll).mockResolvedValue(pageOne);
    vi.mocked(api.delete).mockRejectedValue('unexpected failure');
    const { result } = renderHook(() => useUrlShortener());
    await waitFor(() => expect(result.current.urls).toEqual(pageOne.urls));

    await act(async () => result.current.deleteUrl('first'));

    expect(result.current.error).toBe('Failed to delete URL.');
  });

  it('exposes busy and ignores additional operations until the active mutation completes', async () => {
    vi.mocked(api.listAll).mockResolvedValue(pageOne);
    let finishShorten!: (response: ShortenUrlResponse) => void;
    vi.mocked(api.shorten).mockReturnValue(new Promise((resolve) => {
      finishShorten = resolve;
    }));
    const { result } = renderHook(() => useUrlShortener());
    await waitFor(() => expect(result.current.urls).toEqual(pageOne.urls));

    let firstOperation!: Promise<void>;
    act(() => {
      firstOperation = result.current.shorten('https://new.example');
    });

    expect(result.current.busy).toBe(true);
    await act(async () => {
      await result.current.shorten('https://duplicate.example');
      await result.current.deleteUrl('first');
    });
    expect(api.shorten).toHaveBeenCalledTimes(1);
    expect(api.delete).not.toHaveBeenCalled();

    finishShorten({
      alias: 'new',
      fullUrl: 'https://new.example',
      shortUrl: 'http://localhost/new',
    });
    await act(async () => firstOperation);

    expect(result.current.busy).toBe(false);
  });

  it('reports a failed shorten operation so the form can retain its values', async () => {
    vi.mocked(api.listAll).mockResolvedValue(pageOne);
    vi.mocked(api.shorten).mockRejectedValue(new Error('Network unavailable'));
    const { result } = renderHook(() => useUrlShortener());
    await waitFor(() => expect(result.current.busy).toBe(false));

    await act(async () => expect(result.current.shorten('https://example.com'))
      .rejects.toThrow('Network unavailable'));

    expect(result.current.error).toBe('Network unavailable');
  });

  it('uses the fallback error message when shorten rejects with a non-Error value', async () => {
    vi.mocked(api.listAll).mockResolvedValue(pageOne);
    vi.mocked(api.shorten).mockRejectedValue('unexpected failure');
    const { result } = renderHook(() => useUrlShortener());
    await waitFor(() => expect(result.current.busy).toBe(false));

    await act(async () => expect(result.current.shorten('https://example.com'))
      .rejects.toBe('unexpected failure'));

    expect(result.current.error).toBe('Failed to shorten URL.');
  });
});
