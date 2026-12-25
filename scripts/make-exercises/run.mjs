// Bundles the exercise maker with rolldown (it comes with Vite) and runs it:
//   node scripts/make-exercises/run.mjs collect <topics,…> [seconds] [engines]   two bots play, their positions become exercises
//   node scripts/make-exercises/run.mjs write [engines]                          checks what was collected and writes pool.ts
// Several "collect" runs for different topics can go on at the same time.
import { spawn } from 'node:child_process'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { build } from 'rolldown'

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const name = process.argv.slice(2, 4).join('-').replace(/[^a-z-]/gi, '_') || 'x'
const out = join(root, `node_modules/.cache/make-exercises/main-${name}.mjs`)

await build({
  input: join(root, 'scripts/make-exercises/main.ts'),
  platform: 'node',
  logLevel: 'warn',
  transform: { define: { 'import.meta.env.BASE_URL': '"/"' } },
  output: { file: out, format: 'esm', codeSplitting: false },
})

const child = spawn(process.execPath, [out, ...process.argv.slice(2)], { stdio: 'inherit', cwd: root })
child.on('exit', (code) => process.exit(code ?? 0))
