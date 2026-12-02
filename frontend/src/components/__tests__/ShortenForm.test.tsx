import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, vi } from 'vitest';
import { ShortenForm } from '../ShortenForm';

describe('ShortenForm', () => {
  it('renders the URL input and submit button', () => {
    render(<ShortenForm onSubmit={vi.fn()} />);
    expect(screen.getByLabelText(/long url/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /shorten url/i })).toBeInTheDocument();
  });

  it('shows a validation error when submitted with empty URL', async () => {
    render(<ShortenForm onSubmit={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: /shorten url/i }));
    expect(await screen.findByText(/url is required/i)).toBeInTheDocument();
  });

  it.each(['not-a-url', 'ftp://example.com'])(
    'shows a validation error and does not submit an invalid URL (%s)',
    async (invalidUrl) => {
      const onSubmit = vi.fn().mockResolvedValue(undefined);
      render(<ShortenForm onSubmit={onSubmit} />);
      await userEvent.type(screen.getByLabelText(/long url/i), invalidUrl);
      fireEvent.click(screen.getByRole('button', { name: /shorten url/i }));

      expect(await screen.findByText(/valid url/i)).toBeInTheDocument();
      expect(onSubmit).not.toHaveBeenCalled();
    },
  );

  it.each(['bad alias', 'a', 'a'.repeat(65)])(
    'shows a validation error and does not submit an invalid alias (%s)',
    async (invalidAlias) => {
      const onSubmit = vi.fn().mockResolvedValue(undefined);
      render(<ShortenForm onSubmit={onSubmit} />);
      await userEvent.type(screen.getByLabelText(/long url/i), 'https://example.com');
      await userEvent.type(screen.getByLabelText(/custom alias/i), invalidAlias);
      fireEvent.click(screen.getByRole('button', { name: /shorten url/i }));

      expect(await screen.findByText(/letters, numbers, and hyphens/i)).toBeInTheDocument();
      expect(onSubmit).not.toHaveBeenCalled();
    },
  );

  it('calls onSubmit with fullUrl and no alias when alias is empty', async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    render(<ShortenForm onSubmit={onSubmit} />);
    await userEvent.type(screen.getByLabelText(/long url/i), 'https://example.com');
    fireEvent.click(screen.getByRole('button', { name: /shorten url/i }));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith('https://example.com', undefined));
  });

  it('calls onSubmit with customAlias when provided', async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    render(<ShortenForm onSubmit={onSubmit} />);
    await userEvent.type(screen.getByLabelText(/long url/i), '  https://example.com  ');
    await userEvent.type(screen.getByLabelText(/custom alias/i), '  my-alias  ');
    fireEvent.click(screen.getByRole('button', { name: /shorten url/i }));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith('https://example.com', 'my-alias'));
  });

  it.each([
    { alias: 'ab', length: 2 },
    { alias: 'a'.repeat(64), length: 64 },
  ])('accepts a valid alias with $length characters', async ({ alias }) => {
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    render(<ShortenForm onSubmit={onSubmit} />);
    await userEvent.type(screen.getByLabelText(/long url/i), 'https://example.com');
    await userEvent.type(screen.getByLabelText(/custom alias/i), alias);
    fireEvent.click(screen.getByRole('button', { name: /shorten url/i }));

    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith('https://example.com', alias));
  });

  it('clears the form after successful submission', async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    render(<ShortenForm onSubmit={onSubmit} />);
    const urlInput = screen.getByLabelText(/long url/i);
    const aliasInput = screen.getByLabelText(/custom alias/i);
    await userEvent.type(urlInput, 'https://example.com');
    await userEvent.type(aliasInput, 'my-alias');
    fireEvent.click(screen.getByRole('button', { name: /shorten url/i }));
    await waitFor(() => expect(urlInput).toHaveValue(''));
    expect(aliasInput).toHaveValue('');
  });

  it('keeps entered values when submission fails', async () => {
    const onSubmit = vi.fn().mockRejectedValue(new Error('Network unavailable'));
    render(<ShortenForm onSubmit={onSubmit} />);
    const urlInput = screen.getByLabelText(/long url/i);
    const aliasInput = screen.getByLabelText(/custom alias/i);
    await userEvent.type(urlInput, 'https://example.com');
    await userEvent.type(aliasInput, 'my-alias');

    fireEvent.click(screen.getByRole('button', { name: /shorten url/i }));

    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect(urlInput).toHaveValue('https://example.com');
    expect(aliasInput).toHaveValue('my-alias');
  });

  it('clears a field validation error after the field is corrected', async () => {
    render(<ShortenForm onSubmit={vi.fn()} />);
    const urlInput = screen.getByLabelText(/long url/i);
    await userEvent.type(urlInput, 'not-a-url');
    fireEvent.click(screen.getByRole('button', { name: /shorten url/i }));
    expect(await screen.findByText(/valid url/i)).toBeInTheDocument();

    await userEvent.clear(urlInput);
    await userEvent.type(urlInput, 'https://example.com');

    await waitFor(() => expect(screen.queryByText(/valid url/i)).not.toBeInTheDocument());
  });

  it('does not submit when disabled, including programmatic form submission', () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    render(<ShortenForm onSubmit={onSubmit} disabled />);

    expect(screen.getByLabelText(/long url/i)).toBeDisabled();
    expect(screen.getByLabelText(/custom alias/i)).toBeDisabled();
    expect(screen.getByRole('button', { name: /shorten url/i })).toBeDisabled();
    fireEvent.submit(screen.getByRole('button', { name: /shorten url/i }).closest('form')!);

    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('disables inputs and submit button while onSubmit is pending', async () => {
    let finishSubmit!: () => void;
    const onSubmit = vi.fn(() => new Promise<void>((resolve) => {
      finishSubmit = resolve;
    }));
    render(<ShortenForm onSubmit={onSubmit} />);
    await userEvent.type(screen.getByLabelText(/long url/i), 'https://example.com');
    fireEvent.click(screen.getByRole('button', { name: /shorten url/i }));

    await waitFor(() => expect(screen.getByRole('button', { name: /shortening/i })).toBeDisabled());
    expect(screen.getByLabelText(/long url/i)).toBeDisabled();
    expect(screen.getByLabelText(/custom alias/i)).toBeDisabled();

    finishSubmit();
    await waitFor(() => expect(screen.getByRole('button', { name: /shorten url/i })).toBeEnabled());
  });
});
