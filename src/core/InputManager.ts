import { eventBus, type MenuId } from './EventBus';

export type DirectionKey = 'up' | 'down' | 'left' | 'right';

export interface MovementVector {
  x: number;
  y: number;
}

const SHORTCUT_MAP: Record<string, MenuId> = {
  KeyB: 'bag',
  KeyC: 'character',
  KeyK: 'skills',
  KeyU: 'achievement',
  KeyL: 'learning',
  KeyM: 'map',
  KeyJ: 'quest',
};

const HOTBAR_DIGIT_MAP: Record<string, number> = {
  Digit1: 0,
  Digit2: 1,
  Digit3: 2,
  Digit4: 3,
  Digit5: 4,
  Digit6: 5,
  Numpad1: 0,
  Numpad2: 1,
  Numpad3: 2,
  Numpad4: 3,
  Numpad5: 4,
  Numpad6: 5,
};

/**
 * Unified input state for keyboard + touch joystick + shortcuts.
 * Automatically clears held state on blur, tab hide, scene change, or menu lock
 * to guarantee characters never keep walking when focus leaves the active world.
 */
export class InputManager {
  private readonly heldCodes = new Set<string>();
  private readonly virtualDirs: Record<DirectionKey, boolean> = {
    up: false,
    down: false,
    left: false,
    right: false,
  };
  private joystickVector: MovementVector = { x: 0, y: 0 };
  private locked = false;
  private bound = false;
  private interactQueued = false;

  private readonly onKeyDown = (e: KeyboardEvent): void => {
    const code = e.code;
    if (this.heldCodes.has(code)) return;
    this.heldCodes.add(code);

    if (code === 'Escape') {
      eventBus.emit('input:escape');
      return;
    }

    if (code === 'F1' && import.meta.env.VITE_TEST_HOOKS === '1') {
      e.preventDefault();
      eventBus.emit('debug:toggle-physics', { enabled: true });
      return;
    }

    if (this.locked) {
      if (code === 'KeyE' || code === 'Space' || code === 'Enter') {
        eventBus.emit('player:interact-trigger');
      }
      return;
    }

    if (code === 'KeyP') {
      eventBus.emit('party:open');
      return;
    }

    const menuShortcut = SHORTCUT_MAP[code];
    if (menuShortcut) {
      eventBus.emit('menu:open', { menu: menuShortcut });
      return;
    }

    if (code in HOTBAR_DIGIT_MAP) {
      eventBus.emit('hotbar:triggerSlot', { slotIndex: HOTBAR_DIGIT_MAP[code], skillId: '' });
      return;
    }

    if (code === 'ShiftLeft' || code === 'ShiftRight') {
      eventBus.emit('dungeon:combatAction', { action: 'dodge' });
      return;
    }

    if (code === 'Tab' || code === 'KeyQ') {
      if (code === 'Tab') e.preventDefault?.();
      eventBus.emit('dungeon:combatAction', { action: 'cycleTarget' });
      return;
    }

    if (code === 'KeyF') {
      eventBus.emit('dungeon:combatAction', { action: 'primaryAttack' });
      return;
    }

    if (code === 'KeyR') {
      eventBus.emit('dungeon:combatAction', { action: 'ult' });
      return;
    }

    if (code === 'KeyE' || code === 'Space' || code === 'Enter') {
      this.interactQueued = true;
      eventBus.emit('player:interact-trigger');
    }
  };

  /** Simulates a keyboard keydown event deterministically in Node/Vitest without DOM focus. */
  dispatchKeyDownForTest(code: string, preventDefault: () => void = () => undefined): void {
    this.onKeyDown({ code, preventDefault } as KeyboardEvent);
    this.heldCodes.delete(code);
  }

  private readonly onKeyUp = (e: KeyboardEvent): void => {
    this.heldCodes.delete(e.code);
  };

  private readonly onBlur = (): void => {
    this.resetAll();
  };

  private readonly onVisibilityChange = (): void => {
    if (typeof document !== 'undefined' && document.hidden) {
      this.resetAll();
    }
  };

  bindWindow(): () => void {
    if (typeof window === 'undefined' || this.bound) return () => undefined;
    this.bound = true;
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
    document.addEventListener('visibilitychange', this.onVisibilityChange);

    return () => this.unbindWindow();
  }

  unbindWindow(): void {
    if (typeof window === 'undefined' || !this.bound) return;
    this.bound = false;
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    this.resetAll();
  }

  setLocked(locked: boolean): void {
    this.locked = locked;
    if (locked) {
      this.resetMovement();
    }
  }

  isLocked(): boolean {
    return this.locked;
  }

  setVirtualDirection(dir: DirectionKey, active: boolean): void {
    this.virtualDirs[dir] = active;
  }

  setJoystickVector(x: number, y: number): void {
    const mag = Math.hypot(x, y);
    if (mag > 1) {
      this.joystickVector = { x: x / mag, y: y / mag };
    } else {
      this.joystickVector = { x, y };
    }
  }

  triggerVirtualInteract(): void {
    this.interactQueued = true;
    eventBus.emit('player:interact-trigger');
  }

  consumeInteract(): boolean {
    if (!this.interactQueued) return false;
    this.interactQueued = false;
    return true;
  }

  /** Computes normalized movement vector (magnitude <= 1) across keyboard + touch inputs. */
  getMovementVector(): MovementVector {
    if (this.locked) return { x: 0, y: 0 };

    const left = this.heldCodes.has('ArrowLeft') || this.heldCodes.has('KeyA') || this.virtualDirs.left;
    const right = this.heldCodes.has('ArrowRight') || this.heldCodes.has('KeyD') || this.virtualDirs.right;
    const up = this.heldCodes.has('ArrowUp') || this.heldCodes.has('KeyW') || this.virtualDirs.up;
    const down = this.heldCodes.has('ArrowDown') || this.heldCodes.has('KeyS') || this.virtualDirs.down;

    const dx = (right ? 1 : 0) - (left ? 1 : 0) + this.joystickVector.x;
    const dy = (down ? 1 : 0) - (up ? 1 : 0) + this.joystickVector.y;

    const mag = Math.hypot(dx, dy);
    if (mag === 0) return { x: 0, y: 0 };
    if (mag > 1) return { x: dx / mag, y: dy / mag };
    return { x: dx, y: dy };
  }

  /** Programmatic key simulation helper for deterministic testing without DOM focus drift. */
  setKeyForTest(code: string, down: boolean): void {
    if (down) this.heldCodes.add(code);
    else this.heldCodes.delete(code);
  }

  resetMovement(): void {
    this.heldCodes.clear();
    this.virtualDirs.up = false;
    this.virtualDirs.down = false;
    this.virtualDirs.left = false;
    this.virtualDirs.right = false;
    this.joystickVector = { x: 0, y: 0 };
  }

  resetAll(): void {
    this.resetMovement();
    this.interactQueued = false;
  }
}

export const inputManager = new InputManager();
