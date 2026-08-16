export type MetricKey = "cost" | "capacity" | "risk";

export type Decision = {
  id: string;
  title: string;
  value: string;
  note: string;
  metric: MetricKey;
  impact: number;
};

export type Branch = {
  id: string;
  name: string;
  color: string;
  parentId: string | null;
  baseDecisions?: Decision[];
  decisions: Decision[];
};

export type Project = {
  id: string;
  name: string;
  subtitle: string;
  budget: number;
  branches: Branch[];
};

export const branchColors = ["#ef6548", "#19a974", "#1f78d1", "#8c5bd6"];

const originalDecisions: Decision[] = [
  { id: "venue", title: "Venue", value: "Outdoor quad", note: "Biggest capacity, exposed to weather", metric: "cost", impact: 2200 },
  { id: "capacity", title: "Capacity", value: "500 people", note: "Open standing area", metric: "capacity", impact: 500 },
  { id: "experience", title: "Experience", value: "Single live stage", note: "High-energy, in-person only", metric: "cost", impact: 2600 },
  { id: "tickets", title: "Ticket price", value: "$15", note: "Break-even at 430 attendees", metric: "cost", impact: 0 },
  { id: "risk", title: "Weather risk", value: "High / 70% rain", note: "Forecast changed this morning", metric: "risk", impact: 8 },
];

export const seededProject: Project = {
  id: "campus-pulse",
  name: "Campus Pulse",
  subtitle: "A student-run music festival for the whole campus",
  budget: 8000,
  branches: [
    {
      id: "original",
      name: "Outdoor original",
      color: "#3fb950",
      parentId: null,
      decisions: originalDecisions.map((decision) => ({ ...decision })),
    },
    {
      id: "indoor",
      name: "Indoor pivot",
      color: "#ef6548",
      parentId: "original",
      baseDecisions: originalDecisions.map((decision) => ({ ...decision })),
      decisions: [
        { id: "venue", title: "Venue", value: "Student center", note: "Weather-safe, smaller room", metric: "cost", impact: 1800 },
        { id: "capacity", title: "Capacity", value: "250 people", note: "Fire-code maximum", metric: "capacity", impact: 250 },
        { id: "experience", title: "Experience", value: "Single live stage", note: "Intimate in-person show", metric: "cost", impact: 2300 },
        { id: "tickets", title: "Ticket price", value: "$18", note: "Higher price offsets capacity", metric: "cost", impact: 0 },
        { id: "risk", title: "Weather risk", value: "Low", note: "Fully indoors", metric: "risk", impact: 2 },
      ],
    },
    {
      id: "hybrid",
      name: "Hybrid broadcast",
      color: "#1f78d1",
      parentId: "original",
      baseDecisions: originalDecisions.map((decision) => ({ ...decision })),
      decisions: [
        { id: "venue", title: "Venue", value: "Student center", note: "Weather-safe, smaller room", metric: "cost", impact: 1800 },
        { id: "capacity", title: "Capacity", value: "250 + livestream", note: "Unlimited remote viewers", metric: "capacity", impact: 400 },
        { id: "experience", title: "Experience", value: "Stage + livestream", note: "Two-camera student broadcast", metric: "cost", impact: 3100 },
        { id: "tickets", title: "Ticket price", value: "$12", note: "Separate $5 streaming pass", metric: "cost", impact: 0 },
        { id: "risk", title: "Weather risk", value: "Low", note: "Fully indoors", metric: "risk", impact: 2 },
      ],
    },
  ],
};

export function branchMetrics(branch: Branch) {
  return branch.decisions.reduce(
    (total, decision) => ({ ...total, [decision.metric]: total[decision.metric] + decision.impact }),
    { cost: 0, capacity: 0, risk: 0 },
  );
}

export function forkBranch(source: Branch, name: string, color: string): Branch {
  return {
    ...source,
    id: `branch-${Date.now()}`,
    name,
    color,
    parentId: source.id,
    baseDecisions: source.decisions.map((decision) => ({ ...decision })),
    decisions: source.decisions.map((decision) => ({ ...decision })),
  };
}
