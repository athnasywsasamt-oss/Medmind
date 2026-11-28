export async function safeFetchJson<T>(
  input: RequestInfo | URL,
  init?: RequestInit & { retryOnHtml?: boolean },
): Promise<T> {
  const { retryOnHtml = true, ...fetchInit } = init || {};

  const attempt = async (canRetry: boolean): Promise<T> => {
    const res = await fetch(input, fetchInit);
    const rawText = await res.text();
    const trimmed = rawText.trim();
    const looksLikeHtml =
      trimmed.startsWith('<!doctype') ||
      trimmed.startsWith('<!DOCTYPE') ||
      trimmed.startsWith('<html') ||
      trimmed.startsWith('<');

    if (looksLikeHtml) {
      if (canRetry) {
        await new Promise((r) => setTimeout(r, 450));
        return attempt(false);
      }
      throw new Error(
        res.ok
          ? 'Connection was interrupted while talking to the server. Please try again.'
          : `Server returned status ${res.status} instead of JSON. Please try again.`,
      );
    }

    let parsed: unknown = null;
    if (trimmed) {
      try {
        parsed = JSON.parse(trimmed);
      } catch {
        if (!res.ok) {
          throw new Error(trimmed.slice(0, 200) || `Request failed (${res.status}).`);
        }
        throw new Error('Server returned an unexpected non-JSON response. Please try again.');
      }
    }

    if (!res.ok) {
      const errObj = (parsed && typeof parsed === 'object' ? parsed : {}) as {
        error?: string;
        message?: string;
      };
      if ((res.status === 502 || res.status === 503 || res.status === 504) && canRetry) {
        await new Promise((r) => setTimeout(r, 450));
        return attempt(false);
      }
      throw new Error(errObj.error || errObj.message || `Request failed (${res.status}).`);
    }

    return (parsed ?? {}) as T;
  };

  return attempt(retryOnHtml);
}
