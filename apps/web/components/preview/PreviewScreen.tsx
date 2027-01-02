"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useEffectEvent, useMemo, useReducer, useRef, useState, type ClipboardEvent, type DragEvent } from "react";
import { ArrowLeft, Download, Loader2, Palette, Redo2, Undo2 } from "lucide-react";
import SuccessMark from "@/components/convert/SuccessMark";
import DocumentEditor from "@/components/preview/DocumentEditor";
import DocumentSetup from "@/components/preview/DocumentSetup";
import EditorBar from "@/components/preview/EditorBar";
import { EMPTY_DRAFT, draftReducer, toEdits, type DraftAction, type NewBlock } from "@/components/preview/draft";
import { EditorProvider, type Place } from "@/components/preview/editorContext";
import { LOGO_SIDE, loadAsset, readPicture, type LoadedAsset } from "@/components/preview/images";
import { selectionIn } from "@/components/preview/richText";
import StylePicker from "@/components/templates/StylePicker";
import { styleTiles } from "@/components/templates/styleTiles";
import type { StyleChoice } from "@/components/templates/useStyleChoice";
import Alert from "@/components/ui/Alert";
import Button, { ButtonLink, IconButton } from "@/components/ui/Button";
import Segmented from "@/components/ui/Segmented";
import { SOURCE_IMAGE, pictureWidth } from "@/lib/converters/edits";
import { extrasFor, insertsFor, type Extras } from "@/lib/converters/extras";
import { requestConversion, requestPreview, saveBlob } from "@/lib/convert/client";
import { isStyledFormat, plainStyle } from "@/lib/converters/style";
import { getAssets, getDraft, getHandoff, putAsset, putDraft, putHandoff, removePreview, type Asset, type Handoff, type Picture, type SavedDraft } from "@/lib/preview/store";
import type { Template } from "@/lib/templates";
import { FORMAT_NAMES } from "@/lib/tools";
import { MAX_UPLOAD_BYTES, MAX_UPLOAD_LABEL } from "@/lib/uploadLimits";
import { cn } from "@/lib/utils";

const LINK = "font-medium text-ember-deep underline underline-offset-3";

type Loading =
  | { status: "loading" }
  | { status: "missing" }
  | { status: "failed"; message: string }
  | { status: "ready"; handoff: Handoff; draft: SavedDraft; assets: Map<string, LoadedAsset> };

/** A picture to a page, as changes to a file that holds only the first. */
function picturePages(pictures: Picture[]): SavedDraft["sections"] {
  const blocks = pictures.flatMap(({ id, width, height }, i): NewBlock[] => [
    ...(i ? [{ type: "break" as const }] : []),
    { type: "image", image: id, width: pictureWidth(width!, height!), align: "center", alt: "", caption: "" },
  ]);
  const empty = { ...EMPTY_DRAFT, sections: [{ blocks: [], seen: 1, totalBlocks: 1, changed: true }] };
  return draftReducer(empty, { type: "insert", section: 0, block: null, side: "below", blocks }).sections;
}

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
      if (saved) {
        const assets = new Map([...(await getAssets(id))].map(([key, asset]) => [key, loadAsset(asset)]));
        return { status: "ready", handoff, draft: saved, assets };
      }
      if (handoff.pictures) {
        // All here already, so there is nothing to ask the server.
        const pictures = handoff.pictures.map((picture, i) => ({ ...picture, id: i ? picture.id : SOURCE_IMAGE }));
        for (const { id: key, ...asset } of pictures) await putAsset(id, key, asset);
        const draft = { sections: picturePages(pictures), choice: handoff.choice };
        return { status: "ready", handoff, draft, assets: new Map(pictures.map(({ id: key, ...asset }) => [key, loadAsset(asset)])) };
      }
      const result = await requestPreview(handoff.file, handoff.type, signal);
      if (!result.ok) return { status: "failed", message: result.message };
      const { sections } = draftReducer(EMPTY_DRAFT, { type: "load", sections: result.sections });
      return { status: "ready", handoff, draft: { sections, choice: handoff.choice }, assets: new Map() };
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

