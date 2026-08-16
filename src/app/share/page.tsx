import type { Metadata } from "next";
import { SharedPlanViewer } from "@/components/shared-plan-viewer";

export const metadata: Metadata = {
  title: "Shared plan · Parallel",
  description: "Explore a read-only Parallel planning snapshot.",
};

export default function SharedPlanPage() {
  return <SharedPlanViewer />;
}
