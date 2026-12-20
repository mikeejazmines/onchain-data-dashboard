export interface FetchJsonOptions {
  method?: "GET" | "POST";
  body?: unknown;
  headers?: Record<string, string>;
  timeoutMs?: number;
  retries?: number;
  fetchFn?: typeof fetch;
  sleepFn?: (ms: number) => Promise<void>;
}

export class UpstreamHttpError extends Error {
  constructor(
    message: string,
    public readonly status?: number
  ) {
    super(message);
    this.name = "UpstreamHttpError";
  }
}

const defaultSleep = (ms: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, ms));

const RETRYABLE_STATUSES = new Set([429, 502, 503, 504]);

export async function fetchJson<T>(
  url: string,
  options: FetchJsonOptions = {}
): Promise<T> {
  const {
    method = "GET",
    body,
    headers = {},
    timeoutMs = 12_000,
    retries = 2,
    fetchFn = fetch,
    sleepFn = defaultSleep,
  } = options;

  let lastError: unknown;

  for (let attempt = 0; attempt <= retries; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const res = await fetchFn(url, {
        method,
        headers: {
          accept: "application/json",
          ...(body !== undefined ? { "content-type": "application/json" } : {}),
          ...headers,
        },
        body: body !== undefined ? JSON.stringify(body) : undefined,
        signal: controller.signal,
      });

      if (!res.ok) {
        const err = new UpstreamHttpError(
          `HTTP ${res.status} from ${new URL(url).hostname}`,
          res.status
        );
        if (RETRYABLE_STATUSES.has(res.status) && attempt < retries) {
          lastError = err;
          await sleepFn(250 * 2 ** attempt);
          continue;
        }
        throw err;
      }

      return (await res.json()) as T;
    } catch (err) {
      lastError = err;
      const isAbort =
        err instanceof Error &&
        (err.name === "AbortError" || err.name === "TimeoutError");
      const isRetryableHttp =
        err instanceof UpstreamHttpError &&
        err.status !== undefined &&
        RETRYABLE_STATUSES.has(err.status);

      if (attempt < retries && (isAbort || isRetryableHttp || !(err instanceof UpstreamHttpError))) {
        await sleepFn(250 * 2 ** attempt);
        continue;
      }
      throw err;
    } finally {
      clearTimeout(timer);
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new UpstreamHttpError("Upstream request failed");
}
