import { prepareMySqlSession, hasMySqlPrompt } from './mysql-session.mjs'

// The 720px slide has 36px of padding at each edge.
const pageHeight = 648
const columnChars = 55 // 572px column minus 24px padding, at 16px monospace
const codeLineHeight = 20
const codeChrome = 46 // Caption, code padding and bottom margin
const codeTypes = new Set(['fence', 'code_block'])

function width(text) {
  let cells = 0
  for (const char of text) {
    if (char === '\t') cells += 4 - cells % 4
    else cells += /[\p{Script=Han}\p{Script=Hangul}\p{Script=Katakana}\p{Script=Hiragana}\u3000-\u303f\uff01-\uff60]/u.test(char) ? 2 : 1
  }
  return cells
}

function rows(line, columns) {
  return Math.max(1, Math.ceil(width(line) / columns))
}

// Keep nested structures (lists, tables, block quotes) in their original token order.
function rootBlocks(tokens) {
  const blocks = []
  let depth = 0
  for (const token of tokens) {
    if (depth === 0) blocks.push([])
    blocks.at(-1).push(token)
    depth += token.nesting
  }
  return blocks
}

function inlineText(block) {
  return block.filter(t => t.type === 'inline').map(t => t.content).join('\n')
}

function codeLines(token) {
  return token.content.replace(/\n$/, '').split('\n')
}

function isCode(block) {
  const token = block[0]
  // Diagram fences need their complete source for their own renderer.
  return codeTypes.has(token.type) && !/^(mermaid|math)(?:\s|$)/i.test(token.info.trim())
}

function estimate(block) {
  const token = block[0]
  const text = inlineText(block)
  if (token.hidden) return 0
  if (isCode(block)) {
    return codeChrome + codeLineHeight * codeLines(token).reduce((n, line) => n + rows(line, columnChars), 0)
  }
  if (token.type === 'study_image' || /!\[[^\]]*\]\(/.test(text)) return 236
  if (token.type === 'heading_open') {
    return token.tag === 'h1' ? 10 + 46 * rows(text, 55) : 10 + 35 * rows(text, 37)
  }
  if (token.type === 'table_open') {
    let height = 10
    for (const row of rootBlocks(block.slice(1, -1)).flatMap(part => rootBlocks(part.slice(1, -1)))) {
      const cells = row.filter(t => t.type === 'inline')
      const chars = Math.max(4, Math.floor(48 / Math.max(1, cells.length)) - 2)
      height += 14 + 29 * Math.max(1, ...cells.map(cell => rows(cell.content, chars)))
    }
    return height
  }
  if (token.type === 'fence') return 360
  if (token.type === 'study_rule') return 24
  return 10 + block.filter(t => t.type === 'inline').reduce((height, t) => {
    const chars = Math.max(18, 46 - 3 * (t.level - 1))
    return height + 32 * t.content.split('\n').reduce((n, line) => n + rows(line, chars), 0)
  }, 0)
}

