<script lang="ts">
  import { timeText, VIDEO_WORDS, videoLine, type CardVideo } from "../../domain/card-video.ts";

  interface Props {
    /** The video on the card now; null for none, undefined while it is read. */
    video: CardVideo | null | undefined;
    /** Asks for the plan that plays this video, or part of it, on the card (STU-0523, STU-0524). */
    onVideo: (address: string, start: string, end: string) => void;
    /** Asks for the plan that takes the video off (STU-0525). */
    onRemove: () => void;
  }
  let { video, onVideo, onRemove }: Props = $props();

  let open = $state(false);
  let address = $state("");
  let start = $state("");
  let end = $state("");

  function edit() {
    address = video?.id ?? "";
    start = video?.start ? timeText(video.start) : "";
    end = video?.end ? timeText(video.end) : "";
    open = true;
  }
  function propose(event: SubmitEvent) {
    event.preventDefault();
    onVideo(address, start, end);
    open = false;
  }
</script>

<section class="video" aria-labelledby="card-video-title">
  <p class="line">
    <span class="label" id="card-video-title">{VIDEO_WORDS.heading}</span>
    {video === undefined ? "" : video === null ? VIDEO_WORDS.none : videoLine(video)}
  </p>
  {#if open}
    <form onsubmit={propose}>
      <label>
        {VIDEO_WORDS.address}
        <input bind:value={address} inputmode="url" placeholder="https://youtu.be/…" />
        <span class="hint">{VIDEO_WORDS.addressHint}</span>
      </label>
      <div class="times">
        <label>
          {VIDEO_WORDS.start}
          <input bind:value={start} placeholder="0:00" />
        </label>
        <label>
          {VIDEO_WORDS.end}
          <input bind:value={end} placeholder="the end" />
        </label>
      </div>
      <span class="hint">{VIDEO_WORDS.timeHint}</span>
      <div class="buttons">
        <button class="quiet" type="submit">{video ? VIDEO_WORDS.change : VIDEO_WORDS.add}</button>
        <button class="quiet" type="button" onclick={() => (open = false)}>Cancel</button>
      </div>
    </form>
  {:else if video !== undefined}
    <span class="buttons">
      <button class="quiet" onclick={edit}>{video ? VIDEO_WORDS.change : VIDEO_WORDS.add}</button>
      {#if video}<button class="quiet" onclick={onRemove}>{VIDEO_WORDS.remove}</button>{/if}
    </span>
  {/if}
</section>

<style>
  .video {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
  }
  .line {
    margin: 0;
    overflow-wrap: anywhere;
  }
  .label {
    font-weight: var(--weight-semibold);
    margin-right: var(--space-2);
  }
  form {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    max-width: 36rem;
  }
  label {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
    font-size: var(--font-label);
  }
  .times {
    display: flex;
    gap: var(--space-3);
  }
  .times label {
    flex: 1;
  }
  input {
    font: inherit;
    padding: var(--space-2) var(--space-3);
    border: 1px solid var(--ui-border);
    border-radius: var(--radius-control);
    background: var(--ui-surface);
    color: var(--ui-ink);
  }
  .hint {
    color: var(--ui-muted);
    font-size: var(--font-caption);
  }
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
</style>
