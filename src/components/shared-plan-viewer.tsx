"use client";

import { useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { branchMetrics } from "@/lib/plans";
import { decodeSnapshot } from "@/lib/share";
import styles from "./shared-plan-viewer.module.css";

function subscribe(onChange: () => void) {
  window.addEventListener("hashchange", onChange);
  return () => window.removeEventListener("hashchange", onChange);
}

function getHash() {
  return window.location.hash.slice(1);
}

export function SharedPlanViewer() {
  const hash = useSyncExternalStore(subscribe, getHash, () => "");
  const snapshot = hash ? decodeSnapshot(hash) : null;
  const [selectedBranchId, setSelectedBranchId] = useState("");

  if (!hash) return <main className={styles.state}><span>PARALLEL</span><h1>Opening shared plan...</h1></main>;
  if (!snapshot) return <main className={styles.state}><span>INVALID SNAPSHOT</span><h1>This plan link is incomplete.</h1><p>Ask the sender to create a new read-only link.</p><Link href="/">Open Parallel</Link></main>;

  const project = snapshot.project;
  const branch = project.branches.find((item) => item.id === selectedBranchId) ?? project.branches.find((item) => item.id === snapshot.activeBranchId) ?? project.branches[0];
  const metrics = branchMetrics(branch);

  return <main className={styles.shell}>
    <header><Link href="/" className={styles.brand}><strong>parallel/</strong></Link><div><span>READ-ONLY SNAPSHOT</span><b>{project.name}</b></div><Link href="/" className={styles.openButton}>Open your own plan</Link></header>
    <section className={styles.hero}><div><span>SHARED ROUTE MAP</span><h1>{project.name}</h1><p>{project.subtitle}</p></div><aside><div><span>COST</span><strong>${metrics.cost.toLocaleString()}</strong></div><div><span>REACH</span><strong>{metrics.capacity}</strong></div><div><span>RISK</span><strong>{metrics.risk <= 3 ? "Low" : "High"}</strong></div></aside></section>
    <div className={styles.content}>
      <nav><span>PLAN ROUTES</span>{project.branches.map((item) => <button key={item.id} className={item.id === branch.id ? styles.active : ""} onClick={() => setSelectedBranchId(item.id)}><code>{item.parentId ? "branch" : "main"}</code><strong>{item.name}</strong><small>{item.decisions.length} decisions</small></button>)}</nav>
      <section className={styles.routePanel}>
        <div className={styles.routeHeading}><code>{branch.parentId ? "branch" : "main"}</code><strong>{branch.name}</strong><span>Shared {new Date(snapshot.sharedAt).toLocaleDateString()}</span></div>
        <div className={styles.route}>
          {branch.decisions.map((decision,index) => <article key={decision.id}><b>{index + 1}</b><div><span>{decision.title}</span><strong>{decision.value}</strong><p>{decision.note}</p></div></article>)}
        </div>
      </section>
    </div>
  </main>;
}
