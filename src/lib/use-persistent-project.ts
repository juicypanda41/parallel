"use client";

import { useCallback, useSyncExternalStore, type SetStateAction } from "react";
import { seededProject, type Project } from "./plans";

type Workspace = {
  activeProjectId: string;
  projects: Project[];
};

const storageKey = "parallel-workspace-v1";
const legacyStorageKey = "parallel-project-v1";
const updateEvent = "parallel-workspace-update";
const fallbackWorkspace: Workspace = {
  activeProjectId: seededProject.id,
  projects: [seededProject],
};
const fallbackSnapshot = JSON.stringify(fallbackWorkspace);

function subscribe(onStoreChange: () => void) {
  window.addEventListener(updateEvent, onStoreChange);
  window.addEventListener("storage", onStoreChange);
  return () => {
    window.removeEventListener(updateEvent, onStoreChange);
    window.removeEventListener("storage", onStoreChange);
  };
}

function getSnapshot() {
  const stored = window.localStorage.getItem(storageKey);
  if (stored) return stored;

  const legacy = window.localStorage.getItem(legacyStorageKey);
  if (!legacy) return fallbackSnapshot;

  try {
    const project = JSON.parse(legacy) as Project;
    return JSON.stringify({ activeProjectId: project.id, projects: [project] });
  } catch {
    return fallbackSnapshot;
  }
}

function readWorkspace() {
  try {
    return JSON.parse(getSnapshot()) as Workspace;
  } catch {
    window.localStorage.removeItem(storageKey);
    return fallbackWorkspace;
  }
}

function writeWorkspace(workspace: Workspace) {
  window.localStorage.setItem(storageKey, JSON.stringify(workspace));
  window.dispatchEvent(new Event(updateEvent));
}

export function usePersistentProject() {
  const snapshot = useSyncExternalStore(subscribe, getSnapshot, () => fallbackSnapshot);
  let workspace = fallbackWorkspace;
  try {
    workspace = JSON.parse(snapshot) as Workspace;
  } catch {
    workspace = fallbackWorkspace;
  }

  const project = workspace.projects.find((item) => item.id === workspace.activeProjectId) ?? workspace.projects[0] ?? seededProject;

  const setProject = useCallback((update: SetStateAction<Project>) => {
    const currentWorkspace = readWorkspace();
    const currentProject = currentWorkspace.projects.find((item) => item.id === currentWorkspace.activeProjectId) ?? currentWorkspace.projects[0] ?? seededProject;
    const nextProject = typeof update === "function" ? update(currentProject) : update;
    const exists = currentWorkspace.projects.some((item) => item.id === nextProject.id);
    writeWorkspace({
      activeProjectId: nextProject.id,
      projects: exists
        ? currentWorkspace.projects.map((item) => item.id === nextProject.id ? nextProject : item)
        : [...currentWorkspace.projects, nextProject],
    });
  }, []);

  const selectProject = useCallback((projectId: string) => {
    const currentWorkspace = readWorkspace();
    if (!currentWorkspace.projects.some((item) => item.id === projectId)) return;
    writeWorkspace({ ...currentWorkspace, activeProjectId: projectId });
  }, []);

  const resetProject = useCallback(() => {
    const currentWorkspace = readWorkspace();
    const withoutExample = currentWorkspace.projects.filter((item) => item.id !== seededProject.id);
    writeWorkspace({ activeProjectId: seededProject.id, projects: [seededProject, ...withoutExample] });
  }, []);

  return { project, projects: workspace.projects, setProject, selectProject, resetProject };
}
