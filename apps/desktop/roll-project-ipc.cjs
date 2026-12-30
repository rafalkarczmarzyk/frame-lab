const path = require('node:path');
const fs = require('node:fs/promises');
const { COPYFILE_EXCL } = require('node:fs').constants;
const { randomUUID } = require('node:crypto');

const projectLimit = 8 * 1024 * 1024;
const scanLimit = 100_000_000;
const extension = '.framelab-roll.json';
const legacyExtension = '.framelab-roll';
const projectFilters = [
  { name: 'FrameLab roll (JSON)', extensions: ['json', 'framelab-roll'] },
];

function isProjectName(name) {
  const lower = name.toLowerCase();
  return lower.endsWith('.json') || lower.endsWith(legacyExtension);
}

function inside(directory, filename) {
  const relative = path.relative(directory, filename);
  return (
    relative !== '' &&
    !path.isAbsolute(relative) &&
    relative !== '..' &&
    !relative.startsWith('..' + path.sep)
  );
}

function parseProject(source) {
  if (typeof source !== 'string' || Buffer.byteLength(source) > projectLimit)
    throw Error('This project exceeds 8 MiB.');
  const project = JSON.parse(source);
  if (
    project?.type !== 'framelab-roll' ||
    (project.version !== 1 && project.version !== 2) ||
    typeof project.id !== 'string' ||
    !project.id ||
    !Array.isArray(project.frames) ||
    project.frames.length > 10_000 ||
    project.frames.some(
      (frame) => !frame || typeof frame.id !== 'string' || !frame.source,
    )
  )
    throw Error('Invalid FrameLab roll.');
  return project;
}

async function readExact(handle, buffer) {
  let offset = 0;
  while (offset < buffer.byteLength) {
    const { bytesRead } = await handle.read(
      buffer,
      offset,
      buffer.byteLength - offset,
      offset,
    );
    if (!bytesRead)
      throw Error('The file changed while FrameLab was reading it.');
    offset += bytesRead;
  }
  return buffer;
}

async function readProject(projectPath) {
  if (
    typeof projectPath !== 'string' ||
    !path.isAbsolute(projectPath) ||
    !isProjectName(projectPath)
  )
    throw Error('Choose a FrameLab roll file.');
  const handle = await fs.open(projectPath, 'r');
  try {
    const stat = await handle.stat();
    if (!stat.isFile() || stat.size > projectLimit)
      throw Error('Invalid roll file.');
    const buffer = await readExact(handle, Buffer.alloc(stat.size));
    return parseProject(buffer.toString('utf8'));
  } finally {
    await handle.close();
  }
}

async function locate(directory, source, isPhotoPath, allowLocal = false) {
  if (
    typeof source.name !== 'string' ||
    !Number.isSafeInteger(source.size) ||
    source.size <= 0 ||
    source.size > scanLimit
  )
    return;
  const relative =
    typeof source.relativePath === 'string'
      ? source.relativePath.split('/')
      : [];
  const relativeTarget =
    relative.length &&
    relative.every(
      (part) => part && part !== '.' && part !== '..' && !/[:\\]/u.test(part),
    )
      ? path.join(directory, ...relative)
      : undefined;
  const localTarget =
    allowLocal && isPhotoPath(source.localPath) ? source.localPath : undefined;
  for (const [candidate, local] of [
    [relativeTarget, false],
    [localTarget, true],
  ]) {
    if (!candidate) continue;
    const target = await fs.realpath(candidate).catch(() => undefined);
    if (
      !target ||
      (!local && !inside(directory, target)) ||
      !isPhotoPath(target) ||
      path.basename(target) !== source.name
    )
      continue;
    const stat = await fs.stat(target).catch(() => undefined);
    if (
      stat?.isFile() &&
      stat.size === source.size &&
      Math.trunc(stat.mtimeMs) === source.lastModified
    )
      return { target, stat };
  }
}

