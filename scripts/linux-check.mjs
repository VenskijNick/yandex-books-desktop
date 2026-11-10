import { _electron as electron } from '@playwright/test'
import { execFileSync } from 'node:child_process'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const { ELECTRON_RUN_AS_NODE: _ignored, ...env } = process.env
const app = await electron.launch({
  executablePath: process.argv[2],
  args: ['--no-sandbox', '--mute-audio'],
  env: { ...env, YB_USER_DATA: mkdtempSync(join(tmpdir(), 'yb-linux-')) }
})
const page = await app.firstWindow()
page.on('console', (m) => m.type() === 'error' && console.log('[console]', m.text()))
await page.getByRole('heading', { name: 'Библиотека' }).waitFor({ timeout: 30000 })
const auth = (await page.evaluate(() => window.yb.invoke('auth:state'))).data
console.log('auth/storage:', JSON.stringify(auth))

await page.evaluate(() => (location.hash = '#/audiobook/lLd1Lb4F'))
await page.getByTestId('listen').waitFor({ timeout: 30000 })
await page.getByTestId('chapters').waitFor({ timeout: 30000 })
await page.getByTestId('listen').click()
let pos = '0:00'
for (let i = 0; i < 40 && pos === '0:00'; i++) {
  await page.waitForTimeout(500)
  pos =
    (await page
      .getByTestId('position')
      .textContent()
      .catch(() => '0:00')) ?? '0:00'
}
console.log('playback position after start:', pos)
await page.waitForTimeout(1500)

const names = execFileSync('dbus-send', [
  '--session',
  '--print-reply',
  '--dest=org.freedesktop.DBus',
  '/org/freedesktop/DBus',
  'org.freedesktop.DBus.ListNames'
]).toString()
const mpris = names.match(/org\.mpris\.MediaPlayer2\.[\w.]+/g) ?? []
console.log('MPRIS players:', mpris)
if (mpris[0]) {
  const meta = execFileSync('dbus-send', [
    '--session',
    '--print-reply',
    `--dest=${mpris[0]}`,
    '/org/mpris/MediaPlayer2',
    'org.freedesktop.DBus.Properties.Get',
    'string:org.mpris.MediaPlayer2.Player',
    'string:Metadata'
  ]).toString()
  const title = meta.match(/xesam:title"\s+variant\s+string "([^"]+)"/)
  const album = meta.match(/xesam:album"\s+variant\s+string "([^"]+)"/)
  const status = execFileSync('dbus-send', [
    '--session',
    '--print-reply',
    `--dest=${mpris[0]}`,
    '/org/mpris/MediaPlayer2',
    'org.freedesktop.DBus.Properties.Get',
    'string:org.mpris.MediaPlayer2.Player',
    'string:PlaybackStatus'
  ])
    .toString()
    .match(/string "(\w+)"/)
  console.log('MPRIS metadata:', { title: title?.[1], album: album?.[1], status: status?.[1] })
}
await page.screenshot({ path: 'test-results/linux.png' })
await app.close()
