const {
  app,
  BrowserWindow,
  nativeTheme,
  protocol,
  net,
  session,
  dialog,
  Menu,
  ipcMain,
  shell,
  screen,
} = require('electron');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const fs = require('node:fs');
const { readFile } = require('node:fs/promises');
const { randomUUID } = require('node:crypto');
const { registerRawIpc } = require('./raw-ipc.cjs');
const { requestUpdate } = require('./update-check.cjs');
const { startupWindowGeometry } = require('./window-geometry.cjs');

app.setName('FrameLab');
app.setAppUserModelId('com.framelab.desktop');
const profile = app.commandLine.getSwitchValue('user-data-dir');
const userData = profile || path.join(app.getPath('appData'), 'FrameLab');
fs.mkdirSync(userData, { recursive: true });
app.setPath('userData', userData);
const recentPhotosFile = path.join(userData, 'recent-photos.json');
const recentPhotosLimit = 10;
const isPhotoPath = (pathname) =>
  typeof pathname === 'string' &&
  path.isAbsolute(pathname) &&
  /\.(?:png|jpe?g|crw|cr2|cr3|nef|nrw|arw|srf|sr2|raf|rw2|raw|rwl|orf|ori|pef|ptx|srw|dng|3fr|fff|iiq|x3f|erf|kdc|dcr|mrw|mos|mef|mdc|r3d|bay|cap|eip|gpr|obm|rwz)$/iu.test(
    pathname,
  );

function readRecentPhotos() {
  try {
    const stored = JSON.parse(fs.readFileSync(recentPhotosFile, 'utf8'));
    if (Array.isArray(stored))
      return [...new Set(stored.filter(isPhotoPath))].slice(
        0,
        recentPhotosLimit,
      );
  } catch (error) {
    if (error.code !== 'ENOENT')
      console.warn('Could not read recent photos.', error.code);
  }
  return [];
}

function writeRecentPhotos(photos) {
  const temporary = recentPhotosFile + '.' + randomUUID() + '.tmp';
  try {
    fs.writeFileSync(temporary, JSON.stringify(photos), {
      flag: 'wx',
      mode: 0o600,
    });
    fs.renameSync(temporary, recentPhotosFile);
  } finally {
    try {
      fs.rmSync(temporary, { force: true });
    } catch (error) {
      console.warn(
        'Could not remove temporary recent photos list.',
        error.code,
      );
    }
  }
}
const {
  ColorPresetFiles,
  ConfigFile,
  PhotoEditFiles,
  themeOptions,
  photoLimits,
} = require('./preset-files.cjs');
const dataDirectory = profile
  ? path.join(userData, 'FrameLab')
  : path.join(app.getPath('home'), 'FrameLab');
const photoEditDirectory = path.join(dataDirectory, 'photo-edits');
const photoEditFiles = new PhotoEditFiles(photoEditDirectory);
const presetFiles = new ColorPresetFiles(dataDirectory);
const configuration = new ConfigFile(dataDirectory);
let configurationInitialized = false;
const rendererRoot = path.join(__dirname, 'renderer');
// Only the local development launcher may replace bundled renderer resources.
const devServerUrl = !app.isPackaged && process.env.FRAMELAB_DEV_SERVER_URL;
if (devServerUrl && !/^http:\/\/127\.0\.0\.1:[0-9]{1,5}\/$/u.test(devServerUrl))
  throw new Error(
    'Desktop live preview requires a loopback development server.',
  );
