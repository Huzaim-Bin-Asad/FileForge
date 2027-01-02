"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CheckCircle2, Download, Loader2, XCircle } from "lucide-react";
import Alert from "@/components/ui/Alert";
import Button, { iconButtonClass } from "@/components/ui/Button";
import Card, { CardHeader } from "@/components/ui/Card";
import Dropdown from "@/components/ui/Dropdown";
import FileDropzone, { SelectedFile } from "@/components/convert/FileDropzone";
import PictureList from "@/components/convert/PictureList";
import TargetPicker from "@/components/convert/TargetPicker";
import StylePicker from "@/components/templates/StylePicker";
import { useStyleChoice } from "@/components/templates/useStyleChoice";
import { useStartPreview } from "@/components/preview/useStartPreview";
import { useFileChoice } from "@/components/convert/useFileChoice";
import type { Template } from "@/lib/templates";
import { FORMAT_NAMES } from "@/lib/tools";

interface CollectionRef {
  id: string;
  name: string;
}

/** A recorded attempt from the server (see getSessionAttempts), serialized for the client. */
export interface ServerAttempt {
  jobId: string;
  filename: string;
  targetLabel: string;
  status: "processing" | "completed" | "failed";
  message: string | null;
  conversionId: string | null;
  createdAt: string;
}

export default function ConvertPanel({
  sessionId,
  serverAttempts,
  collections = [],
  templates = [],
}: {
  sessionId: string;
  serverAttempts: ServerAttempt[];
  collections?: CollectionRef[];
  templates?: Template[];
}) {
  const router = useRouter();
  const { file, pictures, reading, refused, select, arrange, clear, restore, targets, target, setTarget, problem } = useFileChoice();
  const { choice, setChoice } = useStyleChoice(target?.targetExt);
  const [collectionId, setCollectionId] = useState("");
  const preview = useStartPreview((handoff) => {
    restore(handoff.file, handoff.type, handoff.pictures);
    setChoice(handoff.choice);
    setCollectionId(handoff.collectionId ?? "");
  });

  // A conversion the preview page was left in the middle of finishes on the
  // server, so ask until it has.
  const waitingOnServer = serverAttempts.some((a) => a.status === "processing");
  useEffect(() => {
    if (!waitingOnServer) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") router.refresh();
    }, 3000);
    return () => window.clearInterval(timer);
  }, [waitingOnServer, router]);

  const collectionOptions = useMemo(
    () => [
      { value: "", label: "No collection" },
      ...collections.map((c) => ({ value: c.id, label: c.name })),
    ],
    [collections]
  );

  return (
    <>
      <div className="dog-ear rounded-xl border border-line-strong bg-surface-elevated p-3 pt-8 sm:p-7 sm:pt-12">
        {!file ? (
          <FileDropzone onFilesSelect={select} reading={reading} refused={refused} />
        ) : (
          <div className="flex flex-col gap-4 sm:gap-6">
            {pictures ? (
              <PictureList pictures={pictures} reading={reading} problem={problem ?? refused} onChange={arrange} onAdd={select} />
            ) : (
              <SelectedFile file={file} problem={problem} onRemove={clear} />
            )}
            {problem && pictures ? null : problem ? (
              <Button variant="secondary" onClick={clear} className="self-start">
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
                    signedIn
                  />
                ) : null}
                {collections.length > 0 && (
                  <div>
                    <p className="mb-2 text-sm font-medium text-ink" aria-hidden="true">
                      Save to collection
                    </p>
                    <Dropdown
                      id="collection"
                      label="Save to collection"
                      placeholder="No collection"
                      value={collectionId}
                      onChange={setCollectionId}
                      options={collectionOptions}
                      className="w-full sm:w-64"
                    />
                  </div>
                )}
                <Button
                  size="lg"
                  disabled={!target || reading}
                  loading={preview.starting}
                  onClick={() => target && preview.start({ file, pictures, type: target.type, targetExt: target.targetExt, choice, sessionId, collectionId })}
                >
                  {target ? `Convert to ${FORMAT_NAMES[target.targetExt]}` : "Pick a format to continue"}
                </Button>
                {preview.error ? <Alert>{preview.error}</Alert> : null}
              </>
            )}
          </div>
        )}
      </div>

      {/* Always mounted, so screen readers hear results as they are added. */}
      <div aria-live="polite">
        {serverAttempts.length > 0 && (
          <Card>
            <CardHeader title="This session" />
            <ul className="-my-2 divide-y divide-line">
              {serverAttempts.map((a) => (
                <li key={a.jobId} className="row-in flex min-h-14 items-center gap-3 py-2">
                  {a.status === "processing" ? (
                    <Loader2 className="h-5 w-5 shrink-0 animate-spin text-ember-deep" aria-hidden="true" />
                  ) : a.status === "completed" ? (
                    <CheckCircle2 className="h-5 w-5 shrink-0 text-success" aria-hidden="true" />
                  ) : (
                    <XCircle className="h-5 w-5 shrink-0 text-danger" aria-hidden="true" />
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[15px] font-medium text-ink" title={a.filename}>
                      {a.filename}
                    </p>
                    <p className={a.status === "failed" ? "text-sm text-danger" : "text-sm text-ink-muted"}>
                      {a.status === "processing" && `Converting to ${a.targetLabel}…`}
                      {a.status === "failed" && `${a.targetLabel} failed. ${a.message ?? ""}`}
                      {a.status === "completed" &&
                        (a.conversionId ? (
                          <>
                            Converted to {a.targetLabel}, saved to{" "}
                            <Link href="/history" className="underline underline-offset-3 hover:text-ink">
                              history
                            </Link>
                          </>
                        ) : (
                          `Converted to ${a.targetLabel}. There is no saved copy.`
                        ))}
                    </p>
                  </div>
                  {a.status === "completed" && a.conversionId ? (
                    <a
                      href={`/api/conversions/${a.conversionId}/download`}
                      aria-label={`Download ${a.filename} as ${a.targetLabel}`}
                      className={iconButtonClass}
                    >
                      <Download className="h-4.5 w-4.5" aria-hidden="true" />
                    </a>
                  ) : null}
                </li>
              ))}
            </ul>
          </Card>
        )}
      </div>
    </>
  );
}
