<script lang="ts">
  import { PICTURE_TYPES } from "../../domain/course-details.ts";
  import { findIcons, iconImage, iconWords, pictureProblem, STARTER, type CardLook } from "../../domain/starter-course.ts";

  interface Props {
    look: CardLook;
    /** What the card is, for the buttons' names read aloud: "the topic Arrays". */
    what: string;
    onLook: (look: CardLook) => void;
  }
  let { look, what, onLook }: Props = $props();

  let input = $state<HTMLInputElement | null>(null);
  let picking = $state(false);
  let words = $state("");
  let problem = $state("");
  // The icons drawn from Studio's own copy, searched by word (STU-0483).
  const icons = $derived(findIcons(words));

  async function chosen(event: Event) {
    const file = (event.currentTarget as HTMLInputElement).files?.[0];
    if (input) input.value = "";
    if (!file) return;
    const dropped = { path: file.name, bytes: new Uint8Array(await file.arrayBuffer()) };
    problem = pictureProblem(dropped) ?? "";
    if (problem === "") onLook({ kind: "picture", file: dropped });
  }
  const pick = (icon: string) => ((picking = false), (problem = ""), onLook({ kind: "icon", icon }));
  const label = (name: string) => iconWords(name).join(" ");
</script>

<input bind:this={input} type="file" accept={PICTURE_TYPES.map((type) => `.${type}`).join(",")} onchange={chosen} hidden />
<span class="buttons">
  <button type="button" class="quiet" onclick={() => input?.click()} aria-label={`${STARTER.look.picture} for ${what}`}>{STARTER.look.picture}</button>
  <button type="button" class="quiet" onclick={() => (picking = !picking)} aria-expanded={picking} aria-label={`${STARTER.look.icon} for ${what}`}>{STARTER.look.icon}</button>
  {#if look.kind !== "usual"}<button type="button" class="quiet" onclick={() => onLook({ kind: "usual" })}>{STARTER.look.usual}</button>{/if}
</span>
{#if problem}<p class="problem" role="alert">{problem}</p>{/if}
{#if picking}
  <div class="icons" role="group" aria-label={`Icons for ${what}`}>
    <input type="search" bind:value={words} placeholder={STARTER.look.search} aria-label={STARTER.look.search} />
    {#if icons.length === 0}
      <p class="none">{STARTER.look.none}</p>
    {:else}
      <div class="grid">
        {#each icons as icon (icon.name)}
          <button
            type="button"
            class="icon"
            class:chosen={look.kind === "icon" && look.icon === icon.name}
            title={label(icon.name)}
            aria-label={label(icon.name)}
            onclick={() => pick(icon.name)}
          >
            <img src={iconImage(icon.name)} alt="" />
          </button>
        {/each}
      </div>
    {/if}
  </div>
{/if}

<style>
  .buttons {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-1) var(--space-3);
  }
  .quiet {
    font: inherit;
    font-size: var(--font-label);
    padding: 0;
    border: none;
    background: none;
    color: var(--ui-ink);
    text-decoration: underline;
    cursor: pointer;
  }
  .problem {
    margin: 0;
    color: var(--ui-danger);
    font-size: var(--font-label);
  }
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
