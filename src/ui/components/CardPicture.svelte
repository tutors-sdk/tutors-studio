<script lang="ts">
  import type { CardPicture } from "../../domain/course-details.ts";
  import type { DroppedFile } from "../../domain/material.ts";
  import { ICON_WORDS, PICTURE_TYPES } from "../../domain/course-details.ts";
  import CardThumb from "./CardThumb.svelte";
  import IconGrid from "./IconGrid.svelte";

  interface Props {
    /** What the card shows now, drawn beside its name (STU-0492). */
    picture: CardPicture | null;
    /** The folder's kind, for its usual icon. */
    kind: string | null;
    /** "topic", "lab", "course" ... for "The usual icon for a topic". */
    kindWord: string;
    onChoose: (file: DroppedFile) => void;
    /** Shows an icon from the picker, or any Iconify name, in a colour when given, instead of a picture (STU-0493, STU-0531, STU-0532); absent, only a picture is offered. */
    onIcon?: (icon: string, colour?: string) => void;
    /** Takes the picture or icon away so the card shows the usual icon (STU-0369); offered only when there is one. */
    onRemove?: () => void;
  }
  let { picture, kind, kindWord, onChoose, onIcon, onRemove }: Props = $props();
  let input = $state<HTMLInputElement | null>(null);
  let picking = $state(false);
  let typed = $state("");
  let tinted = $state(false);
  let colour = $state("#00979b");

  function open() {
    picking = !picking;
    typed = picture?.kind === "icon" ? (picture.icon ?? "") : "";
    tinted = picture?.kind === "icon" && picture.colour !== undefined;
    if (picture?.kind === "icon" && picture.colour?.startsWith("#") && picture.colour.length === 7) colour = picture.colour;
  }
  function use(icon: string) {
    picking = false;
    onIcon?.(icon, tinted ? colour : "");
  }
  function useTyped(event: SubmitEvent) {
    event.preventDefault();
    use(typed);
  }

  async function chosen(event: Event) {
    const file = (event.currentTarget as HTMLInputElement).files?.[0];
    if (file) onChoose({ path: file.name, bytes: new Uint8Array(await file.arrayBuffer()) });
    if (input) input.value = "";
  }
  const iconLine = (icon: { icon?: string; colour?: string }) =>
    icon.icon === undefined ? "An icon chosen in its settings" : icon.colour === undefined ? icon.icon : `${icon.icon}, in ${icon.colour}`;
  const shown = $derived(picture === null ? "" : picture.kind === "picture" ? picture.name : picture.kind === "icon" ? iconLine(picture) : `The usual icon for a ${kindWord}`);
</script>

<div class="picture">
  <span class="face">
    <CardThumb {picture} {kind} size={56} />
    <p><span class="label">Card picture</span> {shown}</p>
  </span>
  <input bind:this={input} type="file" accept={PICTURE_TYPES.map((type) => `.${type}`).join(",")} onchange={chosen} hidden />
  <span class="buttons">
    <button class="quiet" onclick={() => input?.click()}>Choose a picture</button>
    {#if onIcon}<button class="quiet" onclick={open} aria-expanded={picking}>Choose an icon</button>{/if}
    {#if onRemove && picture !== null && picture.kind !== "usual"}<button class="quiet" onclick={onRemove}>Use the usual icon</button>{/if}
  </span>
  {#if picking && onIcon}
    <div class="grid">
      <IconGrid chosen={picture?.kind === "icon" ? (picture.icon ?? null) : null} what={`the ${kindWord}`} onPick={use} />
      <form class="named" onsubmit={useTyped}>
        <label>
          {ICON_WORDS.byName}
          <input bind:value={typed} placeholder="mdi:beehive-outline" spellcheck="false" autocomplete="off" />
        </label>
        <button class="quiet" type="submit" disabled={typed.trim() === ""}>{ICON_WORDS.use}</button>
        <span class="hint">{ICON_WORDS.byNameHint}</span>
      </form>
      <div class="tint">
        <label class="check"><input type="checkbox" bind:checked={tinted} /> {ICON_WORDS.colour}</label>
        {#if tinted}<input type="color" bind:value={colour} aria-label={ICON_WORDS.colour} />{/if}
        <span class="hint">{ICON_WORDS.colourHint}</span>
      </div>
    </div>
  {/if}
</div>

<style>
  .face {
    display: flex;
    gap: var(--space-3);
    align-items: center;
  }
  .grid {
    flex-basis: 100%;
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
  }
  .named {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);
    align-items: end;
  }
  .named label {
    display: flex;
    flex: 1 1 16rem;
    flex-direction: column;
    gap: var(--space-1);
    font-size: var(--font-label);
  }
  .named input {
    font: inherit;
    min-height: 44px;
    padding: var(--space-2) var(--space-3);
    border: 1px solid var(--ui-control-border);
    border-radius: var(--radius-control);
    background: var(--ui-surface);
    color: var(--ui-ink);
  }
  .tint {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2) var(--space-3);
    align-items: center;
    font-size: var(--font-label);
  }
  .tint input[type="color"] {
    width: 44px;
    height: 32px;
    padding: 0;
    border: 1px solid var(--ui-control-border);
    border-radius: var(--radius-control);
    background: none;
  }
  .check {
    display: inline-flex;
    gap: var(--space-2);
    align-items: center;
  }
  .tint .hint,
  .named .hint {
    flex-basis: 100%;
  }
  .hint {
    color: var(--ui-muted);
    font-size: var(--font-caption);
  }
  .picture {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-3);
    align-items: center;
    justify-content: space-between;
  }
  .buttons {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);
  }
  p {
    margin: 0;
    overflow-wrap: anywhere;
  }
  .label {
    display: block;
    font-size: var(--font-label);
    color: var(--ui-muted);
  }
  .quiet {
    font: inherit;
    font-size: var(--font-control);
    min-height: 44px;
    padding: var(--space-2) var(--space-4);
    border-radius: var(--radius-control);
    border: 1px solid var(--ui-control-border);
    background: transparent;
    color: var(--ui-ink);
    cursor: pointer;
  }
</style>
