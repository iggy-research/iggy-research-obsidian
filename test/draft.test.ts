import assert from "node:assert/strict";
import { test } from "node:test";
import { completionText, draftMessages, parseComments, stripFrontmatter } from "../src/draft.ts";
import { locate } from "../src/locate.ts";

const ONE = '[{"quote": "We moved", "why": "Why then?"}]';

test("frontmatter nie idzie do AI, a linia --- w tekście zostaje", () => {
  assert.equal(stripFrontmatter("---\ntags: a\n---\nText"), "Text");
  assert.equal(stripFrontmatter("---\r\ntags: a\r\n---\r\nText"), "Text");
  assert.equal(stripFrontmatter("Text\n---\nMore\n---\n"), "Text\n---\nMore\n---\n");
});

test("odpowiedź: JSON, strumień SSE i błąd w strumieniu", () => {
  assert.equal(completionText(JSON.stringify({ choices: [{ message: { content: "a" } }] })), "a");
  const d = (c: string) => `data: ${JSON.stringify({ choices: [{ delta: { content: c } }] })}\n\n`;
  assert.equal(completionText(`: PROCESSING\n\n${d("za")}${d("ż")}data: {"choices":[],"usage":{}}\n\ndata: [DONE]\n`), "zaż");
  assert.equal(completionText(`${d("a")}data: {"choi`), "a");
  assert.throws(() => completionText('data: {"error":{"message":"No credits"}}\n'), /No credits/);
});

test("lista komentarzy mimo otoczki; śmieci odrzucone", () => {
  assert.deepEqual(parseComments(ONE), [{ quote: "We moved", why: "Why then?" }]);
  assert.equal(parseComments(`Maybe [1] here.\n\`\`\`json\n${ONE}\n\`\`\``)?.length, 1);
  assert.deepEqual(parseComments("[]"), []);
  assert.equal(parseComments("Nice draft!"), null);
  assert.equal(parseComments('[{"quote": "broken'), null);
  assert.deepEqual(parseComments('[{"quote":"","why":"x"},{"quote":"a"},null]'.replace("[{", "[ {").replace(",null]", "]")), []);
  assert.equal(parseComments(`[${Array(8).fill(ONE.slice(1, -1)).join(",")}]`)?.length, 5);
});

test("cytat bez znaczników i z innymi cudzysłowami trafia w źródło", () => {
  const doc = "It **changed** everything, said “Ann” in [the paper](https://x.y).";
  const at = (q: string) => { const p = locate(doc, q); return p && doc.slice(p.from, p.to); };
  assert.equal(at("changed everything"), "changed** everything");
  assert.equal(at('said "Ann" in the paper'), "said “Ann” in [the paper");
  assert.equal(at("not in the text at all"), null);
});

test("polski szkic dostaje polskie polecenie", () => {
  const [system] = draftMessages("T", "To jest tekst, który nie jest długi, ale ma polskie znaki i się nadaje do sprawdzenia.");
  assert.match(system!.content, /^Jesteś pierwszym czytelnikiem[\s\S]*Reply in Polish/);
});
