"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useEffectEvent, useReducer, useRef, useState } from "react";
import { ArrowLeft, Download, Loader2, Palette, Undo2 } from "lucide-react";
import SuccessMark from "@/components/convert/SuccessMark";
import DocumentEditor from "@/components/preview/DocumentEditor";
import { EMPTY_DRAFT, draftReducer, toEdits, type DraftAction } from "@/components/preview/draft";
import StylePicker from "@/components/templates/StylePicker";
import { styleTiles } from "@/components/templates/styleTiles";
import type { StyleChoice } from "@/components/templates/useStyleChoice";
import Alert from "@/components/ui/Alert";
import Button, { ButtonLink } from "@/components/ui/Button";
import { requestConversion, requestPreview, saveBlob } from "@/lib/convert/client";
import { isStyledFormat } from "@/lib/converters/style";
import { getDraft, getHandoff, putDraft, putHandoff, removePreview, type Handoff, type SavedDraft } from "@/lib/preview/store";
import type { Template } from "@/lib/templates";
import { FORMAT_NAMES } from "@/lib/tools";
import { cn } from "@/lib/utils";

const LINK = "font-medium text-ember-deep underline underline-offset-3";

type Loading =
  | { status: "loading" }
  | { status: "missing" }
  | { status: "failed"; message: string }
  | { status: "ready"; handoff: Handoff; draft: SavedDraft };

/** Finds the chosen file and reads it, then hands over to the editor. */
export default function PreviewScreen({ id, templates, signedIn }: { id: string; templates: Template[]; signedIn: boolean }) {
  const [state, setState] = useState<Loading>({ status: "loading" });

  const loading = state.status === "loading";
  useEffect(() => {
    if (!loading) return;
    const controller = new AbortController();
    const { signal } = controller;
    async function load(): Promise<Loading> {
      const handoff = await getHandoff(id);
      if (!handoff) return { status: "missing" };
      const saved = await getDraft(id);
      if (saved) return { status: "ready", handoff, draft: saved };
      const result = await requestPreview(handoff.file, handoff.type, signal);
      if (!result.ok) return { status: "failed", message: result.message };
      const { sections } = draftReducer(EMPTY_DRAFT, { type: "load", sections: result.sections });
      return { status: "ready", handoff, draft: { sections, choice: handoff.choice } };
    }
    load()
      .catch((err): Loading => {
        if (!signal.aborted) console.error("Opening a preview failed", err);
        return { status: "missing" };
      })
      .then((next) => {
        if (!signal.aborted) setState(next);
      });
    return () => controller.abort();
  }, [loading, id]);

  if (state.status === "ready") return <Editor id={id} {...state} templates={templates} signedIn={signedIn} />;
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-lg flex-col items-center justify-center gap-4 px-4 text-center">
      {state.status === "loading" ? (
        <p role="status" className="flex items-center gap-3 text-ink-muted">
          <Loader2 className="h-5 w-5 animate-spin text-ember-deep" aria-hidden="true" />
          Reading your file…
        </p>
      ) : state.status === "missing" ? (
        <>
          <h1 className="type-display text-3xl text-ink">This preview has ended</h1>
          <p className="text-ink-muted">Previews close once the file is downloaded, or after a day. Choose your file again to start a new one.</p>
          <ButtonLink href={signedIn ? "/convert" : "/"}>Convert a file</ButtonLink>
        </>
      ) : (
        <>
          <h1 className="type-display text-3xl text-ink">We couldn’t show a preview</h1>
          <Alert>{state.message}</Alert>
          <Button variant="secondary" onClick={() => setState({ status: "loading" })}>
            Try again
          </Button>
        </>
      )}
    </main>
  );
}

