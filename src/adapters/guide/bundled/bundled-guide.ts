import type { GuideFile, GuidePort } from "../../../application/ports/guide.ts";

/**
 * The Studio guide as this build of Studio carries it (ADR 0072): every file under `guide/`, bundled by Vite as
 * an asset and read back as bytes when the lecturer opens the guide. Built output and hidden files stay out.
 */
const urls = import.meta.glob(["/guide/**/*", "!/guide/json/**", "!/guide/html/**"], { query: "?url", import: "default", eager: true }) as Record<string, string>;

/** A small file Vite inlined as a data: address, decoded here so the window's connect-src never has to allow data:. */
function fromDataUrl(url: string): Uint8Array {
  const comma = url.indexOf(",");
  const head = url.slice(0, comma);
  const body = url.slice(comma + 1);
  if (head.endsWith(";base64")) return Uint8Array.from(atob(body), (char) => char.charCodeAt(0));
  return new TextEncoder().encode(decodeURIComponent(body));
}

async function bytesAt(url: string): Promise<Uint8Array> {
  if (url.startsWith("data:")) return fromDataUrl(url);
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Studio couldn't read its guide (${url}: ${response.status}).`);
  return new Uint8Array(await response.arrayBuffer());
}

export const bundledGuide: GuidePort = {
  files: () => Promise.all(Object.entries(urls).map(async ([path, url]): Promise<GuideFile> => ({ path: path.slice("/guide/".length), content: await bytesAt(url) }))),
};
