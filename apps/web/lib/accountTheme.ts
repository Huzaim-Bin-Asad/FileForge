import "server-only";
import { eq } from "drizzle-orm";
import type { AppearanceColors } from "@/lib/appearance";
import { db } from "@/lib/db/client";
import { users } from "@/lib/db/schema";

/** The saved colors, and the current email, which the session's copy can lag behind by 15 minutes. */
export async function getAccountTheme(userId: string): Promise<{ email: string | null; colors: AppearanceColors | null }> {
  const [row] = await db
    .select({
      email: users.email,
      background: users.themeBackground,
      accent: users.themeAccent,
      text: users.themeText,
    })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);
  if (!row) return { email: null, colors: null };
  const { email, background, accent, text } = row;
  return { email, colors: background && accent && text ? { background, accent, text } : null };
}
