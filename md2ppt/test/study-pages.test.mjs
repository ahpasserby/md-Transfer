import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { marpCli } from '@marp-team/marp-cli'

async function renderSlides(t, parts) {
  const dir = await mkdtemp(join(tmpdir(), 'study-marp-test-'))
  t.after(() => rm(dir, { recursive: true, force: true }))
  const sample = join(dir, '课堂 笔记.md')
  const output = join(dir, 'slides.html')
  await writeFile(sample, parts.join('\n\n'))
  const config = fileURLToPath(new URL('../marp.config.mjs', import.meta.url))
  assert.equal(await marpCli(['--config-file', config, '--template', 'bare', sample, '-o', output]), 0)
  const html = await readFile(output, 'utf8')
  return html.match(/<section\b[^>]*>[\s\S]*?<\/section>/g) || []
}

test('the CLI preserves a short example, and paginates long terminal transcripts at query boundaries', async t => {
  const queries = Array.from({ length: 17 }, (_, i) => [
    'mysql> select ' + i + ';',
    '+---------+',
    '| value   |',
    '| ' + String(i).padEnd(8) + '|',
    '+---------+',
    '1 row in set',
  ].join('\n')).join('\n\n') + '\n'
  const short = Array.from({ length: 23 }, (_, i) => 'select ' + i + ';').join('\n') + '\n'
  const fence = (text) => '~~~sql\n' + text + '~~~'
  const slides = await renderSlides(t, [
    '---\ntitle: 课堂\n---', '# 日期', '-- **date()**', fence(short),
    '# 查询', '查询记录', fence(queries), '# 图片',
    '<img alt="函数表" src="images/table.png" loading="lazy" />',
  ])
  assert.match(slides[0], /<h1[^>]*>日期<\/h1>/)
  assert.match(slides[0], /<strong>date\(\)<\/strong>/)
  assert.match(slides[0], /SQL · 1–23/)
  assert.match(slides[1], /<h1[^>]*>查询<\/h1>/)
  assert.match(slides.at(-1), /<img[^>]+src="images\/table.png"/)
  const chunks = slides.slice(1, -1).flatMap(slide => Array.from(
    slide.matchAll(/<code\b[^>]*>([\s\S]*?)<\/code>/g),
    match => match[1].replace(/<[^>]+>/g, '').replaceAll('&gt;', '>')
  ))
  assert.ok(chunks.length > 1)
  assert.ok(chunks.every(chunk => chunk.startsWith('mysql> select ')))
  assert.equal(chunks.join(''), queries)
})

test('star breaks and level-one headings start slides, including in notes with older headingDivider settings', async t => {
  const slides = await renderSlides(t, [
    '---\ntitle: 课堂\nheadingDivider: 2\n---', '***', '# 开场', '上半段',
    '---', '## 小节', '~~~text\n***\n~~~', '***', '***', '第二页正文',
    '***', '# 新章', '第三页正文', '# 末章', '第四页正文', '***',
  ])
  assert.equal(slides.length, 4)
  assert.match(slides[0], /开场[\s\S]*<hr\s*\/?>[\s\S]*小节[\s\S]*<code[^>]*>\*\*\*/)
  assert.match(slides[1], /第二页正文/)
  assert.match(slides[2], /<h1[^>]*>新章<\/h1>/)
  assert.match(slides[3], /第四页正文/)
  for (const slide of slides) assert.equal(slide.split('<div class="study-column">').length, 3)
})

test('an intact example and its caption flow from left to right, then to the next slide', async t => {
  const parts = ['# 示例']
  for (const name of ['alpha', 'beta', 'gamma']) {
    const lines = Array.from({length: 18}, (_, n) => name + '_' + (n + 1))
    parts.push(name + ' 说明', ['~~~text', ...lines, '~~~'].join('\n'))
  }
  const slides = await renderSlides(t, parts)
  assert.equal(slides.length, 2)
  const columns = slides.flatMap(slide => slide.split('<div class="study-column">').slice(1))
  for (const [i, name] of ['alpha', 'beta', 'gamma'].entries()) {
    assert.ok(columns[i].includes(name + ' 说明'))
    assert.ok(columns[i].includes('TEXT · 1–18'))
    assert.ok(columns[i].includes(name + '_1\n'))
    assert.ok(columns[i].includes(name + '_18\n'))
  }
  assert.doesNotMatch(columns[3], /<code/)
})

test('when only the code fits an empty column, its caption stays immediately before it', async t => {
  const lines = Array.from({length: 27}, (_, i) => 'row_' + (i + 1))
  const slides = await renderSlides(t, ['# 示例', '说明', ['~~~text', ...lines, '~~~'].join('\n')])
  assert.equal(slides.length, 1)
  const [, left, right] = slides[0].split('<div class="study-column">')
  assert.match(left, /说明/)
  assert.doesNotMatch(left, /<pre/)
  assert.match(right, /TEXT · 1–27/)
  assert.ok(right.includes(lines.join('\n')))
})

test('shell transcripts highlight SQL input, shell commands and literal result rows separately', async t => {
  const slides = await renderSlides(t, [
    '# 终端', [
      '~~~sh', 'root@host:~# echo ready', 'mysql> create table student(',
      '    -> name varchar(32),', '    -> age int);',
      "mysql> insert into student values ('张三', 20);",
      'mysql> select * from student;', '| select <&> |', '1 row in set', '~~~',
    ].join('\n'),
    '~~~sh\necho "mysql> select";\n~~~',
    '~~~\nMariaDB [demo]> USE demo;\n~~~',
    '~~~python\n"""\nmysql> select demo;\n"""\n~~~',
  ])
  const html = slides.join('')
  assert.match(html, /MySQL · 1–8/)
  for (const keyword of ['create table', 'insert into', 'values', 'select', 'from', 'USE']) {
    assert.ok(html.includes('<span class="hljs-keyword">' + keyword + '</span>'), keyword)
  }
  assert.match(html, /class="study-prompt"> {4}-&gt; <\/span>name <span class="hljs-type">varchar<\/span>\(<span class="hljs-number">32/)
  assert.match(html, /class="study-prompt">root@host:~# <\/span><span class="hljs-built_in">echo/)
  assert.match(html, /\| select &lt;&amp;&gt; \|\n1 row in set/)
  assert.match(html, /<code class="language-sh">/)
  assert.match(html, /<code class="language-python">/)
  assert.equal((html.match(/<code class="language-mysql-session">/g) || []).length, 2)
})

test('multiline SQL strings keep their highlighting and prompts across slide columns', async t => {
  const lines = ["mysql> SELECT 'first", ...Array.from({length: 65}, (_, i) => "    '> line" + i), "    '> last';"]
  const slides = await renderSlides(t, ['# Continues', '~~~bash\n' + lines.join('\n') + '\n~~~'])
  const blocks = slides.flatMap(slide => [...slide.matchAll(/<code class="language-mysql-session">([\s\S]*?)<\/code>/g)].map(m => m[1]))
  assert.ok(blocks.length > 1)
  assert.match(blocks[1], /^<span class="study-prompt">[^<]+<\/span><span class="hljs-string">line\d+/)
  const text = blocks.join('').replace(/<[^>]+>/g, '').replaceAll('&gt;', '>').replace(/&#(?:x27|39);/g, "'")
  assert.equal(text, lines.join('\n') + '\n')
})
