import { HttpErrorResponse } from '@angular/common/http';

/** HTTP status for status-driven UI states; null for non-HTTP failures. */
export function httpErrorStatus(error: unknown): number | null {
  return error instanceof HttpErrorResponse ? error.status : null;
}

/**
 * Human-readable message for harness error banners. `HttpErrorResponse` does
 * not extend `Error` — it only implements the interface — so an
 * `instanceof Error` check misses it and `String(error)` renders as
 * "[object Object]". Prefers the API's own error body when present.
 */
export function httpErrorMessage(error: unknown): string {
  if (error instanceof HttpErrorResponse) {
    const body: unknown = error.error;
    if (typeof body === 'object' && body !== null) {
      const inner = (body as { error?: { message?: unknown } }).error;
      if (inner && typeof inner.message === 'string' && inner.message.length > 0) {
        return inner.message;
      }
    }
    return error.message;
  }
  return error instanceof Error ? error.message : String(error);
}
