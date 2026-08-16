"use client";

import { useMemo, useState } from "react";
import type { GenerationMeta } from "@/lib/ai/contracts";
import { branchColors, branchMetrics, forkBranch, type Branch, type Decision, type Project } from "@/lib/plans";
import { compareBranches, compareThreeWays, resolveThreeWayMerge, type ThreeWayDiff } from "@/lib/merge";
import { encodeSnapshot } from "@/lib/share";
import { usePersistentProject } from "@/lib/use-persistent-project";
import styles from "./parallel-app.module.css";

type View = "map" | "compare" | "merge";

export function ParallelApp() {
  const { project, projects, setProject, selectProject, resetProject } = usePersistentProject();
  const [activeBranchId, setActiveBranchId] = useState("original");
  const [view, setView] = useState<View>("map");
  const [selectedDecision, setSelectedDecision] = useState<Decision | null>(null);
  const [leftId, setLeftId] = useState("indoor");
  const [rightId, setRightId] = useState("hybrid");
  const [choices, setChoices] = useState<Record<string, "left" | "right">>({});
  const [toast, setToast] = useState("");
  const [showNewProject, setShowNewProject] = useState(false);
  const [showNewDecision, setShowNewDecision] = useState(false);
  const [showShare, setShowShare] = useState(false);
  const [showGenerate, setShowGenerate] = useState(false);
  const isExample = project.id === "campus-pulse";

  const activeBranch = project.branches.find((branch) => branch.id === activeBranchId) ?? project.branches[0];
  const leftBranch = project.branches.find((branch) => branch.id === leftId) ?? project.branches[0];
  const rightBranch = project.branches.find((branch) => branch.id === rightId) ?? project.branches[1] ?? project.branches[0];
  const mergeDiffs = useMemo(() => compareThreeWays(project, leftBranch, rightBranch), [project, leftBranch, rightBranch]);

  function showToast(message: string) {
    setToast(message);
    window.setTimeout(() => setToast(""), 2600);
  }

  function createFork() {
    const nextColor = branchColors[project.branches.length % branchColors.length];
    const created = forkBranch(activeBranch, `${activeBranch.name} copy`, nextColor);
    setProject((current) => ({ ...current, branches: [...current.branches, created] }));
    setActiveBranchId(created.id);
    showToast("New branch created. The original is unchanged.");
  }

  function createProject(details: { name: string; subtitle: string; budget: number }) {
    const branchId = `route-${Date.now()}`;
    const nextProject: Project = {
      id: `project-${Date.now()}`,
      name: details.name,
      subtitle: details.subtitle,
      budget: details.budget,
      branches: [{ id: branchId, name: "Original route", color: "#3fb950", parentId: null, decisions: [] }],
    };
    setProject(nextProject);
    setActiveBranchId(branchId);
    setView("map");
    setShowNewProject(false);
    showToast("New project created. Add its first decision.");
  }

  function openGeneratedProject(nextProject: Project, meta: GenerationMeta) {
    setProject(nextProject);
    setActiveBranchId(nextProject.branches[0].id);
    setLeftId(nextProject.branches[1]?.id ?? nextProject.branches[0].id);
    setRightId(nextProject.branches[2]?.id ?? nextProject.branches[0].id);
    setChoices({});
    setView("map");
    setShowGenerate(false);
    showToast(`${meta.stages}-stage Gemini pipeline complete. Quality score ${meta.qualityScore}/100.`);
  }

  function addDecision(decision: Omit<Decision, "id">) {
    const created = { ...decision, id: `decision-${Date.now()}` };
    setProject((current) => ({
      ...current,
      branches: current.branches.map((branch) => branch.id === activeBranch.id ? { ...branch, decisions: [...branch.decisions, created] } : branch),
    }));
    setShowNewDecision(false);
    showToast("Decision added to this route.");
  }

  function exportRoute() {
    const payload = JSON.stringify({ project: project.name, route: activeBranch, metrics: branchMetrics(activeBranch) }, null, 2);
    const url = URL.createObjectURL(new Blob([payload], { type: "application/json" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `${project.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "") || "parallel-plan"}.json`;
    link.click();
    URL.revokeObjectURL(url);
    showToast("Route exported as JSON.");
  }

  function restoreDemo() {
    resetProject();
    setActiveBranchId("original");
    setView("map");
    showToast("Campus Pulse example opened.");
  }

  function changeProject(projectId: string) {
    const nextProject = projects.find((item) => item.id === projectId);
    if (!nextProject) return;
    selectProject(projectId);
    setActiveBranchId(nextProject.branches[0]?.id ?? "");
    setView("map");
  }

  function updateDecision(decision: Decision) {
    setProject((current) => ({
      ...current,
      branches: current.branches.map((branch) => branch.id !== activeBranch.id ? branch : {
        ...branch,
        decisions: branch.decisions.map((item) => item.id === decision.id ? decision : item),
      }),
    }));
    setSelectedDecision(null);
    showToast("Decision updated on this branch only.");
  }

  function completeMerge() {
    const decisions = resolveThreeWayMerge(mergeDiffs, choices);
    const merged: Branch = {
      id: `merged-${Date.now()}`,
      name: "Weather-safe merge",
      color: "#19a974",
      parentId: leftBranch.id,
      baseDecisions: leftBranch.decisions.map((decision) => ({ ...decision })),
      decisions,
    };
    setProject((current) => ({ ...current, branches: [...current.branches, merged] }));
    setActiveBranchId(merged.id);
    setView("map");
    showToast("Branches merged into a new plan.");
  }

  return (
    <main className={styles.shell}>
      <header className={styles.topbar}>
        <a className={styles.brand} href="#top" aria-label="Parallel home">
          <span>parallel/</span>
        </a>
        <div className={styles.projectTitle}>
          <span>{isExample ? "EXAMPLE PROJECT" : "YOUR PROJECT"}</span>
          <strong>{project.name}</strong>
          <i>general-innovation</i>
        </div>
        <nav className={styles.actions} aria-label="Project actions">
          <button className={styles.generateAction} onClick={() => setShowGenerate(true)}>Generate</button>
          <button onClick={() => setShowNewProject(true)}>New project</button>
          <button onClick={createFork}>Fork</button>
          <button onClick={() => setView("compare")}>Compare</button>
          <button onClick={() => setShowShare(true)}>Share</button>
          <button onClick={exportRoute} title="Export active route">Export</button>
          <button onClick={restoreDemo} title="Open the example project">Example</button>
          <button className={styles.primaryAction} onClick={() => setView("merge")}>Merge plans</button>
        </nav>
      </header>

      <p className={styles.purposeLine}>Turn one real-world goal into three testable plans, compare their tradeoffs, and merge the strongest decisions.</p>

      <section className={styles.workspace} id="top">
        <aside className={styles.sidebar}>
          <div className={styles.projectPicker}>
            <label htmlFor="project-picker">PROJECTS</label>
            <select id="project-picker" value={project.id} onChange={(event) => changeProject(event.target.value)}>
              {projects.map((item) => <option key={item.id} value={item.id}>{item.name}{item.id === "campus-pulse" ? " [EXAMPLE]" : ""}</option>)}
            </select>
            <button onClick={() => setShowNewProject(true)}>Create project</button>
            <small>Campus Pulse is the only included example. New projects are saved in this browser.</small>
          </div>
          <div className={styles.sideHeading}>
            <span>BRANCHES</span>
            <button onClick={createFork} aria-label="Fork active plan">+</button>
          </div>
          <div className={styles.branchList}>
            {project.branches.map((branch) => {
              const metrics = branchMetrics(branch);
              return (
                <button key={branch.id} className={branch.id === activeBranch.id ? styles.activeBranch : ""} onClick={() => { setActiveBranchId(branch.id); setView("map"); }}>
                  <code>{branch.parentId ? "branch" : "main"}</code>
                  <span><strong>{branch.name}</strong><small>${metrics.cost.toLocaleString()} / {metrics.capacity} reach</small></span>
                  {branch.id === activeBranch.id && <b>HEAD</b>}
                </button>
              );
            })}
          </div>
          {isExample && <div className={styles.constraintCard}>
            <span>ACTIVE CONSTRAINT</span>
            <strong>Rain forecast: 70%</strong>
            <p>The outdoor plan now carries a critical weather risk.</p>
            <button onClick={() => { setActiveBranchId("hybrid"); setView("map"); }}>View safer route</button>
          </div>}
        </aside>

        {view === "map" && <MapView project={project} branch={activeBranch} onSelect={setSelectedDecision} onCompare={() => setView("compare")} onAdd={() => setShowNewDecision(true)} />}
        {view === "compare" && <CompareView branches={project.branches} leftId={leftId} rightId={rightId} setLeftId={setLeftId} setRightId={setRightId} left={leftBranch} right={rightBranch} onMerge={() => setView("merge")} />}
        {view === "merge" && <MergeView left={leftBranch} right={rightBranch} diffs={mergeDiffs} choices={choices} setChoices={setChoices} onComplete={completeMerge} onCancel={() => setView("compare")} />}
      </section>

      {selectedDecision && <DecisionDialog decision={selectedDecision} onClose={() => setSelectedDecision(null)} onSave={updateDecision} />}
      {showNewProject && <NewProjectDialog onClose={() => setShowNewProject(false)} onCreate={createProject} />}
      {showNewDecision && <NewDecisionDialog onClose={() => setShowNewDecision(false)} onCreate={addDecision} />}
      {showShare && <ShareDialog project={project} activeBranchId={activeBranch.id} onClose={() => setShowShare(false)} onCopied={() => showToast("Read-only link copied.")} />}
      {showGenerate && <GenerateProjectDialog onClose={() => setShowGenerate(false)} onCreate={openGeneratedProject} />}
      {toast && <div className={styles.toast} role="status" aria-live="polite">{toast}</div>}
    </main>
  );
}

function GenerateProjectDialog({ onClose, onCreate }: { onClose: () => void; onCreate: (project: Project, meta: GenerationMeta) => void }) {
  const [description, setDescription] = useState("");
  const [budget, setBudget] = useState("");
  const [status, setStatus] = useState<"idle" | "loading">("idle");
  const [error, setError] = useState("");

  async function generate(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setStatus("loading");
    setError("");

    try {
      const response = await fetch("/api/generate-plan", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Parallel-Request": "generate-plan",
        },
        body: JSON.stringify({
          description: description.trim(),
          budget: budget === "" ? undefined : Number(budget),
        }),
      });
      const payload = await response.json() as { project?: Project; meta?: GenerationMeta; error?: string };

      if (!response.ok || !payload.project || !payload.meta) {
        throw new Error(payload.error ?? "Project generation failed.");
      }
      onCreate(payload.project, payload.meta);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Project generation failed.");
      setStatus("idle");
    }
  }

  return <div className={styles.dialogBackdrop} onMouseDown={status === "loading" ? undefined : onClose}><form className={`${styles.dialog} ${styles.generateDialog}`} onSubmit={generate} onMouseDown={(event) => event.stopPropagation()}>
    <div className={styles.dialogHeader}><div><span>GEMINI PROJECT GENERATOR</span><h2>Describe what you need to plan.</h2></div><button type="button" disabled={status === "loading"} onClick={onClose}>Close</button></div>
    <label><span>Project description</span><textarea autoFocus required minLength={30} maxLength={2000} rows={8} placeholder="I need to organize a free robotics competition for 200 middle school students. My budget is $6,000. It must work if it rains, include food, and be accessible." value={description} onChange={(event) => setDescription(event.target.value)}/><small>{description.length}/2000 characters</small></label>
    <label><span>Maximum budget, optional</span><input type="number" min="0" max="100000000" step="100" placeholder="6000" value={budget} onChange={(event) => setBudget(event.target.value)}/></label>
    <div className={styles.pipelineNote}><span>PROCESS</span><p>Constraint analysis / branch synthesis / deterministic quality gate / correction when needed</p></div>
    <div className={styles.dataNotice}>Your description is sent to Google Gemini to generate the plan. Do not include confidential or personal information. The API key stays on the server.</div>
    {error && <div className={styles.formError} role="alert">{error}</div>}
    <div className={styles.dialogActions}><button type="button" disabled={status === "loading"} onClick={onClose}>Cancel</button><button type="submit" disabled={status === "loading" || description.trim().length < 30}>{status === "loading" ? "Analyzing and building branches..." : "Generate project"}</button></div>
  </form></div>;
}

function MapView({ project, branch, onSelect, onCompare, onAdd }: { project: Project; branch: Branch; onSelect: (decision: Decision) => void; onCompare: () => void; onAdd: () => void }) {
  const metrics = branchMetrics(branch);
  return (
    <section className={styles.mainPanel}>
      <div className={styles.canvasHeader}>
        <div><span>ACTIVE ROUTE</span><h1>{branch.name}</h1><p>{project.subtitle}</p></div>
        <div className={styles.metrics}>
          <div><span>EST. COST</span><strong>${metrics.cost.toLocaleString()}</strong><small className={metrics.cost <= project.budget ? styles.good : styles.bad}>{metrics.cost <= project.budget ? "Within budget" : "Over budget"}</small></div>
          <div><span>REACH</span><strong>{metrics.capacity}</strong><small>people</small></div>
          <div><span>RISK</span><strong>{metrics.risk <= 3 ? "Low" : "High"}</strong><small className={metrics.risk <= 3 ? styles.good : styles.bad}>{metrics.risk <= 3 ? "Protected" : "Needs attention"}</small></div>
        </div>
      </div>
      <div className={styles.mapCanvas}>
        <div className={styles.mapGrid}/>
        <div className={styles.routeLabel}><code>{branch.parentId ? "branch" : "main"}</code>{branch.name}<span>{branch.decisions.length} decisions</span><button onClick={onAdd}>Add decision</button></div>
        {branch.decisions.length === 0 && <div className={styles.emptyRoute}><span>01</span><h2>Start with the first decision.</h2><p>Add the choices, constraints, and commitments that shape this plan. You can fork alternatives later.</p><button onClick={onAdd}>Add first decision</button></div>}
        <div className={styles.route}>
          {branch.decisions.map((decision, index) => (
            <button key={decision.id} className={styles.station} onClick={() => onSelect(decision)}>
              <span className={styles.node}><i>{index + 1}</i></span>
              <span className={styles.decisionCard}>
                <small>{decision.title}</small>
                <strong>{decision.value}</strong>
                <em>{decision.note}</em>
              </span>
            </button>
          ))}
        </div>
        <div className={styles.mapNote}>
          <strong>Every route keeps its history.</strong>
          <span>Edit this branch freely. The plan it came from will not change.</span>
          <button onClick={onCompare}>Compare with another route</button>
        </div>
      </div>
    </section>
  );
}

function CompareView({ branches, leftId, rightId, setLeftId, setRightId, left, right, onMerge }: { branches: Branch[]; leftId: string; rightId: string; setLeftId: (id: string) => void; setRightId: (id: string) => void; left: Branch; right: Branch; onMerge: () => void }) {
  const diffs = compareBranches(left, right);
  const leftMetrics = branchMetrics(left); const rightMetrics = branchMetrics(right);
  return <section className={styles.mainPanel}>
    <div className={styles.compareHeader}><div><span>ROUTE COMPARISON</span><h1>See what actually changed.</h1><p>Compare consequences before committing to a direction.</p></div><button className={styles.mergeCta} onClick={onMerge}>Merge the best parts</button></div>
    <div className={styles.branchSelectors}>
      <label><span>ROUTE A</span><select value={leftId} onChange={(event) => setLeftId(event.target.value)}>{branches.map((branch) => <option key={branch.id} value={branch.id}>{branch.name}</option>)}</select></label>
      <div>VS</div>
      <label><span>ROUTE B</span><select value={rightId} onChange={(event) => setRightId(event.target.value)}>{branches.map((branch) => <option key={branch.id} value={branch.id}>{branch.name}</option>)}</select></label>
    </div>
    <div className={styles.scoreboard}>
      <div><span>TOTAL COST</span><strong>${leftMetrics.cost.toLocaleString()}</strong><i>vs</i><strong>${rightMetrics.cost.toLocaleString()}</strong></div>
      <div><span>AUDIENCE REACH</span><strong>{leftMetrics.capacity}</strong><i>vs</i><strong>{rightMetrics.capacity}</strong></div>
      <div><span>RISK SCORE</span><strong>{leftMetrics.risk}</strong><i>vs</i><strong>{rightMetrics.risk}</strong></div>
    </div>
    <div className={styles.diffTable}>
      <div className={styles.diffHead}><span>DECISION</span><span>{left.name}</span><span>{right.name}</span></div>
      {diffs.map((diff) => <div className={diff.status === "changed" ? styles.changedRow : ""} key={diff.id}><strong>{diff.title}{diff.status === "changed" && <small>CHANGED</small>}</strong><span>{diff.left?.value ?? "Removed"}<small>{diff.left?.note}</small></span><span>{diff.right?.value ?? "Removed"}<small>{diff.right?.note}</small></span></div>)}
    </div>
  </section>;
}

function MergeView({ left, right, diffs, choices, setChoices, onComplete, onCancel }: { left: Branch; right: Branch; diffs: ThreeWayDiff[]; choices: Record<string, "left" | "right">; setChoices: React.Dispatch<React.SetStateAction<Record<string, "left" | "right">>>; onComplete: () => void; onCancel: () => void }) {
  const unresolved = diffs.filter((diff) => diff.status === "conflict" && !choices[diff.id]).length;
  return <section className={styles.mainPanel}>
    <div className={styles.compareHeader}><div><span>THREE-WAY MERGE STUDIO</span><h1>Combine changes without losing intent.</h1><p>Parallel compares both routes with their common ancestor and only asks about true conflicts.</p></div></div>
    <div className={styles.mergeSummary}><code>{left.name}</code><i>+</i><code>{right.name}</code><i>to</i><b>New merged route</b></div>
    <div className={styles.mergeList}>
      {diffs.map((diff) => {
        const choice = diff.status === "conflict" ? choices[diff.id] : diff.automaticChoice;
        return <article key={diff.id}>
          <div className={styles.mergeTitle}><span>{diff.title}</span>{diff.status === "conflict" ? <b>Both routes changed this</b> : <b className={styles.auto}>{diff.status === "unchanged" ? "Unchanged" : "Auto-merged"}</b>}</div>
          {diff.base && <div className={styles.baseValue}>COMMON ANCESTOR <strong>{diff.base.value}</strong></div>}
          <div className={styles.choiceGrid}>
            <button className={choice === "left" ? styles.selectedChoice : ""} onClick={() => diff.status === "conflict" && setChoices((current) => ({ ...current, [diff.id]: "left" }))}><small>{left.name}</small><strong>{diff.left?.value ?? "Remove decision"}</strong><span>{diff.left?.note ?? "This route removed the station."}</span>{choice === "left" && <em>{diff.status === "conflict" ? "Selected" : "Automatic"}</em>}</button>
            <button className={choice === "right" ? styles.selectedChoice : ""} onClick={() => diff.status === "conflict" && setChoices((current) => ({ ...current, [diff.id]: "right" }))}><small>{right.name}</small><strong>{diff.right?.value ?? "Remove decision"}</strong><span>{diff.right?.note ?? "This route removed the station."}</span>{choice === "right" && <em>{diff.status === "conflict" ? "Selected" : "Automatic"}</em>}</button>
          </div>
        </article>;
      })}
    </div>
    <div className={styles.mergeFooter}><span>{unresolved ? `${unresolved} conflict${unresolved === 1 ? "" : "s"} left to resolve` : "Ready to merge"}</span><button onClick={onCancel}>Back to comparison</button><button disabled={unresolved > 0} className={styles.completeMerge} onClick={onComplete}>Create merged route</button></div>
  </section>;
}

function DecisionDialog({ decision, onClose, onSave }: { decision: Decision; onClose: () => void; onSave: (decision: Decision) => void }) {
  const [draft, setDraft] = useState(decision);
  return <div className={styles.dialogBackdrop} onMouseDown={onClose}><form className={styles.dialog} onSubmit={(event) => { event.preventDefault(); onSave(draft); }} onMouseDown={(event) => event.stopPropagation()}>
    <div className={styles.dialogHeader}><div><span>EDIT DECISION</span><h2>{decision.title}</h2></div><button type="button" onClick={onClose} aria-label="Close">Close</button></div>
    <label><span>Decision</span><input value={draft.value} onChange={(event) => setDraft({ ...draft, value: event.target.value })}/></label>
    <label><span>Reasoning note</span><textarea rows={3} value={draft.note} onChange={(event) => setDraft({ ...draft, note: event.target.value })}/></label>
    <div className={styles.dialogActions}><button type="button" onClick={onClose}>Cancel</button><button type="submit">Save to this route</button></div>
  </form></div>;
}

function NewProjectDialog({ onClose, onCreate }: { onClose: () => void; onCreate: (details: { name: string; subtitle: string; budget: number }) => void }) {
  const [name, setName] = useState("");
  const [subtitle, setSubtitle] = useState("");
  const [budget, setBudget] = useState("5000");
  return <div className={styles.dialogBackdrop} onMouseDown={onClose}><form className={styles.dialog} onSubmit={(event) => { event.preventDefault(); onCreate({ name: name.trim(), subtitle: subtitle.trim(), budget: Number(budget) }); }} onMouseDown={(event) => event.stopPropagation()}>
    <div className={styles.dialogHeader}><div><span>NEW PROJECT</span><h2>Open a fresh route.</h2></div><button type="button" onClick={onClose} aria-label="Close">Close</button></div>
    <label><span>Project name</span><input autoFocus required maxLength={60} placeholder="Community art festival" value={name} onChange={(event) => setName(event.target.value)}/></label>
    <label><span>What are you planning?</span><textarea required rows={3} maxLength={180} placeholder="A free weekend event for local artists and families" value={subtitle} onChange={(event) => setSubtitle(event.target.value)}/></label>
    <label><span>Maximum budget</span><input required type="number" min="0" step="100" value={budget} onChange={(event) => setBudget(event.target.value)}/></label>
    <div className={styles.dialogActions}><button type="button" onClick={onClose}>Cancel</button><button type="submit">Create project</button></div>
  </form></div>;
}

function NewDecisionDialog({ onClose, onCreate }: { onClose: () => void; onCreate: (decision: Omit<Decision, "id">) => void }) {
  const [title, setTitle] = useState("");
  const [value, setValue] = useState("");
  const [note, setNote] = useState("");
  const [metric, setMetric] = useState<Decision["metric"]>("cost");
  const [impact, setImpact] = useState("0");
  return <div className={styles.dialogBackdrop} onMouseDown={onClose}><form className={styles.dialog} onSubmit={(event) => { event.preventDefault(); onCreate({ title: title.trim(), value: value.trim(), note: note.trim(), metric, impact: Number(impact) }); }} onMouseDown={(event) => event.stopPropagation()}>
    <div className={styles.dialogHeader}><div><span>NEW DECISION</span><h2>Add the next station.</h2></div><button type="button" onClick={onClose} aria-label="Close">Close</button></div>
    <div className={styles.formRow}>
      <label><span>Decision type</span><input autoFocus required maxLength={40} placeholder="Venue" value={title} onChange={(event) => setTitle(event.target.value)}/></label>
      <label><span>Chosen value</span><input required maxLength={80} placeholder="Library courtyard" value={value} onChange={(event) => setValue(event.target.value)}/></label>
    </div>
    <label><span>Reasoning note</span><textarea required rows={3} maxLength={180} placeholder="Accessible, available, and within walking distance" value={note} onChange={(event) => setNote(event.target.value)}/></label>
    <div className={styles.formRow}>
      <label><span>Metric affected</span><select value={metric} onChange={(event) => setMetric(event.target.value as Decision["metric"])}><option value="cost">Cost</option><option value="capacity">Audience reach</option><option value="risk">Risk</option></select></label>
      <label><span>Numeric impact</span><input required type="number" value={impact} onChange={(event) => setImpact(event.target.value)}/></label>
    </div>
    <div className={styles.dialogActions}><button type="button" onClick={onClose}>Cancel</button><button type="submit">Add decision</button></div>
  </form></div>;
}

function ShareDialog({ project, activeBranchId, onClose, onCopied }: { project: Project; activeBranchId: string; onClose: () => void; onCopied: () => void }) {
  const link = typeof window === "undefined" ? "" : `${window.location.origin}/share#${encodeSnapshot(project, activeBranchId)}`;
  async function copyLink() {
    await navigator.clipboard.writeText(link);
    onCopied();
    onClose();
  }
  return <div className={styles.dialogBackdrop} onMouseDown={onClose}><div className={styles.dialog} onMouseDown={(event) => event.stopPropagation()}>
    <div className={styles.dialogHeader}><div><span>READ-ONLY SNAPSHOT</span><h2>Share this exact plan.</h2></div><button type="button" onClick={onClose} aria-label="Close">Close</button></div>
    <div className={styles.shareBody}><p>The project is encoded inside the link. It opens on Vercel without an account or database and cannot modify your working copy.</p><label><span>SHARE LINK</span><textarea readOnly rows={4} value={link}/></label><small>Anyone with this link can view every route and decision currently in the project.</small></div>
    <div className={styles.dialogActions}><button type="button" onClick={onClose}>Cancel</button><button type="button" onClick={copyLink}>Copy read-only link</button></div>
  </div></div>;
}
