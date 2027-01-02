import { createContext, useContext } from "react";
import type { LoadedAsset } from "@/components/preview/images";
import type { Caret } from "@/components/preview/draft";

/** Somewhere a new block can go. Without a block, "above" is the section's start and "below" its end. */
export interface Place {
  section: number;
  block: number | null;
  side: "above" | "below";
  /** Take the place of that block, which is an empty line. */
  replace?: boolean;
}

interface EditorContext {
  format: string;
  assets: ReadonlyMap<string, LoadedAsset>;
  /** Where the list of things to add is open. */
  insertAt: Place | null;
  setInsertAt: (place: Place | null) => void;
  /** Puts pictures in, or says why it couldn't. */
  addPictures: (files: File[], place: Place) => Promise<void>;
  addSignature: (drawing: Blob, place: Place) => Promise<void>;
  /** Swaps the file behind a picture. */
  replacePicture: (file: File, section: number, block: number) => Promise<void>;
  caret: Caret | null;
}

const Context = createContext<EditorContext | null>(null);
export const EditorProvider = Context.Provider;
export const useEditor = () => useContext(Context)!;
