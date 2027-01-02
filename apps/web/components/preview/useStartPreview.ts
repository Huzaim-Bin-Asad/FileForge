"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { getDraft, getHandoff, newPreviewId, putDraft, putHandoff, removeOldPreviews, removePreview, type Handoff } from "@/lib/preview/store";

/**
 * Takes a file to the preview page. Coming back from there calls `restore`
 * with what was chosen, and going forward again keeps the edits.
 */
export function useStartPreview(restore: (handoff: Handoff) => void) {
  const router = useRouter();
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const resumed = useRef<Pick<Handoff, "file" | "pictures" | "type"> & { id: string } | null>(null);

  const onFound = useEffectEvent(restore);
  useEffect(() => {
    let left = false;
    async function resume() {
      await removeOldPreviews();
      const id = new URLSearchParams(window.location.search).get("resume");
      if (!id) return;
      const [handoff, draft] = await Promise.all([getHandoff(id), getDraft(id)]);
      if (left || !handoff) return;
      resumed.current = { id, file: handoff.file, pictures: handoff.pictures, type: handoff.type };
      onFound({ ...handoff, choice: draft?.choice ?? handoff.choice });
    }
    resume().catch(() => {
      // Storage is blocked. Starting a preview will say so.
    });
    return () => {
      left = true;
    };
  }, []);

  async function start(handoff: Omit<Handoff, "from">) {
    const before = resumed.current;
    const same = before !== null && (handoff.pictures ? before.pictures === handoff.pictures : before.file === handoff.file) && before.type === handoff.type;
    const id = same ? before.id : newPreviewId();
    const from = window.location.pathname;
    setStarting(true);
    setError(null);
    try {
      await putHandoff(id, { ...handoff, from });
      const draft = same ? await getDraft(id) : undefined;
      if (draft) await putDraft(id, { ...draft, choice: handoff.choice });
      if (before && !same) await removePreview(before.id);
    } catch (err) {
      console.error("Storing a file for its preview failed", err);
      setStarting(false);
      setError("Your browser wouldn’t let us open the preview. Private windows and full disks can cause this. Try a normal window.");
      return;
    }
    // So the browser's Back button finds the file again too.
    window.history.replaceState(null, "", `${from}?resume=${id}`);
    router.push(`/preview?id=${id}`);
  }

  return { start, starting, error };
}
