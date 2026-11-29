const assert = require('node:assert/strict')
const { execFileSync } = require('node:child_process')
const { pathToFileURL } = require('node:url')
const puppeteer = require('../md2ppt/node_modules/puppeteer-core')

async function verifyFonts(executablePath, slides) {
  const browser = await puppeteer.launch({
    executablePath, pipe: true,
    args: process.getuid() === 0 ? ['--no-sandbox'] : [],
  })
  try {
    const page = await browser.newPage()
    await page.goto(pathToFileURL(slides).href)
    await page.evaluate(() => document.fonts.ready)
    const client = await page.createCDPSession()
    await client.send('DOM.enable')
    await client.send('CSS.enable')
    const { root } = await client.send('DOM.getDocument')
    const times = execFileSync('fc-list', ['-f', '%{family}', ':family=Times New Roman'])
    const body = times.length ? 'Times New Roman' : 'TeX Gyre Termes'
    for (const [selector, expected] of [
      ['section h1', body], ['section p', body],
      ['section p code', 'JetBrains Mono'], ['section pre code', 'JetBrains Mono'],
    ]) {
      const { nodeId } = await client.send('DOM.querySelector', { nodeId: root.nodeId, selector })
      const { fonts } = await client.send('CSS.getPlatformFontsForNode', { nodeId })
      assert(fonts.some(font => font.familyName === expected && font.glyphCount > 0),
        `${selector} expected ${expected}, rendered ${JSON.stringify(fonts)}`)
    }
    console.log(`Slide fonts: ${body} and JetBrains Mono`)
  } finally {
    await browser.close()
  }
}

verifyFonts(...process.argv.slice(2)).catch(error => {
  console.error(error)
  process.exitCode = 1
})
