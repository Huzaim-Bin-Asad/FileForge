"use client";

import { useMemo, useState } from "react";
import { getExtension } from "@/components/convert/FileDropzone";
import {
  getTargetsForExtension,
  type ConversionTarget,
} from "@/lib/converters/catalog";
import { MAX_UPLOAD_BYTES, MAX_UPLOAD_LABEL } from "@/lib/uploadLimits";

/**
 * A chosen file and the format it will become, with the reasons it can't be
 * converted. `preferredExt` preselects a target when the file allows it.
 */
export function useFileChoice(preferredExt?: string) {
  const [file, setFile] = useState<File | null>(null);
  const [chosen, setChosen] = useState<ConversionTarget | null>(null);

  const ext = file ? getExtension(file.name) : "";
  const targets = useMemo(() => getTargetsForExtension(ext), [ext]);
  const target =
    chosen ??
    targets.find((t) => t.targetExt === preferredExt) ??
    (targets.length === 1 ? targets[0]! : null);

  let problem: string | null = null;
  if (file && targets.length === 0) {
    problem = ext
      ? `FileForge can’t convert .${ext} files.`
      : "This file has no extension, so its type is unknown.";
  } else if (file && file.size > MAX_UPLOAD_BYTES) {
    problem = `This file is over the ${MAX_UPLOAD_LABEL} limit.`;
  } else if (file && file.size === 0) {
    problem = "This file is empty.";
  }

  function select(next: File | null) {
    setFile(next);
    setChosen(null);
  }

  /** Puts back a file that was already chosen, and its format. */
  function restore(previous: File, type: string) {
    setFile(previous);
    setChosen(getTargetsForExtension(getExtension(previous.name)).find((t) => t.type === type) ?? null);
  }

  return { file, select, restore, targets, target, setTarget: setChosen, problem };
}
