import { useEffect, useState } from 'react';
import type { ShortenUrlResponse } from '../types/api';

interface ResultBannerProps {
  result: ShortenUrlResponse;
  onDismiss: () => void;
}

export function ResultBanner({ result, onDismiss }: ResultBannerProps) {
  const [copied, setCopied] = useState(false);
  const [copyFailed, setCopyFailed] = useState(false);

  useEffect(() => {
    if (!copied && !copyFailed) {
      return;
    }

    const timeoutId = setTimeout(() => {
      setCopied(false);
      setCopyFailed(false);
    }, 2000);

    return () => clearTimeout(timeoutId);
  }, [copied, copyFailed]);

  const copy = async () => {
    setCopyFailed(false);
    try {
      await navigator.clipboard.writeText(result.shortUrl);
      setCopied(true);
    } catch {
      setCopied(false);
      setCopyFailed(true);
    }
  };

  return (
    <div className="result-banner" role="status">
      <div className="result-banner__inner">
        <div className="result-banner__content">
          <span className="result-banner__label">Your short URL</span>
          <a
            href={result.shortUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="result-banner__url"
          >
            {result.shortUrl}
          </a>
        </div>
        <div className="result-banner__actions">
          <button className="btn-secondary" onClick={copy} aria-label="Copy short URL">
            {copied ? 'Copied!' : copyFailed ? 'Copy failed' : 'Copy'}
          </button>
          <button className="btn-ghost" onClick={onDismiss} aria-label="Dismiss">
            ✕
          </button>
        </div>
      </div>
    </div>
  );
}
