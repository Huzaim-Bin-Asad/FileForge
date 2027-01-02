import { NextRequest, NextResponse } from "next/server";
import { count, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/lib/db/client";
import { templates } from "@/lib/db/schema";
import { getSessionUser } from "@/lib/auth/session";
import { formatSchema, styleSchema } from "@/lib/converters/styleSchema";
import { MAX_TEMPLATES, templateName } from "@/lib/templates";

export const runtime = "nodejs";

const createSchema = z.object({ name: templateName, format: formatSchema, style: styleSchema });

export async function POST(req: NextRequest) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Log in to save templates." }, { status: 401 });

  const parsed = createSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]!.message }, { status: 400 });
  }

  const [{ value: existing }] = await db
    .select({ value: count() })
    .from(templates)
    .where(eq(templates.userId, user.id));
  if (existing >= MAX_TEMPLATES) {
    return NextResponse.json(
      { error: `You have ${MAX_TEMPLATES} templates, which is the limit. Delete one to make room.` },
      { status: 400 }
    );
  }

  const [template] = await db
    .insert(templates)
    .values({ userId: user.id, ...parsed.data })
    .returning({ id: templates.id, name: templates.name, format: templates.format, style: templates.style });
  return NextResponse.json({ template }, { status: 201 });
}
