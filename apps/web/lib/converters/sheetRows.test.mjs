import "./testHooks.mjs";
import assert from "node:assert/strict";
import { test } from "node:test";

const { convertFile, previewFile } = await import("./index.ts");
const { READERS } = await import("./readers.ts");

const blocks = async (text, from = "txt") => (await previewFile(from === "txt" ? "excel-txt" : "excel-markdown", Buffer.from(text), `a.${from}`))[0].blocks;
const tables = async (text) => (await blocks(text)).filter((b) => b.type === "table").map((b) => b.rows);

const IDEAS = "# Project Idea Short Description 1 Document Converter Convert between PDF, Word and more. 2 API Playground Test APIs (GitHub, etc.) without code. 3 Prompt Platform Store 20 prompts.";

test("a table run together into one paragraph gets its rows back in a spreadsheet", async () => {
  const [table] = await blocks(IDEAS);
  assert.equal(table.header, true);
  assert.deepEqual(table.rows, [
    ["#", "Project Idea Short Description"],
    ["1", "Document Converter Convert between PDF, Word and more."],
    ["2", "API Playground Test APIs (GitHub, etc.) without code."],
    ["3", "Prompt Platform Store 20 prompts."],
  ]);
});

test("numbered lines get a column for their numbers, and text above stays above", async () => {
  const found = await blocks("Plans for the year\n1. Hire a cook\n2. Paint the hall\n3. Open on Sundays");
  assert.deepEqual(found.map((b) => b.type), ["paragraph", "table"]);
  assert.deepEqual(found[1].rows[2], ["3", "Open on Sundays"]);
});

test("comma, semicolon and bar separated lines become columns", async () => {
  assert.deepEqual(await tables('name,city,age\n"Lovelace, Ada",London,36\nAlan,Wilmslow,41'), [[["name", "city", "age"], ["Lovelace, Ada", "London", "36"], ["Alan", "Wilmslow", "41"]]]);
  assert.deepEqual(await tables("a;b\n1;2"), [[["a", "b"], ["1", "2"]]]);
  assert.deepEqual(await tables("| a | b |\n| 1 | 2 |"), [[["a", "b"], ["1", "2"]]]);
});

test("name and value lines become two columns", async () => {
  assert.deepEqual(await tables("Name: Ada Lovelace\nCity: London"), [[["Name", "Ada Lovelace"], ["City", "London"]]]);
});

test("ordinary writing stays as text, a line to a row", async () => {
  for (const text of [
    "We opened in 1990 with 1 Cook and 2 Waiters. By 3 May we had 4 Tables.",
    "In Step 1 Open the door, in Step 2 Close it and in Step 3 Lock it.",
    "Dear Ada, thank you, and well done.\nYours, as ever, Alan.",
    "12 High Street, London\nEngland, UK",
    "We met at 10:30 and left.\nNote: bring a coat.",
  ]) {
    const found = await blocks(text);
    assert.deepEqual(found.map((b) => b.type), text.split("\n").map(() => "paragraph"), text);
  }
});

test("only spreadsheets are laid out this way", async () => {
  const [section] = await previewFile("word-txt", Buffer.from(IDEAS), "a.txt");
  assert.deepEqual(section.blocks.map((b) => b.type), ["paragraph"]);
});

test("the file matches the preview, with and without edits", async () => {
  for (const edits of [undefined, [], [{ section: 0, seen: 1, blocks: [{ type: "table", of: 0, seen: 4, rows: [0, ["1", "Changed"], 2, 3] }] }]]) {
    const { buffer } = await convertFile("excel-txt", Buffer.from(IDEAS), "a.txt", { edits });
    const [table] = (await READERS.xlsx(buffer))[0].blocks;
    assert.equal(table.rows.length, 4);
    assert.equal(table.rows[1][1], edits?.length ? "Changed" : "Document Converter Convert between PDF, Word and more.");
  }
});
