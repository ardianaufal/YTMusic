import { globalShortcut } from 'electron';
import type { PlaybackCommand } from '../shared/types';

const MEDIA_SHORTCUTS: ReadonlyArray<readonly [string, PlaybackCommand]> = [
  ['MediaPlayPause', 'playPause'],
  ['MediaNextTrack', 'next'],
  ['MediaPreviousTrack', 'previous'],
  ['MediaStop', 'pause'],
];

export class MediaKeyManager {
  private readonly onCommand: (command: PlaybackCommand) => void;
  private registeredAccelerators: string[] = [];
  private enabled = false;

  constructor(onCommand: (command: PlaybackCommand) => void) {
    this.onCommand = onCommand;
  }

  setEnabled(enabled: boolean): void {
    if (this.enabled === enabled) {
      return;
    }
    this.enabled = enabled;
    if (enabled) {
      this.registerAll();
    } else {
      this.unregisterAll();
    }
  }

  private registerAll(): void {
    this.unregisterAll();
    for (const [accelerator, command] of MEDIA_SHORTCUTS) {
      try {
        const ok = globalShortcut.register(accelerator, () => {
          this.onCommand(command);
        });
        if (ok) {
          this.registeredAccelerators.push(accelerator);
        }
      } catch {
        // Ignore unavailable global shortcut registration on unsupported platforms/sessions
      }
    }
  }

  private unregisterAll(): void {
    for (const accelerator of this.registeredAccelerators) {
      try {
        globalShortcut.unregister(accelerator);
      } catch {
        // Ignore cleanup failure
      }
    }
    this.registeredAccelerators = [];
  }

  dispose(): void {
    this.enabled = false;
    this.unregisterAll();
  }
}
