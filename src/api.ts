import { requestUrl, RequestUrlResponse } from "obsidian";
import { ChatMessage, completionText } from "./draft.ts";
import type { Connection } from "./settings.ts";

export const SITE = "https://iggy-research.com";
const LOCAL = "your local model";
const OPENROUTER = "https://openrouter.ai/api/v1/chat/completions";

export interface Usage { enabled: boolean; tier: "free" | "plus" | "pro"; kind: "requests" | "cost"; percent: number; used?: number; limit?: number; resets_at: string | null }

/** Błąd z gotowym komunikatem dla użytkownika. `plans`: pomoże wyższy plan; `signIn`: trzeba zalogować się ponownie. */
export class ApiError extends Error {
  constructor(message: string, readonly hint?: "plans" | "signIn") { super(message); }
}

type ErrorBody = { detail?: string; error?: { message?: string } | string; usage?: Usage };
const bodyOf = (res: RequestUrlResponse): ErrorBody => {
  try { return JSON.parse(res.text) as ErrorBody; } catch { return {}; }
};

async function send(name: string, url: string, headers: Record<string, string>, body?: unknown): Promise<RequestUrlResponse> {
  try {
    return await requestUrl({
      url, headers, throw: false, method: body === undefined ? "GET" : "POST",
      ...(body === undefined ? {} : { contentType: "application/json", body: JSON.stringify(body) }),
    });
  } catch {
    throw new ApiError(`Can't reach ${name}. Check ${name === LOCAL ? "that it is running" : "your connection"} and try again.`);
  }
}

// ---------- Konto Iggy Research ----------

const account = (path: string, headers: Record<string, string>, body?: unknown) => send("iggy-research.com", SITE + path, headers, body);

export async function requestCode(email: string): Promise<void> {
  const res = await account("/api/auth/code", {}, { email, lang: "en" });
  if (res.status >= 400) throw new ApiError(bodyOf(res).detail ?? "Check the email address and try again.");
}

export async function verifyCode(email: string, code: string): Promise<string> {
  const res = await account("/api/auth/verify", {}, { email, code });
  if (res.status >= 400) throw new ApiError(bodyOf(res).detail ?? "Invalid or expired code.");
  return (res.json as { token: string }).token;
}

export async function fetchUsage(token: string): Promise<Usage> {
  const res = await account("/api/ai/usage", { Authorization: `Token ${token}` });
  if (res.status === 401) throw new ApiError("Your session has expired. Sign in again.", "signIn");
  if (res.status >= 400) throw new ApiError("Couldn't check your plan.");
  return res.json as Usage;
}

// ---------- Komentarze ----------

/** Wysyła szkic wybranym połączeniem i zwraca surową odpowiedź modelu. */
export async function complete(conn: Connection, messages: ChatMessage[]): Promise<string> {
  if (conn.type === "iggy") {
    const res = await account("/api/ai/chat/completions", { Authorization: `Token ${conn.token}`, "X-Iggy-Task": "read-obsidian" },
      { model: "anthropic/claude-sonnet-5.5", messages }); // plan Free dostaje tańszy model po stronie serwera
    if (res.status === 401) throw new ApiError("Your session has expired. Sign in again.", "signIn");
    if (res.status >= 400) {
      const { detail, usage } = bodyOf(res);
      const when = usage?.resets_at ? ` Resets ${new Date(usage.resets_at).toLocaleString()}.` : "";
      throw new ApiError((detail ?? `Iggy Research returned an error (${res.status}).`) + when, res.status === 429 ? "plans" : undefined);
    }
    return completionText(res.text);
  }
  const local = conn.type === "local";
  const name = local ? LOCAL : "OpenRouter";
  const url = local ? `${conn.url.trim().replace(/\/+$/, "").replace(/\/chat\/completions$/, "")}/chat/completions` : OPENROUTER;
  const res = await send(name, url, local ? {} : { Authorization: `Bearer ${conn.key}`, "X-Title": "Read My Draft" },
    { model: conn.model, messages, stream: false });
  if (res.status >= 400) {
    const { error } = bodyOf(res);
    const why = typeof error === "string" ? error : error?.message;
    throw new ApiError(`${local ? "Local model" : "OpenRouter"} error ${res.status}${why ? `: ${why}` : "."}`);
  }
  return completionText(res.text);
}
