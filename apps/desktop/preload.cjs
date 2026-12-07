const { contextBridge, ipcRenderer, webUtils } = require('electron');
contextBridge.exposeInMainWorld('frameLabDesktop', {
  photoEdits: {
    register: (file) =>
      ipcRenderer.invoke('photo-edits-register', webUtils.getPathForFile(file)),
    release: (token) => {
      void ipcRenderer.invoke('photo-edits-release', token).catch(() => {});
    },
    read: (token) => ipcRenderer.invoke('photo-edits-read', token),
    write: (token, source) =>
      ipcRenderer.invoke('photo-edits-write', token, source),
    locations: (token) => ipcRenderer.invoke('photo-edits-locations', token),
    remove: (token, fingerprint, locations) =>
      ipcRenderer.invoke('photo-edits-remove', token, fingerprint, locations),
  },
  recentPhotos: {
    subscribe(callback) {
      const listener = (_event, pathname) => callback(pathname);
      ipcRenderer.on('open-recent-photo', listener);
      return () => ipcRenderer.removeListener('open-recent-photo', listener);
    },
    read: (pathname) => ipcRenderer.invoke('recent-photo-read', pathname),
    register: (pathname) =>
      ipcRenderer.invoke('recent-photo-register', pathname),
  },
  platform: process.platform,
  rawAvailable: () => ipcRenderer.invoke('raw-available'),
  identifyRaw: (bytes) => ipcRenderer.invoke('photo-identify-raw', bytes),
  extractRawPreview: (bytes) =>
    ipcRenderer.invoke('photo-extract-raw-preview', bytes),
  decodeRawPhoto: (bytes) => ipcRenderer.invoke('photo-decode-raw', bytes),
  decodeRawPhotoLinear: (bytes, id) =>
    ipcRenderer.invoke('photo-decode-raw', bytes, true, false, id),
  beginRawLinearFull: (bytes, id) =>
    ipcRenderer.invoke('photo-decode-raw', bytes, true, true, id),
  cancelRawDecode: (id) => ipcRenderer.invoke('photo-cancel-raw-decode', id),
  readRawLinearChunk: (id, offset) =>
    ipcRenderer.invoke('photo-read-raw-linear-chunk', id, offset),
  releaseRawLinear: (id) => ipcRenderer.invoke('photo-release-raw-linear', id),
  readConfiguration: (quality) =>
    ipcRenderer.invoke('configuration-read', quality),
  writeConfiguration: (patch, settingsSave) =>
    ipcRenderer.invoke('configuration-write', patch, settingsSave),
  onConfigurationChanged(callback) {
    ipcRenderer.on('configuration-changed', (_event, state) => callback(state));
  },
  openPhotoEditsFolder: () => ipcRenderer.invoke('photo-edits-open-folder'),
  revealConfiguration: () => ipcRenderer.invoke('configuration-reveal'),
  readSystemFonts: () => ipcRenderer.invoke('system-fonts-read'),
  readPresets: () => ipcRenderer.invoke('presets-read'),
  writePresets: (source, touchedIds) =>
    ipcRenderer.invoke('presets-write', source, touchedIds),
  saveFile: (name, bytes) => ipcRenderer.invoke('save-output', name, bytes),
  checkUpdates: () => ipcRenderer.invoke('updates-check'),
  openRelease: (url) => ipcRenderer.invoke('updates-open-release', url),
  updateHistoryMenu: (state) => ipcRenderer.send('history-menu-state', state),
  photoEditCommands: {
    subscribe(callback) {
      const listener = (_event, command) => {
        if (
          [
            'save-edits',
            'save-all-edits',
            'import-edits',
            'export-edits',
            'clear-edits',
            'request-window-close',
          ].includes(command)
        )
          callback(command);
      };
      ipcRenderer.on('menu-command', listener);
      ipcRenderer.send('photo-edit-commands-ready', true);
      return () => {
        ipcRenderer.removeListener('menu-command', listener);
        ipcRenderer.send('photo-edit-commands-ready', false);
      };
    },
    respondToClose: (allow) =>
      ipcRenderer.send('photo-edit-close-response', allow),
    updateMenu: (state) => ipcRenderer.send('photo-edit-menu-state', state),
  },
  onCommand: (callback) => {
    const listener = (_event, command) => {
      if (
        command === 'open' ||
        command === 'export' ||
        command === 'about' ||
        command === 'settings' ||
        command === 'check-updates' ||
        command === 'undo' ||
        command === 'redo'
      )
        callback(command);
    };
    ipcRenderer.on('menu-command', listener);
    return () => ipcRenderer.removeListener('menu-command', listener);
  },
});
