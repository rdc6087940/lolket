'use strict';
// 화면이 쓸 수 있는 기능만 골라서 열어 줘요 (토큰 · 비밀키 · 비밀번호 원문은 화면으로 오지 않아요)
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('rb', {
  cfg: () => ipcRenderer.invoke('cfg:get'),
  save: (b) => ipcRenderer.invoke('cfg:save', b),
  newSecret: () => ipcRenderer.invoke('cfg:newSecret'),
  copy: (s) => ipcRenderer.invoke('cfg:copy', s),
  start: () => ipcRenderer.invoke('rec:start'),
  stop: () => ipcRenderer.invoke('rec:stop'),
  restart: () => ipcRenderer.invoke('rec:restart'),
  retry: () => ipcRenderer.invoke('rec:retry'),
  status: () => ipcRenderer.invoke('rec:status'),
  logs: () => ipcRenderer.invoke('log:list'),
  openLogs: () => ipcRenderer.invoke('log:open'),
  open: (u) => ipcRenderer.invoke('link:open', u),
  tftSave: (b) => ipcRenderer.invoke('tft:save', b),
  tftRun: (o) => ipcRenderer.invoke('tft:run', o),
  tftStop: () => ipcRenderer.invoke('tft:stop'),
  tftStatus: () => ipcRenderer.invoke('tft:status'),
  onTft: (fn) => ipcRenderer.on('tft', (e, s) => fn(s)),
  ytSave: (b) => ipcRenderer.invoke('yt:save', b),
  ytCats: () => ipcRenderer.invoke('yt:cats'),
  ytAdd: (b) => ipcRenderer.invoke('yt:add', b),
  ytUpdate: (b) => ipcRenderer.invoke('yt:update', b),
  ytRemove: (id) => ipcRenderer.invoke('yt:remove', id),
  ytRun: () => ipcRenderer.invoke('yt:run'),
  ytStatus: () => ipcRenderer.invoke('yt:status'),
  onYt: (fn) => ipcRenderer.on('yt', (e, s) => fn(s)),
  onStatus: (fn) => ipcRenderer.on('status', (e, s) => fn(s)),
  onLog: (fn) => ipcRenderer.on('log', (e, l) => fn(l))
});
