import type { LocalModel } from "../../src/domain/assistant.ts";

/** The digest Ollama gives for the weights behind every model it holds here. */
export const DIGEST = `a80c4f17acd5${"0".repeat(52)}`;

/** One request Studio sent to Ollama, as Ollama received it. */
export interface OllamaRequest {
  url: string;
  method: string;
  /** The Origin Ollama received, if any. */
  origin?: string;
  body: { model?: string; stream?: boolean; messages?: { role: string; content: string }[] } | null;
}

/**
 * The origins Ollama answers by default (OLLAMA_ORIGINS adds more): localhost, 127.0.0.1 and 0.0.0.0 on any
 * port over http or https, and the app://, file://, tauri://, vscode-webview:// and vscode-file:// schemes.
 * The installed Windows build's window, http://tauri.localhost, is not among them.
 */
export function ollamaAllows(origin: string): boolean {
  return /^https?:\/\/(localhost|127\.0\.0\.1|0\.0\.0\.0)(:\d+)?$/.test(origin) || /^(app|file|tauri|vscode-webview|vscode-file):\/\//.test(origin);
}

/**
 * Ollama's HTTP API in memory, for the assistant tests: it lists the models it holds, answers chats with
 * fixed text, downloads by adding a model, and records every request. `running: false` refuses to connect,
 * as fetch does when nothing listens on the port.
 */
export class FakeOllama {
  readonly requests: OllamaRequest[] = [];
  constructor(
    public models: LocalModel[] = [],
    private readonly options: { running?: boolean; answer?: string; slowMs?: number; windowOrigin?: string } = {},
  ) {}

  fetch = async (input: RequestInfo | URL, init: RequestInit = {}): Promise<Response> => {
    const url = String(input);
    if (this.options.slowMs !== undefined)
      await new Promise((resolve, reject) => {
        const timer = setTimeout(resolve, this.options.slowMs);
        init.signal?.addEventListener("abort", () => (clearTimeout(timer), reject(init.signal!.reason)));
      });
    const body = init.body === undefined ? null : (JSON.parse(String(init.body)) as OllamaRequest["body"]);
    const asked = new Headers(init.headers).get("origin");
    const origin = asked === null ? this.options.windowOrigin : asked === "" ? undefined : asked;
    this.requests.push({ url, method: init.method ?? "GET", body, ...(origin === undefined ? {} : { origin }) });
    if (this.options.running === false) throw new TypeError("fetch failed: connection refused");
    if (origin !== undefined && !ollamaAllows(origin)) return new Response(null, { status: 403 });
    const json = (status: number, payload: unknown) => new Response(JSON.stringify(payload), { status, headers: { "content-type": "application/json" } });
    const path = new URL(url).pathname;
    if (path === "/api/tags") return json(200, { models: this.models.map((model) => ({ ...model, model: model.name, digest: DIGEST, details: {} })) });
    if (path === "/api/pull") {
      this.models.push({ name: body!.model!, size: 2_019_393_189 });
      return json(200, { status: "success" });
    }
    if (path === "/api/chat") {
      if (!this.models.some((model) => model.name === body!.model)) return json(404, { error: `model "${body!.model}" not found, try pulling it first` });
      return json(200, {
        model: body!.model,
        message: { role: "assistant", content: this.options.answer ?? "Students won't see Week 3 until it is a week Tutors knows." },
        done: true,
      });
    }
    return json(404, { error: "not found" });
  };

  /** Every word sent, to check nothing from a course's pages went out. */
  sent = () => this.requests.map((request) => JSON.stringify(request.body)).join("\n");
}
