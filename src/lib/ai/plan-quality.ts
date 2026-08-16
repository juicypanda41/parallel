import type { PlanMatrix } from "@/lib/ai/plan-schema";

export type QualityCheck = {
  id: string;
  label: string;
  passed: boolean;
  weight: number;
};

export type PlanQualityReport = {
  score: number;
  accepted: boolean;
  needsRevision: boolean;
  checks: QualityCheck[];
  feedback: string[];
};

function normalize(value: string) {
  return value.trim().toLocaleLowerCase();
}

function metricTotal(matrix: PlanMatrix, branch: "baseline" | "cautious" | "ambitious", metric: "cost" | "capacity" | "risk") {
  return matrix.decisions.reduce((total, decision) => {
    const choice = decision[branch];
    return total + (choice.metric === metric ? choice.impact : 0);
  }, 0);
}

function differingChoices(matrix: PlanMatrix, branch: "cautious" | "ambitious") {
  return matrix.decisions.filter((decision) => normalize(decision.baseline.value) !== normalize(decision[branch].value)).length;
}

export function evaluatePlanQuality(matrix: PlanMatrix, requestedBudget?: number): PlanQualityReport {
  const requiredDifferences = Math.max(2, Math.ceil(matrix.decisions.length * 0.5));
  const branchNames = Object.values(matrix.branchNames).map(normalize);
  const decisionTitles = matrix.decisions.map((decision) => normalize(decision.title));
  const budget = requestedBudget ?? matrix.budget;
  const costs = (["baseline", "cautious", "ambitious"] as const).map((branch) => metricTotal(matrix, branch, "cost"));

  const checks: QualityCheck[] = [
    {
      id: "unique-branches",
      label: "Use three distinct branch strategies.",
      passed: new Set(branchNames).size === 3,
      weight: 15,
    },
    {
      id: "unique-decisions",
      label: "Use each decision category once.",
      passed: new Set(decisionTitles).size === decisionTitles.length,
      weight: 15,
    },
    {
      id: "cautious-distinction",
      label: `Change at least ${requiredDifferences} cautious choices from the baseline.`,
      passed: differingChoices(matrix, "cautious") >= requiredDifferences,
      weight: 15,
    },
    {
      id: "ambitious-distinction",
      label: `Change at least ${requiredDifferences} ambitious choices from the baseline.`,
      passed: differingChoices(matrix, "ambitious") >= requiredDifferences,
      weight: 15,
    },
    {
      id: "budget",
      label: `Keep every branch within the $${budget.toLocaleString()} maximum budget.`,
      passed: costs.every((cost) => cost <= budget),
      weight: 15,
    },
    {
      id: "cautious-risk",
      label: "Make the cautious branch no riskier than the baseline.",
      passed: metricTotal(matrix, "cautious", "risk") <= metricTotal(matrix, "baseline", "risk"),
      weight: 10,
    },
    {
      id: "ambitious-reach",
      label: "Make the ambitious branch reach at least as many people as the baseline.",
      passed: metricTotal(matrix, "ambitious", "capacity") >= metricTotal(matrix, "baseline", "capacity"),
      weight: 10,
    },
    {
      id: "grounded-notes",
      label: "Explain every choice with a specific note.",
      passed: matrix.decisions.every((decision) => {
        const notes = [decision.baseline.note, decision.cautious.note, decision.ambitious.note];
        return notes.every((note) => note.trim().split(/\s+/).length >= 5);
      }),
      weight: 5,
    },
  ];

  const score = checks.reduce((total, check) => total + (check.passed ? check.weight : 0), 0);
  const feedback = checks.filter((check) => !check.passed).map((check) => check.label);
  const structuralChecksPassed = checks.slice(0, 4).every((check) => check.passed);

  return {
    score,
    accepted: structuralChecksPassed && score >= 70,
    needsRevision: score < 90,
    checks,
    feedback,
  };
}

