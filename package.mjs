import { packager } from '@electron/packager'
import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
const version = JSON.parse(await readFile('node_modules/electron/package.json')).version
const result = await packager({
  dir: 'app',
  name: 'Ramo',
  out: 'release',
  platform: 'win32',
  arch: 'x64',
  electronVersion: version,
  electronDist: resolve('node_modules/electron/dist'),
  icon: resolve('app/ramo.ico'),
  overwrite: true,
  prune: false,
  asar: true,
  win32metadata: { ProductName: 'Ramo', FileDescription: 'Ramo • Estudos em árvore' },
})
console.log(result)
