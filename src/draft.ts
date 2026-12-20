import { detectLanguage, DOC_LANGS } from "./language.ts";

export interface DraftComment { quote: string; why: string }
export interface ChatMessage { role: "system" | "user"; content: string }

/** Te same polecenia co „Read my draft” w aplikacji Iggy Research (iggy-research-desktop/src/ai.ts). */
const PROMPT_EN = `You are the first reader of a draft: an attentive, kind and honest editor. Read the WHOLE text and leave 3 to 5 comments in the margin, each attached to a specific passage.
Choose only what would change the text most: a thesis that wobbles or arrives too late, a claim with nothing behind it, a jump in reasoning, a place where the reader gets lost, a sentence anyone could have written.
Rules:
- most comments are questions to the author, specific to this text,
- exactly one comment says what truly works and why; if nothing does, leave it out rather than flatter,
- do not write sentences to paste in, do not fix style or typos, do not summarise,
- each comment is 1–2 sentences, in plain human words, in the language of the text,
- spread the comments across the whole text, not just the beginning.
Reply ONLY with a JSON array, in text order: [{"quote": "passage copied from the text character for character, 4–20 words, from one paragraph", "why": "comment"}]`;

const PROMPT_PL = `Jesteś pierwszym czytelnikiem szkicu: uważnym, życzliwym i szczerym redaktorem. Przeczytaj CAŁY tekst i zostaw na marginesie od 3 do 5 komentarzy, każdy przypięty do konkretnego fragmentu.
Wybierz tylko to, co najbardziej wpłynie na tekst: teza, która się chwieje albo przychodzi za późno, twierdzenie bez pokrycia, przeskok w rozumowaniu, miejsce, w którym czytelnik się gubi, zdanie, które mógłby napisać każdy.
Zasady:
- większość komentarzy to pytania do autora, konkretne dla tego tekstu,
- dokładnie jeden komentarz mówi, co naprawdę działa i dlaczego; jeśli nic nie działa, pomiń go zamiast chwalić na siłę,
- nie pisz zdań do wklejenia, nie poprawiaj stylu ani literówek, nie streszczaj,
- każdy komentarz ma 1–2 zdania, po ludzku, w języku tekstu,
- komentarze rozłóż po całym tekście, nie tylko na początku.
Odpowiedz WYŁĄCZNIE tablicą JSON, w kolejności tekstu: [{"quote": "fragment skopiowany z tekstu znak w znak, 4–20 słów, z jednego akapitu", "why": "komentarz"}]`;

/** Krótszy tekst to jeszcze nie szkic: komentarze byłyby o niczym. */
export const MIN_CHARS = 200;
const MAX_CHARS = 80_000;

export const stripFrontmatter = (doc: string) => doc.replace(/^---\r?\n[\s\S]*?\r?\n---[ \t]*(?:\r?\n|$)/, "");

export function draftMessages(title: string, doc: string): ChatMessage[] {
  const lang = detectLanguage(doc);
  const info = lang ? DOC_LANGS[lang] : undefined;
  const system = (lang === "pl" ? PROMPT_PL : PROMPT_EN) + (info ? `\n\nReply in ${info.en} (${info.native}).` : "");
  return [
    { role: "system", content: system },
    { role: "user", content: `TITLE: ${title}\n\nDRAFT:\n${doc.slice(0, MAX_CHARS)}` },
  ];
}

/** Treść odpowiedzi modelu: zwykły JSON albo cały strumień SSE odebrany naraz (requestUrl nie strumieniuje). */
export function completionText(body: string): string {
  const part = (raw: string): string => {
    const data = JSON.parse(raw) as {
      error?: { message?: string } | string;
      choices?: { message?: { content?: string }; delta?: { content?: string } }[];
    };
    if (data.error) throw new CompletionError(typeof data.error === "string" ? data.error : data.error.message ?? "Unknown error");
    const c = data.choices?.[0];
    return c?.message?.content ?? c?.delta?.content ?? "";
  };
  if (body.trimStart().startsWith("{")) return part(body);
  let out = "";
  for (const line of body.split("\n")) {
    const raw = line.startsWith("data:") ? line.slice(5).trim() : "";
    if (!raw || raw === "[DONE]") continue;
    try { out += part(raw); } catch (e) { if (e instanceof CompletionError) throw e; /* urwana linia strumienia */ }
  }
  return out;
}
export class CompletionError extends Error {}

/** Tablica komentarzy z odpowiedzi; tolerujemy otoczkę (```json, wstęp, rozumowanie). null = to nie jest lista. */
export function parseComments(raw: string): DraftComment[] | null {
  if (/\[\s*\]\s*(?:```)?\s*$/.test(raw)) return [];
  const m = /\[\s*\{[\s\S]*\}\s*\]/.exec(raw);
  if (!m) return null;
  let arr: unknown;
  try { arr = JSON.parse(m[0]); } catch { return null; }
  if (!Array.isArray(arr)) return null;
  const out: DraftComment[] = [];
  for (const x of arr as ({ quote?: unknown; why?: unknown } | null)[]) {
    if (typeof x?.quote !== "string" || typeof x.why !== "string" || !x.quote.trim() || !x.why.trim()) continue;
    out.push({ quote: x.quote.trim(), why: x.why.trim() });
  }
  return out.slice(0, 5);
}
