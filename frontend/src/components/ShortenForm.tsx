import { useForm } from 'react-hook-form';

interface ShortenFormProps {
  onSubmit: (fullUrl: string, customAlias?: string) => Promise<void>;
  disabled?: boolean;
}

interface ShortenFormValues {
  fullUrl: string;
  customAlias: string;
}

export function ShortenForm({ onSubmit, disabled }: ShortenFormProps) {
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<ShortenFormValues>({
    defaultValues: { fullUrl: '', customAlias: '' },
  });

  const submitForm = async ({ fullUrl, customAlias }: ShortenFormValues) => {
    if (disabled) {
      return;
    }

    try {
      await onSubmit(fullUrl.trim(), customAlias.trim() || undefined);
      reset();
    } catch {
      // Keep the submitted values so the user can correct or retry.
      return;
    }
  };

  const fullUrlRegistration = register('fullUrl', {
    required: 'URL is required.',
    validate: (value) => {
      try {
        const url = new URL(value.trim());
        return url.protocol === 'http:' || url.protocol === 'https:'
          ? true
          : 'Please enter a valid URL using http or https.';
      } catch {
        return 'Please enter a valid URL.';
      }
    },
  });
  const customAliasRegistration = register('customAlias', {
    validate: (value) =>
      !value.trim() || /^[a-zA-Z0-9-]{2,64}$/.test(value.trim())
        ? true
        : 'Alias may only contain letters, numbers, and hyphens (2–64 characters).',
  });

  return (
    <form className="shorten-form" onSubmit={handleSubmit(submitForm)} noValidate>
      <div className="field">
        <label htmlFor="fullUrl">Long URL</label>
        <input
          id="fullUrl"
          type="url"
          placeholder="https://example.com/very/long/path"
          {...fullUrlRegistration}
          disabled={disabled || isSubmitting}
          aria-required="true"
          aria-invalid={Boolean(errors.fullUrl)}
          aria-describedby={errors.fullUrl ? 'fullUrl-error' : undefined}
        />
        {errors.fullUrl && (
          <p id="fullUrl-error" className="error" role="alert">
            {errors.fullUrl.message}
          </p>
        )}
      </div>

      <div className="field">
        <label htmlFor="customAlias">
          Custom alias <span className="optional">(optional)</span>
        </label>
        <input
          id="customAlias"
          type="text"
          placeholder="my-custom-alias"
          {...customAliasRegistration}
          disabled={disabled || isSubmitting}
          aria-invalid={Boolean(errors.customAlias)}
          aria-describedby={errors.customAlias ? 'customAlias-error' : undefined}
        />
        {errors.customAlias && (
          <p id="customAlias-error" className="error" role="alert">
            {errors.customAlias.message}
          </p>
        )}
      </div>

      <button type="submit" className="btn-primary" disabled={disabled || isSubmitting}>
        {isSubmitting ? 'Shortening…' : 'Shorten URL'}
      </button>
    </form>
  );
}
