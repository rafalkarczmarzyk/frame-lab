import type { Locator, Page } from '@playwright/test';
import type { Buffer } from 'node:buffer';

type Files = Parameters<Locator['setInputFiles']>[0];
type RollOptions = { name?: string; referencePath?: string };

export const landscape: string;
export const landscapeName: string;
export const portrait: string;
export const portraitName: string;
export const rawScan: string;
export function frames(page: Page): Locator;
export function frame(page: Page, name: string): Locator;
export function rollSetup(page: Page): Locator;
export function chooseFiles(
  page: Page,
  button: string,
  files: Files,
): Promise<void>;
export function openWebStart(page: Page): Promise<void>;
export function calibrateRoll(
  page: Page,
  referencePath?: string,
): Promise<void>;
export function createRoll(
  page: Page,
  files: Files,
  options?: RollOptions,
): Promise<void>;
export function openScanRoll(
  page: Page,
  files: Files,
  options?: RollOptions,
): Promise<void>;
export function readyFrame(page: Page, name: string): Promise<void>;
export function discardRoll(page: Page): Promise<void>;
export function checkPhotoWorkflow(
  page: Page,
  resize: () => Promise<unknown>,
  options?: { dispatchZoomKey?: boolean },
): Promise<void>;
export function prepareRawExport(
  page: Page,
  scanPath?: string,
): Promise<Locator>;
export function tiffExportButton(page: Page): Promise<Locator>;
export function verifyRawTiff(bytes: Buffer): void;
