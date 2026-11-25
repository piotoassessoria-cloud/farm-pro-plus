import puppeteer from 'puppeteer-core'
import { createServer } from 'http'
import { readFileSync, existsSync, copyFileSync, mkdirSync } from 'fs'
import { join } from 'path'

const root = 'C:/Users/luis_/AppData/Local/Temp/nf1-ref'
const pdfjs = join(process.cwd(), 'node_modules/pdfjs-dist/build')
mkdirSync(root, { recursive: true })
copyFileSync('C:/Users/luis_/OneDrive/Desktop/JULIO/NF1.pdf', join(root, 'nf1.pdf'))

const server = createServer((req, res) => {
  const url = decodeURIComponent((req.url || '/').split('?')[0])
  let file = url.startsWith('/pdfjs/')
    ? join(pdfjs, url.slice('/pdfjs/'.length))
    : join(root, url)
  try {
    const body = readFileSync(file)
    const type = file.endsWith('.html')
      ? 'text/html'
      : file.endsWith('.pdf')
        ? 'application/pdf'
        : file.endsWith('.mjs') || file.endsWith('.js')
          ? 'text/javascript'
          : 'application/octet-stream'
    res.writeHead(200, { 'Content-Type': type, 'Access-Control-Allow-Origin': '*' })
    res.end(body)
  } catch (erro) {
    res.writeHead(404)
    res.end(String(erro))
  }
})

await new Promise((resolve) => server.listen(8765, resolve))

const browser = await puppeteer.launch({
  executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  headless: true,
  args: ['--disable-gpu'],
})
const page = await browser.newPage()
page.on('console', (msg) => console.log('browser', msg.type(), msg.text()))
page.on('pageerror', (err) => console.log('pageerror', err.message))
await page.setViewport({ width: 1200, height: 1700, deviceScaleFactor: 1 })
await page.goto('http://127.0.0.1:8765/render-local.html', { waitUntil: 'networkidle0', timeout: 60000 })
const title = await page.waitForFunction(() => document.title.startsWith('READY') || document.title.startsWith('ERR'), { timeout: 60000 }).then(async () => page.title())
console.log('title', title)
if (title.startsWith('READY')) {
  const canvas = await page.$('#c')
  await canvas.screenshot({ path: join(root, 'nf1-page.png') })
  console.log('rendered', existsSync(join(root, 'nf1-page.png')))
} else {
  console.log(await page.content())
}
await browser.close()
server.close()
