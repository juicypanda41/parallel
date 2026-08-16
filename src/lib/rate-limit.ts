import { createHash } from "node:crypto";
import { Ratelimit } from "@upstash/ratelimit";
import { Redis } from "@upstash/redis";

export type RateLimitResult = {
  success: boolean;
  limit: number;
  remaining: number;
  reset: number;
};

type LocalEntry = {
  count: number;
  reset: number;
};

const limit = 4;
const windowMs = 10 * 60 * 1000;
const localEntries = new Map<string, LocalEntry>();

function clientIdentifier(request: Request) {
  const forwarded = request.headers.get("x-vercel-forwarded-for")
    ?? request.headers.get("x-forwarded-for")
    ?? request.headers.get("x-real-ip")
    ?? "unknown";
  const address = forwarded.split(",")[0].trim().slice(0, 128);
  return createHash("sha256").update(address).digest("hex");
}

function localLimit(identifier: string): RateLimitResult {
  const now = Date.now();
  if (localEntries.size > 1000) {
    for (const [key, entry] of localEntries) {
      if (entry.reset <= now) localEntries.delete(key);
    }
  }

  const current = localEntries.get(identifier);
  if (!current || current.reset <= now) {
    const reset = now + windowMs;
    localEntries.set(identifier, { count: 1, reset });
    return { success: true, limit, remaining: limit - 1, reset };
  }

  current.count += 1;
  return {
    success: current.count <= limit,
    limit,
    remaining: Math.max(0, limit - current.count),
    reset: current.reset,
  };
}

function distributedLimiter() {
  const url = process.env.UPSTASH_REDIS_REST_URL ?? process.env.KV_REST_API_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN ?? process.env.KV_REST_API_TOKEN;
  if (!url || !token) return null;

  const redis = new Redis({ url, token });
  return new Ratelimit({
    redis,
    limiter: Ratelimit.slidingWindow(limit, "10 m"),
    analytics: false,
    prefix: "parallel:generate-plan",
  });
}

let remoteLimiter: Ratelimit | null | undefined;

export async function rateLimit(request: Request): Promise<RateLimitResult> {
  const identifier = clientIdentifier(request);
  remoteLimiter ??= distributedLimiter();
  if (remoteLimiter) return remoteLimiter.limit(identifier);
  return localLimit(identifier);
}
