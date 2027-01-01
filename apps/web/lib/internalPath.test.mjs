import assert from "node:assert/strict";
import { test } from "node:test";
import { isInternalPath } from "./internalPath.ts";

test("accepts paths on this site", () => {
  for (const path of ["/", "/dashboard", "/convert/abc?x=1#y", "/history?q=a//b"]) {
    assert.equal(isInternalPath(path), true, path);
  }
});

test("rejects anything a browser would resolve to another site", () => {
  const bad = [undefined, null, "", "dashboard", "https://evil.com", "//evil.com", "/\\evil.com"];
  for (const path of [...bad, "/\t/evil.com", "/\n/evil.com", "/\r\\evil.com", "javascript:alert(1)"]) {
    assert.equal(isInternalPath(path), false, String(path));
  }
});
