'use strict';

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('packagesApp', {
  isElectron: true,
  close: () => ipcRenderer.send('packages:close'),
});
