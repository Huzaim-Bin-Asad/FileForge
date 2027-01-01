"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CheckCircle2, Download, Loader2, XCircle } from "lucide-react";
import Button, { iconButtonClass } from "@/components/ui/Button";
import Card, { CardHeader } from "@/components/ui/Card";
import Dropdown from "@/components/ui/Dropdown";
import FileDropzone, { SelectedFile } from "@/components/convert/FileDropzone";
import TargetPicker from "@/components/convert/TargetPicker";
import StylePicker from "@/components/templates/StylePicker";
import { useStyleChoice } from "@/components/templates/useStyleChoice";
import { useFileChoice } from "@/components/convert/useFileChoice";
import { requestConversion, saveBlob } from "@/lib/convert/client";
import type { Template } from "@/lib/templates";
import { FORMAT_NAMES } from "@/lib/tools";
import {
  addAttempt,
  getServerSnapshot,
  getSessionSnapshot,
  patchAttempt,
  subscribe,
} from "@/lib/convert/attemptsStore";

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

interface Row {
  key: string;
  filename: string;
  targetLabel: string;
  status: "processing" | "completed" | "failed";
  message?: string | null;
  conversionId?: string | null;
  time: number;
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
  const { file, select, targets, target, setTarget, problem } = useFileChoice();
  const { choice, setChoice } = useStyleChoice(target?.targetExt);
  const [collectionId, setCollectionId] = useState("");
  // In-flight attempts live in a module-level store keyed by session, not
  // local state — a conversion started here keeps its entry even if the user
  // navigates away and back before it finishes. See lib/convert/attemptsStore.
  const attempts = useSyncExternalStore(
    subscribe,
    () => getSessionSnapshot(sessionId),
    getServerSnapshot
  );

  const busy = attempts.some((a) => a.status === "processing");

  // A conversion this page didn't start (it was reloaded, or another tab is
  // working) can only finish on the server, so ask until it has.
  const waitingOnServer = !busy && serverAttempts.some((a) => a.status === "processing");
  useEffect(() => {
    if (!waitingOnServer) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") router.refresh();
    }, 3000);
    return () => window.clearInterval(timer);
  }, [waitingOnServer, router]);

  // The server's rows are the record; local entries fill in what it can't
  // show yet. A local entry drops out once its job appears server-side, and
  // while one is still running (its job id not known yet) the server's
  // in-progress rows are hidden so it isn't listed twice.
  const rows = useMemo<Row[]>(() => {
    const known = new Set(serverAttempts.map((a) => a.jobId));
    const local: Row[] = attempts
      .filter((a) => !a.jobId || !known.has(a.jobId))
      .map((a) => ({ ...a, key: `local-${a.id}`, time: a.id }));
    const server: Row[] = serverAttempts
      .filter((a) => !(busy && a.status === "processing"))
      .map((a) => ({ ...a, key: a.jobId, time: Date.parse(a.createdAt) }));
    return [...local, ...server].sort((a, b) => b.time - a.time);
  }, [attempts, serverAttempts, busy]);

  const collectionOptions = useMemo(
    () => [
      { value: "", label: "No collection" },
      ...collections.map((c) => ({ value: c.id, label: c.name })),
    ],
    [collections]
  );

  async function handleConvert() {
    if (!file || !target || problem) return;
    const id = Date.now();
    addAttempt(sessionId, {
      id,
      filename: file.name,
      targetLabel: target.targetLabel,
      status: "processing",
    });

    const result = await requestConversion({ file, type: target.type, sessionId, collectionId, style: choice });
    if (!result.ok) {
      patchAttempt(sessionId, id, {
        status: "failed",
        message: result.message,
        jobId: result.jobId,
      });
    } else {
      saveBlob(result.blob, result.filename);
      patchAttempt(sessionId, id, {
        status: "completed",
        jobId: result.jobId,
        conversionId: result.conversionId,
      });
      select(null);
    }
    // Re-render the server-fetched session list and "Recent conversions".
    router.refresh();
  }

  return (
    <>
      <div className="dog-ear rounded-xl border border-line-strong bg-surface-elevated p-3 pt-8 sm:p-7 sm:pt-12">
        {!file ? (
          <FileDropzone onFileSelect={select} />
        ) : (
          <div className="flex flex-col gap-4 sm:gap-6">
            <SelectedFile
              file={file}
              problem={problem}
              onRemove={() => select(null)}
              disabled={busy}
              convertingTo={busy ? target?.targetExt : undefined}
            />
            {problem ? (
              <Button variant="secondary" onClick={() => select(null)} className="self-start">
                Choose another file
              </Button>
            ) : (
              <>
                <TargetPicker targets={targets} value={target} onChange={setTarget} disabled={busy} />
                {target ? (
                  <StylePicker
                    format={target.targetExt}
                    choice={choice}
                    onChange={setChoice}
                    templates={templates}
                    signedIn
                    disabled={busy}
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
                <Button size="lg" loading={busy} disabled={!target} onClick={handleConvert}>
                  {busy
                    ? "Converting…"
                    : target
                      ? `Convert to ${FORMAT_NAMES[target.targetExt]}`
                      : "Pick a format to continue"}
                </Button>
              </>
            )}
          </div>
        )}
      </div>

      {/* Always mounted, so screen readers hear results as they are added. */}
      <div aria-live="polite">
        {rows.length > 0 && (
          <Card>
            <CardHeader title="This session" />
            <ul className="-my-2 divide-y divide-line">
              {rows.map((a) => (
                <li key={a.key} className="row-in flex min-h-14 items-center gap-3 py-2">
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
