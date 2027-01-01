"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Download } from "lucide-react";
import Button from "@/components/ui/Button";
import FileDropzone, { SelectedFile } from "@/components/convert/FileDropzone";
import SuccessMark from "@/components/convert/SuccessMark";
import TargetPicker from "@/components/convert/TargetPicker";
import StylePicker from "@/components/templates/StylePicker";
import { useStyleChoice } from "@/components/templates/useStyleChoice";
import PreviewNotice from "@/components/preview/PreviewNotice";
import { usePreviewWindow } from "@/components/preview/usePreviewWindow";
import { useFileChoice } from "@/components/convert/useFileChoice";
import { saveBlob } from "@/lib/convert/client";
import { formatBytes } from "@/lib/dashboard/stats";
import type { Template } from "@/lib/templates";
import { FORMAT_NAMES } from "@/lib/tools";

type Phase =
  | { name: "choose" }
  | { name: "done"; blob: Blob; filename: string; saved: boolean };

/** The converter on public pages. Works signed out; nothing about it needs an account. */
export default function QuickConvert({
  from,
  to,
  signedIn,
  templates = [],
}: {
  /** On a tool page, the direction to preset. Any other supported file still works. */
  from?: string;
  to?: string;
  signedIn: boolean;
  templates?: Template[];
}) {
  const { file, select, targets, target, setTarget, problem } = useFileChoice(to);
  const { choice, setChoice } = useStyleChoice(target?.targetExt);
  const [phase, setPhase] = useState<Phase>({ name: "choose" });
  const preview = usePreviewWindow(({ result }, mine) => {
    if (mine && result) setPhase({ name: "done", blob: result.blob, filename: result.filename, saved: result.conversionId !== null });
  });
  const doneRef = useRef<HTMLHeadingElement>(null);

  // The button that had focus is gone once the result shows.
  useEffect(() => {
    if (phase.name === "done") doneRef.current?.focus();
  }, [phase.name]);

  function pick(next: File | null) {
    select(next);
    setPhase({ name: "choose" });
    preview.forget();
  }

  return (
    <section
      aria-label="Converter"
      className="on-paper dog-ear min-w-0 rounded-xl bg-surface-elevated p-3 pt-8 sm:p-7 sm:pt-12"
    >
      {phase.name === "done" ? (
        <div className="py-4">
          <SuccessMark />
          <h2 ref={doneRef} tabIndex={-1} className="mt-4 type-display text-3xl sm:text-4xl text-ink outline-none">
            Your file is ready
          </h2>
          <p className="mt-1 text-[15px] break-words text-ink-muted">
            {phase.filename} ({formatBytes(phase.blob.size)}) should be in your downloads.
          </p>
          <div className="mt-6 flex flex-wrap gap-2">
            <Button onClick={() => pick(null)}>Convert another file</Button>
            <Button variant="secondary" onClick={() => saveBlob(phase.blob, phase.filename)}>
              <Download className="h-4 w-4" aria-hidden="true" />
              Download again
            </Button>
          </div>
          <p className="mt-6 border-t border-line pt-4 text-sm text-ink-muted">
            {phase.saved ? (
              <>
                Saved to your{" "}
                <Link href="/history" className="font-medium text-ember-deep underline underline-offset-3">
                  history
                </Link>
                .
              </>
            ) : signedIn ? (
              "This copy wasn’t saved to your history, so keep the download."
            ) : (
              <>
                We didn’t keep a copy.{" "}
                <Link href="/signup" className="font-medium text-ember-deep underline underline-offset-3">
                  Create an account
                </Link>{" "}
                if you want results saved next time.
              </>
            )}
          </p>
        </div>
      ) : !file ? (
        <FileDropzone
          onFileSelect={pick}
          title={from ? `Drop your ${FORMAT_NAMES[from]} file here` : undefined}
          formats={from ? `Saved as .${from}` : undefined}
          sheets={from ? [from, from, from] : undefined}
        />
      ) : (
        <div className="flex flex-col gap-4 sm:gap-6">
          <SelectedFile
            file={file}
            problem={problem}
            onRemove={() => pick(null)}
          />
          {problem ? (
            <Button variant="secondary" onClick={() => pick(null)}>
              Choose another file
            </Button>
          ) : (
            <>
              <TargetPicker targets={targets} value={target} onChange={setTarget} />
              {target ? (
                <StylePicker
                  format={target.targetExt}
                  choice={choice}
                  onChange={setChoice}
                  templates={templates}
                  signedIn={signedIn}
                />
              ) : null}
              <Button
                size="lg"
                disabled={!target}
                onClick={() => target && preview.launch({ file, type: target.type, targetExt: target.targetExt, choice })}
              >
                {target ? `Convert to ${FORMAT_NAMES[target.targetExt]}` : "Pick a format to continue"}
              </Button>
              <PreviewNotice isOpen={preview.isOpen} error={preview.error} onShow={preview.show} />
            </>
          )}
        </div>
      )}
    </section>
  );
}
