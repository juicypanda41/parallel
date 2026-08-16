import { z } from "zod";
import type { Branch, Decision, Project } from "@/lib/plans";

const choiceSchema = z.object({
  value: z.string().min(1).max(90).describe("The concrete choice made for this branch."),
  note: z.string().min(1).max(180).describe("A concise reason that connects the choice to the user's needs."),
  metric: z.enum(["cost", "capacity", "risk"]).describe("The main measurable effect of this choice."),
  impact: z.number().int().min(0).max(10000000).describe("Cost in dollars, people reached, or a risk contribution from 0 to 10."),
});

export const planMatrixSchema = z.object({
  name: z.string().min(2).max(60).describe("A specific, plain project name."),
  subtitle: z.string().min(10).max(180).describe("One sentence describing the project and intended users."),
  budget: z.number().int().min(0).max(100000000).describe("A realistic maximum budget in US dollars."),
  branchNames: z.object({
    baseline: z.string().min(2).max(40).describe("The practical default plan."),
    cautious: z.string().min(2).max(40).describe("A lower-risk alternative."),
    ambitious: z.string().min(2).max(40).describe("A higher-impact alternative."),
  }),
  decisions: z.array(z.object({
    title: z.string().min(2).max(40).describe("A shared decision category used by all three branches."),
    baseline: choiceSchema,
    cautious: choiceSchema,
    ambitious: choiceSchema,
  })).min(5).max(7),
});

export type PlanMatrix = z.infer<typeof planMatrixSchema>;

function decisionId(title: string, index: number) {
  const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
  return `${slug || "decision"}-${index + 1}`;
}

function makeDecisions(matrix: PlanMatrix, branch: "baseline" | "cautious" | "ambitious"): Decision[] {
  return matrix.decisions.map((decision, index) => ({
    id: decisionId(decision.title, index),
    title: decision.title,
    ...decision[branch],
  }));
}

export function buildGeneratedProject(matrix: PlanMatrix, requestedBudget?: number): Project {
  const projectId = `project-${crypto.randomUUID()}`;
  const baselineId = `main-${crypto.randomUUID()}`;
  const baselineDecisions = makeDecisions(matrix, "baseline");

  const baseline: Branch = {
    id: baselineId,
    name: matrix.branchNames.baseline,
    color: "#5f6368",
    parentId: null,
    decisions: baselineDecisions,
  };

  const makeAlternative = (kind: "cautious" | "ambitious", color: string): Branch => ({
    id: `${kind}-${crypto.randomUUID()}`,
    name: matrix.branchNames[kind],
    color,
    parentId: baselineId,
    baseDecisions: baselineDecisions.map((decision) => ({ ...decision })),
    decisions: makeDecisions(matrix, kind),
  });

  return {
    id: projectId,
    name: matrix.name,
    subtitle: matrix.subtitle,
    budget: requestedBudget ?? matrix.budget,
    branches: [
      baseline,
      makeAlternative("cautious", "#174ea6"),
      makeAlternative("ambitious", "#6b4f1d"),
    ],
  };
}
