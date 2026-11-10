#!/usr/bin/env node
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { deflateSync } from 'node:zlib'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  return c >>> 0
})
const crc32 = (buf) => {
  let c = 0xffffffff
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}
function chunk(type, data) {
  const len = Buffer.alloc(4)
  len.writeUInt32BE(data.length)
  const td = Buffer.concat([Buffer.from(type, 'ascii'), data])
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(td))
  return Buffer.concat([len, td, crc])
}
function encodePng(size, rgba) {
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(size, 0)
  ihdr.writeUInt32BE(size, 4)
  ihdr[8] = 8
  ihdr[9] = 6
  const raw = Buffer.alloc((size * 4 + 1) * size)
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0
    rgba.copy(raw, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4)
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0))
  ])
}

function inPolygon(x, y, pts) {
  let inside = false
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i]
    const [xj, yj] = pts[j]
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside
  }
  return inside
}
function inRoundRect(x, y, x0, y0, x1, y1, r) {
  if (x < x0 || x > x1 || y < y0 || y > y1) return false
  const cx = Math.min(Math.max(x, x0 + r), x1 - r)
  const cy = Math.min(Math.max(y, y0 + r), y1 - r)
  return (x - cx) ** 2 + (y - cy) ** 2 <= r * r
}

const LEFT_PAGE = [
  [0.488, 0.375],
  [0.255, 0.315],
  [0.255, 0.685],
  [0.488, 0.745]
]
const RIGHT_PAGE = LEFT_PAGE.map(([x, y]) => [1 - x, y])
const PLAY = [
  [0.585, 0.455],
  [0.585, 0.635],
  [0.695, 0.545]
]

function glyph(x, y, scale = 1, offset = 0) {
  const gx = (x - offset) / scale
  const gy = (y - offset) / scale
  if (inPolygon(gx, gy, PLAY)) return 2
  if (inPolygon(gx, gy, LEFT_PAGE) || inPolygon(gx, gy, RIGHT_PAGE)) return 1
  return 0
}

const lerp = (a, b, t) => a + (b - a) * t
const C1 = [110, 86, 207]
const C2 = [224, 117, 154]

function render(size, mode) {
  const out = Buffer.alloc(size * size * 4)
  const ss = size <= 64 ? 6 : 3
  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      let r = 0
      let g = 0
      let b = 0
      let a = 0
      for (let sy = 0; sy < ss; sy++) {
        for (let sx = 0; sx < ss; sx++) {
          const x = (px + (sx + 0.5) / ss) / size
          const y = (py + (sy + 0.5) / ss) / size
          if (mode === 'app') {
            const inset = 0.098
            if (!inRoundRect(x, y, inset, inset, 1 - inset, 1 - inset, 0.18)) continue
            const t = Math.min(1, Math.max(0, (x + y - 2 * inset) / (2 - 4 * inset)))
            const bg = [lerp(C1[0], C2[0], t), lerp(C1[1], C2[1], t), lerp(C1[2], C2[2], t)]
            const gl = glyph(x, y, 0.82, 0.09)
            const col = gl === 1 ? [255, 255, 255] : bg
            r += col[0]
            g += col[1]
            b += col[2]
            a += 255
          } else {
            const gl = glyph(x, y, 1.45, -0.225)
            if (gl !== 1) continue
            const col = mode === 'template' ? [0, 0, 0] : [236, 234, 240]
            r += col[0]
            g += col[1]
            b += col[2]
            a += 255
          }
        }
      }
      const n = ss * ss
      const i = (py * size + px) * 4
      const alpha = a / n
      out[i] = alpha ? Math.round(r / (a / 255)) : 0
      out[i + 1] = alpha ? Math.round(g / (a / 255)) : 0
      out[i + 2] = alpha ? Math.round(b / (a / 255)) : 0
      out[i + 3] = Math.round(alpha)
    }
  }
  return encodePng(size, out)
}

function write(rel, data) {
  const file = join(root, rel)
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(file, data)
  console.log('wrote', rel)
}

write('build/icon.png', render(1024, 'app'))
write('resources/icon.png', render(512, 'app'))
write('resources/tray.png', render(32, 'tray'))
write('resources/trayTemplate.png', render(16, 'template'))
write('resources/trayTemplate@2x.png', render(32, 'template'))
