local script_dir = pandoc.path.directory(PANDOC_SCRIPT_FILE)

function Meta(meta)
  if FORMAT ~= "latex" then return end
  local settings_script = script_dir .. "/../../../settings.py"
  local settings = pandoc.json.decode(pandoc.pipe("python3", {settings_script}, ""))
  local body = settings.pdfMainFont
  if body == "Times New Roman" and pandoc.pipe("fc-list", {"-f", "%{family}", ":family=Times New Roman"}, "") == "" then
    body = "texgyretermes-regular.otf"
  end
  local fonts = {
    mainfont = body, sansfont = body,
    monofont = settings.pdfMonoFont, CJKmainfont = settings.pdfCjkFont,
    CJKsansfont = settings.pdfCjkFont, CJKmonofont = settings.pdfCjkFont
  }
  for key, value in pairs(fonts) do
    meta[key] = meta[key] or value
  end
  for _, key in ipairs({"mainfont", "sansfont", "monofont"}) do
    local family = pandoc.utils.stringify(meta[key]):match("^(texgyre[%a]+)%-regular%.otf$")
    local options = key == "monofont" and {"Scale=0.86", "Ligatures=NoCommon"} or {}
    if family then
      table.insert(options, "BoldFont=" .. family .. "-bold.otf")
      table.insert(options, "ItalicFont=" .. family .. "-italic.otf")
      table.insert(options, "BoldItalicFont=" .. family .. "-bolditalic.otf")
    end
    meta[key .. "options"] = meta[key .. "options"] or options
  end
  if pandoc.utils.stringify(meta.CJKmainfont) == "FandolHei-Regular.otf" then
    meta.CJKoptions = meta.CJKoptions or {"BoldFont=FandolHei-Bold.otf"}
  end
  return meta
end

-- Preserve standalone HTML images from Obsidian when writing LaTeX.
local function html_image(raw)
  if raw.format ~= "html" or not raw.text:lower():match("^%s*<img%s") then return end
  local parsed = pandoc.read(raw.text, "html")
  local block = parsed.blocks[1]
  if #parsed.blocks == 1 and block and (block.t == "Plain" or block.t == "Para")
      and #block.content == 1 and block.content[1].t == "Image" then
    return block.content[1]
  end
end

function RawInline(raw)
  return html_image(raw)
end

function RawBlock(raw)
  local img = html_image(raw)
  if img then return pandoc.Para({img}) end
end

local mysql_notes = false
for _, file in ipairs(PANDOC_STATE.input_files) do
  if file:lower():match("mysql") then mysql_notes = true end
end

function CodeBlock(block)
  -- Discard terminal control sequences sometimes copied with database output.
  block.text = block.text:gsub("\27%[[0-?]*[ -/]*[@-~]", "")
  if ("\n" .. block.text):match("\n[ \t]*mysql>") or ("\n" .. block.text):match("\n[ \t]*MariaDB%s*%[[^\n%]]*%]>") then
    block.classes:insert(1, "mysql-console")
  elseif block.classes[1] == "mysql" or (mysql_notes and block.classes[1] == "sql") then
    block.classes[1] = "mysql-query"
  end
  return block
end

local language_names = {
  ["mysql-console"]="SQL", ["mysql-query"]="SQL", sqlmysql="SQL", sqlpostgresql="SQL",
  js="JavaScript", javascript="JavaScript", ts="TypeScript", typescript="TypeScript",
  py="Python", python="Python", bash="Bash", sh="Shell", zsh="Zsh", shell="Shell",
  cpp="C++", cs="C#", text="Text", txt="Text", plaintext="Text"
}

local function code_title(block)
  for _, class in ipairs(block.classes) do
    if class ~= "numberLines" and class ~= "number-lines" and class ~= "sourceCode" then
      local display = language_names[class:lower()] or class:upper()
      return pandoc.write(pandoc.Pandoc({pandoc.Plain({pandoc.Str(display)})}), "latex"):gsub("%s+$", "")
    end
  end
  return "Text"
end

function Blocks(blocks)
  local result = pandoc.List()
  for i, block in ipairs(blocks) do
    local next_block = blocks[i+1]
    if block.t == "Para" and next_block and next_block.t == "CodeBlock" then
      if #pandoc.utils.stringify(block) < 240 then
        result:insert(pandoc.RawBlock("latex", "\\Needspace{7\\baselineskip}"))
      end
      local lead = block.content[1]
      if lead and lead.t == "Str" and lead.text == "--" then
        local inlines = pandoc.List()
        for _, inline in ipairs(block.content) do
          if inline.t == "Strong" then
            inlines:insert(pandoc.RawInline("latex", "\\NoteLabel{"))
            inlines:extend(inline.content)
            inlines:insert(pandoc.RawInline("latex", "}"))
          else
            inlines:insert(inline)
          end
        end
        block.content = inlines
      end
    end
    if block.t == "CodeBlock" then
      result:insert(pandoc.RawBlock("latex", "\\begin{NoteListing}{" .. code_title(block) .. "}"))
      result:insert(block)
      result:insert(pandoc.RawBlock("latex", "\\end{NoteListing}"))
    else
      result:insert(block)
    end
  end
  return result
end
