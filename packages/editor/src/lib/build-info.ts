import { version } from '../../../../package.json';
declare const __FRAMELAB_BUILD__: {
  version: string;
  commit: string;
  dirty: boolean;
};
const info =
  typeof __FRAMELAB_BUILD__ === 'undefined'
    ? { version, commit: 'unknown', dirty: false }
    : __FRAMELAB_BUILD__;
export const appVersion = info.version;
export const appBuild = info.commit + (info.dirty ? '-dirty' : '');
export const appCopyright = '© 2026 Rafał Karczmarzyk';
