import type { RollConversion } from '../../../../core/src/roll-development';
import type { RollProjectFrame } from '../../../../core/src/roll-project';

export type ConfirmedFrame = {
  conversion: RollConversion;
  frame: RollProjectFrame;
};

const confirmed = new WeakMap<File, ConfirmedFrame>();

export function confirmRollFrame(file: File, entry: ConfirmedFrame) {
  confirmed.set(file, entry);
}

export function confirmedRollFrame(file: File | undefined) {
  return file ? confirmed.get(file) : undefined;
}
