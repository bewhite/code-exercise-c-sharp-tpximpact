import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import App from './App';
import { useUrlShortener } from './hooks/useUrlShortener';
import type { ShortenUrlResponse, UrlListItem } from './types/api';

vi.mock('./hooks/useUrlShortener', () => ({
  useUrlShortener: vi.fn(),
}));

const urls: UrlListItem[] = [
  { alias: 'abc', fullUrl: 'https://example.com', shortUrl: 'http://localhost:8080/abc' },
];
const result: ShortenUrlResponse = {
  alias: 'new',
  fullUrl: 'https://new.example',
  shortUrl: 'http://localhost:8080/new',
};

const shorten = vi.fn().mockResolvedValue(undefined);
const deleteUrl = vi.fn().mockResolvedValue(undefined);
const changePage = vi.fn();
const clearLastCreated = vi.fn();

function setHookState(overrides: Partial<ReturnType<typeof useUrlShortener>> = {}) {
  vi.mocked(useUrlShortener).mockReturnValue({
    urls,
    page: 1,
    numPages: 1,
    loading: false,
    busy: false,
    error: null,
    lastCreated: null,
    shorten,
    deleteUrl,
    changePage,
    clearLastCreated,
    ...overrides,
  });
}

describe('App', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setHookState();
  });

  it('renders the form and URL list using hook data', () => {
    render(<App />);

    expect(screen.getByRole('heading', { name: /shorten a url/i })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /all shortened urls/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: urls[0].shortUrl })).toBeInTheDocument();
  });

  it('shows an error and the latest shortened result when present', () => {
    setHookState({ error: 'Network unavailable', lastCreated: result });
    render(<App />);

    expect(screen.getByRole('alert')).toHaveTextContent('Network unavailable');
    expect(screen.getByRole('link', { name: result.shortUrl })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /dismiss/i }));
    expect(clearLastCreated).toHaveBeenCalledOnce();
  });

  it('passes deletion and page-change interactions to the hook', () => {
    setHookState({ numPages: 2 });
    render(<App />);

    fireEvent.click(screen.getByRole('button', { name: /delete/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Go to page 2' }));

    expect(deleteUrl).toHaveBeenCalledWith('abc');
    expect(changePage).toHaveBeenCalledWith(2);
  });

  it('disables form and table actions while the hook is busy', () => {
    setHookState({ busy: true });
    render(<App />);

    expect(screen.getByRole('button', { name: /shorten url/i })).toBeDisabled();
    expect(screen.getByRole('button', { name: /delete/i })).toBeDisabled();
  });
});
