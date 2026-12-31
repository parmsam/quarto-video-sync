-- video-sync: attach the sticky player (JS + CSS) to HTML pages.
-- Front matter (all optional):
--   video-sync: false            # turn it off for a page
--   video-sync:
--     follow: true               # Follow mode on by default (the reader's choice is remembered)
--     max-width: 960             # widest the player can be dragged, in px
--     min-width: 220             # narrowest player before it floats in the corner
--     min-text: 560              # narrowest the text column may be squeezed to
--     id: <youtube id>           # default id for {{< timestamp >}} when the page has no {{< video-sync >}}

local function num(v)
  if v == nil then return nil end
  return tonumber(pandoc.utils.stringify(v))
end

-- A heading with a {{< timestamp >}} and no explicit {#id} gets an anchor built from Quarto's
-- shortcode placeholder. Rebuild it from the heading text, leaving out the badge.
local PLACEHOLDER = "b58fc729%-690b%-4000%-b19f%-365a4093b2ff"
local used = {}

local function is_badge(el)
  return el.t == "Link" and el.classes:includes("badge")
end

local function slug(text)
  local s = text:lower():gsub("[^%w%s_%-%.]", ""):gsub("^[^%a]+", ""):gsub("%s+", "-"):gsub("%-+$", "")
  if s == "" then s = "section" end
  local base, n = s, 1
  while used[s] do s = base .. "-" .. n; n = n + 1 end
  used[s] = true
  return s
end

function Header(h)
  if not h.identifier:find(PLACEHOLDER) then
    used[h.identifier] = true
    return nil
  end
  local kept = h.content:filter(function(el) return not is_badge(el) end)
  h.identifier = slug(pandoc.utils.stringify(kept))
  return h
end

function Meta(meta)
  if not quarto.doc.is_format("html:js") then return nil end
  local cfg = meta["video-sync"]
  if cfg == false or (type(cfg) == "table" and cfg.t == "MetaBool" and not cfg.c) then return nil end

  quarto.doc.add_html_dependency({
    name = "video-sync",
    version = "0.4.1",   -- keep in step with _extension.yml: it names the asset folder, so browsers fetch new files
    scripts = { { path = "video-sync.js", afterBody = true } },
    stylesheets = { "video-sync.css" },
  })

  if type(cfg) == "table" then
    local opts = {}
    if cfg.follow ~= nil then opts.follow = pandoc.utils.stringify(cfg.follow) == "true" or cfg.follow == true end
    opts.maxWidth = num(cfg["max-width"])
    opts.minWidth = num(cfg["min-width"])
    opts.minText = num(cfg["min-text"])
    if next(opts) ~= nil then
      quarto.doc.include_text("in-header",
        "<script>window.videoSyncOptions = " .. quarto.json.encode(opts) .. ";</script>")
    end
  end
  return nil
end
