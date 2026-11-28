import { execFileSync } from 'node:child_process'
import { readdirSync } from 'node:fs'
import { extname, join } from 'node:path'

for (const folder of ['server', 'scripts', 'src', 'api']) {
  for (const entry of readdirSync(folder, { withFileTypes: true, recursive: true })) {
    if (entry.isFile() && ['.js', '.mjs'].includes(extname(entry.name))) {
      execFileSync(process.execPath, ['--check', join(entry.parentPath, entry.name)], { stdio: 'inherit' })
    }
  }
}
