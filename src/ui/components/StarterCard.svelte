<script lang="ts">
  import type { Snippet } from "svelte";
  import { cardImage, type CardLook, type StarterKind } from "../../domain/starter-course.ts";

  interface Props {
    /** What the card is: the course, a topic, or one of the three things a topic starts with. */
    kind: StarterKind | "topic" | "course";
    /** The kind's name on the card's band: "Topic", "Slides". */
    band: string;
    title: string;
    summary: string;
    look: CardLook;
    /** The card's controls, under it. */
    children?: Snippet;
  }
  let { kind, band, title, summary, look, children }: Props = $props();

  /** The reader's tints: topics green, talks gold, labs red, web links teal (DESIGN.md, resource colours). */
  const tint = $derived(kind === "slides" ? "talk" : kind === "lab-sheet" ? "lab" : kind === "link" ? "web" : "topic");
  // The same picture, icon or usual icon Tutors will show on the card (STU-0488).
  const image = $derived(cardImage(look, kind));
</script>

<article class="card" style={`--card-tint: var(--ui-resource-${tint})`}>
  <p class="band">{band}</p>
  <h3>{title.trim() === "" ? "Untitled" : title}</h3>
  <div class="artwork"><img src={image} alt="" class:icon={look.kind !== "picture"} /></div>
  {#if summary.trim() !== ""}<p class="summary">{summary}</p>{/if}
  {#if children}<div class="controls">{@render children()}</div>{/if}
</article>

<style>
  .card {
    width: 220px;
    min-height: 300px;
    box-sizing: border-box;
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    padding: var(--space-4);
    border: 1px solid var(--ui-border);
    border-radius: var(--radius-card);
    background: color-mix(in srgb, var(--card-tint) 72%, var(--ui-surface));
    color: var(--ui-ink);
  }
  .band {
    margin: 0;
    font-size: var(--font-caption);
    text-transform: uppercase;
    letter-spacing: 0.04em;
    color: var(--ui-muted);
  }
  h3 {
    margin: 0;
    font-size: var(--font-size-19);
    font-weight: var(--weight-semibold);
    line-height: 1.25;
    display: -webkit-box;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
    overflow-wrap: anywhere;
  }
  .artwork {
    height: 140px;
    display: grid;
    place-items: center;
  }
  .artwork img {
    max-width: 100%;
    max-height: 140px;
    object-fit: contain;
    border-radius: var(--radius-control);
  }
  .artwork img.icon {
    width: 96px;
    height: 96px;
  }
  .summary {
    margin: 0;
    font-size: var(--font-label);
    color: var(--ui-muted);
    display: -webkit-box;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
  }
  .controls {
    margin-top: auto;
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
  }
</style>
