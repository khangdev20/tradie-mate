import { readFileSync, writeFileSync } from 'node:fs'
import sharp from 'sharp'

const infile = process.argv[2] || 'branding/tradieflow-mark.svg'
const sizes = (process.argv[3] || '128,256,512').split(',').map(Number)

const svg = readFileSync(infile)
for (const s of sizes) {
  const out = infile.replace(/\.svg$/, `.${s}.png`)
  await sharp(svg).resize({ width: s, height: s }).png().toFile(out)
  console.log('wrote', out)
}
