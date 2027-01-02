import { copyFile, mkdir } from 'node:fs/promises'

const directory = 'public/assets/receipt'
await mkdir(directory, { recursive: true })
for (const [source, name] of [
  ['tesseract.js/dist/worker.min.js', 'worker.min.js'],
  ['tesseract.js-core/tesseract-core-lstm.wasm.js', 'core.wasm.js'],
  ['@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz', 'eng.traineddata.gz'],
]) await copyFile('node_modules/' + source, directory + '/' + name)
