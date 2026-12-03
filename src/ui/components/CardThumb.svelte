<script lang="ts">
  import type { CardPicture } from "../../domain/course-details.ts";
  import { iconImage, usualIconFor } from "../../domain/starter-course.ts";

  interface Props {
    /** What the card shows; null while it is being read. */
    picture: CardPicture | null;
    /** The folder's kind, for its usual icon. */
    kind: string | null;
    /** Its size in pixels: small on a list, larger beside the card's picture setting. */
    size?: number;
  }
  let { picture, kind, size = 40 }: Props = $props();

  // The picture Tutors shows on the card, its icon, or the usual icon for its kind (STU-0492).
  const image = $derived(
    picture?.kind === "picture" && picture.image ? picture.image : ((picture?.kind === "icon" && picture.icon ? iconImage(picture.icon) : null) ?? iconImage(usualIconFor(kind))),
  );
</script>

<span class="thumb" style:width={`${size}px`} style:height={`${size}px`} aria-hidden="true">
  {#if image}<img src={image} alt="" class:photo={picture?.kind === "picture"} />{/if}
</span>

<style>
  .thumb {
    flex: none;
    display: inline-grid;
    place-items: center;
    border-radius: var(--radius-control);
    overflow: hidden;
  }
  img {
    width: 80%;
    height: 80%;
    object-fit: contain;
  }
  img.photo {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }
</style>
