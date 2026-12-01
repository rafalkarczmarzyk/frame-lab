import { expect, it } from 'vitest';
import { exportName } from './render';
it('exports a distinct JPEG filename', () => {
  expect(exportName('photo.JPEG')).toBe('photo-framelab.jpg');
  expect(exportName('photo.png')).toBe('photo-framelab.jpg');
});

it('uses the selected extension for PNG output', () => {
  expect(exportName('photo.JPEG', 'png')).toBe('photo-framelab.png');
  expect(exportName('photo.PNG', 'png')).toBe('photo-framelab.png');
});
