-- Shortcodes for video-sync.
--
--   {{< video-sync <id-or-url> >}}
--       A lazy youtube-nocookie embed in a collapsed callout, for the sidebar player to pick up.
--       Options: title="▶ Play recording here", collapse=true|false, start=<seconds>
--
--   {{< timestamp 1:16 >}}   {{< timestamp 1:02:05 >}}   {{< timestamp 76 >}}
--       A "▶ 1:16" badge linking to youtu.be/<id>?t=76, which the sidebar player plays in place.
--       The id comes from id=..., else the nearest {{< video-sync >}} (or YouTube embed) above it, else
--       `video-sync: {id: ...}` in the front matter.

local PENDING = "vs-pending-id"   -- must match video-sync.lua

local function str(v)
  if v == nil then return nil end
  local s = pandoc.utils.stringify(v)
  if s == "" then return nil end
  return s
end

local function video_id(s)
  if not s then return nil end
  return s:match("[?&]v=([%w_-]+)") or s:match("youtu%.be/([%w_-]+)")
      or s:match("/embed/([%w_-]+)") or s:match("/shorts/([%w_-]+)")
      or s:match("^([%w_-]+)$")
end

local function parse_time(s)
  local parts = {}
  for p in s:gmatch("[^:]+") do
    local n = tonumber(p)
    if not n then return nil end
    table.insert(parts, n)
  end
  if #parts == 0 or #parts > 3 then return nil end
  local secs = 0
  for _, n in ipairs(parts) do secs = secs * 60 + n end
  return math.floor(secs)
end

local function fmt_time(secs)
  local h, m, s = secs // 3600, (secs % 3600) // 60, secs % 60
  if h > 0 then return string.format("%d:%02d:%02d", h, m, s) end
  return string.format("%d:%02d", m, s)
end

local function fail(msg)
  quarto.log.warning("video-sync: " .. msg)
  return pandoc.Strong({ pandoc.Str("[video-sync: " .. msg .. "]") })
end

local function embed(args, kwargs, meta)
  if not quarto.doc.is_format("html") then return pandoc.Null() end
  local id = video_id(str(args[1]))
  if not id then return fail("{{< video-sync >}} needs a YouTube id or URL") end

  local start = str(kwargs["start"])
  local src = "https://www.youtube-nocookie.com/embed/" .. id .. (start and ("?start=" .. start) or "")
  local html = '<div class="ratio ratio-16x9"><iframe loading="lazy" src="' .. src .. '" title="YouTube recording"'
    .. ' referrerpolicy="strict-origin-when-cross-origin"'
    .. ' allow="accelerometer; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowfullscreen></iframe></div>'
  local player = pandoc.RawBlock("html", html)

  if str(kwargs["collapse"]) == "false" then return player end
  local title = str(kwargs["title"]) or "▶ Play recording here"
  return quarto.Callout({
    type = "note",
    appearance = "simple",
    icon = false,
    collapse = true,
    title = title,
    content = { player },
  })
end

local function timestamp(args, kwargs, meta)
  local raw = str(args[1])
  if not raw then return fail("{{< timestamp >}} needs a time, e.g. 1:16") end
  local secs = parse_time(raw)
  if not secs then return fail("can't read the time '" .. raw .. "'") end

  -- Without id=..., the video is the nearest {{< video-sync >}} above the badge. Quarto expands
  -- heading shortcodes in a separate pass, so the order they run in says nothing about where they
  -- sit: leave a placeholder that the video-sync filter fills in, walking the page in order.
  local cfg = meta["video-sync"]
  local explicit = video_id(str(kwargs["id"]))
  local fallback = (type(cfg) == "table" and video_id(str(cfg.id))) or ""
  local id = explicit or PENDING

  local label = "▶ " .. fmt_time(secs)
  local attrs = explicit and {} or { ["vs-fallback"] = fallback, ["vs-time"] = raw }
  local classes = quarto.doc.is_format("html") and { "badge", "vs-ts", str(kwargs["class"]) or "text-bg-light" } or {}
  return pandoc.Link(label, "https://youtu.be/" .. id .. "?t=" .. secs, "", pandoc.Attr("", classes, attrs))
end

return {
  ["video-sync"] = embed,
  ["timestamp"] = timestamp,
}
