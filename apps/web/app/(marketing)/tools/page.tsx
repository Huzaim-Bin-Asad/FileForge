import type { Metadata } from "next";
import { PageBand, container } from "@/components/site/Section";
import ToolDirectory from "@/components/site/ToolDirectory";
import { TOOLS } from "@/lib/tools";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "All conversions | FileForge",
  description: `The ${TOOLS.length} document conversions FileForge offers and what each one produces.`,
  alternates: { canonical: "/tools" },
};

export default function ToolsPage() {
  return (
    <>
      <PageBand
        title="All conversions"
        intro="Pick a direction, or drop any supported file on one of these pages and choose the format there."
      />
      <div className={cn(container, "py-9 sm:py-20")}>
        <ToolDirectory />
      </div>
    </>
  );
}
