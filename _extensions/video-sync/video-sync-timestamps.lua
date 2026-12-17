-- video-sync: runs after Quarto's own filters, once every shortcode has been expanded.
-- Fill in the video of each {{< timestamp >}} written without id=...: the nearest video above it
-- (a YouTube embed, or a <video> file), else the front-matter id. Walks the page top-down, so this
-- follows reading order.
local PENDING = "vs-pending-id"   -- must match video-sync-shortcodes.lua

-- The video a piece of raw HTML embeds: a YouTube id, or a file's src (without any #t=).
local function embed_ref(text)
  local yt = text:match("youtube%-nocookie%.com/embed/([%w_-]+)") or text:match("youtube%.com/embed/([%w_-]+)")
  if yt then return yt end
  if text:find("<video", 1, true) or text:find("<source", 1, true) then
    local src = text:match('<video[^>]-%ssrc="([^"]+)"') or text:match("<video[^>]-%ssrc='([^']+)'")
      or text:match('<source[^>]-%ssrc="([^"]+)"') or text:match("<source[^>]-%ssrc='([^']+)'")
    if src then return (src:gsub("#.*$", "")) end
  end
  return nil
end

local function href(ref, secs)
  if ref:find("[./]") then return ref .. "#t=" .. secs end
  return "https://youtu.be/" .. ref .. "?t=" .. secs
end

local function fill_timestamps(doc)
  local current = nil
  local function link(el)
    if el.target ~= PENDING then return nil end
    local ref = current
    if not ref and (el.attributes["vs-fallback"] or "") ~= "" then ref = el.attributes["vs-fallback"] end
    local raw = el.attributes["vs-time"] or ""
    local secs = el.attributes["vs-secs"] or "0"
    el.attributes["vs-fallback"] = nil
    el.attributes["vs-time"] = nil
    el.attributes["vs-secs"] = nil
    if not ref then
      quarto.log.warning("video-sync: {{< timestamp " .. raw .. " >}} has no video: add id=... or a {{< video-sync >}} above it")
      return pandoc.Strong({ pandoc.Str("[video-sync: timestamp " .. raw .. " has no video]") })
    end
    el.target = href(ref, secs)
    return el
  end
  local function raw(el)
    local ref = embed_ref(el.text)
    if ref then current = ref end
    return nil
  end
  return doc:walk({ traverse = "topdown", RawBlock = raw, RawInline = raw, Link = link })
end

return { { Pandoc = fill_timestamps } }
