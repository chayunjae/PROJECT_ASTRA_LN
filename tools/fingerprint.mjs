import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFile, readdir } from 'node:fs/promises'
import { join } from 'node:path'

// Hash the actual inputs in a stable order. A package must represent the code
// and reusable art that were present when the browser tests began.
export async function fingerprint() {
  const files = ['index.html', 'package.json', 'package-lock.json', 'tsconfig.json', 'vite.config.ts', 'playwright.config.ts']
  for (const path of ['src', 'public', 'art', 'tools', 'test']) {
    for (const entry of await readdir(path, { recursive:true, withFileTypes:true })) {
      assert.ok(!entry.isSymbolicLink(), 'Linked inputs cannot be certified')
      if (!entry.isFile()) continue
      const name = join(entry.parentPath,entry.name).replaceAll('\\','/')
      if (name.includes('/__pycache__/') || /\.(pyc|log|md)$/i.test(name)) continue
      // These consume the result after acceptance and are not inputs to the game or benchmarks.
      if (['tools/package.mjs','tools/check-release.mjs','tools/evidence.mjs'].includes(name)) continue
      files.push(name)
    }
  }
  const digest = createHash('sha256')
  for (const path of files.sort()) {
    const bytes = await readFile(path)
    digest.update(path).update('\0').update(String(bytes.length)).update('\0').update(bytes)
  }
  return digest.digest('hex')
}
