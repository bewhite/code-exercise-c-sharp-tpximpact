import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { UrlTable } from '../UrlTable';
import type { UrlListItem } from '../../types/api';

const mockUrls: UrlListItem[] = [
  { alias: 'abc', fullUrl: 'https://example.com', shortUrl: 'http://localhost:8080/abc' },
  { alias: 'def', fullUrl: 'https://another.com/path', shortUrl: 'http://localhost:8080/def' },
];

describe('UrlTable', () => {
  const defaultProps = {
    page: 1,
    numPages: 1,
    onPageChange: vi.fn(),
  };

  it('shows empty state when there are no URLs', () => {
    render(<UrlTable {...defaultProps} urls={[]} onDelete={vi.fn()} />);
    expect(screen.getByText(/no shortened urls yet/i)).toBeInTheDocument();
  });

  it('shows loading state while URLs are being fetched', () => {
    render(<UrlTable {...defaultProps} urls={[]} onDelete={vi.fn()} loading />);

    expect(screen.getByRole('status')).toHaveTextContent(/loading urls/i);
    expect(screen.queryByText(/no shortened urls yet/i)).not.toBeInTheDocument();
  });

  it('renders a row for each URL', () => {
    render(<UrlTable {...defaultProps} urls={mockUrls} onDelete={vi.fn()} />);
    expect(screen.getByText('http://localhost:8080/abc')).toBeInTheDocument();
    expect(screen.getByText('http://localhost:8080/def')).toBeInTheDocument();
  });

  it('calls onDelete with the alias when delete is clicked', () => {
    const onDelete = vi.fn();
    render(<UrlTable {...defaultProps} urls={mockUrls} onDelete={onDelete} />);
    fireEvent.click(screen.getAllByRole('button', { name: /delete/i })[0]);
    expect(onDelete).toHaveBeenCalledWith('abc');
  });

  it('disables delete and pagination controls while busy', () => {
    render(
      <UrlTable
        {...defaultProps}
        urls={mockUrls}
        onDelete={vi.fn()}
        numPages={3}
        busy
      />,
    );

    expect(screen.getAllByRole('button', { name: /delete/i })).toHaveLength(2);
    screen.getAllByRole('button', { name: /delete/i }).forEach((button) => {
      expect(button).toBeDisabled();
    });
    expect(screen.getByRole('button', { name: 'Go to page 2' })).toBeDisabled();
  });

  it('hides pagination when there is only one page', () => {
    render(<UrlTable {...defaultProps} urls={mockUrls} onDelete={vi.fn()} numPages={1} />);

    expect(screen.queryByRole('navigation', { name: /url pages/i })).not.toBeInTheDocument();
  });

  it('renders the original URL as a safe new-tab link', () => {
    render(<UrlTable {...defaultProps} urls={mockUrls} onDelete={vi.fn()} />);

    const link = screen.getByRole('link', { name: mockUrls[0].fullUrl });
    expect(link).toHaveAttribute('href', mockUrls[0].fullUrl);
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', 'noopener noreferrer');
  });

  it('shows page controls and reports the selected page', () => {
    const onPageChange = vi.fn();
    render(
      <UrlTable
        {...defaultProps}
        urls={mockUrls}
        onDelete={vi.fn()}
        numPages={3}
        onPageChange={onPageChange}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Go to page 2' }));

    expect(onPageChange).toHaveBeenCalledWith(2);
  });
});
