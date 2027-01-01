"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import { newPreviewId, onPreviewMessage, putHandoff, removeOldPreviews, type Handoff, type PreviewMessage } from "@/lib/preview/store";

/** A window of its own where there is room for one. Phones get a tab. */
function openWindow(url: string): Window | null {
  if (!window.matchMedia("(min-width: 768px)").matches) return window.open(url, "_blank");
  const { availWidth, availHeight } = window.screen;
  const width = Math.min(1320, availWidth - 60);
  const height = availHeight - 60;
  const left = window.screenX + Math.max(0, (window.outerWidth - width) / 2);
  return window.open(url, "_blank", `popup,width=${width},height=${height},left=${Math.round(left)},top=30`);
}

/** Opens the preview window for a file and hears back from it. */
export function usePreviewWindow(onMessage: (message: PreviewMessage, mine: boolean) => void) {
  const [id, setId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const opened = useRef<Window | null>(null);

  const receive = useEffectEvent((message: PreviewMessage) => {
    onMessage(message, message.id === id);
    if (message.id === id && message.result) setId(null);
  });
  useEffect(() => onPreviewMessage((message) => receive(message)), []);
  useEffect(() => {
    removeOldPreviews().catch(() => {
      // Storage is blocked. Opening a preview will say so.
    });
  }, []);

  async function launch(handoff: Omit<Handoff, "from">) {
    const next = newPreviewId();
    const url = `/preview?id=${next}`;
    setError(null);
    // Opened before anything is awaited, or the browser blocks it as a pop-up.
    const win = openWindow(url);
    try {
      await putHandoff(next, { ...handoff, from: window.location.pathname });
    } catch (err) {
      console.error("Storing a file for its preview failed", err);
      win?.close();
      setError("Your browser wouldn’t let us open the preview. Private windows and full disks can cause this. Try a normal window.");
      return;
    }
    if (!win) return window.location.assign(url);
    opened.current = win;
    setId(next);
  }

  /** Brings the window forward, or opens it again with the changes kept. */
  function show() {
    if (opened.current && !opened.current.closed) return opened.current.focus();
    const url = `/preview?id=${id}`;
    opened.current = openWindow(url);
    if (!opened.current) window.location.assign(url);
  }

  function forget() {
    setId(null);
    setError(null);
  }

  return { isOpen: id !== null, error, launch, show, forget };
}
