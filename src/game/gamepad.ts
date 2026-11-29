import type { MenuDirection } from '../ui/menuInput';

export interface GamepadInputSnapshot {
  connected: boolean;
  controllerName: string;
  active: boolean;
  moveX: number;
  moveZ: number;
  aimX: number;
  aimZ: number;
  hasAimInput: boolean;
  sprintHeld: boolean;
  adsHeld: boolean;
  fireHeld: boolean;
  dashPressed: boolean;
  reloadPressed: boolean;
  interactPressed: boolean;
  crouchPressed: boolean;
  meleePressed: boolean;
  swapWeaponPressed: boolean;
  mapPressed: boolean;
  pausePressed: boolean;
  quickHealPressed: boolean;
  menuDirection: MenuDirection | null;
}

const DEADZONE = 0.18;

function applyDeadzone(val: number): number {
  const abs = Math.abs(val);
  if (abs < DEADZONE) return 0;
  return ((abs - DEADZONE) / (1 - DEADZONE)) * Math.sign(val);
}

/**
 * Standard dual-stick Gamepad poller (W3C Standard Gamepad mapping).
 * Left stick: movement; Right stick: 3D world aim offset; RT/LT: fire/ADS;
 * A: Dash; B: Crouch; X: Interact (reloads in raids when nothing is in focus); Y: Swap weapon;
 * RB: Melee; LB: Quick Bandage/Med; R3: Reload; View/Select: Map; Start: Pause.
 */
export class GamepadPoller {
  private prevButtons = new Map<number, boolean>();
  private lastMenuDirection: MenuDirection | null = null;

  private justPressed(pad: Gamepad, idx: number): boolean {
    const down = Boolean(pad.buttons[idx]?.pressed);
    const wasDown = this.prevButtons.get(idx) ?? false;
    this.prevButtons.set(idx, down);
    return down && !wasDown;
  }

  public poll(): GamepadInputSnapshot {
    const pads = typeof navigator !== 'undefined' && typeof navigator.getGamepads === 'function'
      ? navigator.getGamepads()
      : [];
    let pad: Gamepad | null = null;
    if (pads) {
      for (const candidate of pads) {
        if (candidate && candidate.connected) {
          pad = candidate;
          break;
        }
      }
    }

    if (!pad) {
      this.prevButtons.clear();
      this.lastMenuDirection = null;
      return {
        connected: false,
        controllerName: '',
        active: false,
        moveX: 0,
        moveZ: 0,
        aimX: 0,
        aimZ: 0,
        hasAimInput: false,
        sprintHeld: false,
        adsHeld: false,
        fireHeld: false,
        dashPressed: false,
        reloadPressed: false,
        interactPressed: false,
        crouchPressed: false,
        meleePressed: false,
        swapWeaponPressed: false,
        mapPressed: false,
        pausePressed: false,
        quickHealPressed: false,
        menuDirection: null,
      };
    }

    const moveX = applyDeadzone(pad.axes[0] ?? 0);
    const moveZ = applyDeadzone(pad.axes[1] ?? 0);
    const aimX = applyDeadzone(pad.axes[2] ?? 0);
    const aimZ = applyDeadzone(pad.axes[3] ?? 0);
    const hasAimInput = Math.hypot(aimX, aimZ) > 0.15;

    const adsHeld = (pad.buttons[6]?.value ?? 0) > 0.35;
    const fireHeld = (pad.buttons[7]?.value ?? 0) > 0.35;
    const sprintHeld = Boolean(pad.buttons[10]?.pressed);

    const dashPressed = this.justPressed(pad, 0);
    const crouchPressed = this.justPressed(pad, 1);
    const interactPressed = this.justPressed(pad, 2);
    const swapWeaponPressed = this.justPressed(pad, 3);
    const quickHealPressed = this.justPressed(pad, 4);
    const meleePressed = this.justPressed(pad, 5);
    const mapPressed = this.justPressed(pad, 8);
    const pausePressed = this.justPressed(pad, 9);
    const reloadPressed = this.justPressed(pad, 11);

    const menuX = pad.buttons[14]?.pressed ? -1 : pad.buttons[15]?.pressed ? 1 : moveX;
    const menuY = pad.buttons[12]?.pressed ? -1 : pad.buttons[13]?.pressed ? 1 : moveZ;
    let direction: MenuDirection | null = null;
    if (Math.abs(menuX) > 0.38 || Math.abs(menuY) > 0.38) {
      direction = Math.abs(menuX) > Math.abs(menuY)
        ? (menuX > 0 ? 'right' : 'left')
        : (menuY > 0 ? 'down' : 'up');
    }
    const menuDirection = direction !== this.lastMenuDirection ? direction : null;
    this.lastMenuDirection = direction;

    const active =
      Math.hypot(moveX, moveZ) > 0.01 ||
      hasAimInput ||
      adsHeld ||
      fireHeld ||
      dashPressed ||
      interactPressed ||
      swapWeaponPressed ||
      meleePressed ||
      pausePressed ||
      mapPressed;

    return {
      connected: true,
      controllerName: pad.id,
      active,
      moveX,
      moveZ,
      aimX,
      aimZ,
      hasAimInput,
      sprintHeld,
      adsHeld,
      fireHeld,
      dashPressed,
      reloadPressed,
      interactPressed,
      crouchPressed,
      meleePressed,
      swapWeaponPressed,
      mapPressed,
      pausePressed,
      quickHealPressed,
      menuDirection,
    };
  }
}
