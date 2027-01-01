import type { DraftSection } from "@/components/preview/draft";
import type { StyleChoice } from "@/components/templates/useStyleChoice";

/**
 * Hands a file to the preview window and keeps the changes made there, so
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
export const putDraft = (id: string, draft: SavedDraft) => run("readwrite", (store) => void store("drafts").put(draft, id));
export const getDraft = (id: string) => run<SavedDraft | undefined>("readonly", (store) => store("drafts").get(id));
export const removePreview = (id: string) => run("readwrite", (store) => STORES.forEach((name) => store(name).delete(id)));

/** The window opens before its file is stored, so this waits a little for it. */
export async function waitForHandoff(id: string, signal: AbortSignal): Promise<Handoff | null> {
  for (let tries = 0; tries < 25 && !signal.aborted; tries++) {
    const found = await run<Handoff | undefined>("readonly", (store) => store("files").get(id));
    if (found) return found;
    await new Promise((resolve) => window.setTimeout(resolve, 200));
  }
  return null;
}

export async function removeOldPreviews(): Promise<void> {
  const keys = (await run("readonly", (store) => store("files").getAllKeys())) ?? [];
  for (const key of keys) if (!(Date.now() - parseInt(String(key)) < KEEP_MS)) await removePreview(String(key));
}

/* ---------- Telling the page it came from ---------- */

export interface PreviewMessage {
  id: string;
  sessionId?: string;
  /** Null when converting failed. */
  result: { blob: Blob; filename: string; conversionId: string | null } | null;
}
const CHANNEL = "fileforge-preview";

export function announce(message: PreviewMessage): void {
  const channel = new BroadcastChannel(CHANNEL);
  channel.postMessage(message);
  channel.close();
}

export function onPreviewMessage(listener: (message: PreviewMessage) => void): () => void {
  const channel = new BroadcastChannel(CHANNEL);
  channel.onmessage = (event: MessageEvent<PreviewMessage>) => listener(event.data);
  return () => channel.close();
}
