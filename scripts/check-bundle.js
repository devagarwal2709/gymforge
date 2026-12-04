import { readdir, readFile } from 'node:fs/promises'
import { gzipSync } from 'node:zlib'

const directory = process.argv[2] || 'dist/assets'
const files = (await readdir(directory)).filter(file => /\.(js|css)$/.test(file))
if (!files.length) throw new Error('Build the frontend before checking its size')

// The explorer is imported only on the /muscles route. Keep a separate
// allowance for that route while retaining the existing app budget.
const budgets = { app: 180 * 1024, muscleExplorer: 6 * 1024 }
const sizes = { app: 0, muscleExplorer: 0 }
for (const file of files) {
  const bucket = /^MuscleExplorer-.*\.js$/.test(file) ? 'muscleExplorer' : 'app'
  sizes[bucket] += gzipSync(await readFile(directory + '/' + file)).length
}
for (const bucket of Object.keys(budgets)) {
  console.log(bucket + ' compressed JS and CSS:', sizes[bucket], 'bytes (budget ' + budgets[bucket] + ')')
  if (sizes[bucket] > budgets[bucket]) process.exitCode = 1
}