// Obsidian/Hexo articles can contain a standalone HTML image even with raw HTML disabled.
function articleImage(md, state, block) {
  const token = block[0]
  const srcText = token.type === 'html_block' ? token.content : inlineText(block)
  if (!['paragraph_open', 'html_block'].includes(token.type)) return block
  const match = /^\s*<img\s+((?:[^>"']|"[^"]*"|'[^']*')*)\/?\s*>\s*$/i.exec(srcText)
  if (!match) return block
  const attrs = new Map()
  for (const attr of match[1].matchAll(/([^\s=/>]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g)) {
    attrs.set(attr[1].toLowerCase(), md.utils.unescapeAll(attr[2] ?? attr[3] ?? attr[4]))
  }
  if (!attrs.get('src')) return block
  const url = md.normalizeLink(attrs.get('src'))
  if (!md.validateLink(url)) return block
  const image = new state.Token('study_image', 'img', 0)
  image.map = token.map
  image.attrSet('src', url)
  image.attrSet('alt', attrs.get('alt') || '')
  if (attrs.get('title')) image.attrSet('title', attrs.get('title'))
  return [image]
}

function markup(state, tag, nesting, cls) {
  const token = new state.Token(nesting > 0 ? 'study_open' : 'study_close', tag, nesting)
  if (cls) token.attrSet('class', cls)
  token.block = true
  return token
}

function label(state, value, cls = 'study-code-label') {
  const text = new state.Token(cls === 'study-chapter' ? 'inline' : 'text', '', 0)
  text.content = value
  if (text.type === 'inline') text.children = []
  return [markup(state, 'div', 1, cls), text, markup(state, 'div', -1)]
}

function takeCode(lines, start, maxRows) {
  let end = start
  let used = 0
  let boundary = start
  while (end < lines.length) {
    // Prefer a new query or a paragraph boundary over cutting through a result table.
    if (end > start && (hasMySqlPrompt(lines[end]) || (!lines[end - 1].trim() && lines[end].trim()))) boundary = end
    const cost = rows(lines[end], columnChars)
    if (end > start && used + cost > maxRows) break
    used += cost
    end++
  }
  return end < lines.length && boundary > start ? boundary : end
}

// A section begins at a manual break or H1. Its first slide has a full-width
// title; further slides use the small running chapter heading in the top margin.
function layoutSection(state, title, blocks, chapter, emit) {
  let columns
  let side
  let used
  let capacity
  function beginPage() {
    columns = [[], []]
    side = 0
    used = 0
    capacity = Math.max(codeChrome + codeLineHeight, pageHeight - (title.length ? estimate(title) : 0))
  }
  function finishPage() {
    const tokens = title.length ? [...title] : chapter ? label(state, chapter, 'study-chapter') : []
    tokens.push(markup(state, 'div', 1, 'study-columns'))
    for (const column of columns) {
      tokens.push(markup(state, 'div', 1, 'study-column'), ...column, markup(state, 'div', -1))
    }
    tokens.push(markup(state, 'div', -1))
    emit(tokens)
    title = []
  }
  function advance() {
    if (side === 0) {
      side = 1
      used = 0
    } else {
      finishPage()
      beginPage()
    }
  }
  function place(tokens, height) {
    if (used > 0 && used + height > capacity) advance()
    // Preserve unusually tall, indivisible objects such as diagrams or a single
    // exceptionally long source line. zoom also gives wrapped text more width.
    if (height > capacity) {
      const fit = markup(state, 'div', 1, 'study-fit')
      fit.attrSet('style', 'zoom:' + capacity / height)
      tokens = [fit, ...tokens, markup(state, 'div', -1)]
      height = capacity
    }
    columns[side].push(...tokens)
    used += height
  }

  function placeCode(prefix, block) {
    const token = block[0]
    const lines = codeLines(token)
    const lang = token.info.trim().split(/\s+/)[0]
    const language = token.meta?.mysqlLines ? 'MySQL' : lang.toUpperCase() || '代码'
    const codeHeight = estimate(block)
    let prefixHeight = prefix.reduce((n, b) => n + estimate(b), 0)
    // If only the code fits a fresh column, leave its caption immediately before it.
    if (codeHeight <= capacity && prefixHeight + codeHeight > capacity) {
      place(prefix.flat(), prefixHeight)
      prefix = []
      prefixHeight = 0
    }
    // A complete example (caption included) has first claim on the next column.
    if (used && used + prefixHeight + codeHeight > capacity) advance()
    let start = 0
    while (start < lines.length) {
      const budget = Math.max(1, Math.floor((capacity - used - prefixHeight - codeChrome) / codeLineHeight))
      const end = takeCode(lines, start, budget)
      const piece = Object.assign(new state.Token(token.type, token.tag, token.nesting), token)
      if (token.meta?.mysqlLines) piece.meta = { ...token.meta, mysqlLines: token.meta.mysqlLines.slice(start, end) }
      piece.content = lines.slice(start, end).join('\n')
      if (end < lines.length || token.content.endsWith('\n')) piece.content += '\n'
      const caption = language + (start ? ' · 续 · ' : ' · ') + (start + 1) + '–' + end
      place([...prefix.flat(), ...label(state, caption), piece], prefixHeight + estimate([piece]))
      start = end
      if (start < lines.length) advance()
      prefix = []
      prefixHeight = 0
    }
  }

  beginPage()
  let prefix = []
  for (let i = 0; i < blocks.length; i++) {
    const block = blocks[i]
    const token = block[0]
    if (token.type === 'heading_open' ||
        (token.type === 'paragraph_open' && blocks[i + 1] && isCode(blocks[i + 1]) && estimate(block) <= 110)) {
      prefix.push(block)
    } else {
      if (isCode(block)) {
        placeCode(prefix, block)
      } else {
        const group = [...prefix, block]
        place(group.flat(), group.reduce((n, b) => n + estimate(b), 0))
      }
      prefix = []
    }
  }
  if (prefix.length) place(prefix.flat(), prefix.reduce((n, b) => n + estimate(b), 0))
  finishPage()
}

function paginate(md, state) {
  if (state.inlineMode) return
  const output = []
  let haveSlides = false
  let title = []
  let chapter = ''
  let blocks = []
  function emit(tokens) {
    if (haveSlides) {
      const divider = new state.Token('hr', 'hr', 0)
      divider.map = tokens.find(t => t.map)?.map || [0, 1]
      divider.hidden = true
      output.push(divider)
    }
    output.push(...tokens)
    haveSlides = true
  }
  function flush() {
    if (!title.length && blocks.every(block => block[0].hidden)) return
    layoutSection(state, title, blocks, chapter, emit)
    title = []
    blocks = []
  }
  for (const token of state.tokens) {
    if (codeTypes.has(token.type)) prepareMySqlSession(md, token)
  }
  for (const block of rootBlocks(state.tokens)) {
    const token = block[0]
    if (token.type === 'front_matter') { output.push(...block); continue }
    if (token.type === 'hr' && token.markup.startsWith('*')) { flush(); continue }
    if (token.type === 'heading_open' && token.tag === 'h1') {
      flush()
      title = block
      chapter = inlineText(block)
    } else {
      // Other thematic rules stay visible within a column. Marpit splits only
      // on top-level tokens named "hr", so reserve that name for our dividers.
      if (token.type === 'hr') token.type = 'study_rule'
      blocks.push(articleImage(md, state, block))
    }
  }
  flush()
  state.tokens = [...output, ...blocks.flat()]
}

export function studyPages(md, fontStyle) {
  // The classroom layout already inserts all slide breaks before rendering.
  md.core.ruler.disable('marpit_heading_divider')
  md.core.ruler.after('marpit_style_assign', 'study_column_style', state => {
    if (state.inlineMode) return
    const { themeSet, lastGlobalDirectives, lastStyles } = md.marpit
    const theme = themeSet.get(lastGlobalDirectives.theme, true)
    const layout = themeSet.get('study-layout')
    if (layout && !themeSet.resolveImport(theme).includes(layout)) lastStyles.unshift(layout.css)
    if (fontStyle) lastStyles.unshift(fontStyle)
  })
  // Built-in themes may shrink a whole code block into one line of width.
  // Column pagination counts wrapped lines at a fixed size instead.
  for (const type of codeTypes) {
    const render = md.renderer.rules[type]
    md.renderer.rules[type] = (tokens, index, options, env, self) => {
      const token = tokens[index]
      if (token.meta?.mysqlLines) {
        const html = token.meta.mysqlLines.join('\n') + (token.content.endsWith('\n') ? '\n' : '')
        options = { ...options, highlight: () => html }
      }
      return render(tokens, index, options, env, self).replace(
        /^<pre is="marp-pre" data-auto-scaling="downscale-only"/, '<pre')
    }
  }
  const highlight = md.options.highlight
  md.options.highlight = (code, lang, attrs) =>
    highlight?.(code, /^(mysql|mariadb)$/i.test(lang) ? 'sql' : lang, attrs) || ''
  md.core.ruler.after('block', 'study_pages', state => paginate(md, state))
}
