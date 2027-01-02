"use client";

import { useRef, useState, type PointerEvent } from "react";
import Button from "@/components/ui/Button";
import Input from "@/components/ui/Input";
import Segmented from "@/components/ui/Segmented";

const WIDTH = 1000;
const HEIGHT = 320;
const INK = "#14213d";
/** Handwriting that comes with Apple, Windows and Android devices. */
const HAND = '"Snell Roundhand", "Segoe Script", "Bradley Hand", "Dancing Script", cursive';

/** Only the part with ink on it. Null when there is none. */
function trim(canvas: HTMLCanvasElement): HTMLCanvasElement | null {
  const { data } = canvas.getContext("2d")!.getImageData(0, 0, WIDTH, HEIGHT);
  let [left, top, right, bottom] = [WIDTH, HEIGHT, -1, -1];
  for (let y = 0; y < HEIGHT; y++) {
    for (let x = 0; x < WIDTH; x++) {
      if (!data[(y * WIDTH + x) * 4 + 3]) continue;
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y);
    }
  }
  if (right < left) return null;
  const out = document.createElement("canvas");
  out.width = right - left + 21;
  out.height = bottom - top + 21;
  out.getContext("2d")!.drawImage(canvas, 10 - left, 10 - top);
  return out;
}

/** Draw or type a signature. It becomes a picture, not a certified digital signature. */
export default function SignaturePad({ onDone, onCancel }: { onDone: (drawing: Blob) => Promise<void>; onCancel: () => void }) {
  const [mode, setMode] = useState<"draw" | "type">("draw");
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const last = useRef<[number, number] | null>(null);

  function pointOf(e: PointerEvent<HTMLCanvasElement>): [number, number] {
    const box = e.currentTarget.getBoundingClientRect();
    return [((e.clientX - box.left) / box.width) * WIDTH, ((e.clientY - box.top) / box.height) * HEIGHT];
  }
  function draw(e: PointerEvent<HTMLCanvasElement>) {
    if (!last.current) return;
    const context = e.currentTarget.getContext("2d")!;
    const next = pointOf(e);
    context.strokeStyle = INK;
    context.lineWidth = 6;
    context.lineCap = context.lineJoin = "round";
    context.beginPath();
    context.moveTo(...last.current);
    context.lineTo(...next);
    context.stroke();
    last.current = next;
  }

  function add() {
    let canvas = canvasRef.current;
    if (mode === "type") {
      canvas = document.createElement("canvas");
      canvas.width = WIDTH;
      canvas.height = HEIGHT;
      const context = canvas.getContext("2d")!;
      context.fillStyle = INK;
      context.textBaseline = "middle";
      let size = 150;
      do context.font = `${size}px ${HAND}`;
      while (context.measureText(name.trim()).width > WIDTH - 60 && (size -= 10) > 20);
      context.fillText(name.trim(), 30, HEIGHT / 2);
    }
    const drawing = canvas && trim(canvas);
    if (!drawing) return setError(mode === "type" ? "Type your name first." : "Draw your signature in the box first.");
    drawing.toBlob((blob) => (blob ? void onDone(blob) : setError("We couldn’t save that. Try again.")), "image/png");
  }

  return (
    <div className="space-y-3 p-2">
      <Segmented
        label="How to sign"
        value={mode}
        options={[
          { value: "draw", label: "Draw" },
          { value: "type", label: "Type" },
        ]}
        onChange={(next) => {
          setMode(next);
          setError(null);
        }}
        className="max-w-60"
      />
      {mode === "draw" ? (
        <canvas
          ref={canvasRef}
          width={WIDTH}
          height={HEIGHT}
          role="img"
          aria-label="Box to draw your signature in. To use the keyboard, choose Type."
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            last.current = pointOf(e);
            draw(e);
            setError(null);
          }}
          onPointerMove={draw}
          onPointerUp={() => (last.current = null)}
          onPointerCancel={() => (last.current = null)}
          className="block aspect-[1000/320] w-full max-w-lg touch-none rounded-lg border border-dashed border-line-strong bg-white"
        />
      ) : (
        <div className="max-w-lg space-y-3">
          <Input label="Your name" value={name} maxLength={60} autoComplete="name" onChange={(e) => setName(e.target.value)} />
          <p aria-hidden="true" className="min-h-16 truncate rounded-lg border border-dashed border-line-strong bg-white px-4 py-2 text-4xl leading-normal" style={{ fontFamily: HAND, color: INK }}>
            {name}
          </p>
        </div>
      )}
      {error ? (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <Button size="sm" onClick={add}>
          Add signature
        </Button>
        {mode === "draw" ? (
          <Button size="sm" variant="secondary" onClick={() => canvasRef.current?.getContext("2d")?.clearRect(0, 0, WIDTH, HEIGHT)}>
            Clear
          </Button>
        ) : null}
        <Button size="sm" variant="ghost" onClick={onCancel}>
          Back
        </Button>
      </div>
      <p className="text-sm text-ink-muted">This adds a picture of your signature. It isn’t a certified digital signature.</p>
    </div>
  );
}
