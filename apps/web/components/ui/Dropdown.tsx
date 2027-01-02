"use client";

import { useEffect, useId, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import { Check, ChevronDown } from "lucide-react";
import Floating from "@/components/ui/Floating";
import { cn } from "@/lib/utils";

export interface DropdownOption<T extends string = string> {
  value: T;
  label: string;
  /** Shows the option as what it stands for, such as a font in itself. */
  style?: CSSProperties;
}

interface DropdownProps<T extends string> {
  value: T;
  onChange: (value: T) => void;
  options: DropdownOption<T>[];
  /** Shown on the trigger when `value` matches no option (e.g. "" for "no filter"). */
  placeholder?: string;
  /** Visually hidden, since the trigger itself carries no visible label. */
  label: string;
  id?: string;
  disabled?: boolean;
  /** "sm" fits a toolbar. */
  size?: "sm" | "md";
  className?: string;
}

/**
 * Picks one from a list, in the app's own look. Used everywhere instead of a
 * native `<select>`, and works the same from the keyboard: arrows, Home, End,
 * Enter, Escape, and typing the start of a name.
 */
export default function Dropdown<T extends string>({ value, onChange, options, placeholder = "", label, id, disabled, size = "md", className }: DropdownProps<T>) {
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const typed = useRef({ text: "", at: 0 });
  const generatedId = useId();
  const baseId = id ?? generatedId;

  const selectedIndex = options.findIndex((o) => o.value === value);
  const selectedLabel = options[selectedIndex]?.label ?? placeholder;

  function close(refocus: boolean) {
    setOpen(false);
    if (refocus) buttonRef.current?.focus({ preventScroll: true });
  }
  function openAt(index: number) {
    setActiveIndex(Math.max(0, Math.min(index, options.length - 1)));
    setOpen(true);
  }
  function choose(index: number) {
    // Focus goes back first, so what the choice does can move it on.
    close(true);
    const option = options[index];
    if (option && option.value !== value) onChange(option.value);
  }

  useEffect(() => {
    if (!open) return;
    listRef.current?.focus({ preventScroll: true });
  }, [open]);
  useEffect(() => {
    if (open) listRef.current?.children[activeIndex]?.scrollIntoView({ block: "nearest", behavior: "instant" });
  }, [open, activeIndex]);

  /** The option a letter leads to. Letters typed quickly count as one word. */
  function match(e: KeyboardEvent, from: number): number {
    if (e.key.length !== 1 || e.metaKey || e.ctrlKey || e.altKey) return -1;
    const quick = e.timeStamp - typed.current.at < 700;
    if (e.key === " " && !(quick && typed.current.text)) return -1;
    const text = (quick ? typed.current.text : "") + e.key.toLowerCase();
    typed.current = { text, at: e.timeStamp };
    // A single letter moves on to the next match, a longer word may stay.
    const start = text.length === 1 ? from + 1 : from;
    for (let n = 0; n < options.length; n++) {
      const i = (start + n) % options.length;
      if (options[i]!.label.toLowerCase().startsWith(text)) return i;
    }
    return -1;
  }

  function handleTriggerKeyDown(e: KeyboardEvent) {
    const found = match(e, selectedIndex);
    if (found >= 0) openAt(found);
    else if (["ArrowDown", "ArrowUp", "Enter", " "].includes(e.key)) openAt(Math.max(selectedIndex, 0));
    else return;
    e.preventDefault();
  }

  function handleListKeyDown(e: KeyboardEvent) {
    if (e.key === "Tab") return close(true);
    const found = match(e, activeIndex);
    if (found >= 0) setActiveIndex(found);
    else if (e.key === "ArrowDown") setActiveIndex(Math.min(activeIndex + 1, options.length - 1));
    else if (e.key === "ArrowUp") setActiveIndex(Math.max(activeIndex - 1, 0));
    else if (e.key === "Home") setActiveIndex(0);
    else if (e.key === "End") setActiveIndex(options.length - 1);
    else if (e.key === "Enter" || e.key === " ") choose(activeIndex);
    else if (e.key === "Escape") {
      // Only this closes, not a dialog it may be in.
      e.stopPropagation();
      close(true);
    } else return;
    e.preventDefault();
  }

  return (
    <div className={cn("relative inline-block", className)}>
      <span id={`${baseId}-label`} className="sr-only">
        {label}
      </span>
      <button
        ref={buttonRef}
        type="button"
        id={baseId}
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? `${baseId}-list` : undefined}
        aria-labelledby={`${baseId}-label ${baseId}`}
        onClick={() => (open ? close(false) : openAt(Math.max(selectedIndex, 0)))}
        onKeyDown={handleTriggerKeyDown}
        className={cn(
          "inline-flex w-full items-center justify-between gap-2 border border-line-strong bg-surface-elevated text-sm font-medium text-ink transition-colors enabled:hover:bg-hover disabled:opacity-45",
          size === "sm" ? "min-h-9 rounded-md px-2.5" : "min-h-11 rounded-lg px-3.5 py-1.5"
        )}
      >
        <span className="truncate">{selectedLabel}</span>
        <ChevronDown aria-hidden="true" className={cn("h-4 w-4 shrink-0 text-ink-muted transition-transform", open && "rotate-180")} />
      </button>

      {open ? (
        <Floating anchor={buttonRef} matchWidth onDismiss={() => close(false)} className="w-max">
          <ul
            ref={listRef}
            id={`${baseId}-list`}
            role="listbox"
            tabIndex={-1}
            aria-labelledby={`${baseId}-label`}
            aria-activedescendant={`${baseId}-option-${activeIndex}`}
            onKeyDown={handleListKeyDown}
            className="max-h-88 overflow-y-auto overscroll-contain p-1.5 outline-none"
          >
            {options.map((o, i) => {
              const selected = i === selectedIndex;
              return (
                <li
                  key={o.value}
                  id={`${baseId}-option-${i}`}
                  role="option"
                  aria-selected={selected}
                  onMouseMove={() => setActiveIndex(i)}
                  onClick={() => choose(i)}
                  className={cn("flex min-h-10 cursor-pointer items-center justify-between gap-4 rounded-md px-3 py-1.5 text-sm", i === activeIndex && "bg-hover", selected && "font-semibold")}
                >
                  <span className="truncate" style={o.style}>
                    {o.label}
                  </span>
                  <Check className={cn("h-4 w-4 shrink-0 text-ember-deep", !selected && "invisible")} aria-hidden="true" />
                </li>
              );
            })}
          </ul>
        </Floating>
      ) : null}
    </div>
  );
}
