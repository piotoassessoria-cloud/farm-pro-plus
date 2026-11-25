import fs from 'fs'
import path from 'path'
import puppeteer from 'puppeteer-core'

const pdf = 'C:\\Users\\luis_\\AppData\\Local\\Temp\\andre-desp.pdf'
const outDir = 'C:\\Users\\luis_\\AppData\\Local\\Temp\\andre-pdf-pages'
const chrome = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'
fs.mkdirSync(outDir, { recursive: true })

const browser = await puppeteer.launch({
  executablePath: chrome,
  headless: true,
  args: ['--allow-file-access-from-files', '--disable-web-security'],
})
const page = await browser.newPage()
await page.setViewport({ width: 1400, height: 2000, deviceScaleFactor: 2 })

// 4 pages from pdf-parse
for (let i = 1; i <= 4; i++) {
  const url = `file:///${pdf.replace(/\\/g, '/')}#page=${i}`
  await page.goto(url, { waitUntil: 'networkidle0', timeout: 60000 })
  await new Promise((r) => setTimeout(r, 1500))
  const file = path.join(outDir, `page-${i}.png`)
  await page.screenshot({ path: file, fullPage: true })
  console.log('saved', file)
}

await browser.close()
console.log('done')
