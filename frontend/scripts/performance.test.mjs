import assert from 'node:assert/strict'
import { readFile, readdir } from 'node:fs/promises'
import test from 'node:test'
import { gzipSync } from 'node:zlib'

const document = await readFile('dist/index.html', 'utf8')
const initialScripts = new Set(Array.from(document.matchAll(/(?:src|href)="\/assets\/([^"]+\.js)"/g), match => match[1]))
const assets = await readdir('dist/assets')

async function compressedSize(filename) {
  return gzipSync(await readFile('dist/assets/' + filename)).length
}

function checkBudget(name, bytes, limit) {
  assert.ok(bytes <= limit, `${name} uses ${bytes} gzip bytes and exceeds the ${limit} byte budget`)
}

test('initial scripts and module preloads stay within the startup budget', async () => {
  assert.ok(initialScripts.size > 0, 'Expected a production entry script')
  const sizes = await Promise.all(Array.from(initialScripts, compressedSize))
  checkBudget('Startup', sizes.reduce((total, size) => total + size, 0), 230_000)
})

for (const [name, limit] of Object.entries({ TripMap: 310_000, charts: 130_000 })) {
  test(`${name} loads on demand and stays within budget`, async () => {
    const filenames = assets.filter(filename => filename.startsWith(name + '-') && filename.endsWith('.js'))
    assert.equal(filenames.length, 1, 'Expected one lazy chunk for ' + name)
    const [filename] = filenames
    assert.ok(!initialScripts.has(filename), name + ' should not load at startup')
    checkBudget(name, await compressedSize(filename), limit)
  })
}
