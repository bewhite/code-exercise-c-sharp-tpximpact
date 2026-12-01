import { useState, useCallback, useEffect, useRef } from 'react';
import { api } from '../services/api';
import type { ShortenUrlResponse, UrlListItem } from '../types/api';

const PAGE_SIZE = 10;

interface UseUrlShortenerReturn {
  urls: UrlListItem[];
  page: number;
  numPages: number;
  loading: boolean;
  busy: boolean;
  error: string | null;
  lastCreated: ShortenUrlResponse | null;
  shorten: (fullUrl: string, customAlias?: string) => Promise<void>;
  deleteUrl: (alias: string) => Promise<void>;
  changePage: (page: number) => void;
  clearLastCreated: () => void;
}

export function useUrlShortener(): UseUrlShortenerReturn {
  const [urls, setUrls] = useState<UrlListItem[]>([]);
  const [page, setPage] = useState(1);
  const [numPages, setNumPages] = useState(0);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastCreated, setLastCreated] = useState<ShortenUrlResponse | null>(null);
  const latestRequest = useRef(0);
  const busyRef = useRef(false);
  const activeOperations = useRef(0);

  const beginOperation = useCallback(() => {
    activeOperations.current += 1;
    busyRef.current = true;
    setBusy(true);
  }, []);

  const endOperation = useCallback(() => {
    activeOperations.current -= 1;
    busyRef.current = activeOperations.current > 0;
    setBusy(busyRef.current);
  }, []);

  const fetchPage = useCallback(async (pageNum: number) => {
    const requestId = ++latestRequest.current;
    beginOperation();
    setLoading(true);
    setError(null);
    try {
      const data = await api.listAll(pageNum, PAGE_SIZE);
      if (requestId === latestRequest.current) {
        setUrls(data.urls);
        setNumPages(data.numPages);
      }
    } catch (e) {
      if (requestId === latestRequest.current) {
        setError(e instanceof Error ? e.message : 'Failed to load URLs.');
      }
    } finally {
      if (requestId === latestRequest.current) {
        setLoading(false);
      }
      endOperation();
    }
  }, [beginOperation, endOperation]);

  useEffect(() => {
    void fetchPage(page);
  }, [fetchPage, page]);

  const changePage = useCallback((newPage: number) => {
    if (busyRef.current) {
      return;
    }

    setPage((currentPage) => {
      if (newPage < 1 || newPage > numPages || newPage === currentPage) {
        return currentPage;
      }
      return newPage;
    });
  }, [numPages]);

  const shorten = useCallback(async (fullUrl: string, customAlias?: string) => {
    if (busyRef.current) {
      return;
    }

    beginOperation();
    setError(null);
    setLastCreated(null);
    try {
      const result = await api.shorten({ fullUrl, customAlias: customAlias || undefined });
      setLastCreated(result);
      // New URLs are newest-first, so return to the first page after creation.
      if (page === 1) {
        await fetchPage(1);
      } else {
        setPage(1);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to shorten URL.');
      throw e;
    } finally {
      endOperation();
    }
  }, [beginOperation, endOperation, fetchPage, page]);

  const deleteUrl = useCallback(async (alias: string) => {
    if (busyRef.current) {
      return;
    }

    beginOperation();
    setError(null);
    try {
      await api.delete(alias);
      if (urls.length === 1 && page > 1) {
        setPage((currentPage) => currentPage - 1);
      } else {
        await fetchPage(page);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to delete URL.');
    } finally {
      endOperation();
    }
  }, [beginOperation, endOperation, fetchPage, page, urls.length]);

  const clearLastCreated = useCallback(() => setLastCreated(null), []);

  return {
    urls,
    page,
    numPages,
    loading,
    busy,
    error,
    lastCreated,
    shorten,
    deleteUrl,
    changePage,
    clearLastCreated,
  };
}
