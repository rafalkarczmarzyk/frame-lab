import { fileURLToPath } from 'node:url';

export const wildlifeFixture = {
  path: fileURLToPath(
    new URL('./fixtures/synthetic-landscape.jpg', import.meta.url),
  ),
  sha256: '0fa1ca8e56efe4dee76745ac8c6482847e7fafdf510bff9c803ebd31162dab2b',
  dimensions: { width: 5964, height: 3976 },
  expectedExif: {
    Model: 'Canon EOS R6m2',
    LensModel: 'RF100-500mm F4.5-7.1 L IS USM + EXTENDER RF1.4x',
    ExposureTime: '1/1600',
    FNumber: 'f/10',
    ISOSpeedRatings: '20000',
  },
} as const;

export const portraitFixture = {
  path: fileURLToPath(
    new URL('./fixtures/synthetic-portrait.jpg', import.meta.url),
  ),
  sha256: 'bc803cfafe10d8c53eb7cfbe497a9b0fe6323ae9636e52c628a97f0c95ebcba3',
  dimensions: { width: 4000, height: 6000 },
  expectedExif: {
    Model: 'Canon EOS R6m2',
    LensModel: 'RF200-800mm F6.3-9 IS USM + EXTENDER RF1.4x',
    ExposureTime: '1/1250',
    FNumber: 'f/13',
    ISOSpeedRatings: '1000',
  },
} as const;

export const brightBackgroundFixture = {
  path: fileURLToPath(
    new URL('./fixtures/synthetic-bright.jpg', import.meta.url),
  ),
  sha256: 'ac89a4757ec27c1df316f66b950ccb28999fbb72b746c0c4020d66b4afedf1e2',
  dimensions: { width: 3232, height: 2155 },
  expectedExif: {
    Model: 'Canon EOS R6m2',
    LensModel: 'RF200-800mm F6.3-9 IS USM',
    ExposureTime: '1/3200',
    FNumber: 'f/10.0',
    ISOSpeedRatings: '1600',
  },
} as const;

export const macroFixture = {
  path: fileURLToPath(
    new URL('./fixtures/synthetic-detail.jpg', import.meta.url),
  ),
  sha256: '4a3eb840801c26040559cc73d848ba1a0dab262569e4bfc7d22505e54a848694',
  dimensions: { width: 3908, height: 2605 },
  expectedExif: {
    Model: 'Canon EOS R6m2',
    LensModel: 'RF100mm F2.8 L MACRO IS USM',
    ExposureTime: '1/100',
    FNumber: 'f/8.0',
    ISOSpeedRatings: '800',
  },
} as const;

export const heliconFixture = {
  path: fileURLToPath(
    new URL('./fixtures/synthetic-stack.jpg', import.meta.url),
  ),
  sha256: 'ad4c4c684521b694312811330ad0622b966ca76a91b2ce880efd0baa883d2844',
  dimensions: { width: 4835, height: 3275 },
  expectedExif: {
    Model: 'Canon EOS R6m2',
    LensModel: 'RF100mm F2.8 L MACRO IS USM',
    ExposureTime: '1/250',
    FNumber: 'f/9.0',
    ISOSpeedRatings: '400',
    UserComment: 'Stacked from 15 images. Method=A (R=8,S=4)',
  },
} as const;

export const nightFixture = {
  path: fileURLToPath(
    new URL('./fixtures/synthetic-dark.jpg', import.meta.url),
  ),
  sha256: 'abd6062a197945c5217bb6d3bfc50b1aa7be00692a81252be1d870e12813bb03',
  dimensions: { width: 3856, height: 5784 },
  expectedExif: {
    Model: 'Canon EOS RP',
    LensModel: 'RF24-105mm F4 L IS USM',
    ExposureTime: '3.2',
    FNumber: 'f/4.0',
    ISOSpeedRatings: '2000',
  },
} as const;

export const xmpPortraitFixture = {
  path: fileURLToPath(new URL('./fixtures/synthetic-xmp.jpg', import.meta.url)),
  sha256: 'd256678d0fe77661761a42fc9d2e2272190d8f85fefd784f71c313c54c6acca8',
  dimensions: { width: 4000, height: 6000 },
} as const;
