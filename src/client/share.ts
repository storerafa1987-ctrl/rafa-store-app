export interface SharePayload {
  title: string;
  text: string;
  url: string;
}

export type ShareOutcome = 'shared' | 'copied';

/**
 * Shares the store or product URL using the native Web Share API when available,
 * gracefully falling back to clipboard copy in desktop or iframe environments.
 */
export async function shareStoreLink(payload: SharePayload): Promise<ShareOutcome> {
  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      await navigator.share(payload);
      return 'shared';
    } catch (err) {
      // User cancellation shouldn't be treated as failure; fall back only if unsupported
      if ((err as Error)?.name === 'AbortError') {
        return 'shared';
      }
    }
  }

  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(payload.url);
      return 'copied';
    } catch {
      // Fallback below
    }
  }

  if (typeof document !== 'undefined') {
    const el = document.createElement('textarea');
    el.value = payload.url;
    el.setAttribute('readonly', '');
    el.style.position = 'fixed';
    el.style.left = '-9999px';
    document.body.appendChild(el);
    el.select();
    try {
      document.execCommand('copy');
    } finally {
      document.body.removeChild(el);
    }
  }
  return 'copied';
}
