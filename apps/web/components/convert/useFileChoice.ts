"use client";

import { useMemo, useState } from "react";
import { getExtension } from "@/components/convert/FileDropzone";
import { MAX_PICTURES, fitPictures, isPicture, openPictures, picturesFit } from "@/components/convert/pictures";
import {
  getTargetsForExtension,
  type ConversionTarget,
} from "@/lib/converters/catalog";
import type { Picture } from "@/lib/preview/store";
import { MAX_UPLOAD_BYTES, MAX_UPLOAD_LABEL } from "@/lib/uploadLimits";

const inWords = (names: string[]) => (names.length > 2 ? `${names[0]} and ${names.length - 1} more` : names.join(" and "));

/**
 * A chosen file and the format it will become, with the reasons it can't be
 * converted. Pictures can be several, which go into one file; `file` is then
 * the first. `preferredExt` preselects a target when the file allows it.
 */
export function useFileChoice(preferredExt?: string) {
  const [document, setDocument] = useState<File | null>(null);
  const [pictures, setPictures] = useState<Picture[] | null>(null);
  const [reading, setReading] = useState(false);
  /** What was wrong with the last files chosen, when some or all weren't taken. */
  const [refused, setRefused] = useState<string | null>(null);
  const [chosen, setChosen] = useState<ConversionTarget | null>(null);

  const file = useMemo(() => {
    const first = pictures?.[0];
    return first ? new File([first.bytes], first.name, { type: first.mime }) : document;
  }, [document, pictures]);
  const ext = file ? getExtension(file.name) : "";
  const targets = useMemo(() => getTargetsForExtension(ext), [ext]);
  const target =
    chosen ??
    targets.find((t) => t.targetExt === preferredExt) ??
    (targets.length === 1 ? targets[0]! : null);

  let problem: string | null = null;
  if (pictures) {
    if (!picturesFit(pictures)) problem = `These pictures are over the ${MAX_UPLOAD_LABEL} limit together. Remove some.`;
  } else if (file && targets.length === 0) {
    problem = ext
      ? `FileForge can’t convert .${ext} files.`
      : "This file has no extension, so its type is unknown.";
  } else if (file && file.size > MAX_UPLOAD_BYTES) {
    problem = `This file is over the ${MAX_UPLOAD_LABEL} limit.`;
  } else if (file && file.size === 0) {
    problem = "This file is empty.";
  }

  function clear() {
    setDocument(null);
    setPictures(null);
    setRefused(null);
    setChosen(null);
  }

  /** One document, or any number of pictures. Pictures join those already chosen. */
  async function select(files: File[]) {
    if (!files.length || reading) return;
    setRefused(null);
    const images = files.filter(isPicture);
    if (!images.length && !pictures) {
      if (files.length > 1) {
        setRefused("Choose one document at a time. Only pictures can be put together into one file.");
        return;
      }
      setDocument(files[0]!);
      setChosen(null);
      return;
    }
    const before = pictures ?? [];
    const taken = images.slice(0, MAX_PICTURES - before.length);
    setReading(true);
    try {
      const { pictures: opened, failed } = await openPictures(taken);
      const all = opened.length ? await fitPictures([...before, ...opened]) : before;
      if (all.length) setPictures(all);
      const notes = [
        failed.length ? `This browser can’t open ${inWords(failed)}. Save ${failed.length > 1 ? "them" : "it"} as JPEG or PNG first.` : "",
        images.length > taken.length ? `One PDF can hold ${MAX_PICTURES} pictures, so the rest were left out.` : "",
        files.length > images.length ? "Files that aren’t pictures were left out." : "",
      ];
      setRefused(notes.filter(Boolean).join(" ") || null);
    } catch (err) {
      console.error("Opening pictures failed", err);
      setRefused("We couldn’t open those pictures. Try fewer at a time.");
    } finally {
      setReading(false);
    }
  }

  /** Puts pictures in another order or takes some out. */
  function arrange(next: Picture[]) {
    if (next.length) {
      setPictures(next);
      setRefused(null);
    } else clear();
  }

  /** Puts back what was already chosen, and its format. */
  function restore(previous: File, type: string, previousPictures?: Picture[]) {
    setDocument(previousPictures ? null : previous);
    setPictures(previousPictures ?? null);
    setRefused(null);
    setChosen(getTargetsForExtension(getExtension(previous.name)).find((t) => t.type === type) ?? null);
  }

  return { file, pictures: pictures ?? undefined, reading, refused, select, arrange, clear, restore, targets, target, setTarget: setChosen, problem };
}
