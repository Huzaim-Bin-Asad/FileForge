const BASE = "http://internal.invalid";

/**
 * Whether a `next` parameter is safe to redirect to after login. Resolved the
 * way a browser would, because "//host", "/\\host" and "/<tab>/host" all start
 * with a slash and all lead to another site.
 */
export function isInternalPath(path: string | undefined | null): path is string {
  if (!path?.startsWith("/") || !URL.canParse(path, BASE)) return false;
  return new URL(path, BASE).origin === BASE;
}
