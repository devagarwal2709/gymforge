import { readdir,readFile } from 'node:fs/promises'
import { gzipSync } from 'node:zlib'
const directory = process.argv[2] || 'dist/assets'
const files = (await readdir(directory)).filter(file => /\.(js|css)$/.test(file))
if (!files.length) throw new Error('Build the frontend before checking its size')
let bytes = 0
for (const file of files) bytes += gzipSync(await readFile(directory+'/'+file)).length
console.log('Total compressed frontend JS and CSS:', bytes, 'bytes (budget 180 KiB)')
if (bytes > 180*1024) process.exitCode = 1
