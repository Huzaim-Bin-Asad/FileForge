import "server-only";
import { and, desc, eq, sql } from "drizzle-orm";
import { db } from "@/lib/db/client";
import { collections, conversions } from "@/lib/db/schema";

export const PAGE_SIZE = 50;

/** The list's filters as they appear in the URL. */
export interface ListSearchParams {
  q?: string | string[];
  format?: string | string[];
  page?: string | string[];
}

function first(value: string | string[] | undefined): string {
  return ((Array.isArray(value) ? value[0] : value) ?? "").trim();
}

/** One page of a user's saved conversions, newest first, filtered in the database. */
export async function listConversions(
  userId: string,
  params: ListSearchParams,
  collectionId?: string
) {
  const query = first(params.q).slice(0, 200);
  const format = first(params.format);
  const page = Math.min(Math.max(Number.parseInt(first(params.page), 10) || 1, 1), 100_000);

  const scope = and(
    eq(conversions.userId, userId),
    collectionId ? eq(conversions.collectionId, collectionId) : undefined
  );
  const [rows, formatRows, userCollections] = await Promise.all([
    db
      .select({
        id: conversions.id,
        originalFilename: conversions.originalFilename,
        sourceFormat: conversions.sourceFormat,
        targetFormat: conversions.targetFormat,
        createdAt: conversions.createdAt,
        collectionId: conversions.collectionId,
        collectionName: collections.name,
        mimeType: conversions.mimeType,
      })
      .from(conversions)
      .leftJoin(collections, eq(collections.id, conversions.collectionId))
      .where(
        and(
          scope,
          // Not LIKE: "%" and "_" are ordinary characters in a filename.
          query
            ? sql`strpos(lower(${conversions.originalFilename}), lower(${query})) > 0`
            : undefined,
          format ? eq(conversions.targetFormat, format) : undefined
        )
      )
      .orderBy(desc(conversions.createdAt), desc(conversions.id))
      // One extra row says whether an older page exists.
      .limit(PAGE_SIZE + 1)
      .offset((page - 1) * PAGE_SIZE),
    db.selectDistinct({ format: conversions.targetFormat }).from(conversions).where(scope),
    db
      .select({ id: collections.id, name: collections.name })
      .from(collections)
      .where(eq(collections.userId, userId))
      .orderBy(desc(collections.createdAt)),
  ]);

  return {
    query,
    format,
    page,
    hasOlder: rows.length > PAGE_SIZE,
    /** Every target format in scope; empty means nothing is saved at all. */
    formats: formatRows.map((r) => r.format).sort(),
    collections: userCollections,
    items: rows.slice(0, PAGE_SIZE).map(({ mimeType, createdAt, ...row }) => ({
      ...row,
      createdAt: createdAt.toISOString(),
      hasFile: mimeType !== null,
    })),
  };
}
