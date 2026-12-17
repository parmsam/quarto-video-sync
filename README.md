# Video Sync Extension For Quarto

A Quarto extension that keeps a YouTube video in a sticky player in the page's left margin while you read the notes beside it. It's built for video notes: one page per talk, with a `▶ mm:ss` badge on each section heading.

<img src="example.png" alt="Sidebar player next to notes with timestamp badges" width="100%"/>

Live demo and docs: <https://parmsam.github.io/quarto-video-sync/>. Click a ▶ badge, then press **⇣ Follow** in the player.

- **Sticky player:** the page's embed moves into the left margin. It shows the page title, subtitle and the section you're reading.
- **Timestamp badges:** clicking a `youtu.be/<id>?t=N` link plays from that moment in the sidebar, without leaving the page.
- **⇣ Follow:** while the video plays, the page scrolls to the section whose badge matches the playback time. It waits a few seconds after you scroll by hand.
- **Resizable:** drag the player's right edge (or focus it and use the arrow keys). If the player is wider than the margin, the text moves right. Double-click resets the width. Phone-sized windows get a floating corner player instead.
- **Several videos per page:** if each `##` section has its own embed, the player follows the section in view and offers to switch videos.
- The width, Follow state, and whether the player is hidden are saved in `localStorage`.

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
{{< video-sync JUjcoI1iOgU >}}

## The leveraged buyout {{< timestamp 1:16 >}} {#lbo}

### The exit {{< timestamp 3:45 >}} {#exit}

A timestamp also works in running text: {{< timestamp 9:25 >}}.
```

### `{{< video-sync <id-or-url> >}}`

Outputs a lazy `youtube-nocookie.com` embed inside a collapsed callout titled "▶ Play recording here". The sidebar player picks it up from there. It accepts a video id or any YouTube URL.

| Option | Default | |
|---|---|---|
| `title` | `▶ Play recording here` | Callout title |
| `collapse` | `true` | `false` outputs the bare 16:9 player instead of a callout |
| `start` | | Start time of the inline embed, in seconds |

The player doesn't need the shortcode. It also finds embeds written by hand, and ones from Quarto's built-in `{{< video >}}` shortcode.

### `{{< timestamp <time> >}}`

Outputs a `▶ 1:16` badge that links to `https://youtu.be/<id>?t=76`. The time can be `m:ss`, `h:mm:ss` or plain seconds. The video id comes from `id=...` if given, otherwise from the last `{{< video-sync >}}` above it, otherwise from `video-sync: id:` in the front matter. Pass `class=text-bg-primary` (or any class) to change the badge colour.

You can also write the links by hand. Any `https://youtu.be/<id>?t=N` link in a heading counts as a Follow mark, and any such link anywhere on the page plays in the sidebar.

> **Heading ids:** without an explicit `{#id}`, Quarto would build a heading's anchor from the shortcode's placeholder text. The filter rebuilds those anchors from the heading text, leaving out the badge, but a stable `{#id}` is still the safer choice for cross-links.

## Options

All optional, under `video-sync:` in the front matter or `_quarto.yml`:

```yaml
video-sync:
  follow: true      # Follow mode on by default (a reader's own choice is remembered)
  max-width: 960    # widest the player can be dragged, in px
  min-width: 220    # narrowest docked player; below this it floats in the corner
  min-text: 560     # narrowest the text column may be squeezed to
  id: JUjcoI1iOgU   # default video for {{< timestamp >}}
```

Set `video-sync: false` to turn the extension off for one page.

## Notes

- **Preview over http(s).** YouTube refuses embeds from pages opened as `file://` (Error 153). On those pages, the play buttons open YouTube in a new tab instead. Use `quarto preview` or any web server.
- **Follow mode** reads the playback time through the YouTube embed's `postMessage` API (`enablejsapi=1`), which the sidebar player turns on itself.
- The styling uses Bootstrap variables (`--bs-primary`, `--bs-body-bg`), so it follows the site's theme and its dark mode.

## Example

- [example.qmd](example.qmd): a minimal page. Try it with `quarto preview example.qmd`.
- [index.qmd](index.qmd): the demo and docs page. It's a one-page website (see `_quarto.yml`), published to GitHub Pages with `quarto publish gh-pages`.
