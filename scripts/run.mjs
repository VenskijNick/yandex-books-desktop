#!/usr/bin/env node
import { spawn } from 'node:child_process'

const args = process.argv.slice(2)
const env = { ...process.env }
delete env.ELECTRON_RUN_AS_NODE
if (args[0] === '--netlog') {
  args.shift()
  env.YB_NETLOG = '1'
}
const child = spawn(args[0], args.slice(1), { stdio: 'inherit', env, shell: process.platform === 'win32' })
child.on('exit', (code) => process.exit(code ?? 0))
