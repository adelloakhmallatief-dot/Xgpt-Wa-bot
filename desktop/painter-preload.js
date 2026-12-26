'use strict';
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('painter', {
  onPaint: (fn) => ipcRenderer.on('paint', (_e, job) => fn(job)),
  done: (res) => ipcRenderer.send('painted', res),
});
