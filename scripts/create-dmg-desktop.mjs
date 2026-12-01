import { verifyDesktopApp } from './tools-desktop.mjs';
import { applyFinderLayout } from './finder-layout.mjs';
import { execFileSync } from 'node:child_process';
import { cp, mkdir, mkdtemp, rename, rm, symlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

// Finder stores the layout and background reference in .DS_Store on the image.
// A private mount point avoids touching an already mounted FrameLab volume.
export async function createDesktopDmg(appDirectory) {
  const work = await mkdtemp(join(tmpdir(), 'framelab-dmg-'));
  const source = join(work, 'source');
  const mount = join(work, 'mount');
  const writable = join(work, 'layout.dmg');
  const output = resolve('release/FrameLab-macOS-arm64.dmg');
  const pending = join(work, 'FrameLab.dmg');
  let mounted = false;
  const run = (command, args) =>
    execFileSync(command, args, { stdio: 'inherit' });
  try {
    await mkdir(join(source, '.background'), { recursive: true });
    await mkdir(mount);
    // ditto preserves relative framework symlinks; fs.cp resolves them to
    // absolute paths by default. Do not carry host-specific extended attributes.
    run('ditto', [
      '--norsrc',
      '--noextattr',
      join(appDirectory, 'FrameLab.app'),
      join(source, 'FrameLab.app'),
    ]);
    verifyDesktopApp(join(source, 'FrameLab.app'));
    await symlink('/Applications', join(source, 'Applications'));
    await cp(
      'apps/desktop/installer/background.png',
      join(source, '.background', 'background.png'),
    );
    run('hdiutil', [
      'create',
      '-fs',
      'HFS+',
      '-volname',
      'FrameLab',
      '-srcfolder',
      source,
      '-format',
      'UDRW',
      writable,
    ]);
    run('hdiutil', [
      'attach',
      '-nobrowse',
      '-noautoopen',
      '-mountpoint',
      mount,
      writable,
    ]);
    mounted = true;
    // Pass the path as an argument, never interpolate it into AppleScript.
    await applyFinderLayout(() =>
      execFileSync(
        'osascript',
        [
          '-e',
          `
on run argv
  set volumeFolder to POSIX file (item 1 of argv) as alias
  tell application "Finder"
    set installerFolder to folder volumeFolder
    open installerFolder
    set installerWindow to container window of installerFolder
    set current view of installerWindow to icon view
    set toolbar visible of installerWindow to false
    set statusbar visible of installerWindow to false
    set bounds of installerWindow to {160, 120, 800, 520}
    set options to icon view options of installerWindow
    set arrangement of options to not arranged
    set icon size of options to 96
    set text size of options to 14
    set background picture of options to file ".background:background.png" of installerFolder
    set position of item "FrameLab.app" of installerFolder to {170, 210}
    set position of item "Applications" of installerFolder to {470, 210}
    update installerFolder without registering applications
    delay 2
    close installerWindow
  end tell
end run`,
          mount,
        ],
        { stdio: ['ignore', 'inherit', 'pipe'], timeout: 30_000 },
      ),
    );
    run('sync', []);
    run('hdiutil', ['detach', mount]);
    mounted = false;
    run('hdiutil', ['convert', writable, '-format', 'UDZO', '-o', pending]);
    run('hdiutil', ['verify', pending]);
    // Verify the actual app delivered by the compressed image, not just its source.
    run('hdiutil', [
      'attach',
      '-readonly',
      '-nobrowse',
      '-noautoopen',
      '-mountpoint',
      mount,
      pending,
    ]);
    mounted = true;
    verifyDesktopApp(join(mount, 'FrameLab.app'));
    run('hdiutil', ['detach', mount]);
    mounted = false;
    await rename(pending, output);
    console.log(`Created ${output}`);
  } finally {
    if (mounted) run('hdiutil', ['detach', mount]);
    await rm(work, { recursive: true, force: true });
  }
}
