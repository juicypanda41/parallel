import {
  APICallError,
  NoObjectGeneratedError,
  NoOutputGeneratedError,
  RetryError,
} from "ai";

function unwrapRetryError(error: unknown) {
  return RetryError.isInstance(error) ? error.lastError : error;
}

export function shouldRetryWithoutNativeStructuredOutput(error: unknown) {
  const root = unwrapRetryError(error);
  return NoObjectGeneratedError.isInstance(root)
    || NoOutputGeneratedError.isInstance(root)
    || (APICallError.isInstance(root) && root.statusCode === 400);
}

export function shouldUseFallbackModel(error: unknown) {
  const root = unwrapRetryError(error);
  if (NoObjectGeneratedError.isInstance(root) || NoOutputGeneratedError.isInstance(root)) return true;
  if (!APICallError.isInstance(root)) return false;

  const status = root.statusCode;
  return status === 404 || status === 408 || status === 409 || status === 429 || (status !== undefined && status >= 500);
}

export function safeGenerationErrorDetails(error: unknown) {
  const wrapped = error instanceof Error && error.name === "PlanGenerationError" && error.cause !== undefined
    ? error.cause
    : error;
  const root = unwrapRetryError(wrapped);

  if (NoObjectGeneratedError.isInstance(root)) {
    return {
      providerError: "NoObjectGeneratedError",
      finishReason: root.finishReason ?? "unknown",
    };
  }

  if (NoOutputGeneratedError.isInstance(root)) {
    return { providerError: "NoOutputGeneratedError" };
  }

  if (APICallError.isInstance(root)) {
    return {
      providerError: "APICallError",
      statusCode: root.statusCode ?? "unknown",
      retryable: root.isRetryable,
    };
  }

  return {
    providerError: root instanceof Error ? root.name : "UnknownError",
  };
}
