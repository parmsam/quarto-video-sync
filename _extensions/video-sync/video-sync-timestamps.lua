-- video-sync: runs after Quarto's own filters, once every shortcode has been expanded.
-- Fill in the video of each {{< timestamp >}} written without id=...: the nearest YouTube embed
-- above it, else the front-matter id. Walks the page top-down, so this follows reading order.
local PENDING = "vs-pending-id"   -- must match video-sync-shortcodes.lua

local function embed_id(text)
  return text:match("youtube%-nocookie%.com/embed/([%w_-]+)") or text:match("youtube%.com/embed/([%w_-]+)")
end

local function fill_timestamps(doc)
  local current = nil
  local function link(el)
    if not el.target:find(PENDING, 1, true) then return nil end
    local id = current
    if not id and el.attributes["vs-fallback"] ~= "" then id = el.attributes["vs-fallback"] end
    local raw = el.attributes["vs-time"] or ""
    el.attributes["vs-fallback"] = nil
    el.attributes["vs-time"] = nil
    if not id then
      quarto.log.warning("video-sync: {{< timestamp " .. raw .. " >}} has no video: add id=... or a {{< video-sync >}} above it")
      return pandoc.Strong({ pandoc.Str("[video-sync: timestamp " .. raw .. " has no video]") })
    end
    local at = el.target:find(PENDING, 1, true)
    el.target = el.target:sub(1, at - 1) .. id .. el.target:sub(at + #PENDING)
    return el
  end
  local function raw(el)
    local id = embed_id(el.text)
    if id then current = id end
    return nil
  end
  return doc:walk({ traverse = "topdown", RawBlock = raw, RawInline = raw, Link = link })
end

return { { Pandoc = fill_timestamps } }

