const FALLBACK = "Something went wrong. Check your connection and try again.";

/**
 * Sends JSON to one of our own endpoints and returns the parsed body. Throws
 * an Error whose message is fit to show, whether the server refused or the
 * network dropped.
 */
export async function sendJson<T = unknown>(url: string, method: string, body?: unknown): Promise<T> {
  let response: Response;
  try {
    response = await fetch(url, {
      method,
      headers: body === undefined ? undefined : { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new Error(FALLBACK);
  }
  const data = await response.json().catch(() => null);
  if (!response.ok) throw new Error(data?.error ?? FALLBACK);
  return data as T;
}

export function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : FALLBACK;
}

/** Shown when a converter throws something only a developer could read. */
export const CONVERSION_FAILED_MESSAGE =
  "We couldn’t read that file. It may be damaged, password-protected, or a different type than its name says.";
