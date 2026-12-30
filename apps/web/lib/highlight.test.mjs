import assert from "node:assert/strict";
import test from "node:test";
import { highlightLine } from "./highlight.ts";
import { apiExamples } from "./apiExamples.ts";

const kinds = (line) => highlightLine(line).filter((t) => t.kind).map((t) => [t.kind, t.text]);

test("no character is lost or added", () => {
  const { walkthrough, submit, poll, download } = apiExamples("https://example.com");
  for (const line of [walkthrough, submit, poll, download, '{ "a": null, "b": "x-y -F", 5 }'].join("\n").split("\n")) {
    assert.equal(highlightLine(line).map((t) => t.text).join(""), line);
  }
});

test("a command, its address and a variable inside it", () => {
  assert.deepEqual(kinds("curl https://a.b/jobs/$JOB_ID \\"), [
    ["command", "curl"],
    ["url", "https://a.b/jobs/"],
    ["variable", "$JOB_ID"],
  ]);
});

test("flags are not found inside strings", () => {
  assert.deepEqual(kinds('  -H "Authorization: Bearer $KEY -F"'), [
    ["flag", "-H"],
    ["string", '"Authorization: Bearer '],
    ["variable", "$KEY"],
    ["string", ' -F"'],
  ]);
});

test("JSON keys differ from values", () => {
  assert.deepEqual(kinds('  "progress": 100, "error": null, "type": "pdf-word"'), [
    ["key", '"progress"'],
    ["number", "100"],
    ["key", '"error"'],
    ["number", "null"],
    ["key", '"type"'],
    ["string", '"pdf-word"'],
  ]);
});