function registerRollProjectIpc({
  ipcMain,
  dialog,
  trusted,
  getWindow,
  isPhotoPath,
  isSelectedRecentPhoto,
  isRecentRoll,
  rememberRoll,
  projectDirectory,
}) {
  const opened = new Map();
  const destinations = new Map();
  const projectKey = (event, id) => JSON.stringify([event.sender.id, id]);
  const projectPathFor = (event, pathname, token) => {
    if (!token) return pathname;
    const project = opened.get(token);
    if (project?.owner !== event.sender.id)
      throw Error('This project is unavailable.');
    return project.pathname;
  };
  const projectManifest = (project) => ({
    id: project.id,
    frames: project.frames,
  });
  const manifestFor = (pathname, token) =>
    opened.get(token)?.manifest ?? readProject(pathname);
  const isManagedDirectory = async (directory) =>
    directory === (await fs.realpath(projectDirectory).catch(() => undefined));
  ipcMain.handle(
    'roll-project-open',
    async (event, recentId, previewOnly = false) => {
      if (!trusted(event)) throw Error('Invalid project open request.');
      let pathname;
      if (recentId !== undefined) {
        if (!isRecentRoll(recentId))
          throw Error('This recent roll is unavailable.');
        pathname = recentId;
      } else {
        await fs.mkdir(projectDirectory, { recursive: true });
        const { canceled, filePaths } = await dialog.showOpenDialog(
          getWindow(),
          {
            title: 'Open roll',
            defaultPath: projectDirectory,
            filters: projectFilters,
            properties: ['openFile'],
          },
        );
        if (canceled) return undefined;
        pathname = filePaths[0];
      }
      if (!pathname) return undefined;
      const project = await readProject(pathname);
      if (!previewOnly)
        destinations.set(projectKey(event, project.id), pathname);
      const token = randomUUID();
      opened.set(token, {
        owner: event.sender.id,
        pathname,
        previewOnly,
        manifest: projectManifest(project),
      });
      return {
        token,
        name: path.basename(pathname),
        document: JSON.stringify(project),
      };
    },
  );

  ipcMain.handle('roll-project-remember', async (event, pathname, token) => {
    if (!trusted(event)) throw Error('Invalid recent roll request.');
    const projectPath = projectPathFor(event, pathname, token);
    if (!projectPath) return;
    const project = await manifestFor(projectPath, token);
    rememberRoll(projectPath, project.id, undefined, true);
  });

  ipcMain.handle('roll-project-save', async (event, name, source, paths) => {
    if (
      !trusted(event) ||
      typeof name !== 'string' ||
      name.length > 240 ||
      path.basename(name) !== name ||
      !name.endsWith(extension) ||
      !Array.isArray(paths) ||
      paths.length > 10_000
    )
      throw Error('Invalid project save request.');
    const project = parseProject(source);
    const sources = new Map(paths.map((entry) => [entry.id, entry]));
    const key = projectKey(event, project.id);
    const sourceProjects = new Map();
    const sourceManifest = (pathname, token) => {
      if (!sourceProjects.has(pathname))
        sourceProjects.set(pathname, manifestFor(pathname, token));
      return sourceProjects.get(pathname);
    };
    let target = destinations.get(key);
    let renameFrom;
    if (target) {
      const existing = await readProject(target).catch((error) => {
        if (error.code !== 'ENOENT') throw error;
      });
      if (existing && existing.id !== project.id)
        throw Error('This file now belongs to a different film roll.');
      if (existing && existing.name !== project.name) {
        const renamed = path.join(path.dirname(target), name);
        if (renamed !== target) {
          renameFrom = target;
          target = renamed;
        }
      }
    } else {
      await fs.mkdir(projectDirectory, { recursive: true });
      const { canceled, filePath } = await dialog.showSaveDialog(getWindow(), {
        title: 'Save roll',
        defaultPath: path.join(projectDirectory, name),
        filters: [projectFilters[0]],
      });
      if (canceled || !filePath) return 'cancelled';
      target = isProjectName(filePath) ? filePath : filePath + extension;
    }
    const directory = await fs.realpath(path.dirname(target));
    const managed = await isManagedDirectory(directory);
    for (const frame of project.frames) {
      const source = sources.get(frame.id);
      delete frame.source.localPath;
      if (!source) continue;
      let real;
      if (
        typeof source.filename === 'string' &&
        path.isAbsolute(source.filename)
      ) {
        real = await fs.realpath(source.filename).catch(() => undefined);
      } else if (isSelectedRecentPhoto(source.recentPath)) {
        real = await fs.realpath(source.recentPath).catch(() => undefined);
      } else if (
        (typeof source.projectPath === 'string' ||
          typeof source.projectToken === 'string') &&
        typeof source.frameId === 'string'
      ) {
        real = await (async () => {
          const previousPath = projectPathFor(
            event,
            source.projectPath,
            source.projectToken,
          );
          const previous = await sourceManifest(
            previousPath,
            source.projectToken,
          );
          const linked = previous.frames.find(
            ({ id }) => id === source.frameId,
          );
          if (!linked) return;
          const previousDirectory = await fs.realpath(
            path.dirname(previousPath),
          );
          return (
            await locate(
              previousDirectory,
              linked.source,
              isPhotoPath,
              await isManagedDirectory(previousDirectory),
            )
          )?.target;
        })().catch(() => undefined);
      } else continue;
      if (
        real &&
        managed &&
        isPhotoPath(real) &&
        path.basename(real) === frame.source.name
      )
        frame.source.localPath = real;
      if (
        real &&
        inside(directory, real) &&
        path.basename(real) === frame.source.name
      )
        frame.source.relativePath = path
          .relative(directory, real)
          .split(path.sep)
          .join('/');
      else delete frame.source.relativePath;
    }
    const document = JSON.stringify(project, null, 2) + '\n';
    if (Buffer.byteLength(document) > projectLimit)
      throw Error('This project exceeds 8 MiB.');
    const temporary = target + '.' + randomUUID() + '.tmp';
    try {
      await fs.writeFile(temporary, document, { flag: 'wx' });
      if (renameFrom) {
        let copied = false;
        try {
          await fs.copyFile(temporary, target, COPYFILE_EXCL);
          copied = true;
        } catch (error) {
          if (error.code !== 'EEXIST') throw error;
          const [original, collision, entries] = await Promise.all([
            fs.stat(renameFrom),
            fs.stat(target),
            fs.readdir(directory),
          ]);
          if (
            renameFrom.toLowerCase() !== target.toLowerCase() ||
            original.dev !== collision.dev ||
            original.ino !== collision.ino ||
            (entries.includes(path.basename(renameFrom)) &&
              entries.includes(path.basename(target)))
          )
            throw Error('A file with the new roll name already exists.', {
              cause: error,
            });
          await fs.rename(renameFrom, target);
          try {
            await fs.rename(temporary, target);
          } catch (writeError) {
            await fs.rename(target, renameFrom).catch(() => {});
            throw writeError;
          }
        }
        if (copied) {
          try {
            await fs.unlink(renameFrom);
          } catch (error) {
            if (error.code !== 'ENOENT') {
              await fs.unlink(target).catch(() => {});
              throw error;
            }
          }
        }
        for (const [destinationKey, pathname] of destinations) {
          if (pathname === renameFrom) destinations.set(destinationKey, target);
        }
        for (const entry of opened.values()) {
          if (entry.pathname === renameFrom) entry.pathname = target;
        }
      } else {
        await fs.rename(temporary, target);
      }
      destinations.set(key, target);
      for (const entry of opened.values()) {
        if (entry.pathname === target)
          entry.manifest = projectManifest(project);
      }
      rememberRoll(target, project.id, renameFrom);
      return 'saved';
    } finally {
      await fs.rm(temporary, { force: true }).catch(() => {});
    }
  });

  ipcMain.handle('roll-project-locate', async (event, pathname, token) => {
    if (!trusted(event)) throw Error('Invalid project lookup request.');
    const projectPath = projectPathFor(event, pathname, token);
    const project = await manifestFor(projectPath, token);
    if (!token || !opened.get(token)?.previewOnly)
      destinations.set(projectKey(event, project.id), projectPath);
    const directory = await fs.realpath(path.dirname(projectPath));
    const ids = [];
    const managed = await isManagedDirectory(directory);
    const batchSize = 16;
    for (let offset = 0; offset < project.frames.length; offset += batchSize) {
      const batch = project.frames.slice(offset, offset + batchSize);
      const found = await Promise.all(
        batch.map(async (frame) =>
          (await locate(directory, frame.source, isPhotoPath, managed))
            ? frame.id
            : undefined,
        ),
      );
      ids.push(...found.filter(Boolean));
    }
    return ids;
  });

  ipcMain.handle(
    'roll-project-read-scan',
    async (event, pathname, id, token) => {
      if (!trusted(event) || typeof id !== 'string')
        throw Error('Invalid scan request.');
      const projectPath = projectPathFor(event, pathname, token);
      const project = await manifestFor(projectPath, token);
      const frame = project.frames.find((entry) => entry.id === id);
      if (!frame) throw Error('Source scan unavailable.');
      const directory = await fs.realpath(path.dirname(projectPath));
      const found = await locate(
        directory,
        frame.source,
        isPhotoPath,
        await isManagedDirectory(directory),
      );
      if (!found)
        throw Error('Source scan unavailable. Locate the scan again.');
      const handle = await fs.open(found.target, 'r');
      try {
        const stat = await handle.stat();
        if (
          !stat.isFile() ||
          stat.size !== found.stat.size ||
          stat.mtimeMs !== found.stat.mtimeMs ||
          stat.ino !== found.stat.ino ||
          stat.dev !== found.stat.dev
        )
          throw Error('Source scan changed. Locate it again.');
        const bytes = await readExact(handle, new Uint8Array(stat.size));
        return {
          bytes,
          name: frame.source.name,
          lastModified: frame.source.lastModified,
        };
      } finally {
        await handle.close();
      }
    },
  );
}

module.exports = { readProject, registerRollProjectIpc };
