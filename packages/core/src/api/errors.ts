export type ApiErrorKind = 'network' | 'timeout' | 'http' | 'bad_response'

export class ApiClientError extends Error {
  constructor(
    readonly kind: ApiErrorKind,
    message: string,
    readonly status: number | null = null,
    readonly code: string | null = null,
    readonly details: unknown = undefined,
  ) {
    super(message)
    this.name = 'ApiClientError'
  }
}

export const hasCode = (err: unknown, code: string): boolean => err instanceof ApiClientError && err.code === code

/** A message that is safe to show a user. Never includes the device key. */
export function describeApiError(err: unknown): string {
  if (!(err instanceof ApiClientError)) return err instanceof Error ? err.message : 'Something went wrong.'
  switch (err.kind) {
    case 'network':
      return 'Cannot reach the AETHER server. Check that the backend is running and that the server address is correct.'
    case 'timeout':
      return 'The server took too long to respond. Try again in a moment.'
    case 'bad_response':
      return "The server sent a response AETHER couldn't understand."
    case 'http':
      if (err.code && err.code !== 'http_error' && err.code !== 'internal_error') return err.message
      if ((err.status ?? 0) >= 500) return `The server had a problem (status ${err.status}). Try again later.`
      return err.message
  }
}