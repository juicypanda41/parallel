import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Parallel | Branch real-world plans",
  description: "Explore alternate plans, compare consequences, and merge the best decisions without losing the original.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
