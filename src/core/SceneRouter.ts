import { eventBus, type SceneId } from './EventBus';
import { inputManager } from './InputManager';

export interface StoppableTimer {
  remove(dispatch?: boolean): void;
}

export interface StoppableTween {
  stop(): void;
}

/**
 * Per-scene cleanup bag tracking event unsubscribers, Phaser timers, and tweens.
 * Calling disposeAll() on scene SHUTDOWN guarantees zero leaked listeners or timers on restarts.
 */
export class SceneDisposalBag {
  private readonly cleanups: Array<() => void> = [];
  private readonly timers = new Set<StoppableTimer>();
  private readonly tweens = new Set<StoppableTween>();

  trackCleanup(fn: () => void): () => void {
    this.cleanups.push(fn);
    return fn;
  }

  trackTimer<T extends StoppableTimer>(timer: T): T {
    this.timers.add(timer);
    return timer;
  }

  trackTween<T extends StoppableTween>(tween: T): T {
    this.tweens.add(tween);
    return tween;
  }

  activeCount(): number {
    return this.cleanups.length + this.timers.size + this.tweens.size;
  }

  disposeAll(): void {
    for (const timer of this.timers) {
      try {
        timer.remove(false);
      } catch {
        // Ignore already-removed timers
      }
    }
    this.timers.clear();

    for (const tween of this.tweens) {
      try {
        tween.stop();
      } catch {
        // Ignore already-destroyed tweens
      }
    }
    this.tweens.clear();

    while (this.cleanups.length > 0) {
      const fn = this.cleanups.pop();
      try {
        fn?.();
      } catch {
        // Ignore cleanup errors during teardown
      }
    }
  }
}

/** Coordinates safe scene transitions while clearing transient inputs between scenes. */
export class SceneRouter {
  private activeWorldScene: SceneId = 'TitleScene';
  private navigateHandler: ((target: SceneId, data?: Record<string, unknown>) => void) | null = null;
  private unsubNavigate: (() => void) | null = null;

  bind(handler: (target: SceneId, data?: Record<string, unknown>) => void): () => void {
    this.navigateHandler = handler;
    this.unsubNavigate?.();
    this.unsubNavigate = eventBus.on('scene:navigate', ({ target, data }) => {
      this.goTo(target, data);
    });
    return () => {
      this.unsubNavigate?.();
      this.unsubNavigate = null;
      this.navigateHandler = null;
    };
  }

  goTo(target: SceneId, data?: Record<string, unknown>): void {
    inputManager.resetAll();
    this.activeWorldScene = target;
    this.navigateHandler?.(target, data);
  }

  getActiveScene(): SceneId {
    return this.activeWorldScene;
  }
}

export const sceneRouter = new SceneRouter();
