import type { DraftSection } from "@/components/preview/draft";
import type { Extras } from "@/lib/converters/extras";
import type { StyleChoice } from "@/components/templates/useStyleChoice";

/**
 * Hands a file to the preview page and keeps the changes made there, so
 * reloading it or logging in doesn't lose them. It all stays in this browser,
 * until the file is downloaded or a day has passed.
 */
export interface Handoff {
  file: File;
  /** When pictures were chosen, all of them in order. `file` is the first. */
  pictures?: Picture[];
  type: string;
  targetExt: string;
  choice: StyleChoice;
  sessionId?: string;
  collectionId?: string;
  /** The page it came from. */
  from: string;
}
/** Kept as bytes, since Safari can lose the contents of a stored File. */
type StoredHandoff = Omit<Handoff, "file"> & { name: string; mime: string; bytes: ArrayBuffer };
export interface SavedDraft {
  sections: DraftSection[];
  choice: StyleChoice;
  /** Without the password, which is never stored. */
  extras?: Extras;
}
/** A picture or PDF added in the preview. */
export interface Asset {
  name: string;
  mime: string;
  bytes: ArrayBuffer;
  /** In pixels, for pictures. */
  width?: number;
  height?: number;
}

export type Picture = Asset & { id: string };

const KEEP_MS = 24 * 60 * 60 * 1000;
const STORES = ["files", "drafts", "assets"] as const;

/** Starts with the time, which is how old ones are found. */
export const newPreviewId = () => `${Date.now()}-${crypto.randomUUID()}`;

let opening: Promise<IDBDatabase> | null = null;
function open(): Promise<IDBDatabase> {
  opening ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open("fileforge-previews", 2);
    request.onupgradeneeded = () => {
      for (const name of STORES) if (!request.result.objectStoreNames.contains(name)) request.result.createObjectStore(name);
    };
    request.onblocked = () => reject(new Error("Another tab is holding an older version open"));
    request.onsuccess = () => {
      // Lets a newer version in another tab go ahead.
      request.result.onversionchange = () => {
        request.result.close();
        opening = null;
      };
      resolve(request.result);
    };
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

export async function putHandoff(id: string, { file, ...rest }: Handoff): Promise<void> {
  const stored: StoredHandoff = { ...rest, name: file.name, mime: file.type, bytes: await file.arrayBuffer() };
  await run("readwrite", (store) => void store("files").put(stored, id));
}
export async function getHandoff(id: string): Promise<Handoff | undefined> {
  const stored = await run<StoredHandoff | undefined>("readonly", (store) => store("files").get(id));
  if (!stored) return undefined;
  const { name, mime, bytes, ...rest } = stored;
  return { ...rest, file: new File([bytes], name, { type: mime }) };
}
export const putDraft = (id: string, draft: SavedDraft) => run("readwrite", (store) => void store("drafts").put(draft, id));
export const getDraft = (id: string) => run<SavedDraft | undefined>("readonly", (store) => store("drafts").get(id));
/** Assets are kept one by one, since drafts are saved on every pause in typing. */
const assetsOf = (id: string) => IDBKeyRange.bound([id], [id, []]);
export const putAsset = (id: string, assetId: string, asset: Asset) => run("readwrite", (store) => void store("assets").put({ ...asset, id: assetId }, [id, assetId]));
export async function getAssets(id: string): Promise<Map<string, Asset>> {
  const found = (await run<(Asset & { id: string })[]>("readonly", (store) => store("assets").getAll(assetsOf(id)))) ?? [];
  return new Map(found.map(({ id, ...asset }) => [id, asset]));
}
export const removePreview = (id: string) =>
  run("readwrite", (store) => {
    store("files").delete(id);
    store("drafts").delete(id);
    store("assets").delete(assetsOf(id));
  });

export async function removeOldPreviews(): Promise<void> {
  const keys = (await run("readonly", (store) => store("files").getAllKeys())) ?? [];
  for (const key of keys) if (!(Date.now() - parseInt(String(key)) < KEEP_MS)) await removePreview(String(key));
}
