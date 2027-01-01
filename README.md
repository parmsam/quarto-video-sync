# Video Sync Extension For Quarto

A Quarto extension that keeps a video (YouTube, or a file such as `.mp4` or `.webm`) in a sticky player in the page's left margin while you read the notes beside it. It's built for video notes: one talk per page, or a whole conference on one page, with a `▶ mm:ss` badge on each section heading.

<img src="example.png" alt="A notes page with three talks. The sticky player in the left margin is playing the first talk and shows a 'Switch to' button for the second talk, which the reader has scrolled to. Section headings carry ▶ timestamp badges." width="100%"/>

*The [several-videos demo](https://parmsam.github.io/quarto-video-sync/multi.html): the first talk keeps playing while you read the second, and **▶ Switch to:** loads the talk in view.*

<img src="example-pip.png" alt="The same page with Picture-in-Picture on. The Follow and PiP buttons are filled, the sidebar says 'Playing in the floating window', and the talk plays in a separate window over the bottom-right corner of the notes." width="100%"/>

*With **⧉ PiP** on, the video floats in its own window and **⇣ Follow** keeps the notes in step.*

Live demo and docs: <https://parmsam.github.io/quarto-video-sync/>. Click a ▶ badge, then press **⇣ Follow** in the player.

- **Sticky player:** the page's embed moves into the left margin. It shows the page title, subtitle and the section you're reading.
- **Timestamp badges:** clicking a `youtu.be/<id>?t=N` or `<file>#t=N` link plays from that moment in the sidebar, without leaving the page.
- **⇣ Follow:** while the video plays, the page scrolls to the section whose badge matches the playback time. It waits a few seconds after you scroll by hand.
- **Background playback:** **×** hides the player without stopping the video. The show button reads **♪ Playing** while it runs, and badges still work.
- **⧉ PiP (YouTube):** floats the video while Follow keeps the notes in step. Press it again to bring the video back. In desktop Chrome and Edge it opens a floating window. On an iPhone it opens the fullscreen player, where you tap the Picture-in-Picture icon. In Safari on a Mac it shows how to float the video from Safari's speaker icon.
- **Resume:** come back after a refresh or another day and the thumbnail says **Resume 12:34**. Press it to pick up there, or **↺ Start over**. Badges still play from their own time.
- **Resizable:** drag the player's right edge (or focus it and use the arrow keys). If the player is wider than the margin, the text moves right. Double-click resets the width. Phone-sized windows get a floating corner player instead.
- **Several videos per page:** if each `##` (or `#`) section has its own embed, the player follows the talk in view. While one talk plays, a **▶ Switch to:** button offers the talk you've scrolled to. Each `{{< timestamp >}}` plays its own section's video. Write headings as `Title - Speaker` to show the speaker. See [multi.qmd](multi.qmd).
- **Video files:** an `.mp4`, `.webm`, `.ogv`, `.mov` or `.m4v` plays in the browser's own player, with the same badges, Follow mode and switching. Files also work on pages opened from disk. See [files.qmd](files.qmd).
- The width, Follow state, whether the player is hidden, and your place in each video are saved in `localStorage`, so they stay in that browser.

## Installing

```bash
quarto add parmsam/quarto-video-sync
```

This will install the extension under the `_extensions` subdirectory.
If you're using version control, you will want to check in this directory.

## Using

Add the filter to the YAML header (or to `_quarto.yml` for a whole website):

```yaml
filters:
  - video-sync
```

Then embed the video and mark the sections:

```markdown
{{< video-sync p7Hxu4coDl8 >}}

## Share {{< timestamp 3:55 >}} {#share}

### From .Rmd to .qmd {{< timestamp 10:54 >}} {#rename}

A timestamp also works in running text: {{< timestamp 1:04:33 >}}.
```

### Several videos on one page

Give each talk a `##` section (or `#`) with its own embed. Each badge plays the nearest embed above it:

```markdown
## From cards to Hierarchical Results Objects - Chad Logan & Barbara Doll {#cards}

{{< video-sync hom6Xb-8l6g >}}

### Decoupling results from layouts {{< timestamp 16:35 >}} {#cards-decoupling}

## Turn your metadata into executable SDTM with sdtmbuilder - Chiara Cattani {#sdtm}

{{< video-sync fflVqNjGCNA >}}

### Core idea {{< timestamp 3:02 >}} {#sdtm-core}
```

The player shows the talk you're reading, with the speaker (the text after ` - `) and the `###` section you're in. While one talk plays and you scroll to another, it keeps playing and offers **▶ Switch to:** for the talk in view. Follow mode scrolls only within the talk that's playing.

### Video files

Give `{{< video-sync >}}` a file instead of a YouTube id: a relative path or a full URL ending in `.mp4`, `.webm`, `.ogv`, `.mov` or `.m4v`.

```markdown
{{< video-sync media/lecture.mp4 poster=media/lecture.jpg >}}

## Results {{< timestamp 12:30 >}} {#results}
```

<img src="example-files.png" alt="The video files demo: the sidebar player shows a frame of the demo clip at its 'Follow mode' chapter, and the matching section of the notes is highlighted." width="100%"/>

- The file plays in a native `<video>` in the sidebar. Badges seek it without reloading.
- Badges link to `media/lecture.mp4#t=750`, a standard media fragment, so the link still opens at the right time without the extension.
- A local file is copied to the output with the page. Without `poster=`, the thumbnail is a frame from the file.
- Files also play, and Follow, on pages opened from disk (`file://`), where YouTube can't.
- Files and YouTube videos can share a page, one per section. `id=` and the front-matter `id:` take a file too.

Tip: to add a slide or frame to your notes, export it once with ffmpeg and include it as an ordinary image under its heading, as the [video files demo](https://parmsam.github.io/quarto-video-sync/files.html) does:

```bash
ffmpeg -ss 30 -i media/lecture.mp4 -frames:v 1 -vf scale=800:-2 media/frames/t030.jpg
```

### `{{< video-sync <id-or-url-or-file> >}}`

Outputs the video inside a collapsed callout titled "▶ Play recording here". The sidebar player picks it up from there. It accepts a YouTube id or URL (a lazy `youtube-nocookie.com` embed), or a video file (a `<video>`).

| Option | Default | |
|---|---|---|
| `title` | `▶ Play recording here` | Callout title |
| `collapse` | `true` | `false` outputs the bare 16:9 player instead of a callout |
| `start` | | Start time of the inline embed, in seconds |
| `poster` | | Thumbnail image (video files only) |

The player doesn't need the shortcode. It also finds YouTube embeds and `<video>` tags written by hand, and the output of Quarto's built-in `{{< video >}}` shortcode. Quarto doesn't copy files referenced only from hand-written HTML, so list those under `resources:` in `_quarto.yml`.

### `{{< timestamp <time> >}}`

Outputs a `▶ 1:16` badge that links to `https://youtu.be/<id>?t=76`, or to `<file>#t=76` for a video file. The time can be `m:ss`, `h:mm:ss` or plain seconds. The video comes from `id=...` if given (a YouTube id or a file), otherwise from the nearest video above it (`{{< video-sync >}}`, a YouTube embed or a `<video>`), otherwise from `video-sync: id:` in the front matter. Pass `class=text-bg-primary` (or any class) to change the badge colour.

You can also write the links by hand. Any `https://youtu.be/<id>?t=N` or `<file>#t=N` link in a heading counts as a Follow mark, and any such link to a video on the page plays in the sidebar.

> **Heading ids:** without an explicit `{#id}`, Quarto would build a heading's anchor from the shortcode's placeholder text. The filter rebuilds those anchors from the heading text, leaving out the badge, but a stable `{#id}` is still the safer choice for cross-links.

## Options

All optional, under `video-sync:` in the front matter or `_quarto.yml`:

```yaml
video-sync:
  follow: true      # Follow mode on by default (a reader's own choice is remembered)
  max-width: 960    # widest the player can be dragged, in px
  min-width: 220    # narrowest docked player; below this it floats in the corner
  min-text: 560     # narrowest the text column may be squeezed to
  id: p7Hxu4coDl8   # default video for {{< timestamp >}} (a YouTube id or a file)
```

Set `video-sync: false` to turn the extension off for one page.

## Notes

- **Preview YouTube pages over http(s).** YouTube refuses embeds from pages opened as `file://` (Error 153). On those pages, the play buttons open YouTube in a new tab instead. Use `quarto preview` or any web server. Video files don't have this limit.
- **Follow mode** reads the playback time through the YouTube embed's `postMessage` API (`enablejsapi=1`, which the sidebar player turns on itself), or straight from the `<video>` for a file.
- **⧉ PiP on desktop** needs Chrome or Edge, and a page on `https` or `localhost`. The browser may block autoplay in the new window: press play there once, and badges work from then on. In Safari on a Mac the button only shows a note: right-click the speaker icon in the address bar or tab, then choose **Enter Picture in Picture**. Elsewhere the button is hidden: use the browser's own Picture-in-Picture instead.
- **⧉ PiP on an iPhone** is filled while PiP mode is on. The page can't see whether the video is actually floating, so the button stays filled if you close the floating window yourself.
- Video files don't need the PiP button: use the PiP control in the browser's own player.
- **On phones**, long bare links wrap and wide tables scroll sideways on pages with a player, so they can't push the floating player off screen.
- The styling uses Bootstrap variables (`--bs-primary`, `--bs-body-bg`), so it follows the site's theme and its dark mode.

## Example

- [example.qmd](example.qmd): a minimal page. Try it with `quarto preview example.qmd`.
- [multi.qmd](multi.qmd): several talks on one page, each with its own recording.
- [files.qmd](files.qmd): a local video file ([media/demo-clip.webm](media/demo-clip.webm), a 90-second clip made for the demo).
- [index.qmd](index.qmd): the demo and docs page. Together with the two pages above it forms the demo website (see `_quarto.yml`), published to GitHub Pages with `quarto publish gh-pages`.
