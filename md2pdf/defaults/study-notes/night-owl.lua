-- Ship the theme graphic with the document into Pandoc's temporary TeX directory.
if FORMAT == "latex" then
  local name = "night-owl-stars.png"
  local path = pandoc.path.join({pandoc.path.directory(PANDOC_SCRIPT_FILE), name})
  local file = assert(io.open(path, "rb"))
  pandoc.mediabag.insert(name, "image/png", file:read("a"))
  file:close()

  -- Transparent screenshots often use dark lettering; keep their own paper white.
  return {{ Image = function(image)
    return {pandoc.RawInline("latex", "\\NotePicture{"), image, pandoc.RawInline("latex", "}")}
  end }}
end
