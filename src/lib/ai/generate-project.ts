import "server-only";

import { createGoogleGenerativeAI } from "@ai-sdk/google";
import { generateText, Output } from "ai";
import type { GenerationInput, GenerationMeta } from "@/lib/ai/contracts";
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

export async function generateProject(input: GenerationInput): Promise<GenerateProjectResult> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new PlanGenerationError("configuration", "Plan generation is not configured on this server.");
  }

  const startedAt = Date.now();
  const modelId = process.env.GEMINI_MODEL ?? "gemini-3.7-flash";
  const google = createGoogleGenerativeAI({ apiKey });
  const model = google(modelId);

  let brief: PlanningBrief;
  try {
    const result = await generateText({
      model,
      system: briefSystemPrompt,
      prompt: briefPrompt(input),
      output: Output.object({
        name: "PlanningBrief",
        description: "A concise analysis of project goals, constraints, success measures, and risks.",
        schema: planningBriefSchema,
      }),
      maxOutputTokens: 1400,
      temperature: 0.2,
      maxRetries: 1,
      timeout: { totalMs: 15000 },
    });
    brief = result.output;
  } catch (error) {
    throw new PlanGenerationError("brief", "Gemini could not analyze the project constraints. Try a more specific description.", { cause: error });
  }

  let matrix: PlanMatrix;
  try {
    const result = await generateText({
      model,
      system: planSystemPrompt,
      prompt: planPrompt(brief, input),
      output: Output.object({
        name: "ParallelPlanMatrix",
        description: "A project with three comparable decision branches.",
        schema: planMatrixSchema,
      }),
      maxOutputTokens: 4000,
      temperature: 0.3,
      maxRetries: 1,
      timeout: { totalMs: 28000 },
    });
    matrix = result.output;
  } catch (error) {
    throw new PlanGenerationError("synthesis", "Gemini could not build the three project branches. Try again with clearer constraints.", { cause: error });
  }

  let quality = evaluatePlanQuality(matrix, input.budget);
  let revisionApplied = false;

  if (quality.needsRevision) {
    try {
      const result = await generateText({
        model,
        system: planSystemPrompt,
        prompt: revisionPrompt(matrix, quality.feedback, input),
        output: Output.object({
          name: "RevisedParallelPlanMatrix",
          description: "A corrected three-branch project that satisfies deterministic quality checks.",
          schema: planMatrixSchema,
        }),
        maxOutputTokens: 4000,
        temperature: 0.15,
        maxRetries: 0,
        timeout: { totalMs: 22000 },
      });
      const revisedQuality = evaluatePlanQuality(result.output, input.budget);
      if (revisedQuality.score > quality.score) {
        matrix = result.output;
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
      model: modelId,
      stages: revisionApplied ? 4 : 3,
      revisionApplied,
      qualityScore: quality.score,
      durationMs: Date.now() - startedAt,
    },
  };
}
