import type { MetadataRoute } from "next";

const BASE = process.env.NEXT_PUBLIC_APP_URL || "https://luke-giveaway-app.vercel.app";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: ["/", "/terms", "/privacy"],
      disallow: ["/rooms", "/chat", "/profile", "/admin", "/api/", "/login", "/register", "/room/"],
    },
    sitemap: `${BASE}/sitemap.xml`,
  };
}
