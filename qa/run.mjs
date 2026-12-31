// Starts the game, runs the browser checks one after another, and stops at nothing until all have reported.
//   npm run qa            every check
//   npm run qa -- two-devices regressions
import { spawn } from 'node:child_process'
import { setTimeout as wait } from 'node:timers/promises'

const SUITES = { 'two-devices': [5199, { VITE_CAMP_API: 'http://127.0.0.1:8787/api/camp' }], admin: [5199, { VITE_CAMP_API: 'http://127.0.0.1:8787/api/camp' }], regressions: [5174, {}], 'first-visit': [5174, {}], return: [5174, {}], screens: [5174, {}], devices: [5174, {}] }
const names = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(SUITES)
let bad = 0
for (const name of names) {
  const [port, env] = SUITES[name]
  const site = `http://127.0.0.1:${port}/`
  const vite = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--port', String(port), '--strictPort', '--host', '127.0.0.1'], { env: { ...process.env, ...env }, stdio: 'ignore' })
  for (let i = 0; i < 60; i++) {
    if (await fetch(site).then((r) => r.ok, () => false)) break
    await wait(500)
  }
  console.log(`\n== ${name}`)
  const code = await new Promise((done) => spawn(process.execPath, [`qa/${name}.mjs`, site], { stdio: 'inherit' }).on('exit', done))
  if (code) bad++
  vite.kill()
  await wait(500)
}
process.exit(bad ? 1 : 0)
