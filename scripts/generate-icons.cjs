#!/usr/bin/env node
// Generates PWA icons as PNG using only Node.js built-ins (zlib for deflate, CRC32 manual).
// Run: node scripts/generate-icons.cjs

const { deflateSync } = require('zlib')
const { writeFileSync, mkdirSync } = require('fs')
const { join } = require('path')

// ── CRC32 ──────────────────────────────────────────────────────────
const CRC_TABLE = (() => {
  const t = new Uint32Array(256)
  for (let i = 0; i < 256; i++) {
    let c = i
    for (let j = 0; j < 8; j++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    t[i] = c
  }
  return t
})()

function crc32(buf) {
  let c = 0xffffffff
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

// ── PNG chunk builder ──────────────────────────────────────────────
function pngChunk(type, data) {
  const t = Buffer.from(type, 'ascii')
  const lenBuf = Buffer.alloc(4)
  lenBuf.writeUInt32BE(data.length)
  const crcInput = Buffer.concat([t, data])
  const crcBuf = Buffer.alloc(4)
  crcBuf.writeUInt32BE(crc32(crcInput))
  return Buffer.concat([lenBuf, t, data, crcBuf])
}

// ── Minimal PNG encoder (RGB, no transparency) ─────────────────────
function makePNG(size, getPixel) {
  const rowLen = size * 3
  const raw = Buffer.alloc(size * (1 + rowLen))
  for (let y = 0; y < size; y++) {
    const base = y * (1 + rowLen)
    raw[base] = 0 // filter byte: None
    for (let x = 0; x < size; x++) {
      const [r, g, b] = getPixel(x, y)
      raw[base + 1 + x * 3]     = r
      raw[base + 1 + x * 3 + 1] = g
      raw[base + 1 + x * 3 + 2] = b
    }
  }

  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(size, 0)
  ihdr.writeUInt32BE(size, 4)
  ihdr[8] = 8 // bit depth
  ihdr[9] = 2 // color type: RGB

  const PNG_SIG = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])
  return Buffer.concat([
    PNG_SIG,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', deflateSync(raw)),
    pngChunk('IEND', Buffer.alloc(0)),
  ])
}

// ── Icon design ────────────────────────────────────────────────────
// Indigo-600 background, white "J" drawn from a bitmap

const BG  = [79, 70, 229]   // #4f46e5  indigo-600
const FG  = [255, 255, 255] // white
const ACC = [165, 180, 252] // indigo-300 — subtle accent ring

// 5 × 8 bitmap for "J" (1 = white pixel)
const J_BITMAP = [
  [1, 1, 1, 1, 0],
  [0, 0, 1, 0, 0],
  [0, 0, 1, 0, 0],
  [0, 0, 1, 0, 0],
  [0, 0, 1, 0, 0],
  [1, 0, 1, 0, 0],
  [1, 1, 1, 0, 0],
  [0, 1, 0, 0, 0],
]
const J_COLS = 5
const J_ROWS = 8

function getPixel(x, y, size) {
  const cx = size / 2
  const cy = size / 2
  const r  = size / 2

  // Outer circle clip (make it a circle icon on non-iOS platforms)
  // iOS applies squircle mask automatically, so no need to clip here —
  // a full-bleed square icon is correct.

  // Draw "J" centered, ~55% of icon height
  const scale  = Math.max(1, Math.floor(size * 0.55 / J_ROWS))
  const jW     = J_COLS * scale
  const jH     = J_ROWS * scale
  const jLeft  = Math.floor(cx - jW / 2)
  const jTop   = Math.floor(cy - jH / 2)

  const lx = x - jLeft
  const ly = y - jTop
  if (lx >= 0 && lx < jW && ly >= 0 && ly < jH) {
    const row = Math.floor(ly / scale)
    const col = Math.floor(lx / scale)
    if (J_BITMAP[row]?.[col] === 1) return FG
  }

  return BG
}

// ── Generate files ─────────────────────────────────────────────────
const targets = [
  ['public/icon-192.png',          192],
  ['public/icon-512.png',          512],
  ['public/apple-touch-icon.png',  180],
]

mkdirSync(join(__dirname, '..', 'public'), { recursive: true })

for (const [rel, size] of targets) {
  const path = join(__dirname, '..', rel)
  writeFileSync(path, makePNG(size, (x, y) => getPixel(x, y, size)))
  console.log(`✓  ${rel}  (${size}×${size})`)
}
