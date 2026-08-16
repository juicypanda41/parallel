import { z } from "zod";

const briefItem = z.string().min(2).max(140);

export const planningBriefSchema = z.object({
  objective: z.string().min(10).max(220).describe("The concrete outcome the user wants."),
  audience: z.string().min(2).max(120).describe("The people who use or benefit from the project."),
  constraints: z.array(briefItem).min(2).max(6).describe("Hard limits such as budget, time, access, staffing, or location."),
  successMeasures: z.array(briefItem).min(2).max(5).describe("Observable ways to tell whether the project worked."),
  risks: z.array(briefItem).min(2).max(5).describe("Plausible failure modes the branches should handle differently."),
  nonNegotiables: z.array(briefItem).min(1).max(4).describe("Requirements every branch must preserve."),
});

export type PlanningBrief = z.infer<typeof planningBriefSchema>;

