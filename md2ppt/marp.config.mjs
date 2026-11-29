import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { studyPages } from './study-pages.mjs'

const loader = fileURLToPath(new URL('../settings.py', import.meta.url))
const settings = JSON.parse(execFileSync('python3', [loader], { encoding: 'utf8' }))
const generic = new Set(['serif', 'sans-serif', 'monospace', 'system-ui', 'cursive', 'fantasy'])
const fontList = list => list.map(font => generic.has(font) ? font : JSON.stringify(font)).join(', ')
const fontStyle = `section { --study-body-fonts: ${fontList(settings.pptBodyFonts)};
  --study-code-fonts: ${fontList(settings.pptCodeFonts)}; }`

export default {
  engine: ({ marp }) => marp.use(studyPages, fontStyle),
  themeSet: ['./study-layout.css', './study.css', './themes'],
  theme: 'night-owl',
  lang: 'zh-CN',
  browser: settings.browser,
  browserPath: settings.browserPath || undefined,
}
