const DEFAULT_FALLBACK = 'Something went wrong. Please try again in a moment.';

/**
 * Converts raw Supabase, network, or runtime errors into calm, plain-language
 * messages with clear recovery guidance for non-technical working students.
 */
export function toFriendlyError(error: unknown, fallback = DEFAULT_FALLBACK): string {
  const raw =
    error instanceof Error
      ? error.message
      : typeof error === 'string'
        ? error
        : '';

  const message = raw.trim();
  if (!message) {
    return fallback;
  }

  const lower = message.toLowerCase();

  if (
    lower.includes('failed to fetch') ||
    lower.includes('networkerror') ||
    lower.includes('network request failed') ||
    lower.includes('load failed') ||
    lower.includes('offline')
  ) {
    return 'Couldn\u2019t connect right now. Check your internet connection and try again.';
  }

  if (
    lower.includes('invalid login credentials') ||
    lower.includes('invalid email or password')
  ) {
    return 'That email or password doesn\u2019t match our records. Please double-check and try again.';
  }

  if (lower.includes('email not confirmed')) {
    return 'Please confirm your email address first. Check your inbox for the confirmation link.';
  }

  if (lower.includes('user already registered') || lower.includes('already been registered')) {
    return 'An account with this email already exists. Try signing in instead.';
  }

  if (
    lower.includes('jwt expired') ||
    lower.includes('session expired') ||
    lower.includes('refresh token') ||
    lower.includes('auth session missing')
  ) {
    return 'Your sign-in session has expired. Please sign in again to continue.';
  }

  if (
    lower.includes('row-level security') ||
    lower.includes('permission denied') ||
    lower.includes('not authorized') ||
    lower.includes('forbidden')
  ) {
    return 'You don\u2019t have permission to make that change. Try signing out and back in.';
  }

  if (lower.includes('rate limit') || lower.includes('too many requests')) {
    return 'Too many tries in a row. Please wait a minute and try again.';
  }

  if (
    lower.includes('supabase is not configured') ||
    lower.includes('.env.local') ||
    lower.includes('environment variable')
  ) {
    return 'On-Time can\u2019t reach its cloud service right now. Please try again later or contact support.';
  }

  if (lower.includes('password should be at least')) {
    return 'Please choose a longer password (at least 8 characters).';
  }

  // Pass through already concise, human-readable validation messages
  if (lower.includes('must be signed in')) {
    return 'Please sign in first to save your changes.';
  }

  return message;
}
