<script lang="ts">
  import PlainEditor from "./PlainEditor.svelte";
  import CardEditor from "./CardEditor.svelte";
  import { pageAttachesFiles } from "../../domain/attachments.ts";
  import type { AuthoringPort, OpenedPage } from "../../application/ports/authoring.ts";
  import type { Plan } from "../../domain/plan.ts";
  import type { EditorOnScreen } from "../page-on-screen.ts";

  /** A page opened to write: a card page as its card (STU-0470), any other page in plain writing. */
  interface Props {
    page: OpenedPage;
    authoring: AuthoringPort;
    /** What students see as the page's name. */
    title: string;
    onAccept: (plan: Plan) => void;
    onClose: () => void;
    onSource?: () => void;
    onScreen?: (editor: EditorOnScreen | null) => void;
  }
  let { page, authoring, title, onAccept, onClose, onSource, onScreen }: Props = $props();
</script>

{#if page.card}
  <CardEditor opened={{ ...page, card: page.card }} onPlan={(...form) => authoring.planCard(page, ...form)} {onAccept} {onClose} {onSource} />
{:else}
  <PlainEditor
    opened={page}
    {title}
    onPlan={(markdown, attachments) => authoring.planPage(page, markdown, attachments)}
    onAttach={pageAttachesFiles(page.path) ? (file, pending) => authoring.attach(page.path, file, pending) : undefined}
    {onAccept}
    {onClose}
    {onSource}
    {onScreen}
  />
{/if}
