import { build } from 'esbuild'
import { build as bundle } from 'vite'
import sharp from 'sharp'
import ico from 'png-to-ico'
import { readFile, writeFile, mkdir } from 'node:fs/promises'
await mkdir('app', { recursive: true })
const { version, name, description } = JSON.parse(await readFile('package.json'))
await writeFile(
  'app/package.json',
  JSON.stringify({ name, version, description, productName: 'Ramo', main: 'main.cjs' }),
)
const mark = (await readFile('src/ui/brand.svg', 'utf8'))
  .replaceAll('#174c3b', '#ffefba')
  .replace('<svg ', '<svg x="8" y="8" width="48" height="48" ')
const svg = Buffer.from(
  '<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="#124638"/>' +
    mark +
    '</svg>',
)
const pngs = await Promise.all(
  [16, 32, 48, 64, 128, 256].map((n) => sharp(svg).resize(n).png().toBuffer()),
)
await writeFile('app/ramo.ico', await ico(pngs))
await build({
  entryPoints: ['src/desktop/main.ts', 'src/desktop/preload.ts'],
  platform: 'node',
  external: ['electron'],
  bundle: true,
  outdir: 'app',
  outExtension: { '.js': '.cjs' },
  target: 'node24',
  format: 'cjs',
})
await bundle({ base: './', build: { outDir: 'app/ui', emptyOutDir: true, chunkSizeWarningLimit: 900 } })
