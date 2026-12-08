/**
 * A video on a card (STU-0523 to STU-0525): the `videoid` file Tutors reads in a lecture's, lab's or topic's folder,
 * which gives its card a video button. It holds the video's id, and can hold the part to play:
 * `1MMnr8gRIkQ?start=412&1173` plays from 6:52 to 19:33, as tutors-starter's lecture does. Pure.
 */
import { videoIdFrom } from "./plain-names.ts";

/** The file Tutors reads a card's video from. */
export const VIDEO_FILE = "videoid";

/** The kinds of card Tutors gives a video button: lectures, labs, lab sheets, topics and their units. */
export const VIDEO_KINDS: readonly string[] = ["talk", "paneltalk", "lab", "tutorial", "topic", "unit", "side"];

/** A card's video as the lecturer sees it: the id or address, and the part to play in seconds (null for the start or the end). */
export interface CardVideo {
  id: string;
  start: number | null;
  end: number | null;
}

/** Studio's words for a card's video. */
export const VIDEO_WORDS = {
  heading: "Video",
  none: "No video on this card.",
  add: "Add a video",
  change: "Change the video",
  remove: "Take the video off",
  address: "The video's address",
  addressHint: "A YouTube address, or heanet=… or panopto=… as your college gives it.",
  start: "Start at",
  end: "Stop at",
  timeHint: "Optional, as 6:52 or 412 seconds.",
  noAddress: "Paste the video's address, like https://www.youtube.com/watch?v=… or https://youtu.be/….",
  badTime: (what: string, text: string) => `"${text}" isn't a time for ${what}. Give minutes and seconds, such as 6:52, or seconds, such as 412.`,
  backwards: "The video stops before it starts. Make the stop time later than the start.",
  notHere: (kind: string) => `Tutors shows a video on lectures, labs, lab sheets and topics, not on ${kind === "" ? "this" : `a ${kind}`}.`,
  same: "The card already plays that video.",
  noVideo: "This card has no video to take off.",
} as const;

/** Seconds from "6:52", "1:02:03" or "412"; null for nothing given; undefined for anything else. */
export function secondsFrom(text: string): number | null | undefined {
  const given = text.trim();
  if (given === "") return null;
  if (!/^\d+(:[0-5]?\d){0,2}$/.test(given)) return undefined;
  return given.split(":").reduce((sum, part) => sum * 60 + Number(part), 0);
}

/** "6:52" for 412 seconds; "1:02:03" past an hour. */
export function timeText(seconds: number): string {
  const two = (n: number) => String(n).padStart(2, "0");
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  return hours > 0 ? `${hours}:${two(minutes)}:${two(seconds % 60)}` : `${minutes}:${two(seconds % 60)}`;
}

/** The video's id from what the lecturer pasted: a YouTube id, an https address, or a HEAnet or Panopto id as written. */
const idFrom = (address: string): string => {
  const text = address.trim();
  return /^(heanet|panopto)=\S+$/.test(text) ? text : videoIdFrom(text);
};

/** What the videoid file holds for this video and part, or why it can't be written. */
export function videoFile(address: string, start: string, end: string): { ok: true; text: string; video: CardVideo } | { ok: false; message: string } {
  const id = idFrom(address);
  if (id === "") return { ok: false, message: VIDEO_WORDS.noAddress };
  const from = secondsFrom(start);
  if (from === undefined) return { ok: false, message: VIDEO_WORDS.badTime("the start", start.trim()) };
  const to = secondsFrom(end);
  if (to === undefined) return { ok: false, message: VIDEO_WORDS.badTime("the stop", end.trim()) };
  if (to !== null && to <= (from ?? 0)) return { ok: false, message: VIDEO_WORDS.backwards };
  const part = from === null && to === null ? "" : `?start=${from ?? 0}${to === null ? "" : `&${to}`}`;
  return { ok: true, text: `${id}${part}\n`, video: { id, start: from ?? (to === null ? null : 0), end: to } };
}

/** A videoid file read back: its id and the part it plays. */
export function readVideoFile(text: string): CardVideo {
  const line = text.trim().split(/\r?\n/)[0] ?? "";
  const match = /^(.*?)\?start=(\d+)(?:&(\d+))?$/.exec(line);
  if (match === null) return { id: line, start: null, end: null };
  return { id: match[1], start: Number(match[2]), end: match[3] === undefined ? null : Number(match[3]) };
}

/** The video in words, for the card's panel: "n8EYEhOPIm4, from 6:52 to 19:33". */
export function videoLine(video: CardVideo): string {
  const from = video.start === null || video.start === 0 ? "" : `from ${timeText(video.start)}`;
  const to = video.end === null ? "" : `to ${timeText(video.end)}`;
  const part = [from, to].filter((said) => said !== "").join(" ");
  return part === "" ? video.id : `${video.id}, ${part}`;
}
