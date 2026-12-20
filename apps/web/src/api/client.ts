/** Typed API client over the shared contract (packages/contract/openapi.yaml). */
import createClient, { type Middleware } from "openapi-fetch";
import type { paths } from "@kkb/contract/types";

export const USE_MOCKS = (import.meta.env.VITE_USE_MOCKS as string | undefined) !== "false";
export const API_BASE = `${(import.meta.env.VITE_API_BASE_URL as string | undefined) ?? ""}/v1`;

let tokenProvider: () => Promise<string | null> = async () => (USE_MOCKS ? "mock-token" : null);

/** Cognito wiring (aws-amplify fetchAuthSession) plugs in here once the backend is live. */
export function setTokenProvider(fn: () => Promise<string | null>): void {
  tokenProvider = fn;
}

export async function authHeader(): Promise<Record<string, string>> {
  const token = await tokenProvider();
  return token ? { Authorization: `Bearer ${token}` } : {};
}

const auth: Middleware = {
  async onRequest({ request }) {
    const h = await authHeader();
    for (const [k, v] of Object.entries(h)) request.headers.set(k, v);
    return request;
  },
};

export const api = createClient<paths>({ baseUrl: API_BASE });
api.use(auth);

export interface ApiError {
  status: number;
  code: string;
  message: string;
  messageHi: string;
  details?: Record<string, unknown>;
}

export function isApiError(e: unknown): e is ApiError {
  return typeof e === "object" && e !== null && "code" in e && "status" in e;
}

export function toApiError(status: number, body: unknown): ApiError {
  const err = (body as { error?: Partial<ApiError> } | undefined)?.error;
  return {
    status,
    code: err?.code ?? (status === 0 ? "NETWORK" : "INTERNAL"),
    message: err?.message ?? "Request failed",
    messageHi: err?.messageHi ?? "Kuch gadbad ho gayi. Hum dekh rahe hain.",
    details: err?.details as Record<string, unknown> | undefined,
  };
}

/**
 * Untyped request used by the mutation queue (its paths are built at runtime).
 * Returns the parsed body or throws an ApiError; status 0 means the network failed.
 */
export async function rawRequest<T = unknown>(
  method: string,
  path: string,
  body?: unknown,
  extraHeaders: Record<string, string> = {},
  keepalive = false,
): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API_BASE}${path}`, {
      method,
      keepalive,
      headers: {
        "Content-Type": "application/json",
        ...(await authHeader()),
        ...extraHeaders,
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw toApiError(0, undefined);
  }
  const text = await res.text();
  const data = text ? (JSON.parse(text) as unknown) : undefined;
  if (!res.ok) throw toApiError(res.status, data);
  return data as T;
}

/** Convenience GET returning parsed JSON or throwing ApiError. */
export function getJson<T>(path: string): Promise<T> {
  return rawRequest<T>("GET", path);
}

export function newUuid(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}
