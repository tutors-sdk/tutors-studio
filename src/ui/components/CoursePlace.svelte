<script lang="ts">
  import { WHERE_WORDS, whereLine } from "../../domain/new-course.ts";

  interface Props {
    /** Studio's home folder, and a chooser for somewhere else. */
    place: { home: string | null; choose: () => Promise<string | null> };
    /** The course's name, which names its folder. */
    name: string;
    /** A folder the lecturer picked for this course instead of the home folder (STU-0464); null for home. */
    elsewhere: string | null;
  }
  let { place, name, elsewhere = $bindable() }: Props = $props();

  async function putElsewhere() {
    const chosen = await place.choose();
    if (chosen) elsewhere = chosen;
  }
</script>

<!-- The folder Create course will make (STU-0465), and putting this one course somewhere else (STU-0464). -->
<p class="where">
  {whereLine(elsewhere ?? place.home, { name })}
  <button type="button" class="link" onclick={putElsewhere}>{WHERE_WORDS.elsewhere}</button>
  {#if elsewhere !== null && place.home !== null}<button type="button" class="link" onclick={() => (elsewhere = null)}>{WHERE_WORDS.backHome}</button>{/if}
</p>

<style>
  .where {
    margin: var(--space-4) 0 0;
    font-size: var(--font-label);
    color: var(--ui-muted);
    overflow-wrap: anywhere;
  }
  .link {
    min-height: 44px;
    margin-right: var(--space-3);
    padding: var(--space-2) 0;
    font: inherit;
    border: none;
    background: none;
    color: var(--ui-ink);
    text-decoration: underline;
    cursor: pointer;
  }
</style>
