<script lang="ts">
  import { PICTURE_TYPES } from "../../domain/course-details.ts";
  import { pictureProblem, STARTER, type CardLook } from "../../domain/starter-course.ts";
  import IconGrid from "./IconGrid.svelte";

  interface Props {
    look: CardLook;
    /** What the card is, for the buttons' names read aloud: "the topic Arrays". */
    what: string;
    onLook: (look: CardLook) => void;
  }
  let { look, what, onLook }: Props = $props();

  let input = $state<HTMLInputElement | null>(null);
  let picking = $state(false);
  let problem = $state("");

  async function chosen(event: Event) {
    const file = (event.currentTarget as HTMLInputElement).files?.[0];
    if (input) input.value = "";
    if (!file) return;
    const dropped = { path: file.name, bytes: new Uint8Array(await file.arrayBuffer()) };
    problem = pictureProblem(dropped) ?? "";
    if (problem === "") onLook({ kind: "picture", file: dropped });
  }
  const pick = (icon: string) => ((picking = false), (problem = ""), onLook({ kind: "icon", icon }));
</script>

<input bind:this={input} type="file" accept={PICTURE_TYPES.map((type) => `.${type}`).join(",")} onchange={chosen} hidden />
<span class="buttons">
  <button type="button" class="quiet" onclick={() => input?.click()} aria-label={`${STARTER.look.picture} for ${what}`}>{STARTER.look.picture}</button>
  <button type="button" class="quiet" onclick={() => (picking = !picking)} aria-expanded={picking} aria-label={`${STARTER.look.icon} for ${what}`}>{STARTER.look.icon}</button>
  {#if look.kind !== "usual"}<button type="button" class="quiet" onclick={() => onLook({ kind: "usual" })}>{STARTER.look.usual}</button>{/if}
</span>
{#if problem}<p class="problem" role="alert">{problem}</p>{/if}
{#if picking}
  <IconGrid chosen={look.kind === "icon" ? look.icon : null} {what} onPick={pick} />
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
</style>
