// A line-start client prompt distinguishes SQL input from shell commands and result rows.
const primary = /^([ \t]*(?:mysql>|MariaDB[ \t]*\[[^\]\r\n]*\]>)[ \t]?)/im
const continuation = /^([ \t]*(?:->|['"\x60]>|\/\*>)[ \t]?)/
const shell = /^([ \t]*(?:[\w.-]+@[^\s]*[#$]|[$#])[ \t]+)/
const terminalLanguages = new Set([
  '', 'sh', 'bash', 'zsh', 'shell', 'console', 'shell-session', 'terminal',
  'text', 'txt', 'plaintext', 'sql', 'mysql', 'mariadb',
])

export function hasMySqlPrompt(text) {
  return primary.test(text)
}

// Close and reopen highlighter spans at line boundaries so a continued string
// or comment keeps its style even when the two lines go on different slides.
function highlightedLines(html) {
  const open = []
  return html.split('\n').map(line => {
    const prefix = open.join('')
    for (const [tag] of line.matchAll(/<span\b[^>]*>|<\/span>/g)) {
      if (tag === '</span>') open.pop()
      else open.push(tag)
    }
    return prefix + line + '</span>'.repeat(open.length)
  })
}

export function prepareMySqlSession(md, token) {
  const language = token.info.trim().split(/\s+/)[0].toLowerCase()
  if (language !== 'mysql-session' && language !== 'mysql-console' &&
      !(terminalLanguages.has(language) && hasMySqlPrompt(token.content))) return

  const escape = md.utils.escapeHtml
  const highlight = (source, lang) => md.options.highlight?.(source, lang, '') || escape(source)
  const prompt = text => '<span class="study-prompt">' + escape(text) + '</span>'
  const lines = token.content.replace(/\n$/, '').split('\n')
  const rendered = []
  for (let i = 0; i < lines.length;) {
    const line = lines[i]
    const first = primary.exec(line)
    if (!first) {
      const prefix = shell.exec(line)?.[0]
      rendered.push(prefix ? prompt(prefix) + highlight(line.slice(prefix.length), 'bash') : escape(line))
      i++
      continue
    }

    const prompts = [first[0]]
    const query = [line.slice(first[0].length)]
    i++
    while (i < lines.length) {
      const next = continuation.exec(lines[i])?.[0]
      if (!next) break
      prompts.push(next)
      query.push(lines[i++].slice(next.length))
    }
    // USE, SOURCE and DELIMITER are MySQL client commands outside the generic SQL grammar.
    const sql = highlight(query.join('\n'), 'sql').replace(
      /^([ \t]*)(use|source|delimiter)(?=[ \t])/i, '$1<span class="hljs-keyword">$2</span>')
    highlightedLines(sql).forEach((part, n) => rendered.push(prompt(prompts[n]) + part))
  }

  token.type = 'fence'
  token.info = token.info.replace(/^\s*\S*/, 'mysql-session')
  token.meta = { ...token.meta, mysqlLines: rendered }
}
