import type { Project } from "./plans";

export type SharedSnapshot = {
  version: 1;
  project: Project;
  activeBranchId: string;
  sharedAt: string;
};

export function encodeSnapshot(project: Project, activeBranchId: string) {
  const snapshot: SharedSnapshot = { version: 1, project, activeBranchId, sharedAt: new Date().toISOString() };
  const bytes = new TextEncoder().encode(JSON.stringify(snapshot));
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
}

export function decodeSnapshot(value: string): SharedSnapshot | null {
  try {
    const normalized = value.replaceAll("-", "+").replaceAll("_", "/");
    const padded = normalized + "=".repeat((4 - normalized.length % 4) % 4);
    const binary = atob(padded);
    const bytes = Uint8Array.from(binary, (character) => character.charCodeAt(0));
    const parsed = JSON.parse(new TextDecoder().decode(bytes)) as SharedSnapshot;
    if (parsed.version !== 1 || !parsed.project?.branches?.length) return null;
    return parsed;
  } catch {
    return null;
  }
}
