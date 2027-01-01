import { contextBridge, ipcRenderer } from 'electron'
import type { Bridge, Update } from '../domain.ts'
const bridge: Bridge = {
  load: () => ipcRenderer.invoke('load'),
  save: (s) => ipcRenderer.invoke('save', s),
  remove: (id) => ipcRenderer.invoke('remove', id),
  export: (s) => ipcRenderer.invoke('export', s),
  status: () => ipcRenderer.invoke('status'),
  login: () => ipcRenderer.invoke('login'),
  generate: (p) => ipcRenderer.invoke('generate', p),
  stop: () => ipcRenderer.invoke('stop'),
  listen: (cb) => {
    const handler = (_: unknown, event: Update) => cb(event)
    ipcRenderer.on('update', handler)
    return () => ipcRenderer.removeListener('update', handler)
  },
}
contextBridge.exposeInMainWorld('ramo', bridge)
