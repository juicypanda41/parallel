import { z } from "zod";

export const generationInputSchema = z.object({
  description: z.string().trim().min(30).max(2000),
  budget: z.number().int().min(0).max(100000000).optional(),
}).strict();

export type GenerationInput = z.infer<typeof generationInputSchema>;

export type GenerationMeta = {
  provider: "Google Gemini";
  model: string;
  stages: 3 | 4;
  revisionApplied: boolean;
  qualityScore: number;
  durationMs: number;
};

