import assert from "node:assert/strict";
import { test } from "node:test";
import { attachmentDisposition, parseDispositionFilename } from "./contentDisposition.ts";

for (const name of ["report.pdf", "报告 2026.docx", 'say "hi".md', "50% (final)'s*.txt", "résumé.pdf"]) {
  test(`round-trips ${name}`, () => {
    const header = attachmentDisposition(name);
    // Throws if the value isn't a legal header.
    new Headers({ "Content-Disposition": header });
    assert.equal(parseDispositionFilename(header), name);
  });
}

test("reads a plain filename and tolerates a missing header", () => {
  assert.equal(parseDispositionFilename('attachment; filename="a.pdf"'), "a.pdf");
  assert.equal(parseDispositionFilename(null), null);
});
