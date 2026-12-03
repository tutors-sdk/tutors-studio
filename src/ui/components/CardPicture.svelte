<script lang="ts">
  import type { CardPicture } from "../../domain/course-details.ts";
  import type { DroppedFile } from "../../domain/material.ts";
  import { PICTURE_TYPES } from "../../domain/course-details.ts";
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
    /** Shows an icon from the picker instead of a picture (STU-0493); absent, only a picture is offered. */
    onIcon?: (icon: string) => void;
    /** Takes the picture or icon away so the card shows the usual icon (STU-0369); offered only when there is one. */
    onRemove?: () => void;
  }
  let { picture, kind, kindWord, onChoose, onIcon, onRemove }: Props = $props();
  let input = $state<HTMLInputElement | null>(null);
  let picking = $state(false);

  async function chosen(event: Event) {
    const file = (event.currentTarget as HTMLInputElement).files?.[0];
    if (file) onChoose({ path: file.name, bytes: new Uint8Array(await file.arrayBuffer()) });
    if (input) input.value = "";
  }
  const shown = $derived(
    picture === null ? "" : picture.kind === "picture" ? picture.name : picture.kind === "icon" ? "An icon chosen in its settings" : `The usual icon for a ${kindWord}`,
  );
</script>

<div class="picture">
  <span class="face">
    <CardThumb {picture} {kind} size={56} />
    <p><span class="label">Card picture</span> {shown}</p>
  </span>
  <input bind:this={input} type="file" accept={PICTURE_TYPES.map((type) => `.${type}`).join(",")} onchange={chosen} hidden />
  <span class="buttons">
    <button class="quiet" onclick={() => input?.click()}>Choose a picture</button>
    {#if onIcon}<button class="quiet" onclick={() => (picking = !picking)} aria-expanded={picking}>Choose an icon</button>{/if}
    {#if onRemove && picture !== null && picture.kind !== "usual"}<button class="quiet" onclick={onRemove}>Use the usual icon</button>{/if}
  </span>
  {#if picking && onIcon}
    <div class="grid">
      <IconGrid
        chosen={picture?.kind === "icon" ? (picture.icon ?? null) : null}
        what={`the ${kindWord}`}
        onPick={(icon) => {
          picking = false;
          onIcon(icon);
        }}
      />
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
