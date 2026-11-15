// Helpers for the Forgot Password / Reset Password flow.
//
// The emailed link looks like https://<frontend>/#reset=<token>. The token lives in the URL fragment, which
// browsers never send to servers (so it stays out of access logs and Referer headers). The app reads it once
// and immediately removes it from the address bar; it is then kept only in memory, never in storage.

const RESET_PREFIX = '#reset=';
const TOKEN_PATTERN = /^[A-Za-z0-9_-]{20,128}$/;

/** Returns the reset token from a location hash such as "#reset=abc...", or null if absent or malformed. */
export function extractResetToken(hash: string | null | undefined): string | null {
  if (!hash || !hash.startsWith(RESET_PREFIX)) return null;
  const token = hash.slice(RESET_PREFIX.length).split('&')[0];
  return TOKEN_PATTERN.test(token) ? token : null;
}

interface BrowserLike {
  location: { hash: string; pathname: string; search: string };
  history: { state: unknown; replaceState: (data: unknown, unused: string, url?: string) => void };
}

/**
 * Reads a reset token from the current URL fragment and removes the fragment from the address bar (without a
 * reload or a new history entry). Any "#reset=" fragment is removed, even a malformed one.
 */
export function consumeResetTokenFromUrl(win: BrowserLike | undefined = typeof window !== 'undefined' ? window : undefined): string | null {
  if (!win?.location?.hash?.startsWith(RESET_PREFIX) || !win.history) return null;
  const token = extractResetToken(win.location.hash);
  win.history.replaceState(win.history.state, '', win.location.pathname + win.location.search);
  return token;
}

/**
 * Client-side copy of the backend's strong-password rule (com.procureflow.security.PasswordPolicy), used for
 * instant feedback only; the server always re-checks. Returns the first problem, or null when acceptable.
 */
export function passwordPolicyViolation(password: string): string | null {
  if (!password || !password.trim()) return 'Password is required.';
  if (password !== password.trim()) return 'Password must not start or end with a space.';
  if (password.length < 12) return 'Password must be at least 12 characters.';
  if (new TextEncoder().encode(password).length > 72) return 'Password must be at most 72 bytes.';
  let classes = 0;
  if (/\p{Ll}/u.test(password)) classes++;
  if (/\p{Lu}/u.test(password)) classes++;
  if (/\p{Nd}/u.test(password)) classes++;
  if (/[^\p{L}\p{Nd}]/u.test(password)) classes++;
  if (classes < 3) return 'Password must contain at least three of: lowercase letters, uppercase letters, digits, symbols.';
  if (/(replace|change|example|your|password|default)/i.test(password)) {
    return 'Password looks like placeholder text; choose a real password.';
  }
  return null;
}
