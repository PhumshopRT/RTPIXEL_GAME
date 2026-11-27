import Phaser from 'phaser';
import { eventBus, type MenuId } from '../../core/EventBus';
import { createThaiText } from '../../core/ThaiText';
import { createNineSlicePanel } from '../Panel9Slice';

export type MakeModalBtn = (
  bx: number,
  by: number,
  bw: number,
  bh: number,
  label: string,
  variant: 'navy' | 'gold',
  onPress: () => void,
  textColor?: string,
) => void;

export interface ModalRenderContext {
  scene: Phaser.Scene;
  items: Phaser.GameObjects.GameObject[];
  mx: number;
  my: number;
  mw: number;
  mh: number;
  makeBtn: MakeModalBtn;
  reRender: (menu: MenuId) => void;
  closeAll: () => void;
}

/** Shared clickable 9-slice button factory with consistent padding and audio cue. */
export function makeModalButton(
  scene: Phaser.Scene,
  items: Phaser.GameObjects.GameObject[],
  bx: number,
  by: number,
  bw: number,
  bh: number,
  label: string,
  variant: 'navy' | 'gold',
  onPress: () => void,
  textColor?: string,
): void {
  const panel = createNineSlicePanel(scene, bx, by, bw, bh, {
    variant,
    onClick: () => {
      eventBus.emit('audio:play', { cue: 'ui_click' });
      onPress();
    },
  });
  const lbl = createThaiText(scene, bx + bw / 2, by + bh / 2, label, {
    preset: 'hud',
    fontSize: '12px',
    color: textColor ?? (variant === 'gold' ? '#19223d' : '#edf5ff'),
    wrapWidth: bw - 14,
    align: 'center',
  }).setOrigin(0.5);
  items.push(panel, lbl);
}
