import assert from "node:assert/strict";
import test from "node:test";
import { evaluatePlanQuality } from "./plan-quality.ts";
import type { PlanMatrix } from "./plan-schema.ts";

function choice(value: string, metric: "cost" | "capacity" | "risk", impact: number) {
  return {
    value,
    note: "This choice directly addresses a stated project constraint.",
    metric,
    impact,
  };
}

function matrix(): PlanMatrix {
  return {
    name: "Neighborhood Repair Workshop",
    subtitle: "A practical workshop that teaches residents to repair bicycles.",
    budget: 3000,
    branchNames: {
      baseline: "Weekend workshop",
      cautious: "Small appointment clinic",
      ambitious: "Multi-site repair day",
    },
    decisions: [
      {
        title: "Venue",
        baseline: choice("Community hall", "cost", 500),
        cautious: choice("Library garage", "cost", 250),
        ambitious: choice("Three neighborhood sites", "cost", 900),
      },
      {
        title: "Staffing",
        baseline: choice("Eight volunteers", "cost", 400),
        cautious: choice("Four certified mentors", "cost", 500),
        ambitious: choice("Twelve volunteer teams", "cost", 750),
      },
      {
        title: "Capacity",
        baseline: choice("Serve 80 residents", "capacity", 80),
        cautious: choice("Serve 40 appointments", "capacity", 40),
        ambitious: choice("Serve 180 residents", "capacity", 180),
      },
      {
        title: "Safety",
        baseline: choice("Tool briefing", "risk", 3),
        cautious: choice("Supervised workstations", "risk", 1),
        ambitious: choice("Site safety leads", "risk", 3),
      },
      {
        title: "Outreach",
        baseline: choice("School newsletters", "cost", 150),
        cautious: choice("Existing community list", "cost", 50),
        ambitious: choice("Local partner campaign", "cost", 400),
      },
    ],
  };
}

test("accepts a distinct plan that respects budget, risk, and reach", () => {
  const report = evaluatePlanQuality(matrix(), 3000);

  assert.equal(report.accepted, true);
  assert.equal(report.score, 100);
  assert.deepEqual(report.feedback, []);
});

test("requests revision when alternatives repeat the baseline", () => {
  const repeated = matrix();
  repeated.decisions = repeated.decisions.map((decision) => ({
    ...decision,
    cautious: { ...decision.baseline },
    ambitious: { ...decision.baseline },
  }));

  const report = evaluatePlanQuality(repeated, 3000);

  assert.equal(report.accepted, false);
  assert.equal(report.needsRevision, true);
  assert.ok(report.feedback.some((item) => item.includes("cautious")));
  assert.ok(report.feedback.some((item) => item.includes("ambitious")));
});

test("flags a plan whose branch costs exceed the requested maximum", () => {
  const report = evaluatePlanQuality(matrix(), 1000);
  const budgetCheck = report.checks.find((check) => check.id === "budget");

  assert.equal(budgetCheck?.passed, false);
  assert.ok(report.feedback.some((item) => item.includes("$1,000")));
});
