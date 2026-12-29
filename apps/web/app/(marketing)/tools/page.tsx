import type { Metadata } from "next";
import { PageHeading } from "@/components/site/Section";
import ToolDirectory from "@/components/site/ToolDirectory";
import { TOOLS } from "@/lib/tools";

export const metadata: Metadata = {
  title: "All conversions | FileForge",
  description: `The ${TOOLS.length} document conversions FileForge offers and what each one produces.`,
  alternates: { canonical: "/tools" },
};

export default function ToolsPage() {
  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-12 sm:px-6 sm:py-16">
      <PageHeading title="All conversions">
        Pick a direction, or drop any supported file on one of these pages and choose the format
        there.
      </PageHeading>
      <div className="mt-12">
        <ToolDirectory />
      </div>
    </div>
  );
}
