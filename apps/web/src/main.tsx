import { mountEditor } from '../../../packages/editor/src/mount';
import {
  browserPlatform,
  configurePlatform,
} from '../../../packages/editor/src/lib/platform';
import { webRaw } from './raw';

configurePlatform({ ...browserPlatform, ...webRaw });
mountEditor({ platform: 'web' });
