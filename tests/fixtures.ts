import { fileURLToPath } from 'node:url';

export const wildlifeFixture = {
  path: fileURLToPath(
    new URL('./fixtures/negative-scans/park-preview.jpg', import.meta.url),
  ),
  sha256: '730a4629ea3fbab46de28a58a6167c73d4d19c45e7135ada9a5d9eae7c4005e7',
  dimensions: { width: 2400, height: 1600 },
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
    new URL('./fixtures/negative-scans/park-vertical.jpg', import.meta.url),
  ),
  sha256: 'ac406e61cd92e7ec0132c5752f0dd74dc2dd05e10552065c22bda734c39693bc',
  dimensions: { width: 1600, height: 2400 },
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
    new URL('./fixtures/negative-scans/park-bright.jpg', import.meta.url),
  ),
  sha256: '7594b74d15ec6ad1208fb2791a11f2e95d17d642b174871db7563cbc1fcfed01',
  dimensions: { width: 2400, height: 1600 },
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
    new URL('./fixtures/negative-scans/park-detail.jpg', import.meta.url),
  ),
  sha256: 'fdb2f399351a3a276d11a99cf88f8b4116af79154ce7b18a0965d7b35ee73818',
  dimensions: { width: 2400, height: 1600 },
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
    new URL(
      './fixtures/negative-scans/park-stack-metadata.jpg',
      import.meta.url,
    ),
  ),
  sha256: 'accb2df5e3e557a05bc7e3bd0d8b23cc7a9f83d37ad4f8e08aa42404074017fb',
  dimensions: { width: 2400, height: 1626 },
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
    new URL('./fixtures/negative-scans/avenue-dark.jpg', import.meta.url),
  ),
  sha256: '685b1ca3312f57c769bf413a67b1fa9f086c096d5c5362d24c772a9df36553d4',
  dimensions: { width: 1600, height: 2400 },
  expectedExif: {
    Model: 'Canon EOS RP',
    LensModel: 'RF24-105mm F4 L IS USM',
    ExposureTime: '3.2',
    FNumber: 'f/4.0',
    ISOSpeedRatings: '2000',
  },
} as const;

export const xmpPortraitFixture = {
  path: fileURLToPath(
    new URL('./fixtures/negative-scans/avenue-xmp.jpg', import.meta.url),
  ),
  sha256: '475e05753e6e4b57549f413c6b97c9da1e3ce26d99cd1d452356a1ff2bed5257',
  dimensions: { width: 1600, height: 2400 },
} as const;
