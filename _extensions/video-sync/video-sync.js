// video-sync: a sticky left-gutter video player for Quarto HTML pages.
// It finds the page's YouTube embeds and <video> files, shows the section or chapter being read,
// plays youtu.be/<id>?t=N and <file>#t=N links in place, and (Follow mode) scrolls the page with playback.
(function () {
function init() {
  const main = document.querySelector("main.content");
  const grid = document.getElementById("quarto-content");
  if (!main || !grid) return;

  // Videos: YouTube embeds (keyed by video id) and <video> files (keyed by absolute URL, without #t=).
  // Quarto's {{< video file.mp4 >}} puts the address on a <source> child; Video.js may move it to src.
  const YT = 'iframe[src*="youtube-nocookie.com/embed/"], iframe[src*="youtube.com/embed/"]';
  const abs = (u) => { try { const x = new URL(u, location.href); x.hash = ""; return x.href; } catch (e) { return null; } };
  function source(el) {
    if (el.tagName === "IFRAME") return { kind: "yt", id: el.src.split("/embed/")[1].split(/[?#]/)[0] };
    const child = el.querySelector("source[src]");
    const src = el.getAttribute("src") || (child && child.getAttribute("src")) || el.currentSrc;
    return src ? { kind: "file", id: abs(src), poster: el.getAttribute("poster") || "" } : null;
  }
  const embeds = [...main.querySelectorAll(YT + ", video")].flatMap((el) => {
    const x = source(el);
    return x && x.id ? [Object.assign({ el }, x)] : [];
  });
  if (!embeds.length) return;
  const opts = Object.assign({ follow: false, maxWidth: 960, minWidth: 220, minText: 560 }, window.videoSyncOptions || {});

  // A <div>, not <aside>: Quarto treats any <aside> as a margin element and
  // collapses the "On this page" TOC when one overlaps it.
  document.body.insertAdjacentHTML("beforeend", `
<div id="video-sync" role="complementary" aria-label="Recording" hidden>
  <div class="vs-head">
    <div class="vs-label">Now reading</div>
    <button type="button" class="vs-btn vs-follow" aria-pressed="false" hidden
            title="Follow the video: scroll the page to the chapter that's playing">⇣ Follow</button>
    <button type="button" class="vs-btn vs-pip" aria-pressed="false" hidden
            title="Open in the iPhone's fullscreen player, which has the Picture-in-Picture button">⧉ PiP</button>
    <button type="button" class="vs-btn vs-hide" title="Hide player">×</button>
  </div>
  <div class="vs-pip-hint" id="vs-pip-hint" role="note" hidden>With the video playing, right-click the <strong>speaker icon</strong> in Safari's address bar or tab, then choose <strong>Enter Picture in Picture</strong>.</div>
  <div class="vs-title"></div>
  <div class="vs-chapter" hidden></div>
  <div class="vs-media ratio ratio-16x9"></div>
  <button type="button" class="vs-restart btn btn-sm btn-outline-secondary" hidden>↺ Start over</button>
  <button type="button" class="vs-switch btn btn-sm btn-outline-secondary" hidden></button>
  <div class="vs-resize" role="separator" aria-orientation="vertical" aria-label="Resize player" tabindex="0"
       title="Drag to resize · double-click to reset"></div>
</div>
<button type="button" id="video-sync-show" class="btn btn-sm btn-secondary" title="Show player" hidden>▶ Player</button>`);
  const box = document.getElementById("video-sync");

  // One entry per video. An embed inside a `#`/`##` section belongs to that section (a talk);
  // one above the first section belongs to the page, titled from the title block.
  const headingText = (h) => [...h.childNodes]
    .filter((n) => !(n.classList && (n.classList.contains("anchorjs-link") || n.classList.contains("badge"))))
    .map((n) => n.textContent).join("").trim();
  const talks = [];
  for (const embed of embeds) {
    const { el, kind, id, poster } = embed;
    const sec = embeds.length > 1 && (el.closest("section.level2[id]") || el.closest("section.level1[id]"));
    const h = sec && sec.querySelector(":scope > h1, :scope > h2");
    if (sec && talks.some((x) => x.sec === sec)) continue;   // first embed in a section wins
    if (h) {
      const text = headingText(h);
      const cut = text.lastIndexOf(" - ");   // "Talk title - Speaker"
      talks.push({ sec, scope: sec, el, kind, id, poster, title: cut > 0 ? text.slice(0, cut) : text, speaker: cut > 0 ? text.slice(cut + 3) : "" });
    } else if (!talks.some((x) => x.scope === main)) {
      const h1 = document.querySelector("#title-block-header h1.title, main h1.title");
      const sub = document.querySelector("#title-block-header .subtitle");
      const head = document.getElementById("title-block-header") || main;
      if (!head.id) head.id = "vs-top";
      talks.push({ sec: head, scope: main, el, kind, id, poster, title: h1 ? h1.textContent.trim() : document.title,
                   speaker: sub ? sub.textContent.trim() : "" });
    }
  }
  if (!talks.length) return;
  document.body.classList.add("video-sync-page");   // scopes the phone-width fixes in the CSS
  // Order by position on the page (a page-level embed may sit below the title block's sections).
  talks.sort((a, b) => a.sec.compareDocumentPosition(b.sec) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1);
  // Chapters: the h2/h3 headings in reading order, each tied to the video whose section holds it.
  const chapters = [...main.querySelectorAll("section.level2[id], section.level3[id]")].flatMap((sec) => {
    if (talks.some((x) => x.sec === sec)) return [];
    const h = sec.querySelector(":scope > h2, :scope > h3");
    let owner = null;
    for (const x of talks) if (x.scope.contains(sec)) owner = x;   // innermost (last) wins
    return h && owner ? [{ sec, text: headingText(h), talk: owner }] : [];
  });
  const chapterEl = box.querySelector(".vs-chapter");
  let chapter = null;

  const titleEl = box.querySelector(".vs-title");
  const media = box.querySelector(".vs-media");
  const switchBtn = box.querySelector(".vs-switch");
  const restartBtn = box.querySelector(".vs-restart");
  const handle = box.querySelector(".vs-resize");
  const showBtn = document.getElementById("video-sync-show");
  const store = (k, v) => { try { v === undefined ? (v = localStorage.getItem(k)) : localStorage.setItem(k, v); } catch (e) {} return v; };

  const MIN_W = opts.minWidth;      // narrowest player
  const MAX_W = opts.maxWidth;      // widest player
  const MIN_TEXT = opts.minText;   // narrowest the notes column may get
  let wanted = parseFloat(store("vs-width")) || 0;   // 0 = fit the gutter
  let closed = store("vs-closed") === "1";
  let current = null;     // talk in view
  let playing = null;     // talk loaded in the sidebar player
  let nowAt = 0;          // last playback time the YouTube embed reported, in seconds
  let sounding = false;   // the loaded video is actually running, not paused or ended

  // Resume: remember where each video was left (per browser), so a refresh or a later visit picks up
  // there. The first seconds aren't worth resuming, and a video watched to the end starts afresh.
  const posKey = (t) => "vs-pos:" + t.id;
  const savedAt = (t) => Math.floor(parseFloat(store(posKey(t))) || 0);
  const forget = (t) => { try { localStorage.removeItem(posKey(t)); } catch (e) {} };
  let length = 0;         // length of the loaded video, in seconds, once known
  let keptAt = -1;        // position last saved
  function remember(now) {
    if (!playing || nowAt < 10 || (!now && Math.abs(nowAt - keptAt) < 5)) return;
    keptAt = nowAt;
    if (length && nowAt > length - 10) forget(playing);
    else store(posKey(playing), String(Math.floor(nowAt)));
  }
  const clock = (n) => {
    const h = Math.floor(n / 3600), m = Math.floor((n % 3600) / 60), s = String(n % 60).padStart(2, "0");
    return h ? `${h}:${String(m).padStart(2, "0")}:${s}` : `${m}:${s}`;
  };

  // Hidden with a video loaded: say so on the button, so it's clear where the sound comes from.
  function labelShowBtn() {
    const on = !!playing && sounding;
    showBtn.textContent = on ? "♪ Playing" : "▶ Player";
    showBtn.title = on ? "Playing in the background: show player" : "Show player";
  }
  // Chrome doesn't count a click in the page as one in a new floating window, so it can block
  // autoplay there until the reader presses play in it once.
  const floatLabel = () => (sounding ? "Playing in the floating window" : "Press ▶ in the floating window");
  const setSounding = (on) => {
    sounding = on;
    labelShowBtn();
    const el = media.querySelector(".vs-floating");
    if (el) el.textContent = floatLabel();
  };

  function showThumb(t) {
    playing = null;
    media.innerHTML = "";
    const b = document.createElement("button");
    b.type = "button";
    b.className = "vs-thumb";
    const at = savedAt(t);
    b.setAttribute("aria-label", (at ? `Resume recording at ${clock(at)}: ` : "Play recording: ") + t.title);
    b.innerHTML = '<span class="vs-play">▶</span>' + (at ? `<span class="vs-resume">Resume ${clock(at)}</span>` : "");
    if (t.kind === "yt") b.style.backgroundImage = `url(https://i.ytimg.com/vi/${t.id}/mqdefault.jpg)`;
    else if (t.poster) b.style.backgroundImage = `url("${t.poster}")`;
    else {
      // No poster: show a frame from the file itself.
      const f = document.createElement("video");
      f.className = "vs-thumb-frame";
      f.muted = true;
      f.preload = "metadata";
      f.src = t.id + "#t=0.5";
      f.setAttribute("aria-hidden", "true");
      b.prepend(f);
    }
    b.addEventListener("click", () => play(t));
    media.appendChild(b);
  }

  // YouTube refuses embeds without a referrer (Error 153), which is what a page opened
  // from disk (file://) sends. There, open the video on YouTube instead.
  const canEmbed = location.protocol === "http:" || location.protocol === "https:";

  // A video file plays in a native <video>: seek it in place, or load it fresh.
  function playFile(t, start) {
    closeFloat();
    let v = media.querySelector("video.vs-file");
    if (playing !== t || !v) {
      playing = t;
      nowAt = start || 0;
      length = 0;
      keptAt = -1;
      media.innerHTML = "";
      v = document.createElement("video");
      v.className = "vs-file";
      v.controls = true;
      v.playsInline = true;
      if (t.poster) v.poster = t.poster;
      v.src = t.id;
      setSounding(false);
      for (const ev of ["play", "pause", "ended"]) {
        v.addEventListener(ev, () => { if (playing === t) { setSounding(!v.paused && !v.ended); remember(true); } });
      }
      v.addEventListener("timeupdate", () => {
        if (playing !== t) return;
        nowAt = v.currentTime;
        length = v.duration || 0;
        remember();
        if (follow) track(nowAt);
      });
      media.appendChild(v);
    }
    for (const x of talks) if (x.kind === "file" && !x.el.paused) x.el.pause();   // one sound at a time
    if (start != null) {
      if (v.readyState >= 1) v.currentTime = start;
      else v.addEventListener("loadedmetadata", () => { v.currentTime = start; }, { once: true });
    }
    const p = v.play();
    if (p && p.catch) p.catch(() => {});   // autoplay refused: the reader presses play
    lastTarget = null;
    render();
  }

  // PiP, YouTube only. The page can't start Picture-in-Picture inside YouTube's iframe, so:
  // - iPhone: load the embed with playsinline=0, so iOS plays it in its own fullscreen player, which
  //   has a PiP button. The page can't see whether the video is floating: `pip` tracks the mode.
  // - Desktop Chrome and Edge: load the embed in a floating window of our own (Document PiP, which
  //   needs https or localhost). Here `pip` tracks the window.
  // - Safari on a Mac: neither works, but Safari's own speaker icon can float the video. The button
  //   shows and hides a note saying so.
  let pip = false;
  let floating = null;    // { win, doc }: the floating window, and the document in it that holds the embed
  const ytFrame = () => (floating ? floating.doc : media).querySelector("iframe");

  async function openFloat() {
    const win = await window.documentPictureInPicture.requestWindow({ width: 480, height: 270 });
    // The window itself is about:blank, so YouTube would get no referrer and refuse to play (Error 153).
    // document.open() called from this page gives the inner document this page's URL.
    const host = win.document.createElement("iframe");
    host.allow = "autoplay; encrypted-media; fullscreen; picture-in-picture";
    host.style.cssText = "position:fixed;inset:0;width:100%;height:100%;border:0";
    win.document.body.style.cssText = "margin:0;background:#000";
    win.document.body.appendChild(host);
    const doc = host.contentDocument;
    doc.open();
    doc.write("<!doctype html><style>body{margin:0;background:#000}iframe{position:fixed;inset:0;width:100%;height:100%;border:0}</style><body></body>");
    doc.close();
    floating = { win, doc };
    // Closed from the button or the window's own controls: bring the video back at the same spot.
    win.addEventListener("pagehide", () => {
      if (!floating || floating.win !== win) return;
      const resume = sounding;
      floating = null;
      setPip(false);
      if (playing && playing.kind === "yt") play(playing, Math.floor(nowAt), true, !resume);
    });
  }
  // A video file takes over: drop the floating window without reloading its video.
  function closeFloat() {
    if (!floating) return;
    const { win } = floating;
    floating = null;
    setPip(false);
    win.close();
  }
  // No start given: a newly loaded video resumes where it was left, a loaded one just carries on.
  function play(t, start, reload, paused) {
    if (playing !== t) {
      remember(true);   // keep the place in the video being replaced
      if (start == null) start = savedAt(t) || undefined;
    }
    if (t.kind === "file") return playFile(t, start);
    if (!canEmbed) {
      window.open(`https://www.youtube.com/watch?v=${t.id}${start ? "&t=" + start + "s" : ""}`, "_blank", "noopener");
      return;
    }
    // Same video already loaded (and its player ready): seek inside it. Reloading the iframe would make
    // YouTube treat every jump as a fresh view (and serve another pre-roll ad).
    const cur = ytFrame();
    if (!reload && playing === t && cur && cur.contentWindow && cur.dataset.ready) {
      const cmd = (func, args) => cur.contentWindow.postMessage(
        JSON.stringify({ event: "command", func, args: args || [] }), "*");
      if (start != null) cmd("seekTo", [start, true]);
      cmd("playVideo");
      lastTarget = null;
      render();
      return;
    }
    playing = t;
    nowAt = start || 0;
    length = 0;
    keptAt = -1;
    setSounding(false);
    const inline = pip && !floating ? "&playsinline=0" : "";
    const s = start ? `&start=${start}` : "";
    const api = `&enablejsapi=1&origin=${encodeURIComponent(location.origin)}`;
    if (floating) media.innerHTML = `<div class="vs-floating">${floatLabel()}</div>`;
    (floating ? floating.doc.body : media).innerHTML = `<iframe src="https://www.youtube-nocookie.com/embed/${t.id}?autoplay=${paused ? 0 : 1}${s}${inline}${api}" title="YouTube recording" referrerpolicy="strict-origin-when-cross-origin" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowfullscreen></iframe>`;
    const f = ytFrame();
    f.addEventListener("load", () => listen(f));
    lastTarget = null;
    render();
  }

  function render() {
    const t = current;
    const shown = playing || t;
    titleEl.innerHTML = "";
    const a = document.createElement("a");
    a.href = "#" + shown.sec.id;
    a.textContent = shown.title;
    titleEl.appendChild(a);
    if (shown.speaker) {
      const s = document.createElement("div");
      s.className = "vs-speaker";
      s.textContent = shown.speaker;
      titleEl.appendChild(s);
    }
    pipBtn.hidden = !canPip || shown.kind !== "yt";   // video files have the browser's own PiP control
    if (pipBtn.hidden) showPipHint(false);
    box.querySelector(".vs-label").textContent = playing ? "Now playing" : "Now reading";
    chapterEl.innerHTML = "";
    const shownChapter = chapter && chapter.talk === shown ? chapter : null;   // not under another talk's title
    chapterEl.hidden = !shownChapter;
    if (shownChapter) {
      const c = document.createElement("a");
      c.href = "#" + shownChapter.sec.id;
      c.textContent = "§ " + shownChapter.text;
      chapterEl.appendChild(c);
    }
    restartBtn.hidden = !!playing || !savedAt(shown);
    if (playing && playing !== t) {
      switchBtn.textContent = "▶ Switch to: " + t.title;
      switchBtn.hidden = false;
    } else {
      switchBtn.hidden = true;
    }
  }

  switchBtn.addEventListener("click", () => current && play(current));
  restartBtn.addEventListener("click", () => { if (current) { forget(current); play(current, 0); } });
  const pipBtn = box.querySelector(".vs-pip");
  const iPhone = /iPhone|iPod/.test(navigator.userAgent);
  const canFloat = canEmbed && !iPhone && "documentPictureInPicture" in window;   // only defined on https and localhost
  // iPads also call themselves Macintosh, but have a touch screen.
  const macSafari = /Macintosh/.test(navigator.userAgent) && /^Apple/.test(navigator.vendor) && !navigator.maxTouchPoints;
  const hintOnly = canEmbed && macSafari && !canFloat;
  const canPip = canFloat || hintOnly || (canEmbed && iPhone);
  const pipHint = box.querySelector(".vs-pip-hint");
  function showPipHint(on) {
    if (!hintOnly) return;
    pipHint.hidden = !on;
    pipBtn.setAttribute("aria-expanded", on ? "true" : "false");
  }
  if (hintOnly) {
    pipBtn.title = "How to float the video in Safari";
    pipBtn.removeAttribute("aria-pressed");
    pipBtn.setAttribute("aria-controls", "vs-pip-hint");
    showPipHint(false);
  }
  if (canFloat) pipBtn.title = "Play in a floating window that stays on top of other windows";
  function setPip(on) {
    pip = on;
    pipBtn.setAttribute("aria-pressed", on ? "true" : "false");
    pipBtn.classList.toggle("vs-on", on);
  }
  pipBtn.addEventListener("click", async () => {
    if (hintOnly) { showPipHint(pipHint.hidden); return; }
    const t = playing || current;
    if (!t) return;
    if (floating) { floating.win.close(); return; }   // its pagehide handler brings the video back
    if (canFloat) {
      try { await openFloat(); } catch (e) { return; }   // the browser refused: stay in the page
    }
    setPip(!pip);
    if (pip && marks.some((m) => m.id === t.id)) setFollow(true);   // the notes keep up while the video floats over them
    play(t, playing ? Math.floor(nowAt) : undefined, true);
  });
  box.querySelector(".vs-hide").addEventListener("click", () => {
    closed = true; store("vs-closed", "1");
    render(); layout();   // a loaded video keeps playing in the background
  });
  showBtn.addEventListener("click", () => { closed = false; store("vs-closed", "0"); layout(); });

  function update() {
    const line = window.innerHeight * 0.3;
    let t = talks[0];
    for (const x of talks) if (x.sec.getBoundingClientRect().top <= line) t = x;
    let c = null;
    for (const x of chapters) if (x.talk === t && x.sec.getBoundingClientRect().top <= line) c = x;
    // While Follow drives the page, show the section it scrolled to: near the end of a page the
    // later sections can't reach the reading line.
    const followed = follow && lastTarget && playing === t && chapters.find((x) => x.sec === lastTarget);
    if (followed) c = followed;
    if (t === current && c === chapter) return;
    const talkChanged = t !== current;
    chapter = c;
    current = t;
    if (talkChanged && !playing) showThumb(t);
    render();
  }

  // Place the player in the left gutter. A player wider than the gutter pads
  // the page grid so the notes (and TOC) shift right rather than being covered.
  function layout() {
    const anchor = current && current.sec;   // keep the section being read in place
    const before = anchor ? anchor.getBoundingClientRect().top : 0;

    grid.style.paddingLeft = "";
    const gutter = main.getBoundingClientRect().left;
    const nav = document.querySelector("#quarto-header");
    const top = ((nav ? nav.getBoundingClientRect().height : 56) + 24) + "px";
    const fit = Math.min(340, gutter - 48);
    const toc = document.getElementById("quarto-margin-sidebar");
    const tocW = toc ? toc.getBoundingClientRect().width : 0;
    // Room for a left-gutter player if we push the notes right (keeping MIN_TEXT for them)?
    const room = window.innerWidth - tocW - MIN_TEXT - 96;
    const docked = fit >= MIN_W || room >= MIN_W;
    // Only phone-sized windows fall back to a floating mini-player in the bottom-left corner.
    box.classList.toggle("vs-float", !docked);
    showBtn.classList.toggle("vs-float", !docked);
    // Hiding the player while a video is loaded only makes it invisible: display:none or
    // removing the iframe could stop playback.
    const background = closed && !!playing;
    box.classList.toggle("vs-background", background);
    box.inert = background;
    box.hidden = closed && !background;
    labelShowBtn();
    showBtn.hidden = !closed;
    showBtn.style.top = docked ? top : "";
    if (!docked && !closed) {
      box.style.width = Math.round(Math.min(300, window.innerWidth - 32)) + "px";
      box.style.top = "";
      box.style.left = "";
    } else if (!closed) {
      const most = Math.max(fit, Math.min(MAX_W, room));
      const width = Math.round(Math.min(most, Math.max(MIN_W, wanted || Math.max(fit, MIN_W))));
      box.style.width = width + "px";
      box.style.top = top;
      if (width > fit) {
        // Grid margins are flexible, so padding doesn't move the notes
        // one-for-one: measure and correct until they clear the player.
        const target = 24 + width + 32;
        let pad = 0;
        for (let i = 0; i < 6; i++) {
          const short = target - main.getBoundingClientRect().left;
          if (short <= 1) break;
          pad += short;
          grid.style.paddingLeft = pad + "px";
        }
        box.style.left = "24px";
      } else {
        box.style.left = Math.max(16, gutter - width - 32) + "px";
      }
    }
    if (anchor) window.scrollBy(0, anchor.getBoundingClientRect().top - before);
  }

  // Drag the right edge (or focus it and use arrow keys) to resize; double-click resets.
  let raf = 0;
  const relayout = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; layout(); }); };
  handle.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    handle.setPointerCapture(e.pointerId);
    box.classList.add("vs-dragging");   // stop the iframe swallowing pointer events
  });
  handle.addEventListener("pointermove", (e) => {
    if (!handle.hasPointerCapture(e.pointerId)) return;
    wanted = e.clientX - box.getBoundingClientRect().left;
    relayout();
  });
  const endDrag = (e) => {
    if (!handle.hasPointerCapture(e.pointerId)) return;
    handle.releasePointerCapture(e.pointerId);
    box.classList.remove("vs-dragging");
    wanted = box.getBoundingClientRect().width;
    store("vs-width", wanted);
  };
  handle.addEventListener("pointerup", endDrag);
  handle.addEventListener("pointercancel", endDrag);
  handle.addEventListener("dblclick", () => { wanted = 0; store("vs-width", 0); layout(); });
  handle.addEventListener("keydown", (e) => {
    const step = e.key === "ArrowRight" ? 40 : e.key === "ArrowLeft" ? -40 : 0;
    if (!step) return;
    e.preventDefault();
    wanted = box.getBoundingClientRect().width + step;
    layout();
    wanted = box.getBoundingClientRect().width;
    store("vs-width", wanted);
  });

  // A timestamp link: youtu.be/<id>?t=N, or a video file with a #t=N media fragment
  // (seconds, or h:mm:ss). Returns the video's key and the time, or null.
  const seconds = (v) => {
    const s = String(v || "0").replace(/^npt:/, "").replace(/s$/, "").split(",")[0];
    return s.split(":").reduce((acc, n) => acc * 60 + (parseFloat(n) || 0), 0);
  };
  function linkTarget(a) {
    const href = a && a.getAttribute("href");
    if (!href || href.startsWith("#")) return null;
    let u;
    try { u = new URL(href, location.href); } catch (e) { return null; }
    if (u.hostname === "youtu.be") return { id: u.pathname.slice(1), t: seconds(u.searchParams.get("t")) };
    const m = /(?:^|&)t=([^&]+)/.exec(u.hash.slice(1));
    if (!m) return null;
    u.hash = "";
    return { id: u.href, t: seconds(decodeURIComponent(m[1])) };
  }
  const talkFor = (lt) => lt && talks.find((x) => x.id === lt.id);

  // Follow mode: while the sidebar video plays, scroll the notes to the chapter whose
  // heading badge is the latest one at or before the playback time.
  const marks = [...main.querySelectorAll("section.level2[id], section.level3[id]")].flatMap((sec) => {
    for (const a of sec.querySelectorAll(":scope > h2 a[href], :scope > h3 a[href]")) {
      const lt = linkTarget(a);
      if (talkFor(lt)) return [{ sec, id: lt.id, t: lt.t }];
    }
    return [];
  });
  const followBtn = box.querySelector(".vs-follow");
  const savedFollow = store("vs-follow");
  let follow = savedFollow === null ? !!opts.follow : savedFollow === "1";
  let lastTarget = null;   // section follow mode last scrolled to
  let userAt = 0;          // last manual scroll; follow waits a few seconds after it
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  // YouTube can't play from file:// (see canEmbed), so there only video files can be followed.
  followBtn.hidden = !marks.some((m) => canEmbed || talkFor(m).kind === "file");
  const setFollow = (on) => {
    follow = on; store("vs-follow", on ? "1" : "0");
    followBtn.setAttribute("aria-pressed", on ? "true" : "false");
    followBtn.classList.toggle("vs-on", on);
    lastTarget = null;
    if (!on) main.querySelectorAll(".vs-active").forEach((x) => x.classList.remove("vs-active"));
  };
  setFollow(follow);
  followBtn.addEventListener("click", () => { setFollow(!follow); update(); });
  ["wheel", "touchmove"].forEach((ev) => window.addEventListener(ev, () => { userAt = Date.now(); }, { passive: true }));
  window.addEventListener("keydown", (e) => {
    if (["ArrowUp", "ArrowDown", "PageUp", "PageDown", "Home", "End", " "].includes(e.key)) userAt = Date.now();
  });

  // Ask the embed to post its state (the same handshake the IFrame API uses).
  function listen(f) {
    const hello = () => f.contentWindow && f.contentWindow.postMessage(
      JSON.stringify({ event: "listening", id: "vs", channel: "widget" }), "*");
    hello();
    // The player may not be ready on first load: ask again until it answers.
    let tries = 0;
    const timer = setInterval(() => {
      if (f.dataset.ready || !f.isConnected || ++tries > 30) clearInterval(timer);
      else hello();
    }, 1000);
  }
  window.addEventListener("message", (e) => {
    if (!/^https:\/\/www\.youtube(-nocookie)?\.com$/.test(e.origin)) return;
    const f = ytFrame();
    if (!f || e.source !== f.contentWindow || !playing) return;
    let d;
    try { d = typeof e.data === "string" ? JSON.parse(e.data) : e.data; } catch (err) { return; }
    f.dataset.ready = "1";   // the player is talking, so it will take seekTo commands
    const state = d && d.info && d.info.playerState;
    if (typeof state === "number") setSounding(state === 1 || state === 3);   // playing or buffering
    const time = d && d.info && d.info.currentTime;
    if (typeof time === "number") nowAt = time;
    if (d && d.info && d.info.duration) length = d.info.duration;
    if (typeof state === "number") remember(true);
    else if (sounding) remember();
    if (follow && typeof time === "number") track(time);
  });

  window.addEventListener("pagehide", () => remember(true));

  // Scrolling doesn't stick while the page is in the background (another app, locked screen),
  // so on return catch up with the chapter that's playing now.
  document.addEventListener("visibilitychange", () => { if (!document.hidden) lastTarget = null; });

  function track(time) {
    if (document.hidden) return;
    let m = null;
    for (const x of marks) if (x.id === playing.id && x.t <= time + 0.5 && (!m || x.t >= m.t)) m = x;
    if (!m || m.sec === lastTarget) return;
    if (Date.now() - userAt < 4000) return;   // don't fight the reader; retry on the next tick
    main.querySelectorAll(".vs-active").forEach((x) => x.classList.remove("vs-active"));
    lastTarget = m.sec;
    m.sec.classList.add("vs-active");
    const nav = document.querySelector("#quarto-header");
    const y = m.sec.getBoundingClientRect().top + window.scrollY - (nav ? nav.getBoundingClientRect().height : 56) - 16;
    window.scrollTo({ top: y, behavior: reduce ? "auto" : "smooth" });
    update();
  }

  // Timestamp links for a video on the page play in the sidebar when it's visible
  // or already playing in the background.
  main.addEventListener("click", (e) => {
    if (box.hidden || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey) return;
    const a = e.target.closest("a[href]");
    const lt = linkTarget(a);
    const t = talkFor(lt);
    if (!t) return;
    e.preventDefault();
    play(t, lt.t);
  });

  let ticking = false;
  window.addEventListener("scroll", () => {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(() => { ticking = false; update(); });
  }, { passive: true });
  window.addEventListener("resize", relayout);
  update();
  layout();
}
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
else init();
})();
