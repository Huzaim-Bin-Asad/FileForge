import type { MetadataRoute } from "next";
import { getAppUrl } from "@/lib/apiExamples";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/api/", "/dashboard", "/convert", "/history", "/collections", "/templates", "/preview", "/api-keys", "/profile", "/reset-password"],
    },
    sitemap: `${getAppUrl()}/sitemap.xml`,
  };
}
