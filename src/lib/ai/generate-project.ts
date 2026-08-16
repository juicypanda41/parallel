import "server-only";

import { createGoogleGenerativeAI, type GoogleLanguageModelOptions } from "@ai-sdk/google";
import { generateText, Output } from "ai";
import type { GenerationInput, GenerationMeta } from "@/lib/ai/contracts";
import {
  shouldRetryWithoutNativeStructuredOutput,
  shouldUseFallbackModel,
} from "@/lib/ai/generation-errors";
import { evaluatePlanQuality } from "@/lib/ai/plan-quality";
import { buildGeneratedProject, planMatrixSchema, type PlanMatrix } from "@/lib/ai/plan-schema";
import { planningBriefSchema, type PlanningBrief } from "@/lib/ai/planning-brief";
import { briefPrompt, briefSystemPrompt, planPrompt, planSystemPrompt, revisionPrompt } from "@/lib/ai/prompts";
import type { Project } from "@/lib/plans";

export type PipelineStage = "configuration" | "brief" | "synthesis" | "revision" | "quality";

export class PlanGenerationError extends Error {
  constructor(
    readonly stage: PipelineStage,
    readonly publicMessage: string,
    options?: ErrorOptions,
  ) {
    super(publicMessage, options);
    this.name = "PlanGenerationError";
  }
}

type GenerateProjectResult = {
  project: Project;
  meta: GenerationMeta;
};

const modelOptions = (structuredOutputs: boolean) => ({
  google: {
    structuredOutputs,
    thinkingConfig: {
      thinkingLevel: "low",
    },
  } satisfies GoogleLanguageModelOptions,
});

async function withStructuredOutputFallback<T>(generate: (structuredOutputs: boolean) => Promise<T>) {
  try {
    return await generate(true);
  } catch (error) {
    if (!shouldRetryWithoutNativeStructuredOutput(error)) throw error;
    return generate(false);
  }
}

async function withModelFallback<T>(primary: () => Promise<T>, fallback?: () => Promise<T>) {
  try {
    return { value: await primary(), usedFallback: false };
  } catch (error) {
    if (!fallback || !shouldUseFallbackModel(error)) throw error;
    return { value: await fallback(), usedFallback: true };
  }
}

export async function generateProject(input: GenerationInput): Promise<GenerateProjectResult> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new PlanGenerationError("configuration", "Plan generation is not configured on this server.");
  }

  const startedAt = Date.now();
  const modelId = process.env.GEMINI_MODEL ?? "gemini-3.5-flash";
  const fallbackModelId = process.env.GEMINI_FALLBACK_MODEL ?? "gemini-3.5-flash-lite";
  const google = createGoogleGenerativeAI({ apiKey });
  const model = google(modelId);
  const fallbackModel = fallbackModelId === modelId ? null : google(fallbackModelId);
  const modelsUsed = new Set<string>();

  async function generateBrief(activeModel: typeof model) {
    return withStructuredOutputFallback(async (structuredOutputs) => {
      const result = await generateText({
        model: activeModel,
        system: briefSystemPrompt,
        prompt: briefPrompt(input),
        providerOptions: modelOptions(structuredOutputs),
        output: Output.object({
          name: "PlanningBrief",
          description: "A concise analysis of project goals, constraints, success measures, and risks.",
          schema: planningBriefSchema,
        }),
        maxOutputTokens: 2500,
        maxRetries: 1,
        timeout: { totalMs: 18000 },
      });
      return result.output;
    });
  }

  async function generateMatrix(activeModel: typeof model, prompt: string, revision: boolean) {
    return withStructuredOutputFallback(async (structuredOutputs) => {
      const result = await generateText({
        model: activeModel,
        system: planSystemPrompt,
        prompt,
        providerOptions: modelOptions(structuredOutputs),
        output: Output.object({
          name: revision ? "RevisedParallelPlanMatrix" : "ParallelPlanMatrix",
          description: revision
            ? "A corrected three-branch project that satisfies deterministic quality checks."
            : "A project with three comparable decision branches.",
          schema: planMatrixSchema,
        }),
        maxOutputTokens: 6500,
        maxRetries: revision ? 0 : 1,
        timeout: { totalMs: revision ? 28000 : 38000 },
      });
      return result.output;
    });
  }

  let brief: PlanningBrief;
  try {
    const result = await withModelFallback(
      () => generateBrief(model),
      fallbackModel ? () => generateBrief(fallbackModel) : undefined,
    );
    brief = result.value;
    modelsUsed.add(result.usedFallback ? fallbackModelId : modelId);
  } catch (error) {
    throw new PlanGenerationError("brief", "Gemini could not analyze the project constraints. Try a more specific description.", { cause: error });
  }

  let matrix: PlanMatrix;
  try {
    const result = await withModelFallback(
      () => generateMatrix(model, planPrompt(brief, input), false),
      fallbackModel ? () => generateMatrix(fallbackModel, planPrompt(brief, input), false) : undefined,
    );
    matrix = result.value;
    modelsUsed.add(result.usedFallback ? fallbackModelId : modelId);
  } catch (error) {
    throw new PlanGenerationError("synthesis", "Gemini could not build the three project branches. Try again with clearer constraints.", { cause: error });
  }

  let quality = evaluatePlanQuality(matrix, input.budget);
  let revisionApplied = false;

  if (quality.needsRevision) {
    try {
      const prompt = revisionPrompt(matrix, quality.feedback, input);
      const result = await withModelFallback(
        () => generateMatrix(model, prompt, true),
        fallbackModel ? () => generateMatrix(fallbackModel, prompt, true) : undefined,
      );
      const revisedMatrix = result.value;
      modelsUsed.add(result.usedFallback ? fallbackModelId : modelId);
      const revisedQuality = evaluatePlanQuality(revisedMatrix, input.budget);
      if (revisedQuality.score > quality.score) {
        matrix = revisedMatrix;
        quality = revisedQuality;
        revisionApplied = true;
      }
    } catch {
      // The validated draft remains usable when the optional correction pass fails.
    }
  }

  if (!quality.accepted) {
    throw new PlanGenerationError("quality", "The generated plan did not meet Parallel's quality checks. Add clearer goals, constraints, and success measures.");
  }

  return {
    project: buildGeneratedProject(matrix, input.budget),
    meta: {
      provider: "Google Gemini",
      model: [...modelsUsed].join(" + "),
      stages: revisionApplied ? 4 : 3,
      revisionApplied,
      qualityScore: quality.score,
      durationMs: Date.now() - startedAt,
    },
  };
}
