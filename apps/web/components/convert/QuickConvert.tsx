"use client";

import Alert from "@/components/ui/Alert";
import Button from "@/components/ui/Button";
import FileDropzone, { SelectedFile } from "@/components/convert/FileDropzone";
import PictureList from "@/components/convert/PictureList";
import TargetPicker from "@/components/convert/TargetPicker";
import StylePicker from "@/components/templates/StylePicker";
import { useStyleChoice } from "@/components/templates/useStyleChoice";
import { useStartPreview } from "@/components/preview/useStartPreview";
import { useFileChoice } from "@/components/convert/useFileChoice";
import type { Template } from "@/lib/templates";
import { FORMAT_NAMES } from "@/lib/tools";
import { MAX_UPLOAD_LABEL } from "@/lib/uploadLimits";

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
  const { file, pictures, reading, refused, select, arrange, clear, restore, targets, target, setTarget, problem } = useFileChoice(to);
  const { choice, setChoice } = useStyleChoice(target?.targetExt);
  const preview = useStartPreview((handoff) => {
    restore(handoff.file, handoff.type, handoff.pictures);
    setChoice(handoff.choice);
  });

  return (
    <section
      aria-label="Converter"
      className="on-paper dog-ear min-w-0 rounded-xl bg-surface-elevated p-3 pt-8 sm:p-7 sm:pt-12"
    >
      {!file ? (
        <FileDropzone
          onFilesSelect={select}
          reading={reading}
          refused={refused}
          {...(from === "jpg"
            ? { title: "Drop your pictures here", hint: "JPG, PNG and most others. Choose up to 60, and each gets its own page", action: "Choose pictures" }
            : from
              ? { title: `Drop your ${FORMAT_NAMES[from]} file here`, hint: `Saved as .${from}, up to ${MAX_UPLOAD_LABEL}` }
              : {})}
          sheets={from ? [from, from, from] : undefined}
        />
      ) : (
        <div className="flex flex-col gap-4 sm:gap-6">
          {pictures ? (
            <PictureList pictures={pictures} reading={reading} problem={problem ?? refused} onChange={arrange} onAdd={select} />
          ) : (
            <SelectedFile file={file} problem={problem} onRemove={clear} />
          )}
          {problem && pictures ? null : problem ? (
            <Button variant="secondary" onClick={clear}>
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
                disabled={!target || reading}
                loading={preview.starting}
                onClick={() => target && preview.start({ file, pictures, type: target.type, targetExt: target.targetExt, choice })}
              >
                {target ? `Convert to ${FORMAT_NAMES[target.targetExt]}` : "Pick a format to continue"}
              </Button>
              {preview.error ? <Alert>{preview.error}</Alert> : null}
            </>
          )}
        </div>
      )}
    </section>
  );
}
