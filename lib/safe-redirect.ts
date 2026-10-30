/** Accept only paths that remain on this origin after browser URL normalization. */
export function safeNext(raw: unknown): string {
  if (typeof raw !== 'string' || !raw.startsWith('/') || raw.startsWith('//') ||
      /[\\\u0000-\u0020\u007f]/.test(raw)) return '/';
  try {
    const base = 'https://redirect.invalid';
    const url = new URL(raw, base);
    if (url.origin !== base) return '/';
    // A normalized path must also be safe when Next.js uses it as a relative URL.
    const path = url.pathname + url.search + url.hash;
    return path.startsWith('//') ? '/' : path;
  } catch {
    return '/';
  }
}
