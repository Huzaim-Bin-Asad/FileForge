import { NextRequest, NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/lib/db/client";
import { templates } from "@/lib/db/schema";
import { getSessionUser } from "@/lib/auth/session";
import { styleSchema } from "@/lib/converters/styleSchema";
import { templateName } from "@/lib/templates";

export const runtime = "nodejs";

const updateSchema = z.object({ name: templateName, style: styleSchema });
const NOT_FOUND = "Template not found. It may have been deleted.";

type Params = { params: Promise<{ id: string }> };

export async function PATCH(req: NextRequest, { params }: Params) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Not authenticated." }, { status: 401 });
  const id = z.uuid().safeParse((await params).id);
  if (!id.success) return NextResponse.json({ error: NOT_FOUND }, { status: 404 });

  const parsed = updateSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]!.message }, { status: 400 });
  }

  const [template] = await db
    .update(templates)
    .set({ ...parsed.data, updatedAt: new Date() })
    .where(and(eq(templates.id, id.data), eq(templates.userId, user.id)))
    .returning({ id: templates.id, name: templates.name, format: templates.format, style: templates.style });
  if (!template) return NextResponse.json({ error: NOT_FOUND }, { status: 404 });
  return NextResponse.json({ template });
}

export async function DELETE(_req: NextRequest, { params }: Params) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Not authenticated." }, { status: 401 });
  const id = z.uuid().safeParse((await params).id);
  if (!id.success) return NextResponse.json({ error: NOT_FOUND }, { status: 404 });

  const [deleted] = await db
    .delete(templates)
    .where(and(eq(templates.id, id.data), eq(templates.userId, user.id)))
    .returning({ id: templates.id });
  if (!deleted) return NextResponse.json({ error: NOT_FOUND }, { status: 404 });
  return NextResponse.json({ ok: true });
}
