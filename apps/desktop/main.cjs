const {
  app,
  BrowserWindow,
  nativeImage,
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
const { mkdtemp, readFile, rm, writeFile } = require('node:fs/promises');
const { execFile } = require('node:child_process');
const { randomUUID } = require('node:crypto');
const runFile = require('node:util').promisify(execFile);
const { requestUpdate } = require('./update-check.cjs');
const { startupWindowGeometry } = require('./window-geometry.cjs');
let systemFonts;
const decodedRawFiles = new Map();
const rawDecodeRequests = new Map();
const rawChunkBytes = 8 * 1024 * 1024;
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
async function decodeLibRawPreview(executable, source) {
  const { stdout } = await runFile(
    executable,
    ['-w', '-o', '1', '-Z', '-', source],
    { encoding: 'buffer', timeout: 60_000, maxBuffer: 150_001_024 },
  );
  const header = /^P6\n(\d+) (\d+)\n255\n/u.exec(
    stdout.toString('ascii', 0, 64),
  );
  if (!header) throw Error('Invalid LibRaw preview header.');
  const width = Number(header[1]);
  const height = Number(header[2]);
  const pixels = width * height;
  const rgb = stdout.subarray(header[0].length);
  if (
    width < 1 ||
    height < 1 ||
    width > 16_384 ||
    height > 16_384 ||
    pixels > 50_000_000 ||
    rgb.length !== pixels * 3
  )
    throw Error('Invalid LibRaw preview dimensions.');
  const bitmap = Buffer.allocUnsafe(pixels * 4);
  for (let input = 0, output = 0; input < rgb.length; input += 3, output += 4) {
    bitmap[output] = rgb[input + 2];
    bitmap[output + 1] = rgb[input + 1];
    bitmap[output + 2] = rgb[input];
    bitmap[output + 3] = 255;
  }
  const jpeg = nativeImage
    .createFromBitmap(bitmap, { width, height })
    .toJPEG(98);
  if (!jpeg.length) throw Error('Could not encode the LibRaw preview.');
  return Uint8Array.from(jpeg).buffer;
}
function validRawInput(bytes) {
  return (
    bytes instanceof ArrayBuffer &&
    bytes.byteLength >= 16 &&
    bytes.byteLength <= 100_000_000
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
  const rawExecutableSuffix = process.platform === 'win32' ? '.exe' : '';
  const libraw = app.isPackaged
    ? path.join(
        process.resourcesPath,
        'libraw',
        'dcraw_emu' + rawExecutableSuffix,
      )
    : process.env.FRAMELAB_LIBRAW;
  if (libraw || process.platform === 'darwin') {
    ipcMain.handle('photo-identify-raw', async (event, bytes) => {
      if (!trusted(event) || !validRawInput(bytes))
        throw Error('Invalid RAW file.');
      if (!libraw) return undefined;
      const directory = await mkdtemp(
        path.join(app.getPath('temp'), 'framelab-raw-'),
      );
      try {
        const source = path.join(directory, 'source.raw');
        await writeFile(source, Buffer.from(bytes));
        const { stdout } = await runFile(
          path.join(path.dirname(libraw), 'raw-identify' + rawExecutableSuffix),
          ['-v', source],
          { timeout: 10_000, maxBuffer: 128 * 1024 },
        );
        // LibRaw separates the label from the dimensions with spaces or tabs.
        // eslint-disable-next-line no-control-regex
        const match = /^Output size:[ 	]+(\d+) x (\d+)[ 	]*$/mu.exec(stdout);
        if (!match) return undefined;
        const width = Number(match[1]);
        const height = Number(match[2]);
        if (
          width < 1 ||
          height < 1 ||
          width > 16_384 ||
          height > 16_384 ||
          width * height > 50_000_000
        )
          return undefined;
        const flip = /^Image flip:\s+([0-7])\s*$/mu.exec(stdout);
        return { width, height, flip: flip ? Number(flip[1]) : undefined };
      } finally {
        await rm(directory, { recursive: true, force: true });
      }
    });
    ipcMain.handle('photo-extract-raw-preview', async (event, bytes) => {
      if (!trusted(event) || !validRawInput(bytes))
        throw Error('Invalid RAW file.');
      if (!libraw) return undefined;
      const directory = await mkdtemp(
        path.join(app.getPath('temp'), 'framelab-preview-'),
      );
      try {
        const source = path.join(directory, 'source.raw');
        await writeFile(source, Buffer.from(bytes));
        await runFile(
          path.join(path.dirname(libraw), 'simple_dcraw' + rawExecutableSuffix),
          ['-e', source],
          { timeout: 10_000, maxBuffer: 128 * 1024 },
        );
        const outputs = await fs.promises.readdir(directory);
        const output = outputs.find((name) =>
          /^source\.raw\.thumb\.(?:jpg|jxl|ppm|pgm)$/u.test(name),
        );
        if (!output) return undefined;
        const filename = path.join(directory, output);
        const { size } = await fs.promises.stat(filename);
        if (!size || size > 100_000_000) return undefined;
        const preview = await fs.promises.readFile(filename);
        if (output.endsWith('.jpg') || output.endsWith('.jxl')) {
          return {
            bytes: Uint8Array.from(preview).buffer,
            type: output.endsWith('.jpg') ? 'image/jpeg' : 'image/jxl',
          };
        }
        const header = /^P([56])\s+(\d+)\s+(\d+)\s+255\r?\n/u.exec(
          preview.toString('ascii', 0, 64),
        );
        if (!header) return undefined;
        const width = Number(header[2]);
        const height = Number(header[3]);
        const channels = header[1] === '6' ? 3 : 1;
        if (
          width < 1 ||
          height < 1 ||
          width > 16_384 ||
          height > 16_384 ||
          width * height > 50_000_000 ||
          preview.length !== header[0].length + width * height * channels
        )
          return undefined;
        return {
          width,
          height,
          bytes: Uint8Array.from(preview.subarray(header[0].length)).buffer,
        };
      } finally {
        await rm(directory, { recursive: true, force: true });
      }
    });
    ipcMain.handle(
      'photo-decode-raw',
      async (
        event,
        bytes,
        linear = false,
        fullResolution = false,
        requestId,
      ) => {
        if (
          !trusted(event) ||
          typeof linear !== 'boolean' ||
          typeof fullResolution !== 'boolean' ||
          (fullResolution && !linear) ||
          (linear &&
            (typeof requestId !== 'string' ||
              !/^[0-9a-f-]{36}$/u.test(requestId) ||
              rawDecodeRequests.has(requestId))) ||
          !validRawInput(bytes)
        )
          throw Error('Invalid RAW file.');
        const controller = linear ? new AbortController() : undefined;
        if (controller) rawDecodeRequests.set(requestId, controller);
        const signal = controller?.signal;
        let directory;
        try {
          directory = await mkdtemp(
            path.join(app.getPath('temp'), 'framelab-raw-'),
          );
          const source = path.join(directory, 'source.raw');
          const output = path.join(directory, 'preview.png');
          await writeFile(source, Buffer.from(bytes), { signal });
          signal?.throwIfAborted();
          if (linear) {
            if (!libraw) throw Error('LibRaw is unavailable.');
            const { stdout } = await runFile(
              libraw,
              [
                '-4',
                '-w',
                '-o',
                // Preserve camera channels for negative inversion. The sRGB
                // transform can clip blue in scans with an orange film mask.
                '0',
                ...(fullResolution ? [] : ['-h']),
                '-Z',
                '-',
                source,
              ],
              {
                encoding: 'buffer',
                timeout: 120_000,
                signal,
                maxBuffer: fullResolution ? 320_001_024 : 80_001_024,
              },
            );
            signal.throwIfAborted();
            if (fullResolution) {
              const header = /^P6\n(\d+) (\d+)\n65535\n/u.exec(
                stdout.toString('ascii', 0, 64),
              );
              const width = Number(header?.[1]);
              const height = Number(header?.[2]);
              if (
                !header ||
                !Number.isSafeInteger(width) ||
                !Number.isSafeInteger(height) ||
                width > 16_384 ||
                height > 16_384 ||
                width * height > 50_000_000 ||
                stdout.length !== header[0].length + width * height * 6
              )
                throw Error(
                  'LibRaw returned an invalid full-resolution image.',
                );
            }
            if (fullResolution) {
              decodedRawFiles.clear();
              const id = require('node:crypto').randomUUID();
              decodedRawFiles.set(id, stdout);
              return { id, byteLength: stdout.length };
            }
            return Uint8Array.from(stdout).buffer;
          }
          if (libraw) {
            try {
              return await decodeLibRawPreview(libraw, source);
            } catch (error) {
              if (process.platform !== 'darwin') throw error;
              console.warn(
                'LibRaw preview failed; falling back to macOS RAW.',
                error.message,
              );
            }
          }
          if (Buffer.from(bytes, 4, 8).toString('ascii') !== 'ftypcrx ')
            throw Error('LibRaw could not decode this RAW file.');
          await runFile(
            '/usr/bin/sips',
            ['-s', 'format', 'png', source, '--out', output],
            {
              timeout: 60_000,
            },
          );
          const preview = await readFile(output);
          return Uint8Array.from(preview).buffer;
        } finally {
          if (controller) rawDecodeRequests.delete(requestId);
          if (directory) await rm(directory, { recursive: true, force: true });
        }
      },
    );
    ipcMain.handle('photo-cancel-raw-decode', (event, requestId) => {
      if (!trusted(event) || typeof requestId !== 'string')
        throw Error('Invalid RAW cancellation request.');
      rawDecodeRequests.get(requestId)?.abort();
    });
    ipcMain.handle('photo-read-raw-linear-chunk', (event, id, offset) => {
      if (
        !trusted(event) ||
        typeof id !== 'string' ||
        !Number.isSafeInteger(offset) ||
        offset < 0 ||
        offset % rawChunkBytes !== 0
      )
        throw Error('Invalid decoded RAW chunk request.');
      const source = decodedRawFiles.get(id);
      if (!source || offset >= source.length)
        throw Error('The decoded RAW export has expired.');
      const chunk = source.subarray(offset, offset + rawChunkBytes);
      return Uint8Array.from(chunk).buffer;
    });
    ipcMain.handle('photo-release-raw-linear', (event, id) => {
      if (!trusted(event) || typeof id !== 'string')
        throw Error('Invalid decoded RAW release request.');
      decodedRawFiles.delete(id);
    });
  }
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
  ipcMain.handle(
    'raw-available',
    (event) => trusted(event) && (!!libraw || process.platform === 'darwin'),
  );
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
        if (!info.isFile() || info.size === 0 || info.size > 100_000_000)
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
  ipcMain.handle('system-fonts-read', async (event) => {
    if (!trusted(event)) throw Error('Untrusted font request.');
    if (process.platform === 'darwin') {
      systemFonts ??= runFile(
        '/usr/bin/osascript',
        [
          '-l',
          'JavaScript',
          '-e',
          `
        ObjC.import('AppKit');
        var manager = $.NSFontManager.sharedFontManager;
        var result = [];
        ObjC.deepUnwrap(manager.availableFontFamilies).forEach(function(family) {
          (ObjC.deepUnwrap(manager.availableMembersOfFontFamily(family)) || []).forEach(function(member) {
            result.push({ family: family, postscriptName: member[0], style: member[1],
              nativeWeight: member[2], bold: !!(member[3] & 2), italic: !!(member[3] & 1) });
          });
        });
        JSON.stringify(result);
      `,
        ],
        { timeout: 15000, maxBuffer: 5 * 1024 * 1024 },
      ).then(({ stdout }) => JSON.parse(stdout));
      return systemFonts;
    }
    return window.webContents.executeJavaScript(
      `window.queryLocalFonts().then(fonts => fonts.map(({ family, style, postscriptName }) => ({ family, style, postscriptName })))`,
      true,
    );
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
