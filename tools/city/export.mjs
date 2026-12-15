// Run with 'node tools/city/export.mjs'. No server, registration or remote asset fetch.
import { mkdir, rename, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { chromium } from '@playwright/test'
import { build } from 'vite'

const bundle = await build({
  configFile: false,
  publicDir: false,
  root: fileURLToPath(new URL('../../', import.meta.url)),
  logLevel: 'error',
  build: {
    write: false,
    minify: false,
    lib: {
      entry: fileURLToPath(new URL('./library.mjs', import.meta.url)),
      formats: ['iife'],
      name: 'cityTools',
    },
  },
})
const files = [bundle].flat().flatMap(result => result.output).filter(asset => asset.type === 'chunk')
if (files.length !== 1) throw new Error('Expected one self-contained city exporter bundle')
const browser = await chromium.launch({ channel: 'chrome', headless: true })
try {
  const page = await browser.newPage()
  await page.route(/^https?:/, route => route.abort())
  await page.addScriptTag({ content: files[0].code })
  const { data, ...summary } = await page.evaluate(() => window.cityTools.exportLibrary())
  const glb = Buffer.from(data, 'base64')
  if (glb.toString('ascii', 0, 4) !== 'glTF' || glb.readUInt32LE(4) !== 2 || glb.readUInt32LE(8) !== glb.length) {
    throw new Error('Invalid GLB v2 header or transfer length')
  }
  const directory = new URL('../../art/city/', import.meta.url)
  const destination = new URL('afterline.glb', directory)
  const temporary = new URL('afterline.glb.tmp', directory)
  await mkdir(directory, { recursive: true })
  await writeFile(temporary, glb)
  await rename(temporary, destination)
  console.log(JSON.stringify({ ...summary, bytes: glb.length, path: fileURLToPath(destination) }, null, 2))
} finally {
  await browser.close()
}
