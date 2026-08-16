import type { Branch, Decision, Project } from "./plans";

export type DecisionDiff = {
  id: string;
  title: string;
  left: Decision | null;
  right: Decision | null;
  status: "same" | "changed" | "left-only" | "right-only";
};

export function compareBranches(left: Branch, right: Branch): DecisionDiff[] {
  const ids = new Set([...left.decisions.map((item) => item.id), ...right.decisions.map((item) => item.id)]);
  return [...ids].map((id) => {
    const leftDecision = left.decisions.find((item) => item.id === id) ?? null;
    const rightDecision = right.decisions.find((item) => item.id === id) ?? null;
    let status: DecisionDiff["status"] = "same";
    if (!leftDecision) status = "right-only";
    else if (!rightDecision) status = "left-only";
    else if (leftDecision.value !== rightDecision.value || leftDecision.note !== rightDecision.note) status = "changed";
    return { id, title: leftDecision?.title ?? rightDecision?.title ?? id, left: leftDecision, right: rightDecision, status };
  });
}

export function mergeBranches(left: Branch, right: Branch, choices: Record<string, "left" | "right">): Decision[] {
  return compareBranches(left, right).flatMap((diff) => {
    const selected = choices[diff.id] === "right" ? diff.right : diff.left;
    return selected ? [{ ...selected }] : [];
  });
}

export type ThreeWayDiff = {
  id: string;
  title: string;
  base: Decision | null;
  left: Decision | null;
  right: Decision | null;
  status: "unchanged" | "left-changed" | "right-changed" | "same-change" | "conflict";
  automaticChoice: "left" | "right" | null;
};

function sameDecision(left: Decision | null, right: Decision | null) {
  if (left === null || right === null) return left === right;
  return left.title === right.title && left.value === right.value && left.note === right.note && left.metric === right.metric && left.impact === right.impact;
}

function commonBase(project: Project, left: Branch, right: Branch) {
  if (left.parentId === right.parentId && left.baseDecisions && right.baseDecisions) return left.baseDecisions;
  if (right.parentId === left.id && right.baseDecisions) return right.baseDecisions;
  if (left.parentId === right.id && left.baseDecisions) return left.baseDecisions;

  const branchMap = new Map(project.branches.map((branch) => [branch.id, branch]));
  const leftAncestors = new Set<string>();
  let cursor: Branch | undefined = left;
  while (cursor) {
    leftAncestors.add(cursor.id);
    cursor = cursor.parentId ? branchMap.get(cursor.parentId) : undefined;
  }
  cursor = right;
  while (cursor && !leftAncestors.has(cursor.id)) cursor = cursor.parentId ? branchMap.get(cursor.parentId) : undefined;
  return cursor?.decisions ?? [];
}

export function compareThreeWays(project: Project, left: Branch, right: Branch): ThreeWayDiff[] {
  const baseDecisions = commonBase(project, left, right);
  const ids = new Set([...baseDecisions, ...left.decisions, ...right.decisions].map((decision) => decision.id));
  return [...ids].map((id) => {
    const base = baseDecisions.find((decision) => decision.id === id) ?? null;
    const leftDecision = left.decisions.find((decision) => decision.id === id) ?? null;
    const rightDecision = right.decisions.find((decision) => decision.id === id) ?? null;
    const leftChanged = !sameDecision(base, leftDecision);
    const rightChanged = !sameDecision(base, rightDecision);

    let status: ThreeWayDiff["status"] = "unchanged";
    let automaticChoice: ThreeWayDiff["automaticChoice"] = "left";
    if (sameDecision(leftDecision, rightDecision) && leftChanged) status = "same-change";
    else if (leftChanged && !rightChanged) status = "left-changed";
    else if (!leftChanged && rightChanged) { status = "right-changed"; automaticChoice = "right"; }
    else if (leftChanged && rightChanged) { status = "conflict"; automaticChoice = null; }
    return { id, title: leftDecision?.title ?? rightDecision?.title ?? base?.title ?? id, base, left: leftDecision, right: rightDecision, status, automaticChoice };
  });
}

export function resolveThreeWayMerge(diffs: ThreeWayDiff[], choices: Record<string, "left" | "right">) {
  return diffs.flatMap((diff) => {
    const selectedSide = diff.status === "conflict" ? (choices[diff.id] ?? "left") : (diff.automaticChoice ?? "left");
    const selected = selectedSide === "right" ? diff.right : diff.left;
    return selected ? [{ ...selected }] : [];
  });
}
