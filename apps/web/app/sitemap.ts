import type { MetadataRoute } from "next";
import { getAppUrl } from "@/lib/apiExamples";
import { TOOLS } from "@/lib/tools";

export default function sitemap(): MetadataRoute.Sitemap {
  const paths = ["", "/tools", ...TOOLS.map((t) => `/tools/${t.slug}`), "/docs", "/file-handling", "/privacy", "/cookies"];
  return paths.map((path) => ({ url: `${getAppUrl()}${path}` }));
}
