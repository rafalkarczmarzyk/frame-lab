import { z } from 'zod';

export const jpegPreviewSchema = z
  .string()
  .max(256 * 1024)
  .regex(/^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/u);