const rendererUrl = devServerUrl || 'framelab://app/';
const rendererOrigin = rendererUrl.slice(0, -1);
const isRendererUrl = (url) => url.startsWith(rendererUrl);
protocol.registerSchemesAsPrivileged([
  {
    scheme: 'framelab',
    privileges: { standard: true, secure: true, supportFetchAPI: true },
  },
]);
let window;
function trusted(event) {
  return (
    event.sender === window?.webContents &&
    event.senderFrame === window.webContents.mainFrame &&
    isRendererUrl(event.senderFrame.url)
  );
}
app.whenReady().then(async () => {
  await configuration.load();
  let recentPhotos = readRecentPhotos();
  const openedFromRecent = new Set();
  const setRecentPhotos = (next) => {
    if (
      next.length === recentPhotos.length &&
      next.every((photo, index) => photo === recentPhotos[index])
    )
      return;
    writeRecentPhotos(next);
    recentPhotos = next;
    updateApplicationMenu();
  };
  const rawAvailable = registerRawIpc(trusted, photoLimits);
  const photoEditRequest =
    (handler) =>
    (event, ...args) => {
      if (!trusted(event)) throw Error('Untrusted photo edit request.');
      return handler(event.sender.id, ...args);
    };
  const editStorage = () => configuration.snapshot().config.editStorage;
  const registerPhoto = async (owner, pathname) => {
    const photo = await photoEditFiles.register(owner, pathname);
    const source = path.normalize(pathname);
    try {
      setRecentPhotos(
        [source, ...recentPhotos.filter((recent) => recent !== source)].slice(
          0,
          recentPhotosLimit,
        ),
      );
    } catch (error) {
      console.warn('Could not save recent photos.', error.code);
    }
    return photo;
  };
  ipcMain.handle('photo-edits-register', photoEditRequest(registerPhoto));
  ipcMain.handle('raw-available', (event) => trusted(event) && rawAvailable);
  ipcMain.handle(
    'recent-photo-register',
    photoEditRequest((owner, pathname) => {
      if (!openedFromRecent.has(pathname))
        throw Error('This recent photo was not selected.');
      return registerPhoto(owner, pathname);
    }),
  );
  ipcMain.handle(
    'recent-photo-read',
    photoEditRequest(async (_owner, pathname) => {
      if (!openedFromRecent.has(pathname))
        throw Error('This recent photo was not selected.');
      try {
        const info = await fs.promises.stat(pathname);
        if (
          !info.isFile() ||
          info.size === 0 ||
          info.size > photoLimits.MAX_FILE_BYTES
        )
          throw Error('Invalid photo file.');
        return {
          name: path.basename(pathname),
          lastModified: info.mtimeMs,
          bytes: await readFile(pathname),
        };
      } catch {
        throw Error(
          `Could not open ${path.basename(pathname)}. Check that the photo is still available and is at most 100 MB.`,
        );
      }
    }),
  );
  ipcMain.handle(
    'photo-edits-release',
    photoEditRequest((owner, token) => photoEditFiles.release(owner, token)),
  );
  ipcMain.handle(
    'photo-edits-read',
    photoEditRequest((owner, token) =>
      photoEditFiles.read(owner, token, editStorage()),
    ),
  );
  ipcMain.handle(
    'photo-edits-write',
    photoEditRequest((owner, token, document) =>
      photoEditFiles.write(owner, token, document, editStorage()),
    ),
  );
  ipcMain.handle(
    'photo-edits-locations',
    photoEditRequest((owner, token) => photoEditFiles.locations(owner, token)),
  );
  ipcMain.handle(
    'photo-edits-remove',
    photoEditRequest((owner, token, fingerprint, locations) =>
      photoEditFiles.remove(owner, token, fingerprint, locations),
    ),
  );
  ipcMain.handle('configuration-read', async (event, quality) => {
    if (!trusted(event)) throw Error('Untrusted configuration request.');
    const result = await configuration.initialize(quality);
    configurationInitialized = true;
    return result;
  });
  ipcMain.handle('configuration-write', async (event, patch, settingsSave) => {
    if (
      !trusted(event) ||
      !patch ||
      typeof patch !== 'object' ||
      Object.keys(patch).some(
        (key) =>
          ![
            'theme',
            'exportQuality',
            'removeMetadata',
            'historyLimit',
            'editStorage',
            'rememberWindow',
            'checkUpdatesAtStartup',
          ].includes(key),
      )
    )
      throw Error('Invalid configuration request.');
    let replace = false;
    if (configuration.canReplace() && settingsSave === true) {
      const result = await dialog.showMessageBox(window, {
        type: 'warning',
        title: 'Replace invalid configuration?',
        message: 'Back up and replace the invalid configuration file?',
        detail:
          'The original will be kept beside config.json as a backup. Your current settings will be saved in a new configuration file.',
        buttons: ['Cancel', 'Back up and replace'],
        defaultId: 0,
        cancelId: 0,
      });
      if (result.response !== 1)
        throw Error('Configuration replacement cancelled.');
      replace = true;
    }
    const result = await configuration.update(patch, replace);
    configurationInitialized = true;
    syncViewMenu(result.config);
    return result;
  });
  ipcMain.handle('photo-edits-open-folder', async (event) => {
    if (!trusted(event)) throw Error('Untrusted photo edit request.');
    await fs.promises.mkdir(photoEditDirectory, { recursive: true });
    const error = await shell.openPath(photoEditDirectory);
    if (error) throw Error(error);
  });
  ipcMain.handle('configuration-reveal', (event) => {
    if (!trusted(event)) throw Error('Untrusted configuration request.');
    shell.showItemInFolder(configuration.file);
  });
  protocol.handle('framelab', (request) => {
    const url = new URL(request.url);
    const file = path.resolve(
      rendererRoot,
      '.' +
        decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname),
    );
    if (url.host !== 'app' || !file.startsWith(rendererRoot + path.sep))
      return new Response('', { status: 403 });
    return net.fetch(pathToFileURL(file).toString());
  });
  session.defaultSession.setPermissionRequestHandler(
    (contents, permission, callback, details) =>
      callback(
        permission === 'local-fonts' &&
          contents === window?.webContents &&
          details.isMainFrame &&
          isRendererUrl(details.requestingUrl),
      ),
  );
  session.defaultSession.setPermissionCheckHandler(
    (contents, permission, origin) =>
      permission === 'local-fonts' &&
      contents === window?.webContents &&
      origin === rendererOrigin,
  );
  const contentSecurityPolicy = devServerUrl
    ? `default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; font-src 'self' data:; connect-src 'self' blob: ${rendererOrigin.replace('http:', 'ws:')}; object-src 'none'; base-uri 'none'`
    : "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; font-src 'self' data:; connect-src 'self' blob:; object-src 'none'; base-uri 'none'";
  session.defaultSession.webRequest.onHeadersReceived((details, callback) =>
    callback({
      responseHeaders: {
        ...details.responseHeaders,
        'Content-Security-Policy': [contentSecurityPolicy],
      },
    }),
  );
  ipcMain.on('history-menu-state', (event, state) => {
    if (
      !trusted(event) ||
      !state ||
      typeof state.canUndo !== 'boolean' ||
      typeof state.canRedo !== 'boolean'
    )
      return;
    const menu = Menu.getApplicationMenu();
    for (const [direction, enabled, label] of [
      ['undo', state.canUndo, state.undoLabel],
      ['redo', state.canRedo, state.redoLabel],
    ]) {
      const item = menu?.getMenuItemById(`edit-${direction}`);
      if (!item) continue;
      item.enabled = enabled;
      item.label = `${direction === 'undo' ? 'Undo' : 'Redo'}${typeof label === 'string' ? ` ${label.slice(0, 80)}` : ''}`;
    }
    const alternate = menu?.getMenuItemById('edit-redo-alternate');
    if (alternate) alternate.enabled = state.canRedo;
  });
  ipcMain.handle('presets-read', (event) => {
    if (!trusted(event)) throw Error('Untrusted preset request.');
    return presetFiles.read();
  });
  ipcMain.handle('updates-check', async (event) => {
    if (!trusted(event)) throw Error('Untrusted update request.');
    return requestUpdate(app.getVersion());
  });
  ipcMain.handle('updates-open-release', (event, url) => {
    if (
      !trusted(event) ||
      typeof url !== 'string' ||
      !/^https:\/\/github\.com\/rafalkarczmarzyk\/frame-lab\/releases\/tag\/[\w.-]+$/u.test(
        url,
      )
    )
      throw Error('Invalid release URL.');
    return shell.openExternal(url);
  });
  ipcMain.handle('presets-write', (event, source, touchedIds) => {
    if (
      !trusted(event) ||
      typeof source !== 'string' ||
      source.length > 100_000_000 ||
      (touchedIds !== undefined &&
        (!Array.isArray(touchedIds) ||
          touchedIds.length > 10000 ||
          touchedIds.some(
            (id) =>
              typeof id !== 'string' || !/^[a-zA-Z0-9-]{1,100}$/u.test(id),
          )))
    )
      throw Error('Invalid preset request.');
    return presetFiles.write(source, touchedIds);
  });
  ipcMain.handle('save-output', async (event, name, bytes) => {
    if (
      !trusted(event) ||
      typeof name !== 'string' ||
      name.length > 240 ||
      path.basename(name) !== name ||
      !(bytes instanceof Uint8Array) ||
      bytes.byteLength > 1_000_000_000
    )
      throw new Error('Invalid output request');
    const { canceled, filePath } = await dialog.showSaveDialog(window, {
      title: 'Save FrameLab output',
      defaultPath: name,
    });
    if (canceled || !filePath) return 'cancelled';
    const temporary =
      filePath + '.framelab-' + require('node:crypto').randomUUID() + '.tmp';
    try {
      await fs.promises.writeFile(temporary, bytes, { flag: 'wx' });
      await fs.promises.rename(temporary, filePath);
      return 'saved';
    } finally {
      await fs.promises.rm(temporary, { force: true }).catch(() => {});
    }
  });
  const currentDisplay = screen.getDisplayNearestPoint(
    screen.getCursorScreenPoint(),
  );
  const startupConfig = configuration.snapshot().config;
  const geometry = startupWindowGeometry(
    startupConfig.rememberWindow ? startupConfig.window : undefined,
    screen.getAllDisplays(),
    screen.getPrimaryDisplay(),
    currentDisplay,
  );
  window = new BrowserWindow({
    ...geometry,
    minWidth: Math.min(800, geometry.width),
    minHeight: Math.min(600, geometry.height),
    title: 'FrameLab',
    show: false,
    ...(process.platform === 'darwin' ? { titleBarStyle: 'hidden' } : {}),
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
    },
  });
  window.once('ready-to-show', () => window.show());
  let geometryTimer;
  let closing = false;
  let editCommandsReady = false;
  let closePending = false;
  const closeWindow = () => {
    closePending = false;
    closing = true;
    void saveGeometry().finally(() => window.close());
  };
  ipcMain.on('photo-edit-commands-ready', (event, ready) => {
    if (trusted(event) && typeof ready === 'boolean') editCommandsReady = ready;
  });
  ipcMain.on('photo-edit-close-response', (event, allow) => {
    if (!trusted(event) || !closePending || typeof allow !== 'boolean') return;
    closePending = false;
    if (allow) closeWindow();
  });
  ipcMain.on('photo-edit-menu-state', (event, state) => {
    if (
      !trusted(event) ||
      typeof state?.active !== 'boolean' ||
      typeof state?.dirty !== 'boolean'
    )
      return;
    const menu = Menu.getApplicationMenu();
    for (const id of [
      'save-photo-edits',
      'import-photo-edits',
      'export-photo-edits',
      'clear-photo-edits',
    ]) {
      const item = menu?.getMenuItemById(id);
      if (item) item.enabled = state.active;
    }
    const saveAll = menu?.getMenuItemById('save-all-photo-edits');
    if (saveAll) saveAll.enabled = state.dirty;
  });
  const saveGeometry = () => {
    if (
      !configurationInitialized ||
      !configuration.snapshot().config.rememberWindow ||
      window.isFullScreen() ||
      window.isMinimized()
    )
      return Promise.resolve();
    const bounds = window.getNormalBounds();
    return configuration
      .update({
        window: {
          ...bounds,
          displayId: screen.getDisplayMatching(bounds).id,
          maximized: window.isMaximized(),
        },
      })
      .catch(() => {
        /* Invalid source is preserved; renderer reports configuration errors. */
      });
  };
  for (const name of ['resize', 'move', 'maximize', 'unmaximize'])
    window.on(name, () => {
      clearTimeout(geometryTimer);
      geometryTimer = setTimeout(() => {
        void saveGeometry();
      }, 300);
    });
  window.on('close', (event) => {
    clearTimeout(geometryTimer);
    if (closing) return;
    event.preventDefault();
    if (!editCommandsReady || window.webContents.isCrashed()) {
      closeWindow();
      return;
    }
    if (closePending) return;
    closePending = true;
    command('request-window-close');
  });
  const openProjectLink = (url) => {
    if (
      url === 'https://github.com/rafalkarczmarzyk/frame-lab' ||
      url ===
        'https://github.com/rafalkarczmarzyk/frame-lab/blob/master/CHANGELOG.md' ||
      /^https:\/\/github\.com\/rafalkarczmarzyk\/frame-lab\/releases\/tag\/[\w.-]+$/u.test(
        url,
      )
    )
      void shell.openExternal(url);
  };
  window.webContents.setWindowOpenHandler(({ url }) => {
    openProjectLink(url);
    return { action: 'deny' };
  });
  window.webContents.on('will-navigate', (event, url) => {
    if (!isRendererUrl(url)) event.preventDefault();
  });
  session.defaultSession.on('will-download', (_event, item) => {
    item.setSaveDialogOptions({
      title: 'Save FrameLab output',
      defaultPath: item.getFilename(),
    });
    item.once('done', (_event, state) => {
      if (state === 'interrupted')
        dialog.showErrorBox(
          'Could not save output',
          'The file could not be saved. Try exporting again.',
        );
    });
  });
  const command = (name) => window?.webContents.send('menu-command', name);
  // Handle the standard preferences shortcut before renderer text/edit handlers.
  window.webContents.on('before-input-event', (event, input) => {
    if (
      process.platform === 'darwin' &&
      input.type === 'keyDown' &&
      input.meta &&
      !input.control &&
      !input.alt &&
      !input.shift &&
      input.key === ','
    ) {
      event.preventDefault();
      command('settings');
    }
  });
  const syncViewMenu = ({ theme, showFilmRoll }) => {
    nativeTheme.themeSource = theme === 'light' ? 'light' : 'dark';
    const menu = Menu.getApplicationMenu();
    const themeItem = menu?.getMenuItemById(`theme-${theme}`);
    if (themeItem) themeItem.checked = true;
    const filmRollItem = menu?.getMenuItemById('view-film-roll');
    if (filmRollItem) filmRollItem.checked = showFilmRoll;
  };
  const saveMenuPreference = async (patch, title) => {
    try {
      const result = await configuration.update(patch);
      syncViewMenu(result.config);
      if (!window.isDestroyed()) {
        window.webContents.send('configuration-changed', result);
      }
    } catch {
      const { config, warning } = configuration.snapshot();
      syncViewMenu(config);
      dialog.showErrorBox(
        title,
        warning ||
          'Check that the configuration file is writable and try again.',
      );
    }
  };
  const updateApplicationMenu = () => {
    const previous = Menu.getApplicationMenu();
    const recentPhotoNames = recentPhotos.map((pathname) =>
      path.basename(pathname),
    );
    const { theme, showFilmRoll } = configuration.snapshot().config;
    const menu = Menu.buildFromTemplate([
      {
        label: app.getName(),
        submenu: [
          { label: 'About FrameLab', click: () => command('about') },
          {
            label: 'Check for Updates…',
            click: () => command('check-updates'),
          },
          {
            id: 'app-settings',
            label: 'Settings…',
            ...(process.platform === 'darwin' ? { accelerator: 'Cmd+,' } : {}),
            click: () => command('settings'),
          },
          { type: 'separator' },
          { role: 'hide' },
          { role: 'hideOthers' },
          { role: 'unhide' },
          { type: 'separator' },
          { role: 'quit' },
        ],
      },
      {
        label: 'File',
        submenu: [
          {
            label: 'Open photos…',
            accelerator: 'CmdOrCtrl+O',
            click: () => command('open'),
          },
          {
            label: 'Open Recent',
            submenu: [
              ...recentPhotos.map((pathname, index) => ({
                label: (recentPhotoNames.indexOf(recentPhotoNames[index]) ===
                recentPhotoNames.lastIndexOf(recentPhotoNames[index])
                  ? recentPhotoNames[index]
                  : `${recentPhotoNames[index]} (${path.dirname(pathname)})`
                ).replaceAll('&', '&&'),
                toolTip: pathname,
                click: () => {
                  if (
                    !editCommandsReady ||
                    closePending ||
                    window.webContents.isCrashed()
                  )
                    return;
                  openedFromRecent.add(pathname);
                  window.webContents.send('open-recent-photo', pathname);
                },
              })),
              ...(recentPhotos.length ? [{ type: 'separator' }] : []),
              {
                label: 'Clear Recent',
                enabled: recentPhotos.length > 0,
                click: () => {
                  try {
                    setRecentPhotos([]);
                  } catch {
                    dialog.showErrorBox(
                      'Could not clear recent photos',
                      'Check that FrameLab can write to its profile folder and try again.',
                    );
                  }
                },
              },
            ],
          },
          {
            id: 'save-photo-edits',
            label: 'Save edits',
            accelerator: 'CmdOrCtrl+S',
            enabled: false,
            click: () => command('save-edits'),
          },
          {
            id: 'save-all-photo-edits',
            label: 'Save all edits',
            accelerator: 'CmdOrCtrl+Shift+S',
            enabled: false,
            click: () => command('save-all-edits'),
          },
          {
            id: 'import-photo-edits',
            label: 'Import edits…',
            enabled: false,
            click: () => command('import-edits'),
          },
          {
            id: 'export-photo-edits',
            label: 'Export edits…',
            enabled: false,
            click: () => command('export-edits'),
          },
          {
            label: 'Export…',
            accelerator: 'CmdOrCtrl+Shift+E',
            click: () => command('export'),
          },
          { type: 'separator' },
          { role: 'close' },
        ],
      },
      {
        label: 'Edit',
        submenu: [
          {
            id: 'edit-undo',
            label: 'Undo',
            enabled: false,
            accelerator: 'CmdOrCtrl+Z',
            click: () => command('undo'),
          },
          {
            id: 'edit-redo',
            label: 'Redo',
            enabled: false,
            accelerator: 'CmdOrCtrl+Shift+Z',
            click: () => command('redo'),
          },
          ...(process.platform === 'darwin'
            ? []
            : [
                {
                  id: 'edit-redo-alternate',
                  enabled: false,
                  label: 'Redo',
                  visible: false,
                  accelerator: 'Ctrl+Y',
                  click: () => command('redo'),
                },
              ]),
          { type: 'separator' },
          {
            id: 'clear-photo-edits',
            label: 'Clear all edits…',
            enabled: false,
            click: () => command('clear-edits'),
          },
          { type: 'separator' },
          { role: 'cut' },
          { role: 'copy' },
          { role: 'paste' },
          { role: 'selectAll' },
        ],
      },
      {
        label: 'View',
        submenu: [
          {
            id: 'view-film-roll',
            label: 'Show Film Roll',
            type: 'checkbox',
            checked: showFilmRoll,
            click: ({ checked }) =>
              void saveMenuPreference(
                { showFilmRoll: checked },
                'Could not change film roll visibility',
              ),
          },
        ],
      },
      {
        label: 'Appearance',
        submenu: themeOptions.map(({ value, label }) => ({
          id: `theme-${value}`,
          label,
          type: 'radio',
          checked: theme === value,
          click: () =>
            void saveMenuPreference({ theme: value }, 'Could not change theme'),
        })),
      },
      {
        label: 'Window',
        submenu: [
          { role: 'minimize' },
          { role: 'zoom' },
          { role: 'togglefullscreen' },
          { type: 'separator' },
          { role: 'front' },
        ],
      },
    ]);
    for (const id of [
      'save-photo-edits',
      'save-all-photo-edits',
      'import-photo-edits',
      'export-photo-edits',
      'clear-photo-edits',
      'edit-undo',
      'edit-redo',
      'edit-redo-alternate',
    ]) {
      const before = previous?.getMenuItemById(id);
      const after = menu.getMenuItemById(id);
      if (before && after) {
        after.enabled = before.enabled;
        after.label = before.label;
      }
    }
    Menu.setApplicationMenu(menu);
  };
  updateApplicationMenu();
  syncViewMenu(startupConfig);
  await window.loadURL(rendererUrl);
});
app.on('window-all-closed', () => app.quit());

// Packaged apps and built previews always load bundled renderer resources.
if (!devServerUrl && !fs.existsSync(rendererRoot))
  throw new Error('Build the web renderer before starting desktop.');
