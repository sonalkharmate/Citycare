export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

type Options = {
  method?: string;
  body?: unknown;
  formData?: FormData;
};

export async function api<T>(path: string, options: Options = {}): Promise<T> {
  const init: RequestInit = {
    method: options.method ?? (options.body || options.formData ? "POST" : "GET"),
    credentials: "same-origin",
    headers: {},
  };

  if (options.formData) {
    init.body = options.formData;
  } else if (options.body !== undefined) {
    init.headers = { "content-type": "application/json" };
    init.body = JSON.stringify(options.body);
  }

  let response: Response;
  try {
    response = await fetch(path, init);
  } catch {
    throw new ApiError(0, "Cannot reach the CityCare server. Check that the API is running.");
  }

  const contentType = response.headers.get("content-type") ?? "";
  const payload = contentType.includes("application/json")
    ? await response.json().catch(() => null)
    : await response.text();
  const isHtml = contentType.includes("text/html") || (typeof payload === "string" && /^\s*</.test(payload));

  if (!response.ok) {
    const message =
      payload && typeof payload === "object" && "error" in payload
        ? String((payload as { error: string }).error)
        : response.status === 404 && isHtml
          ? "CityCare API endpoint not found (404). Make sure the Cloudflare Worker API is running or proxied at /api."
          : typeof payload === "string" && payload && !isHtml
            ? payload
            : `Request failed (${response.status}).`;
    throw new ApiError(response.status, message);
  }
  if (isHtml) {
    throw new ApiError(502, "CityCare API returned HTML instead of JSON. Check that /api/* is routed to the Worker backend.");
  }
  return payload as T;
}

export const get = <T,>(path: string) => api<T>(path);

export interface AppConfig {
  name: string;
  mediaStorage: boolean;
  mediaNotice: string | null;
  uploadLimits: { photoMb: number; videoMb: number; voiceMb: number };
}

export const MEDIA_UNAVAILABLE_FALLBACK =
  "File storage is not configured, so photos, videos and voice notes cannot be uploaded or retrieved. Reports, maps, comments and status updates continue to work.";

export function loadAppConfig(): Promise<AppConfig> {
  return get<AppConfig>("/api/config");
}
export const post = <T,>(path: string, body?: unknown) => api<T>(path, { method: "POST", body });
export const patch = <T,>(path: string, body?: unknown) => api<T>(path, { method: "PATCH", body });
