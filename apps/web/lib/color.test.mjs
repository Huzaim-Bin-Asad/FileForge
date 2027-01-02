import assert from "node:assert/strict";
import { test } from "node:test";

const { hexToHsv, hsvToHex, sixDigits } = await import("./color.ts");

test("colors survive the trip through the picker", () => {
  for (const hex of ["#000000", "#ffffff", "#ff0000", "#00ff00", "#0000ff", "#c0392b", "#1f5fbf", "#8a6d00", "#808080", "#6b3fa0", "#0f6f78"]) assert.equal(hsvToHex(hexToHsv(hex)), hex);
  assert.deepEqual(hexToHsv("#00ffff"), { h: 180, s: 1, v: 1 });
  assert.equal(hsvToHex({ h: 360, s: 1, v: 1 }), "#ff0000");
  assert.equal(sixDigits("#AbC"), "#aabbcc");
});
