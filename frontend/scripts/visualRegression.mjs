import assert from 'node:assert/strict'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import pixelmatch from 'pixelmatch'
import { PNG } from 'pngjs'

export async function compareScreenshot(page, name, target = page.locator('dialog > div.relative')) {
  await page.evaluate(() => document.fonts.ready)
  const directory = new URL('./screenshots/', import.meta.url)
  const reference = new URL(name + '.png', directory)
  const screenshot = await target.screenshot({ animations: 'disabled' })
  if (process.env.UPDATE_SCREENSHOTS === '1') {
    await mkdir(directory, { recursive: true })
    await writeFile(reference, screenshot)
    return
  }
  const baseline = PNG.sync.read(await readFile(reference))
  const current = PNG.sync.read(screenshot)
  const { width, height } = baseline
  const difference = new PNG({ width, height })
  const mismatches = pixelmatch(baseline.data, current.data, difference.data, width, height, { threshold: 0.15 })
  if (mismatches > width * height * 0.005) {
    await writeFile(`dist/${name}-difference.png`, PNG.sync.write(difference))
    assert.fail(`${name} changed by ${mismatches} pixels. Inspect the difference in dist.`)
  }
}
