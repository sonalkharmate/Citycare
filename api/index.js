async function dispatch(request) {
  try {
    const { handleVercelRequest } = await import("./_bundle.mjs");
    return await handleVercelRequest(request);
  } catch (err) {
    const message = err instanceof Error ? `${err.name}: ${err.message}` : String(err);
    console.error("CityCare Vercel API error:", err);
    return Response.json(
      { error: message, nodeVersion: typeof process !== "undefined" ? process.version : "unknown" },
      { status: 500 },
    );
  }
}

export const GET = dispatch;
export const POST = dispatch;
export const PUT = dispatch;
export const PATCH = dispatch;
export const DELETE = dispatch;
export const OPTIONS = dispatch;
export const HEAD = dispatch;