function Editor({ id, handoff, draft: initial, templates, signedIn }: { id: string; handoff: Handoff; draft: SavedDraft; templates: Template[]; signedIn: boolean }) {
  const { file, type, targetExt: format, sessionId, collectionId } = handoff;
  const [draft, dispatch] = useReducer(draftReducer, initial.sections, (sections) => draftReducer(EMPTY_DRAFT, { type: "restore", sections }));
  const [choice, setChoice] = useState<StyleChoice>(initial.choice);
  const [stylesOpen, setStylesOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<{ filename: string; saved: boolean } | null>(null);
  const router = useRouter();

  const name = FORMAT_NAMES[format]!;
  const edited = draft.sections.some((s) => s.changed);

  useEffect(() => {
    document.title = `${file.name} to ${name} | FileForge`;
  }, [file.name, name]);

  // Keeps changes through a reload or logging in. Downloading removes them, and the next change puts them back.
  const { sections } = draft;
  const kept = useRef({ sections: initial.sections, choice: initial.choice, stored: true });
  const keep = useCallback(async () => {
    const last = kept.current;
    if (last.sections === sections && last.choice === choice) return;
    kept.current = { sections, choice, stored: true };
    try {
      if (!last.stored) await putHandoff(id, handoff);
      await putDraft(id, { sections, choice });
    } catch (err) {
      console.error("Keeping the changes failed", err);
    }
  }, [id, handoff, sections, choice]);
  useEffect(() => {
    const timer = window.setTimeout(keep, 500);
    window.addEventListener("pagehide", keep);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("pagehide", keep);
    };
  }, [keep]);
  const keepNow = useEffectEvent(keep);
  useEffect(() => () => void keepNow(), []);

  const undoRef = useRef<HTMLDivElement>(null);
  const edit = useCallback((action: DraftAction) => {
    dispatch(action);
    // What had focus is gone, and Undo is the likeliest next step.
    if (action.type === "remove" || action.type === "removeRow") {
      window.setTimeout(() => undoRef.current?.querySelector("button")?.focus({ preventScroll: true }));
    }
  }, []);

  async function download() {
    setBusy(true);
    setError(null);
    setDone(null);
    const result = await requestConversion({ file, type, sessionId, collectionId, style: choice, edits: toEdits(sections) });
    setBusy(false);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    const { blob, filename, conversionId } = result;
    saveBlob(blob, filename);
    setDone({ filename, saved: conversionId !== null });
    kept.current = { sections, choice, stored: false };
    removePreview(id).catch(() => {
      // It goes with the next day's clean-up.
    });
    // Or going back would show the history as it was before.
    router.refresh();
  }

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="sticky top-0 z-30 border-b border-line bg-surface-elevated">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 px-3 py-2.5 sm:px-5">
          <ButtonLink href={`${handoff.from}?resume=${id}`} variant="ghost" size="sm" aria-label="Back to the converter" className="-ml-1 px-2.5">
            <ArrowLeft className="h-4.5 w-4.5" aria-hidden="true" />
          </ButtonLink>
          <div className="min-w-0 flex-1 basis-40">
            <h1 className="truncate text-[15px] font-semibold text-ink" title={file.name}>
              {file.name}
            </h1>
            <p className="truncate text-sm text-ink-muted">
              {name} preview. {edited ? "Edited." : "Click any text to change it."}
            </p>
          </div>
          <div ref={undoRef} className="flex flex-wrap items-center gap-2">
            <Button variant="secondary" size="sm" disabled={draft.past.length === 0 || busy} onClick={() => dispatch({ type: "undo" })}>
              <Undo2 className="h-4 w-4" aria-hidden="true" />
              Undo
            </Button>
            <Button variant="secondary" size="sm" className="lg:hidden" aria-expanded={stylesOpen} aria-controls="styles" onClick={() => setStylesOpen((open) => !open)}>
              <Palette className="h-4 w-4" aria-hidden="true" />
              Style
            </Button>
            <Button size="sm" loading={busy} onClick={download} aria-label={busy ? undefined : `Download ${name}`}>
              {busy ? null : <Download className="h-4 w-4" aria-hidden="true" />}
              {busy ? "Making it…" : "Download"}
              {busy ? null : <span className="hidden sm:inline">{name}</span>}
            </Button>
          </div>
        </div>
        <div aria-live="polite">
          {error ? (
            <div className="px-3 pb-3 sm:px-5">
              <Alert>{error}</Alert>
            </div>
          ) : done ? (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-line px-3 py-2 text-sm text-ink sm:px-5">
              <SuccessMark />
              <p className="min-w-0 flex-1 basis-48 break-words">
                {done.filename} should be in your downloads.{" "}
                {done.saved ? (
                  <>
                    It’s also in your{" "}
                    <Link href="/history" className={LINK}>
                      history
                    </Link>
                    .
                  </>
                ) : signedIn ? (
                  "This copy wasn’t saved to your history, so keep the download."
                ) : (
                  <>
                    We didn’t keep a copy.{" "}
                    <Link href="/signup" className={LINK}>
                      Create an account
                    </Link>{" "}
                    if you want results saved next time.
                  </>
                )}
              </p>
              <ButtonLink href={handoff.from} variant="secondary" size="sm">
                Convert another file
              </ButtonLink>
            </div>
          ) : null}
        </div>
      </header>

      <div className="flex flex-1 flex-col lg:flex-row-reverse" inert={busy}>
        <aside
          id="styles"
          aria-label="Style"
          className={cn(
            "border-b border-line bg-surface-elevated p-4 lg:sticky lg:top-16 lg:block lg:h-[calc(100dvh-4rem)] lg:w-80 lg:shrink-0 lg:self-start lg:overflow-y-auto lg:border-b-0 lg:border-l lg:p-5",
            !stylesOpen && "hidden"
          )}
        >
          <StylePicker format={format} choice={choice} onChange={setChoice} templates={templates} signedIn={signedIn} returnTo={`/preview?id=${id}`} beforeLeaving={keep} />
          <p className="mt-4 text-sm text-ink-muted">Page breaks and column widths may differ a little in the real file. Your original isn’t touched.</p>
        </aside>
        <main className="min-w-0 flex-1 px-2 py-4 sm:p-8">
          <DocumentEditor
            sections={sections}
            format={format}
            style={isStyledFormat(format) ? styleTiles(format, choice, templates).selected.style : null}
            revision={draft.revision}
            added={draft.added}
            dispatch={edit}
          />
        </main>
      </div>
    </div>
  );
}
