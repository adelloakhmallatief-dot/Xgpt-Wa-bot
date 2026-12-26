'use strict';
const { contextBridge, ipcRenderer } = require('electron');
const names = ['start', 'stop', 'request', 'settings', 'save', 'export', 'import'];
contextBridge.exposeInMainWorld('xgpt', Object.fromEntries(
  names.map((n) => [n, (arg) => ipcRenderer.invoke(n, arg)])));
