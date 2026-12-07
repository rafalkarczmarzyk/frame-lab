import { execFile } from 'node:child_process';
import {
  access,
  copyFile,
  cp,
  readFile,
  readdir,
  writeFile,
} from 'node:fs/promises';
import { dirname, join } from 'node:path';
import process from 'node:process';
import { promisify } from 'node:util';

const runFile = promisify(execFile);
const windowsRuntime = [
  'libraw.dll',
  'msvcp140.dll',
  'vcruntime140.dll',
  'vcruntime140_1.dll',
];
const linuxPackages = {
  'libjpeg.so.8': 'libjpeg-turbo8',
  'libjpeg.so.62': 'libjpeg62-turbo',
  'liblcms2.so.2': 'liblcms2-2',
  'libz.so.1': 'zlib1g',
};
const linuxSystemLibrary =
  /^(?:lib(?:c|m|pthread|dl|rt|stdc\+\+)|libgcc_s)\.so\.[0-9]+$/u;

async function stageWindowsRuntime(destination) {
  if (process.arch !== 'x64')
    throw Error('The Windows LibRaw distribution requires an x64 build host.');
  const programFiles = process.env['ProgramFiles(x86)'];
  if (!programFiles) throw Error('Cannot locate the Visual Studio Installer.');
  const { stdout } = await runFile(
    join(programFiles, 'Microsoft Visual Studio', 'Installer', 'vswhere.exe'),
    [
      '-latest',
      '-products',
      '*',
      '-requires',
      'Microsoft.VisualStudio.Component.VC.Redist.14.Latest',
      '-find',
      'VC\\Redist\\MSVC\\**\\x64\\Microsoft.VC*.CRT\\msvcp140.dll',
    ],
  );
  const [runtime] = stdout
    .trim()
    .split(/\r?\n/u)
    .filter(Boolean)
    .sort((left, right) =>
      right.localeCompare(left, undefined, { numeric: true }),
    );
  if (!runtime)
    throw Error(
      'Install the Visual Studio x64 C++ Redistributable build component.',
    );
  await Promise.all(
    windowsRuntime
      .slice(1)
      .map((name) =>
        copyFile(join(dirname(runtime), name), join(destination, name)),
      ),
  );
  await access(join(destination, windowsRuntime[0]));
  await writeFile(
    join(destination, 'MSVC-RUNTIME.txt'),
    'Microsoft Visual C++ Redistributable x64\n' +
      'https://learn.microsoft.com/cpp/windows/redistributing-visual-cpp-files\n',
  );
}

async function stageLinuxRuntime(destination) {
  const libraries = new Map();
  for (const name of ['dcraw_emu', 'raw-identify', 'simple_dcraw']) {
    const executable = join(destination, name);
    const { stdout } = await runFile('ldd', [executable]);
    for (const line of stdout.split('\n')) {
      if (!line.includes('=>')) continue;
      const [library, resolution] = line.split('=>').map((part) => part.trim());
      const path = resolution?.replace(/\s+\(0x[\da-f]+\)$/iu, '');
      if (!library || !path?.startsWith('/'))
        throw Error(`Unresolved LibRaw dependency: ${line.trim()}`);
      if (linuxSystemLibrary.test(library)) continue;
      if (!Object.hasOwn(linuxPackages, library))
        throw Error(`Unknown LibRaw dependency: ${library}`);
      libraries.set(library, path);
    }
    // Keep the bundled codec libraries isolated from Electron's loader paths.
    await runFile('patchelf', [
      '--force-rpath',
      '--set-rpath',
      '$ORIGIN',
      executable,
    ]);
  }
  if (
    ![...libraries.keys()].some((name) => name.startsWith('libjpeg.so.')) ||
    !libraries.has('liblcms2.so.2') ||
    !libraries.has('libz.so.1')
  )
    throw Error(
      'Build LibRaw with JPEG, Little CMS, and zlib before packaging.',
    );
  for (const [name, path] of libraries) {
    const license = linuxPackages[name];
    await copyFile(path, join(destination, name));
    await copyFile(
      join('/usr/share/doc', license, 'copyright'),
      join(destination, `${license}.copyright`),
    );
  }
}

export async function stageLibRawRuntime(source, destination) {
  await cp(source, destination, { recursive: true });
  if (process.platform === 'win32') await stageWindowsRuntime(destination);
  if (process.platform === 'linux') await stageLinuxRuntime(destination);
}

export async function verifyLibRawRuntime(source, destination) {
  for (const name of await readdir(source)) {
    const [expected, packaged] = await Promise.all([
      readFile(join(source, name)),
      readFile(join(destination, name)),
    ]);
    if (!expected.equals(packaged))
      throw Error(`Packaged LibRaw file differs: ${name}`);
  }
}
