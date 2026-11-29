export type TouchAction = 'sprint' | 'dash' | 'interact' | 'reload' | 'ads' | 'crouch' | 'melee' | 'flashlight' | 'mark';

interface StickDirection {
  x: number;
  z: number;
}

export class TouchControls {
  public enabled = false;
  public move: StickDirection = { x: 0, z: 0 };
  public aim: StickDirection | null = null;
  public firing = false;
  public shotPressed = false;
  public sprinting = false;
  public ads = false;

  private available = false;
  private combat = false;
  private readonly stopSticks: Array<() => void> = [];
  private readonly extra: HTMLDetailsElement;

  constructor(private readonly root: HTMLElement, dispatch: (action: TouchAction) => void, signal: AbortSignal) {
    this.extra = root.querySelector('details')!;
    const coarsePointer = window.matchMedia('(pointer: coarse)');
    this.setEnabled(coarsePointer.matches);
    coarsePointer.addEventListener('change', (event) => this.setEnabled(event.matches), { signal });
    window.addEventListener('pointerdown', (event) => {
      if (event.isTrusted) this.setEnabled(event.pointerType === 'touch' || event.pointerType === 'pen');
    }, { capture: true, signal });

    this.bindStick(root.querySelector('#touch-move')!, 'move', signal);
    this.bindStick(root.querySelector('#touch-fire')!, 'fire', signal);
    for (const button of root.querySelectorAll<HTMLButtonElement>('[data-touch-action]')) {
      button.addEventListener('click', () => {
        if (root.hidden) return;
        const action = button.dataset.touchAction as TouchAction;
        if (action === 'sprint') {
          this.sprinting = !this.sprinting;
          this.setPressed(action, this.sprinting);
        } else if (action === 'ads') {
          this.ads = !this.ads;
          this.setPressed(action, this.ads);
        }
        this.extra.open = false;
        dispatch(action);
      }, { signal });
    }
  }

  private setEnabled(enabled: boolean): void {
    if (this.enabled === enabled) return;
    this.enabled = enabled;
    document.body.classList.toggle('touch-mode', enabled);
    this.updateVisibility();
  }

  public setAvailable(available: boolean, combat: boolean): void {
    if (this.available === available && this.combat === combat) return;
    this.available = available;
    this.combat = combat;
    for (const element of this.root.querySelectorAll<HTMLElement>('[data-combat-only]')) element.hidden = !combat;
    this.updateVisibility();
  }

  private updateVisibility(): void {
    this.root.hidden = !this.enabled || !this.available;
    if (this.root.hidden || !this.combat) this.reset();
  }

  public reset(): void {
    for (const stop of this.stopSticks) stop();
    this.shotPressed = false;
    this.aim = null;
    this.sprinting = false;
    this.ads = false;
    this.setPressed('sprint', false);
    this.setPressed('ads', false);
    this.extra.open = false;
  }

  public setPressed(action: TouchAction, pressed: boolean): void {
    this.root.querySelector(`[data-touch-action="${action}"]`)?.setAttribute('aria-pressed', String(pressed));
  }

  private bindStick(element: HTMLElement, type: 'move' | 'fire', signal: AbortSignal): void {
    let pointerId: number | null = null;
    const update = (event: PointerEvent) => {
      const rect = element.getBoundingClientRect();
      const dx = event.clientX - (rect.left + rect.width / 2);
      const dz = event.clientY - (rect.top + rect.height / 2);
      const length = Math.hypot(dx, dz);
      const travel = Math.min(length, rect.width * 0.32);
      const direction = length > 8 ? { x: dx / length, z: dz / length } : null;
      element.style.setProperty('--stick-x', `${(direction?.x ?? 0) * travel}px`);
      element.style.setProperty('--stick-z', `${(direction?.z ?? 0) * travel}px`);
      if (type === 'move') this.move = direction ?? { x: 0, z: 0 };
      else if (direction) this.aim = direction;
    };
    const stop = () => {
      const captured = pointerId;
      pointerId = null;
      if (captured !== null && element.hasPointerCapture(captured)) element.releasePointerCapture(captured);
      element.removeAttribute('data-held');
      element.style.setProperty('--stick-x', '0px');
      element.style.setProperty('--stick-z', '0px');
      if (type === 'move') this.move = { x: 0, z: 0 };
      else this.firing = false;
    };
    this.stopSticks.push(stop);
    element.addEventListener('pointerdown', (event) => {
      if (event.pointerType === 'mouse' || pointerId !== null || this.root.hidden || element.closest('[hidden]')) return;
      event.preventDefault();
      pointerId = event.pointerId;
      element.setPointerCapture(pointerId);
      element.dataset.held = '';
      update(event);
      if (type === 'fire') {
        this.firing = true;
        this.shotPressed = true;
      }
    }, { signal });
    element.addEventListener('pointermove', (event) => {
      if (event.pointerId === pointerId) update(event);
    }, { signal });
    for (const eventType of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) {
      element.addEventListener(eventType, (event) => {
        if (event.pointerId !== pointerId) return;
        if (type === 'fire' && event.type !== 'pointerup') this.shotPressed = false;
        stop();
      }, { signal });
    }
  }
}
