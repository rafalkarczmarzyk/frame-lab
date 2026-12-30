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
const {
  mkdir,
  readFile,
  rename,
  rm,
  stat,
  writeFile,
} = require('node:fs/promises');
const { randomUUID } = require('node:crypto');
const {
  readProject,
  registerRollProjectIpc,
} = require('./roll-project-ipc.cjs');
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
const recentFilesLimit = 20;
const isPhotoPath = (pathname) =>
  typeof pathname === 'string' &&
  path.isAbsolute(pathname) &&
  /\.(?:png|jpe?g|crw|cr2|cr3|nef|nrw|arw|srf|sr2|raf|rw2|raw|rwl|orf|ori|pef|ptx|srw|dng|3fr|fff|iiq|x3f|erf|kdc|dcr|mrw|mos|mef|mdc|r3d|bay|cap|eip|gpr|obm|rwz)$/iu.test(
    pathname,
  );

function readRecentFiles() {
  try {
    const stored = JSON.parse(fs.readFileSync(recentPhotosFile, 'utf8'));
    if (Array.isArray(stored))
      return stored
        .flatMap((entry) => {
          if (isPhotoPath(entry))
            return [{ id: entry, kind: 'scan', openedAt: 0 }];
          if (
            typeof entry?.id === 'string' &&
            path.isAbsolute(entry.id) &&
            (entry.kind === 'roll' ||
              (entry.kind === 'scan' && isPhotoPath(entry.id))) &&
            Number.isFinite(entry.openedAt)
          )
            return [entry];
          return [];
        })
        .slice(0, recentFilesLimit);
  } catch (error) {
    if (error.code !== 'ENOENT')
      console.warn('Could not read recent files.', error.code);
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
  jpegPreviewSchema,
  parsePhotoEditFile,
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
  let recentFiles = readRecentFiles();
  const openedFromRecent = new Set();
  const setRecentFiles = (next) => {
    writeRecentPhotos(next);
    recentFiles = next;
    updateApplicationMenu();
    window?.webContents.send('recent-files-changed');
  };
  const pruneRecentFiles = async () => {
    const checked = await Promise.all(
      recentFiles.map(async (entry) => {
        try {
          return (await fs.promises.stat(entry.id)).isFile()
            ? undefined
            : entry;
        } catch (error) {
          return error.code === 'ENOENT' || error.code === 'ENOTDIR'
            ? entry
            : undefined;
        }
      }),
    );
    const missing = new Set(checked.filter(Boolean));
    const remaining = recentFiles.filter((entry) => !missing.has(entry));
    if (remaining.length === recentFiles.length) return;
    try {
      setRecentFiles(remaining);
    } catch (error) {
      console.warn('Could not remove unavailable recent files.', error.code);
    }
  };
  const rememberFile = (
    pathname,
    kind,
    previewKey,
    renamedFrom,
    openedRoll = false,
  ) => {
    const id = path.normalize(pathname);
    const now = Date.now();
    const existing = recentFiles.find(
      (entry) => entry.id === (renamedFrom ?? id),
    );
    try {
      setRecentFiles(
        [
          {
            id,
            kind,
            openedAt: now,
            previewKey,
            rollOpenedAt: openedRoll ? now : existing?.rollOpenedAt,
          },
          ...recentFiles.filter(
            (entry) => entry.id !== id && entry.id !== renamedFrom,
          ),
        ].slice(0, recentFilesLimit),
      );
    } catch (error) {
      console.warn('Could not save recent files.', error.code);
    }
  };
  const calibrationDirectory = path.join(dataDirectory, 'calibrations');
  function calibrationPath(event, name) {
    if (
      !trusted(event) ||
      typeof name !== 'string' ||
      !/^calibration-[a-zA-Z0-9-]{1,40}-[a-f0-9]{64}\.[a-z0-9]{1,8}$/u.test(
        name,
      )
    )
      throw Error('Invalid calibration file request.');
    return path.join(calibrationDirectory, name);
  }
  ipcMain.handle('calibration-file-write', async (event, name, bytes) => {
    const target = calibrationPath(event, name);
    if (
      !(bytes instanceof ArrayBuffer) ||
      !bytes.byteLength ||
      bytes.byteLength > photoLimits.MAX_FILE_BYTES
    )
      throw Error('Invalid calibration scan size.');
    await mkdir(calibrationDirectory, { recursive: true });
    const temporary = target + '.' + randomUUID() + '.tmp';
    try {
      await writeFile(temporary, Buffer.from(bytes), {
        flag: 'wx',
        mode: 0o600,
      });
      await rename(temporary, target);
    } finally {
      await rm(temporary, { force: true });
    }
  });
  ipcMain.handle('calibration-file-read', async (event, name) => {
    const target = calibrationPath(event, name);
    const info = await stat(target);
    if (!info.isFile() || info.size > photoLimits.MAX_FILE_BYTES)
      throw Error('Invalid calibration scan size.');
    return readFile(target);
  });
  ipcMain.handle('calibration-file-remove', async (event, name) => {
    await rm(calibrationPath(event, name), { force: true });
  });
  const rawAvailable = registerRawIpc(trusted, photoLimits);
  registerRollProjectIpc({
    ipcMain,
    dialog,
    trusted,
    getWindow: () => window,
    isPhotoPath,
    isSelectedRecentPhoto: (pathname) => openedFromRecent.has(pathname),
    isRecentRoll: (id) =>
      recentFiles.some((entry) => entry.id === id && entry.kind === 'roll'),
    rememberRoll: (pathname, projectId, renamedFrom, openedRoll) =>
      rememberFile(
        pathname,
        'roll',
        `roll:${projectId}`,
        renamedFrom && path.normalize(renamedFrom),
        openedRoll,
      ),
    projectDirectory: path.join(dataDirectory, 'Rolls'),
  });
  const photoEditRequest =
    (handler) =>
    (event, ...args) => {
      if (!trusted(event)) throw Error('Untrusted photo edit request.');
      return handler(event.sender.id, ...args);
    };
  const editStorage = () => configuration.snapshot().config.editStorage;
  const registerPhoto = async (owner, pathname, remember = true) => {
    const photo = await photoEditFiles.register(owner, pathname);
    if (remember) rememberFile(pathname, 'scan', `scan:path:${photo.identity}`);
    return photo;
  };
  ipcMain.handle('photo-edits-register', photoEditRequest(registerPhoto));
  ipcMain.handle('raw-available', (event) => trusted(event) && rawAvailable);
  ipcMain.handle(
    'recent-photo-register',
    photoEditRequest((owner, pathname, remember) => {
      if (!openedFromRecent.has(pathname))
        throw Error('This recent photo was not selected.');
      return registerPhoto(owner, pathname, remember);
    }),
  );
  ipcMain.handle(
    'recent-files-list',
    photoEditRequest(async () => {
      await pruneRecentFiles();
      return recentFiles.map((entry) => ({
        ...entry,
        name: path.basename(entry.id),
        location: path.dirname(entry.id),
      }));
    }),
  );
  ipcMain.handle(
    'recent-files-preview',
    photoEditRequest(async (owner, id) => {
      const entry = recentFiles.find((item) => item.id === id);
      if (!entry) return { frames: [] };
      if (entry.kind === 'roll') {
        const project = await readProject(entry.id);
        const previews = new Map(
          project.previewFit === 'contain' && Array.isArray(project.previews)
            ? project.previews.map((item) => [item?.frameId, item?.jpeg])
            : [],
        );
        return {
          frameCount: project.frames.length,
          rollColor: project.rollColor,
          rollName: project.name,
          frames: project.frames.map(({ id, source }) => {
            const jpeg = jpegPreviewSchema.safeParse(previews.get(id));
            return {
              id,
              name: source.name,
              src: jpeg.success ? jpeg.data : '',
            };
          }),
        };
      }
      const { token } = await photoEditFiles.register(owner, entry.id);
      try {
        const stored = await photoEditFiles.read(owner, token, editStorage());
        const edits = stored && parsePhotoEditFile(stored.source);
        const src =
          edits?.previewFit === 'contain' ? edits.previewJpeg : undefined;
        return src
          ? { frames: [{ name: path.basename(entry.id), src }] }
          : { frames: [], edits: edits?.edits };
      } finally {
        photoEditFiles.release(owner, token);
      }
    }),
  );
  ipcMain.handle(
    'recent-files-remove',
    photoEditRequest((_owner, id) => {
      setRecentFiles(
        id === undefined ? [] : recentFiles.filter((entry) => entry.id !== id),
      );
    }),
  );
  ipcMain.handle(
    'recent-photo-read',
    photoEditRequest(async (_owner, pathname) => {
      if (
        !recentFiles.some(
          (entry) => entry.id === pathname && entry.kind === 'scan',
        )
      )
        throw Error('This recent photo is unavailable.');
      openedFromRecent.add(pathname);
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
  if (process.platform !== 'darwin') {
    window.on('enter-full-screen', () => window.setMenuBarVisibility(false));
    window.on('leave-full-screen', () => window.setMenuBarVisibility(true));
  }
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
    const saveRoll = menu?.getMenuItemById('save-photo-edits');
    if (saveRoll) saveRoll.enabled = state.active;
    const clearEdits = menu?.getMenuItemById('clear-photo-edits');
    if (clearEdits) clearEdits.enabled = state.active;
    const importEdits = menu?.getMenuItemById('import-photo-edits');
    if (importEdits) importEdits.enabled = state.canImport === true;
    for (const id of ['film-roll-settings', 'close-film-roll']) {
      const item = menu?.getMenuItemById(id);
      if (item) item.enabled = state.roll === true;
    }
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
      url ===
        'https://github.com/rafalkarczmarzyk/frame-lab/blob/master/docs/USER_GUIDE.md' ||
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
            label: 'Create roll',
            accelerator: 'CmdOrCtrl+N',
            click: () => command('new-roll'),
          },
          {
            label: 'Open roll…',
            accelerator: 'CmdOrCtrl+O',
            click: () => command('open-roll'),
          },
          {
            label: 'Open Recent',
            submenu: [
              ...recentFiles.map(({ id }) => ({
                label: (recentFiles.some(
                  (entry) =>
                    entry.id !== id &&
                    path.basename(entry.id) === path.basename(id),
                )
                  ? `${path.basename(id)} (${path.dirname(id)})`
                  : path.basename(id)
                ).replaceAll('&', '&&'),
                toolTip: id,
                click: () => {
                  if (
                    !editCommandsReady ||
                    closePending ||
                    window.webContents.isCrashed()
                  )
                    return;
                  window.webContents.send('open-recent-file', id);
                },
              })),
              ...(recentFiles.length ? [{ type: 'separator' }] : []),
              {
                label: 'Clear Recent',
                enabled: recentFiles.length > 0,
                click: () => {
                  try {
                    setRecentFiles([]);
                  } catch {
                    dialog.showErrorBox(
                      'Could not clear recent files',
                      'Check that FrameLab can write to its profile folder and try again.',
                    );
                  }
                },
              },
            ],
          },
          {
            id: 'save-photo-edits',
            label: 'Save roll',
            accelerator: 'CmdOrCtrl+S',
            enabled: false,
            click: () => command('save-edits'),
          },
          {
            id: 'film-roll-settings',
            label: 'Roll settings…',
            enabled: false,
            click: () => command('roll-settings'),
          },
          {
            id: 'import-photo-edits',
            label: 'Import old geometry and metadata…',
            enabled: false,
            click: () => command('import-edits'),
          },
          {
            label: 'Export…',
            accelerator: 'CmdOrCtrl+Shift+E',
            click: () => command('export'),
          },
          { type: 'separator' },
          {
            id: 'close-film-roll',
            label: 'Close roll…',
            enabled: false,
            click: () => command('close-roll'),
          },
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
      'film-roll-settings',
      'close-film-roll',
      'save-photo-edits',
      'import-photo-edits',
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
