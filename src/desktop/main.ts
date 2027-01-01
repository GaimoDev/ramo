import { app, BrowserWindow, ipcMain, dialog, shell } from 'electron'
import { join } from 'node:path'
import { writeFileSync, mkdirSync } from 'node:fs'
import { titleStream } from '../titles.ts'
import { StudyStore } from './store.ts'
import { ChatGPT } from './providers/chatgpt.ts'
import type { Provider } from './providers/provider.ts'
import { exportText, type Study, type Update, type Generation } from '../domain.ts'

const folder = process.env.RAMO_DATA || 'E:\\data\\ramo'
mkdirSync(folder, { recursive: true })
app.setPath('userData', folder)
app.setAppUserModelId('dev.ramo.estudos')
let win: BrowserWindow | undefined
let active: AbortController | null = null
if (!app.requestSingleInstanceLock()) app.quit()
else {
  app.on('second-instance', () => {
    win?.restore()
    win?.show()
    win?.focus()
  })
  app
    .whenReady()
    .then(() => {
      const db = new StudyStore(join(folder, 'estudos.sqlite'))
      const work = join(folder, 'sessao')
      mkdirSync(work, { recursive: true })
      const provider: Provider = new ChatGPT(work)
      const window = (win = new BrowserWindow({
        width: 1490,
        height: 960,
        minWidth: 960,
        minHeight: 650,
        backgroundColor: '#faf9f5',
        show: false,
        autoHideMenuBar: true,
        title: 'Ramo',
        icon: join(__dirname, 'ramo.ico'),
        webPreferences: {
          preload: join(__dirname, 'preload.cjs'),
          sandbox: true,
          contextIsolation: true,
          nodeIntegration: false,
        },
      }))
      window.removeMenu()
      window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
      window.webContents.on('will-navigate', (e) => e.preventDefault())
      window.webContents.session.setPermissionRequestHandler((_w, _p, callback) => callback(false))
      window.once('ready-to-show', () => window.show())
      app.on('before-quit', () => {
        active?.abort()
      })
      app.once('will-quit', () => db.close())
      ipcMain.handle('load', () => db.list())
      ipcMain.handle('save', (_, s: Study) => db.save(s))
      ipcMain.handle('remove', (_, id: string) => db.remove(id))
      ipcMain.handle('export', async (_, s: Study) => {
        const { filePath, canceled } = await dialog.showSaveDialog(window, {
          title: 'Exportar estudo',
          defaultPath: s.title.replace(/[^\p{L}\d ._-]/gu, '').slice(0, 80) + '.md',
          filters: [{ name: 'Markdown', extensions: ['md'] }],
        })
        if (!filePath || canceled) return false
        writeFileSync(filePath, exportText(s), 'utf8')
        return true
      })
      ipcMain.handle('status', () => provider.status())
      ipcMain.handle('login', () => provider.login((url) => shell.openExternal(url)))
      const emit = (u: Update) => {
        if (!window.isDestroyed()) window.webContents.send('update', u)
      }
      ipcMain.handle('stop', () => active?.abort())
      ipcMain.handle('generate', async (_, { id, model, prompt, suggestTitle }: Generation) => {
        if (active) throw new Error('Aguarde o término da resposta anterior.')
        if (!prompt || prompt.length > 55000)
          throw new Error('Reduza a pergunta ou o trecho selecionado.')
        const run = (active = new AbortController())
        try {
          const write = (value: string) => emit({ id, type: 'text', value })
          const stream = suggestTitle
            ? titleStream(write, (value) => emit({ id, type: 'title', value }))
            : null
          await provider.run({ id, model, prompt, suggestTitle }, run.signal, stream?.push ?? write)
          stream?.flush()
          emit({ id, type: 'done' })
        } catch (e) {
          let reason = (e as Error).message
          if (/usage limit|rate limit|quota|credits/i.test(reason))
            reason = 'Limite do ChatGPT atingido. Aguarde a renovação da franquia.'
          emit({ id, type: run.signal.aborted ? 'stopped' : 'error', value: reason.slice(0, 400) })
        } finally {
          active = null
        }
      })
      window.loadFile(join(__dirname, 'ui', 'index.html'))
    })
    .catch((e) => {
      dialog.showErrorBox('Erro ao abrir o Ramo', e.message)
      app.quit()
    })
  app.on('window-all-closed', () => app.quit())
}
