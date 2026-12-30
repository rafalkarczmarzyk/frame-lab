const { contextBridge, ipcRenderer, webUtils } = require('electron');
contextBridge.exposeInMainWorld('frameLabDesktop', {
  calibrationFiles: {
    write: (name, bytes) =>
      ipcRenderer.invoke('calibration-file-write', name, bytes),
    read: (name) => ipcRenderer.invoke('calibration-file-read', name),
    remove: (name) => ipcRenderer.invoke('calibration-file-remove', name),
  },
  photoEdits: {
    register: (file, remember) =>
      ipcRenderer.invoke(
        'photo-edits-register',
        webUtils.getPathForFile(file),
        remember,
      ),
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
    list: () => ipcRenderer.invoke('recent-files-list'),
    preview: (id) => ipcRenderer.invoke('recent-files-preview', id),
    remove: (id) => ipcRenderer.invoke('recent-files-remove', id),
    subscribe(callback) {
      const listener = () => callback();
      ipcRenderer.on('recent-files-changed', listener);
      return () => ipcRenderer.removeListener('recent-files-changed', listener);
    },
    onOpen(callback) {
      const listener = (_event, id) => callback(id);
      ipcRenderer.on('open-recent-file', listener);
      return () => ipcRenderer.removeListener('open-recent-file', listener);
    },
    read: (pathname) => ipcRenderer.invoke('recent-photo-read', pathname),
    register: (pathname, remember) =>
      ipcRenderer.invoke('recent-photo-register', pathname, remember),
  },
  platform: process.platform,
  rawAvailable: () => ipcRenderer.invoke('raw-available'),
  identifyRaw: (bytes) => ipcRenderer.invoke('photo-identify-raw', bytes),
  extractRawPreview: (bytes) =>
    ipcRenderer.invoke('photo-extract-raw-preview', bytes),
  decodeRawPhoto: (bytes) => ipcRenderer.invoke('photo-decode-raw', bytes),
  decodeRawPhotoLinear: (bytes, id, forRoll) =>
    ipcRenderer.invoke('photo-decode-raw', bytes, true, false, id, forRoll),
  beginRawLinearFull: (bytes, id, forRoll) =>
    ipcRenderer.invoke('photo-decode-raw', bytes, true, true, id, forRoll),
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
  revealConfiguration: () => ipcRenderer.invoke('configuration-reveal'),
  readPresets: () => ipcRenderer.invoke('presets-read'),
  writePresets: (source, touchedIds) =>
    ipcRenderer.invoke('presets-write', source, touchedIds),
  rollProjects: {
    open: (id, previewOnly) =>
      ipcRenderer.invoke('roll-project-open', id, previewOnly),
    remember: (file, token) =>
      ipcRenderer.invoke(
        'roll-project-remember',
        token ? undefined : webUtils.getPathForFile(file),
        token,
      ),
    save: (name, document, sources) =>
      ipcRenderer.invoke(
        'roll-project-save',
        name,
        document,
        sources.map(
          ({ id, file, recentPath, projectFile, projectToken, frameId }) => ({
            id,
            filename: file ? webUtils.getPathForFile(file) : undefined,
            recentPath,
            projectPath:
              projectFile && !projectToken
                ? webUtils.getPathForFile(projectFile)
                : undefined,
            projectToken,
            frameId,
          }),
        ),
      ),
    locate: (file, token) => {
      const projectPath = token ? undefined : webUtils.getPathForFile(file);
      return projectPath || token
        ? ipcRenderer.invoke('roll-project-locate', projectPath, token)
        : [];
    },
    read: (file, id, token) =>
      ipcRenderer.invoke(
        'roll-project-read-scan',
        token ? undefined : webUtils.getPathForFile(file),
        id,
        token,
      ),
  },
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
        command === 'new-roll' ||
        command === 'open-roll' ||
        command === 'roll-settings' ||
        command === 'close-roll' ||
        command === 'save-roll' ||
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
