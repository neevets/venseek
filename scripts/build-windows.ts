import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { copyFile, mkdir, mkdtemp, readFile, rename, rm, stat, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { unzipSync } from 'fflate'
import { build } from 'vite'

type NeutralinoConfig = {
  applicationId: string
  version?: string
  modes: { window: { title: string; enableInspector?: boolean } }
  logging?: { enabled: boolean; writeToLogFile?: boolean }
  cli: { binaryName: string; binaryVersion: string }
}

const root = fileURLToPath(new URL('../', import.meta.url))
const template = JSON.parse(await readFile(path.join(root, 'desktop/neutralino.config.json'), 'utf8')) as NeutralinoConfig
const { version } = JSON.parse(await readFile(path.join(root, 'package.json'), 'utf8')) as { version: string }
const runtime = 'neutralino-win_x64.exe'
const tag = 'v' + template.cli.binaryVersion
const digest = '6f79cd5ade98a2c8bf0aefcf6f598d33ef8b7a3687fcabbe862f07ccec34c39e'
const response = await fetch('https://github.com/neutralinojs/neutralinojs/releases/download/' + tag + '/neutralinojs-' + tag + '.zip')
if (!response.ok) throw new Error('Neutralino download failed: HTTP ' + response.status)
const zip = new Uint8Array(await response.arrayBuffer())
if (createHash('sha256').update(zip).digest('hex') !== digest) throw new Error('Neutralino runtime checksum mismatch')
const binary = unzipSync(zip, { filter: entry => entry.name === runtime })[runtime]
if (!binary) throw new Error('Missing Windows x64 runtime')

const temp = await mkdtemp(path.join(tmpdir(), 'vnc-dps-'))
const output = path.join(root, 'artifacts')
try {
  await mkdir(output, { recursive: true })
  for (const profile of ['Release', 'Debug'] as const) {
    const debug = profile === 'Debug'
    const stage = path.join(temp, profile)
    const resources = path.join(stage, 'resources')
    const config = structuredClone(template)
    config.version = version
    if (debug) {
      config.applicationId += '.debug'
      config.modes.window.title += ' (Debug)'
      config.modes.window.enableInspector = true
      config.logging = { enabled: true, writeToLogFile: true }
    }
    await mkdir(path.join(stage, 'bin'), { recursive: true })
    await writeFile(path.join(stage, 'bin', runtime), binary)
    await writeFile(path.join(stage, 'neutralino.config.json'), JSON.stringify(config, null, 2))
    await build({
      root, mode: 'desktop',
      build: { outDir: resources, emptyOutDir: true, minify: debug ? false : 'oxc', sourcemap: debug, license: { fileName: 'THIRD-PARTY-NOTICES.md' } },
    })
    await copyFile(path.join(root, 'desktop/Neutralino-LICENSE.txt'), path.join(resources, 'Neutralino-LICENSE.txt'))
    await copyFile(path.join(root, 'node_modules/@fontsource-variable/inter/LICENSE'), path.join(resources, 'Inter-LICENSE.txt'))
    const cli = path.join(root, 'node_modules/@neutralinojs/neu/bin/neu.js')
    execFileSync(process.execPath, [cli, 'build', '--embed-resources'], { cwd: stage, stdio: 'inherit' })
    const embedded = path.join(stage, 'bundle', config.cli.binaryName, config.cli.binaryName + '-win_x64.exe')
    const name = 'VNC-DPS-' + profile + '-x64.exe'
    const pending = path.join(output, name + '.' + process.pid + '.tmp')
    try {
      await copyFile(embedded, pending)
      await rename(pending, path.join(output, name))
    } finally {
      await rm(pending, { force: true })
    }
    console.log(name, (await stat(embedded)).size, 'bytes')
  }
} finally {
  await rm(temp, { recursive: true, force: true })
}
