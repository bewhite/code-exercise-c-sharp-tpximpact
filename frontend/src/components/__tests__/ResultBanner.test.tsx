import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ResultBanner } from '../ResultBanner';
import type { ShortenUrlResponse } from '../../types/api';

const result: ShortenUrlResponse = {
  alias: 'abc',
  fullUrl: 'https://example.com/a/long/path',
  shortUrl: 'http://localhost:8080/abc',
};

describe('ResultBanner', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('renders the short URL as a link that opens safely in a new tab', () => {
    render(<ResultBanner result={result} onDismiss={vi.fn()} />);

    expect(screen.getByRole('status')).toHaveTextContent('Your short URL');
    const link = screen.getByRole('link', { name: result.shortUrl });
    expect(link).toHaveAttribute('href', result.shortUrl);
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', 'noopener noreferrer');
  });

  it('copies the short URL and briefly updates the button label', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText } });
    vi.useFakeTimers();
    render(<ResultBanner result={result} onDismiss={vi.fn()} />);

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /copy short url/i }));
      await Promise.resolve();
    });

    expect(writeText).toHaveBeenCalledWith(result.shortUrl);
    expect(screen.getByRole('button', { name: /copy short url/i })).toHaveTextContent('Copied!');

    act(() => vi.advanceTimersByTime(2000));
    expect(screen.getByRole('button', { name: /copy short url/i })).toHaveTextContent('Copy');
  });

  it('shows feedback when copying fails', async () => {
    const writeText = vi.fn().mockRejectedValue(new Error('Clipboard unavailable'));
    vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText } });
    vi.useFakeTimers();
    render(<ResultBanner result={result} onDismiss={vi.fn()} />);

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /copy short url/i }));
      await Promise.resolve();
    });

    expect(writeText).toHaveBeenCalledWith(result.shortUrl);
    expect(screen.getByRole('button', { name: /copy short url/i })).toHaveTextContent('Copy failed');

    act(() => vi.advanceTimersByTime(2000));
    expect(screen.getByRole('button', { name: /copy short url/i })).toHaveTextContent('Copy');
  });

  it('calls onDismiss when the dismiss button is clicked', () => {
    const onDismiss = vi.fn();
    render(<ResultBanner result={result} onDismiss={onDismiss} />);

    fireEvent.click(screen.getByRole('button', { name: /dismiss/i }));

    expect(onDismiss).toHaveBeenCalledOnce();
  });
});
