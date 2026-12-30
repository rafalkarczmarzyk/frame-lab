const { app, ipcMain, nativeImage } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const { mkdtemp, readFile, rm, writeFile } = require('node:fs/promises');
const { execFile } = require('node:child_process');
const { randomUUID } = require('node:crypto');
const runFile = require('node:util').promisify(execFile);

const rawChunkBytes = 8 * 1024 * 1024;

function registerRawIpc(
  trusted,
  {
    MAX_FILE_BYTES: maxRawBytes,
    MAX_IMAGE_EDGE: maxEdge,
    MAX_IMAGE_PIXELS: maxPixels,
  },
) {
  async function decodeLibRawPreview(executable, source) {
    const { stdout } = await runFile(
      executable,
      ['-w', '-o', '1', '-Z', '-', source],
      { encoding: 'buffer', timeout: 60_000, maxBuffer: maxPixels * 3 + 1024 },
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
      width > maxEdge ||
      height > maxEdge ||
      pixels > maxPixels ||
      rgb.length !== pixels * 3
    )
      throw Error('Invalid LibRaw preview dimensions.');
    const bitmap = Buffer.allocUnsafe(pixels * 4);
    for (
      let input = 0, output = 0;
      input < rgb.length;
      input += 3, output += 4
    ) {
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
      bytes.byteLength <= maxRawBytes
    );
  }

  const decodedRawFiles = new Map();
  const rawDecodeRequests = new Map();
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
          width > maxEdge ||
          height > maxEdge ||
          width * height > maxPixels
        )
          return undefined;
        const flip = /^Image flip:\s+([0-7])\s*$/mu.exec(stdout);
        const shutter = /^Shutter:\s+(?:(1)\/)?(\d+(?:\.\d+)?)/mu.exec(stdout);
        const speed = shutter ? Number(shutter[2]) : undefined;
        return {
          width,
          height,
          flip: flip ? Number(flip[1]) : undefined,
          exposure: {
            camera: /^Normalized Make\/Model: =[^/]+\/([^=]+)=/mu
              .exec(stdout)?.[1]
              ?.trim(),
            lens: /^\s+Lens:[ \t]+([^\r\n]+)/mu.exec(stdout)?.[1]?.trim(),
            seconds: speed && (shutter?.[1] ? 1 / speed : speed),
            iso:
              Number(/^ISO speed:[ \t]+(\d+(?:\.\d+)?)/mu.exec(stdout)?.[1]) ||
              undefined,
            aperture:
              Number(
                /^Aperture:[ \t]+f\/(\d+(?:\.\d+)?)/mu.exec(stdout)?.[1],
              ) || undefined,
          },
        };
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
        if (!size || size > maxRawBytes) return undefined;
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
          width > maxEdge ||
          height > maxEdge ||
          width * height > maxPixels ||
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
        forRoll = false,
      ) => {
        if (
          !trusted(event) ||
          typeof forRoll !== 'boolean' ||
          (forRoll && !linear) ||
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
                ...(forRoll ? ['-c', '0', '-r', '1', '1', '1', '1'] : ['-w']),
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
                width > maxEdge ||
                height > maxEdge ||
                width * height > maxPixels ||
                stdout.length !== header[0].length + width * height * 6
              )
                throw Error(
                  'LibRaw returned an invalid full-resolution image.',
                );
            }
            if (fullResolution) {
              decodedRawFiles.clear();
              const id = randomUUID();
              decodedRawFiles.set(id, stdout);
              return {
                id,
                byteLength: stdout.length,
                chunkSize: rawChunkBytes,
              };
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
  return !!libraw || process.platform === 'darwin';
}

module.exports = { registerRawIpc };
