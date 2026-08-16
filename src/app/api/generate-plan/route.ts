import { generationInputSchema } from "@/lib/ai/contracts";
import { generateProject, PlanGenerationError } from "@/lib/ai/generate-project";
import { safeGenerationErrorDetails } from "@/lib/ai/generation-errors";
import { rateLimit, type RateLimitResult } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const maxDuration = 300;

const responseHeaders = {
  "Cache-Control": "no-store, max-age=0",
  "Content-Type": "application/json; charset=utf-8",
  "X-Content-Type-Options": "nosniff",
};

function json(body: unknown, status: number, rate?: RateLimitResult) {
  const headers = new Headers(responseHeaders);
  if (rate) {
    headers.set("RateLimit-Limit", String(rate.limit));
    headers.set("RateLimit-Remaining", String(rate.remaining));
    headers.set("RateLimit-Reset", String(Math.ceil(rate.reset / 1000)));
  }
  return new Response(JSON.stringify(body), { status, headers });
}

function isSameOrigin(request: Request) {
  const origin = request.headers.get("origin");
  if (!origin) return process.env.NODE_ENV !== "production";

  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  if (!host) return false;

  try {
    return new URL(origin).host === host.split(",")[0].trim();
  } catch {
    return false;
  }
}

export async function POST(request: Request) {
  const requestId = crypto.randomUUID();

  if (!isSameOrigin(request) || request.headers.get("x-parallel-request") !== "generate-plan") {
    return json({ error: "Request origin could not be verified.", requestId }, 403);
  }

  const rate = await rateLimit(request);
  if (!rate.success) {
    const retryAfter = Math.max(1, Math.ceil((rate.reset - Date.now()) / 1000));
    const response = json({ error: "Generation limit reached. Try again later.", retryAfter, requestId }, 429, rate);
    response.headers.set("Retry-After", String(retryAfter));
    return response;
  }

  const contentLength = Number(request.headers.get("content-length") ?? 0);
  if (contentLength > 4096) return json({ error: "Request is too large.", requestId }, 413, rate);

  let rawBody = "";
  try {
    rawBody = await request.text();
  } catch {
    return json({ error: "Request body could not be read.", requestId }, 400, rate);
  }
  if (rawBody.length > 4096) return json({ error: "Request is too large.", requestId }, 413, rate);

  let input;
  try {
    input = generationInputSchema.parse(JSON.parse(rawBody));
  } catch {
    return json({ error: "Describe the project in 30 to 2,000 characters and use a valid budget.", requestId }, 400, rate);
  }

  try {
    const result = await generateProject(input);
    return json({ ...result, requestId }, 200, rate);
  } catch (error) {
    console.error("Plan generation failed", {
      requestId,
      error: error instanceof Error ? error.name : "UnknownError",
      stage: error instanceof PlanGenerationError ? error.stage : "unknown",
      ...safeGenerationErrorDetails(error),
    });
    if (error instanceof PlanGenerationError) {
      const status = error.stage === "configuration" ? 503 : 502;
      return json({ error: error.publicMessage, requestId }, status, rate);
    }
    return json({ error: "Gemini could not generate a valid plan. Try a more specific description.", requestId }, 502, rate);
  }
}
