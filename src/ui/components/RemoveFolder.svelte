<script lang="ts">
  interface Props {
    /** How the lecturer reads this folder: its title, else its name. */
    name: string;
    /** Whether Tutors leaves it out of the course, so students never see it now. */
    leftOut: boolean;
    onRemove: () => void;
  }
  let { name, leftOut, onRemove }: Props = $props();
</script>

<section class="remove" aria-labelledby="remove-title">
  <h3 id="remove-title">Don't need this folder?</h3>
  <p class="hint">
    {leftOut ? `Students don't see "${name}" now.` : `Tutors doesn't show "${name}" as a card.`} Removing it moves it, with everything in it, to the bin in the course folder. Nothing
    is deleted, and Changes can put it back.
  </p>
  <div class="actions">
    <button class="quiet" onclick={onRemove}>Remove to the bin</button>
  </div>
</section>

<style>
  .remove {
    margin-top: var(--space-6);
    padding: var(--space-5);
    border: 1px solid var(--ui-border);
    border-radius: var(--radius-card);
    background: var(--ui-surface);
    display: grid;
    gap: var(--space-3);
  }
  h3 {
    margin: 0;
    font-size: var(--font-section);
    font-weight: var(--weight-semibold);
  }
  .hint {
    margin: 0;
    font-size: var(--font-caption);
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
