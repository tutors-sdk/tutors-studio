---
icon:
  type: fluent-emoji:film-frames
---

# Video, podcasts and a table of contents

A reading can play video and podcasts, and list its own headings.

[[toc]]

## A table of contents

The line `[[toc]]` at the top of this page makes the linked list of headings above. Tutors builds it from the page's headings, so it never goes out of date.

## A YouTube video

A video from YouTube needs only its id, the part after `v=` in its address:

```markdown
::video[src="x09E7b2ESE8"]::
```

::video[src="x09E7b2ESE8"]::

This one is from the Tutors reference course.

## A video file

A short video can live with the page, in its `img` folder, with a poster picture shown before it plays:

```markdown
::video[src="./img/demo.mp4" poster="img/poster.png"]::
```

## A podcast

A podcast episode on Spotify needs its id, from **Share → Copy link to episode**:

```markdown
::podcast[src="4j8JuxWeYY9MTmUasBJKAV"]::
```

::podcast[src="4j8JuxWeYY9MTmUasBJKAV"]::

## A video on a card

Any lecture, lab or topic gets a video button on its card when its folder holds a file called `videoid` with the video's id in it. A start and end time can follow:

```text
x09E7b2ESE8?start=106&286
```

**A video lecture**, in the next section of this topic, is a lecture card that's only a video. In Studio: **Add to this topic → Video link**.

Other hosts work too: `heanet=<id>` for HEAnet, and `panopto=<server>|<id>` for Panopto.