function Editor({ id, handoff, draft: initial, assets: initialAssets, templates, signedIn }: { id: string; handoff: Handoff; draft: SavedDraft; assets: Map<string, LoadedAsset>; templates: Template[]; signedIn: boolean }) {
  const { file, type, targetExt: format, sessionId, collectionId } = handoff;
  const [draft, dispatch] = useReducer(draftReducer, initial.sections, (sections) => draftReducer(EMPTY_DRAFT, { type: "restore", sections }));
  const [choice, setChoice] = useState<StyleChoice>(initial.choice);
  const [extras, setExtras] = useState<Extras>(initial.extras ?? {});
  const [assets, setAssets] = useState<ReadonlyMap<string, LoadedAsset>>(initialAssets);
  const [insertAt, setInsertAt] = useState<Place | null>(null);
  const [tab, setTab] = useState<"style" | "document">("style");
  const [stylesOpen, setStylesOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<{ filename: string; saved: boolean } | null>(null);
  const router = useRouter();

  const name = FORMAT_NAMES[format]!;
  const edited = (handoff.pictures ? draft.past.length > 0 : draft.sections.some((s) => s.changed)) || Object.values(extras).some((v) => (Array.isArray(v) ? v.length : v));

  useEffect(() => {
    document.title = `${file.name} to ${name} | FileForge`;
  }, [file.name, name]);

  // Keeps changes through a reload or logging in. Downloading removes them, and the next change puts them back.
  const { sections } = draft;
  const kept = useRef({ sections: initial.sections, choice: initial.choice, extras, stored: true });
  const keep = useCallback(async () => {
    const last = kept.current;
    if (last.sections === sections && last.choice === choice && last.extras === extras) return;
    kept.current = { sections, choice, extras, stored: true };
    try {
      if (!last.stored) {
        await putHandoff(id, handoff);
        for (const [key, { name, mime, bytes, width, height }] of assets) await putAsset(id, key, { name, mime, bytes, width, height });
      }
      // The password stays in memory only.
      await putDraft(id, { sections, choice, extras: { ...extras, password: undefined } });
    } catch (err) {
      console.error("Keeping the changes failed", err);
    }
  }, [id, handoff, sections, choice, extras, assets]);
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
    if (action.type === "remove" || action.type === "removeRow" || action.type === "removeColumn") {
      window.setTimeout(() => undoRef.current?.querySelector("button")?.focus({ preventScroll: true }));
    }
  }, []);

  /** Keeps a picture or PDF here, and gives the id the document uses for it. */
  const addAsset = useCallback(
    async (asset: Asset) => {
      const key = crypto.randomUUID();
      setAssets((now) => new Map(now).set(key, loadAsset(asset)));
      await putAsset(id, key, asset).catch((err) => console.error("Keeping a picture failed", err));
      return key;
    },
    [id]
  );
  const openPicture = useCallback(async (file: Blob, name: string, maxSide?: number): Promise<Asset | null> => {
    try {
      return await readPicture(file, name, maxSide);
    } catch (err) {
      console.error("Opening a picture failed", err);
      setError(`We couldn’t open ${name}. Use a PNG or JPEG picture.`);
      return null;
    }
  }, []);

  const caret = draft.caret;
  const editor = useMemo(
    () => ({
      format,
      assets,
      insertAt,
      setInsertAt,
      caret,
      async addPictures(files: File[], place: Place) {
        setError(null);
        const blocks = [];
        for (const file of files) {
          const asset = await openPicture(file, file.name);
          // About its real size, against a page some 640 pixels wide.
          if (asset) blocks.push({ type: "image" as const, image: await addAsset(asset), width: Math.min(100, Math.max(10, Math.round(asset.width! / 32) * 5)), align: "left" as const, alt: "", caption: "" });
        }
        if (blocks.length) edit({ type: "insert", ...place, blocks });
      },
      async addSignature(drawing: Blob, place: Place) {
        const asset = await openPicture(drawing, "Signature", 800);
        if (asset) edit({ type: "insert", ...place, blocks: [{ type: "image", image: await addAsset(asset), width: 30, align: "left", alt: "Signature", caption: "" }] });
      },
      async replacePicture(file: File, section: number, block: number) {
        setError(null);
        const asset = await openPicture(file, file.name);
        if (asset) edit({ type: "image", section, block, change: { image: await addAsset(asset) } });
      },
    }),
    [format, assets, insertAt, caret, addAsset, openPicture, edit]
  );
  const takesPictures = insertsFor(format).includes("image");
  /** After the block something happened in, or at the end. */
  function placeOf(target: EventTarget): Place {
    const block = Number((target as HTMLElement).closest?.<HTMLElement>("[data-block]")?.dataset.block ?? NaN);
    const section = sections.findIndex((s) => s.blocks.some((b) => b.id === block));
    return section < 0 ? { section: sections.length - 1, block: null, side: "below" } : { section, block, side: "below" };
  }
  function onPaste(e: ClipboardEvent) {
    const files = [...e.clipboardData.files].filter((f) => f.type.startsWith("image/"));
    if (!takesPictures || !files.length || e.clipboardData.getData("text/plain")) return;
    e.preventDefault();
    void editor.addPictures(files, placeOf(e.target));
  }
  function onDrop(e: DragEvent) {
    if (!e.dataTransfer.files.length) return;
    // Or the browser would leave this page to show the file.
    e.preventDefault();
    if (takesPictures) void editor.addPictures([...e.dataTransfer.files], placeOf(e.target));
  }

  const setExtra = (change: Partial<Extras>) => setExtras((now) => ({ ...now, ...change }));
  async function addLogo(file: File) {
    setError(null);
    const asset = await openPicture(file, file.name, LOGO_SIDE);
    if (asset) setExtra({ logo: await addAsset(asset) });
  }
  async function addPdfs(files: File[]) {
    setError(null);
    for (const pdf of files) {
      const bytes = await pdf.arrayBuffer();
      if (!new TextDecoder("latin1").decode(bytes.slice(0, 1024)).includes("%PDF-")) setError(`${pdf.name} isn’t a PDF we can read.`);
      else if (pdf.size > MAX_UPLOAD_BYTES) setError(`${pdf.name} is too large. Everything together can be up to ${MAX_UPLOAD_LABEL}.`);
      else {
        const key = await addAsset({ name: pdf.name, mime: "application/pdf", bytes });
        setExtras((now) => ({ ...now, attachments: [...(now.attachments ?? []), key] }));
      }
    }
  }

  function travel(type: "undo" | "redo") {
    const field = (document.activeElement as HTMLElement | null)?.closest<HTMLElement>("main [data-block]");
    const at = field && selectionIn(field);
    dispatch({ type, caret: at ? { block: Number(field.dataset.block), at: at.to } : undefined });
  }
  const onKey = useEffectEvent((e: KeyboardEvent) => {
    const key = e.key.toLowerCase();
    if (!(e.metaKey || e.ctrlKey) || e.altKey || (key !== "z" && key !== "y")) return;
    if (busy || (e.target as HTMLElement).closest("input, textarea, select")) return;
    e.preventDefault();
    travel(key === "y" || e.shiftKey ? "redo" : "undo");
  });
  // From the browser's own Edit menu.
  const onInput = useEffectEvent((e: InputEvent) => {
    if (!/^history(Undo|Redo)$/.test(e.inputType) || !(e.target as HTMLElement).isContentEditable) return;
    e.preventDefault();
    travel(e.inputType === "historyUndo" ? "undo" : "redo");
  });
  useEffect(() => {
    const key = (e: KeyboardEvent) => onKey(e);
    const input = (e: InputEvent) => onInput(e);
    document.addEventListener("keydown", key);
    document.addEventListener("beforeinput", input);
    return () => {
      document.removeEventListener("keydown", key);
      document.removeEventListener("beforeinput", input);
    };
  }, []);

  // The header grows with messages and open rows, and nothing should hide behind it.
  const header = useRef<HTMLElement>(null);
  useEffect(() => {
    const root = document.documentElement;
    const observer = new ResizeObserver(() => {
      root.style.setProperty("--editor-top", `${header.current?.offsetHeight ?? 0}px`);
    });
    observer.observe(header.current!);
    // The site-wide padding would scroll the page whenever something in the header or sidebar gets focus.
    root.style.scrollPaddingTop = "0px";
    return () => {
      observer.disconnect();
      root.style.removeProperty("--editor-top");
      root.style.scrollPaddingTop = "";
    };
  }, []);

  async function download() {
    setBusy(true);
    setError(null);
    setDone(null);
    const used = new Set(sections.flatMap((s) => s.blocks.flatMap((b) => (b.type === "image" ? [b.image] : []))));
    if (extras.logo) used.add(extras.logo);
    const send = (keys: Iterable<string>) => [...keys].flatMap((key): [string, Blob][] => (key !== SOURCE_IMAGE && assets.has(key) ? [[key, assets.get(key)!.blob]] : []));
    const result = await requestConversion({
      file,
      type,
      sessionId,
      collectionId,
      style: choice,
      edits: toEdits(sections),
      extras: Object.fromEntries(Object.entries(extras).filter(([, value]) => value !== undefined && value !== "" && value !== false)),
      images: send(used),
      attachments: send(extras.attachments ?? []),
    });
    setBusy(false);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    const { blob, filename, conversionId } = result;
    saveBlob(blob, filename);
    setDone({ filename, saved: conversionId !== null });
    kept.current = { sections, choice, extras, stored: false };
    removePreview(id).catch(() => {
      // It goes with the next day's clean-up.
    });
    // Or going back would show the history as it was before.
    router.refresh();
  }

  const hasSetup = extrasFor(format).size > 0;
  const style = isStyledFormat(format) ? styleTiles(format, choice, templates).selected.style : null;
  const styleNumbers = format === "pdf" && (style ?? plainStyle(format)).pageNumbers ? "center" : "none";
  return (
    <div className="flex min-h-dvh flex-col">
      <header ref={header} className="sticky top-0 z-30 border-b border-line bg-surface-elevated">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 px-3 py-2.5 sm:px-5">
          <ButtonLink href={`${handoff.from}?resume=${id}`} variant="ghost" size="sm" aria-label="Back to the converter" className="-ml-1 px-2.5">
            <ArrowLeft className="h-4.5 w-4.5" aria-hidden="true" />
          </ButtonLink>
          <div className="min-w-0 flex-1 basis-40">
            <h1 className="truncate text-[15px] font-semibold text-ink" title={file.name}>
              {file.name}
            </h1>
            <p className="truncate text-sm text-ink-muted">
              {name} preview. {edited ? "Edited." : "Click anywhere and start typing."}
            </p>
          </div>
          <div ref={undoRef} className="flex flex-wrap items-center gap-2">
            <Button variant="secondary" size="sm" aria-label="Undo" className="max-sm:px-2.5" disabled={draft.past.length === 0 || busy} onClick={() => travel("undo")}>
              <Undo2 className="h-4 w-4" aria-hidden="true" />
              <span className="max-sm:hidden">Undo</span>
            </Button>
            <IconButton label="Redo" disabled={draft.future.length === 0 || busy} onClick={() => travel("redo")}>
              <Redo2 className="h-4 w-4" aria-hidden="true" />
            </IconButton>
            <Button variant="secondary" size="sm" className="lg:hidden" aria-expanded={stylesOpen} aria-controls="styles" onClick={() => setStylesOpen((open) => !open)}>
              <Palette className="h-4 w-4" aria-hidden="true" />
              {hasSetup ? "Options" : "Style"}
            </Button>
            <Button size="sm" loading={busy} onClick={download} aria-label={busy ? undefined : `Download ${name}`}>
              {busy ? null : <Download className="h-4 w-4" aria-hidden="true" />}
              {busy ? "Making it…" : "Download"}
              {busy ? null : <span className="hidden sm:inline">{name}</span>}
            </Button>
          </div>
        </div>
        {format === "xlsx" ? null : <EditorBar sections={sections} format={format} style={style} dispatch={edit} />}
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
          aria-label={hasSetup ? "Style and document" : "Style"}
          className={cn(
            "border-b border-line bg-surface-elevated p-4 max-lg:max-h-[50dvh] max-lg:overflow-y-auto lg:sticky lg:top-(--editor-top) lg:block lg:h-[calc(100dvh-var(--editor-top))] lg:w-80 lg:shrink-0 lg:self-start lg:overflow-y-auto lg:border-b-0 lg:border-l lg:p-5",
            !stylesOpen && "hidden"
          )}
        >
          {hasSetup ? (
            <Segmented
              label="What to change"
              value={tab}
              options={[
                { value: "style", label: "Style" },
                { value: "document", label: "Document" },
              ]}
              onChange={setTab}
              className="mb-5"
            />
          ) : null}
          {tab === "document" ? (
            <DocumentSetup format={format} extras={extras} defaultNumbers={styleNumbers} title={file.name.replace(/\.[^.]+$/, "")} assets={assets} onChange={setExtra} addLogo={addLogo} addPdfs={addPdfs} />
          ) : (
            <StylePicker format={format} choice={choice} onChange={setChoice} templates={templates} signedIn={signedIn} returnTo={`/preview?id=${id}`} beforeLeaving={keep} shownIn={{ hasTables: sections.some((s) => s.blocks.some((b) => b.type === "table")) }} />
          )}
          <p className="mt-4 text-sm text-ink-muted">
            Page breaks and column widths may differ a little in the real file. {format === "docx" || format === "pptx" || format === "xlsx" ? "Office fonts this device doesn’t have are shown with a close match, and the file uses the real ones. " : ""}Your original isn’t touched.
          </p>
        </aside>
        <main className="min-w-0 flex-1 px-2 py-4 sm:p-8" onPaste={onPaste} onDragOver={(e) => e.dataTransfer.types.includes("Files") && e.preventDefault()} onDrop={onDrop}>
          <EditorProvider value={editor}>
            <DocumentEditor sections={sections} format={format} style={style} revision={draft.revision} caret={caret} started={draft.started?.after === sections ? draft.started.block : null} extras={extras} numbers={extras.pageNumbers ?? styleNumbers} dispatch={edit} />
          </EditorProvider>
        </main>
      </div>
    </div>
  );
}
