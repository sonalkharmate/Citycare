import { app } from "../worker/index";
import { getServerlessEnv } from "./_db";

function normalizeRequest(request: Request): Request {
  const url = new URL(request.url);
  const route = url.searchParams.get("__route");
  if (!route) return request;

  url.searchParams.delete("__route");
  if (url.pathname === "/api" || url.pathname === "/api/") {
    url.pathname = route.startsWith("/") ? route : `/${route}`;
  }

  const init: RequestInit & { duplex?: "half" } = {
    method: request.method,
    headers: request.headers,
  };
  if (request.method !== "GET" && request.method !== "HEAD" && request.body) {
    init.body = request.body;
    init.duplex = "half";
  }
  return new Request(url.toString(), init);
}

export async function handleVercelRequest(request: Request): Promise<Response> {
  const env = await getServerlessEnv();
  return app.fetch(normalizeRequest(request), env);
}
