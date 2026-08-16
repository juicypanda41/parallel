import assert from "node:assert/strict";
import test from "node:test";
import { APICallError, NoObjectGeneratedError, RetryError } from "ai";
import {
  safeGenerationErrorDetails,
  shouldRetryWithoutNativeStructuredOutput,
  shouldUseFallbackModel,
} from "./generation-errors.ts";

function apiError(statusCode: number) {
  return new APICallError({
    message: "provider request failed",
    url: "https://generativelanguage.googleapis.com",
    requestBodyValues: {},
    statusCode,
  });
}

test("retries without native structured output for schema-related failures", () => {
  const outputError = new NoObjectGeneratedError({
    response: { id: "response-1", timestamp: new Date(), modelId: "gemini-3.5-flash" },
    usage: {
      inputTokens: 100,
      inputTokenDetails: {
        noCacheTokens: 100,
        cacheReadTokens: undefined,
        cacheWriteTokens: undefined,
      },
      outputTokens: 200,
      outputTokenDetails: {
        textTokens: 150,
        reasoningTokens: 50,
      },
      totalTokens: 300,
      raw: undefined,
    },
    finishReason: "length",
  });

  assert.equal(shouldRetryWithoutNativeStructuredOutput(outputError), true);
  assert.deepEqual(safeGenerationErrorDetails(outputError), {
    providerError: "NoObjectGeneratedError",
    finishReason: "length",
  });
  assert.equal(shouldRetryWithoutNativeStructuredOutput(apiError(400)), true);
});

test("does not repeat authentication or quota failures in compatibility mode", () => {
  assert.equal(shouldRetryWithoutNativeStructuredOutput(apiError(401)), false);
  assert.equal(shouldRetryWithoutNativeStructuredOutput(apiError(429)), false);
});

test("uses the fallback model for unavailable or quota-limited primary models", () => {
  assert.equal(shouldUseFallbackModel(apiError(404)), true);
  assert.equal(shouldUseFallbackModel(apiError(429)), true);
  assert.equal(shouldUseFallbackModel(apiError(503)), true);
  assert.equal(shouldUseFallbackModel(apiError(401)), false);
});

test("unwraps the final provider error after SDK retries", () => {
  const retryError = new RetryError({
    message: "retry limit reached",
    reason: "maxRetriesExceeded",
    errors: [apiError(503), apiError(503)],
  });

  assert.deepEqual(safeGenerationErrorDetails(retryError), {
    providerError: "APICallError",
    statusCode: 503,
    retryable: true,
  });
});
