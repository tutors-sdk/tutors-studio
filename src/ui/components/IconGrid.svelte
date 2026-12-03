<script lang="ts">
  import { findIcons, iconImage, iconWords, STARTER } from "../../domain/starter-course.ts";

  interface Props {
    /** The icon the card shows now, marked in the grid; null for none. */
    chosen: string | null;
    /** What the card is, for the group's name read aloud: "topic 2". */
    what: string;
    onPick: (icon: string) => void;
  }
  let { chosen, what, onPick }: Props = $props();

  let words = $state("");
  // The icons drawn from Studio's own copy, searched by word (STU-0483).
  const icons = $derived(findIcons(words));
  const label = (name: string) => iconWords(name).join(" ");
</script>

<div class="icons" role="group" aria-label={`Icons for ${what}`}>
  <input type="search" bind:value={words} placeholder={STARTER.look.search} aria-label={STARTER.look.search} />
  {#if icons.length === 0}
    <p class="none">{STARTER.look.none}</p>
  {:else}
    <div class="grid">
      {#each icons as icon (icon.name)}
        <button type="button" class="icon" class:chosen={chosen === icon.name} title={label(icon.name)} aria-label={label(icon.name)} onclick={() => onPick(icon.name)}>
          <img src={iconImage(icon.name)} alt="" />
        </button>
      {/each}
    </div>
  {/if}
</div>

<style>
  .icons {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    padding: var(--space-2);
    border: 1px solid var(--ui-border);
    border-radius: var(--radius-control);
    background: var(--ui-surface);
  }
  .icons input {
    font: inherit;
    font-size: var(--font-label);
    min-height: 36px;
    padding: var(--space-1) var(--space-2);
    border: 1px solid var(--ui-control-border);
    border-radius: var(--radius-control);
    background: var(--ui-canvas);
    color: var(--ui-ink);
  }
  .grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(40px, 1fr));
    gap: var(--space-1);
    max-height: 176px;
    overflow-y: auto;
  }
  .icon {
    display: grid;
    place-items: center;
    width: 40px;
    height: 40px;
    padding: 0;
    border: 1px solid transparent;
    border-radius: var(--radius-control);
    background: none;
    cursor: pointer;
  }
  .icon:hover,
  .icon.chosen {
    border-color: var(--ui-ink);
  }
  .icon img {
    width: 28px;
    height: 28px;
  }
  .none {
    margin: 0;
    font-size: var(--font-label);
    color: var(--ui-muted);
  }
</style>
