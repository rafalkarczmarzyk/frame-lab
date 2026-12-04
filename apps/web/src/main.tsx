import { mountEditor } from '../../../packages/editor/src/mount';
import {
  browserPlatform,
  configurePlatform,
} from '../../../packages/editor/src/lib/platform';
import {
  applyTheme,
  readBrowserTheme,
} from '../../../packages/editor/src/lib/appearance';
import { webRaw } from './raw';

configurePlatform({ ...browserPlatform, ...webRaw });
applyTheme(readBrowserTheme());
mountEditor({ platform: 'web' });
