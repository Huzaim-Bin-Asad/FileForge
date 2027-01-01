import type { DraftSection } from "@/components/preview/draft";
import type { StyleChoice } from "@/components/templates/useStyleChoice";

/**
 * Hands a file to the preview page and keeps the changes made there, so
 * reloading it or logging in doesn't lose them. It all stays in this browser,
 * until the file is downloaded or a day has passed.
 */
export interface Handoff {
  file: File;
  type: string;
  targetExt: string;
  choice: StyleChoice;
  sessionId?: string;
  collectionId?: string;
  /** The page it came from. */
  from: string;
}
export interface SavedDraft {
  sections: DraftSection[];
  choice: StyleChoice;
}

const KEEP_MS = 24 * 60 * 60 * 1000;
const STORES = ["files", "drafts"] as const;

/** Starts with the time, which is how old ones are found. */
export const newPreviewId = () => `${Date.now()}-${crypto.randomUUID()}`;

let opening: Promise<IDBDatabase> | null = null;
function open(): Promise<IDBDatabase> {
  opening ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open("fileforge-preview", 1);
    request.onupgradeneeded = () => STORES.forEach((name) => request.result.createObjectStore(name));
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  }).catch((err) => {
    opening = null;
    throw err;
  });
  return opening;
}

async function run<T>(mode: IDBTransactionMode, work: (store: (name: (typeof STORES)[number]) => IDBObjectStore) => IDBRequest<T> | void): Promise<T | undefined> {
  const db = await open();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORES, mode);
    const request = work((name) => tx.objectStore(name));
    tx.oncomplete = () => resolve(request ? request.result : undefined);
    tx.onerror = tx.onabort = () => reject(tx.error);
  });
}

export const putHandoff = (id: string, handoff: Handoff) => run("readwrite", (store) => void store("files").put(handoff, id));
export const getHandoff = (id: string) => run<Handoff | undefined>("readonly", (store) => store("files").get(id));
export const putDraft = (id: string, draft: SavedDraft) => run("readwrite", (store) => void store("drafts").put(draft, id));
export const getDraft = (id: string) => run<SavedDraft | undefined>("readonly", (store) => store("drafts").get(id));
export const removePreview = (id: string) => run("readwrite", (store) => STORES.forEach((name) => store(name).delete(id)));

export async function removeOldPreviews(): Promise<void> {
  const keys = (await run("readonly", (store) => store("files").getAllKeys())) ?? [];
  for (const key of keys) if (!(Date.now() - parseInt(String(key)) < KEEP_MS)) await removePreview(String(key));
}
