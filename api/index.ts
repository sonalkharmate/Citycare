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

async function handleRequest(request: Request): Promise<Response> {
  const env = await getServerlessEnv();
  return app.fetch(normalizeRequest(request), env);
}

export const GET = handleRequest;
export const POST = handleRequest;
export const PUT = handleRequest;
export const PATCH = handleRequest;
export const DELETE = handleRequest;
export const OPTIONS = handleRequest;
export const HEAD = handleRequest;
