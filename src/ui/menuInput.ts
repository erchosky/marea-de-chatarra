export type MenuDirection = 'up' | 'down' | 'left' | 'right';

function menuControls(menu: HTMLElement): HTMLElement[] {
  return Array.from(menu.querySelectorAll<HTMLElement>(
    'button:not(:disabled), input:not(:disabled):not([type="file"]), select:not(:disabled), summary'
  )).filter((control) => control.getClientRects().length > 0);
}

export function moveMenuFocus(menu: HTMLElement, direction: MenuDirection): void {
  const controls = menuControls(menu);
  const active = document.activeElement;
  if (!(active instanceof HTMLElement) || !controls.includes(active)) {
    controls[0]?.focus();
    return;
  }

  const horizontal = direction === 'left' || direction === 'right';
  const sign = direction === 'up' || direction === 'left' ? -1 : 1;
  const tabList = active.closest('[role="tablist"]');
  if (tabList && active.getAttribute('role') === 'tab') {
    const verticalTabs = tabList.getAttribute('aria-orientation') === 'vertical';
    if (horizontal !== verticalTabs) {
      active.dispatchEvent(new KeyboardEvent('keydown', {
        key: `Arrow${direction[0].toUpperCase()}${direction.slice(1)}`,
        bubbles: true,
        cancelable: true,
      }));
      return;
    }
  }

  if (horizontal && active instanceof HTMLInputElement && active.type === 'range') {
    if (sign > 0) active.stepUp();
    else active.stepDown();
    active.dispatchEvent(new Event('input', { bubbles: true }));
    return;
  }

  if (horizontal && active instanceof HTMLSelectElement) {
    const options = Array.from(active.options);
    const enabled = options.map((option, i) => !option.disabled ? i : -1).filter((i) => i >= 0);
    const next = enabled[enabled.indexOf(active.selectedIndex) + sign];
    if (next !== undefined) {
      active.selectedIndex = next;
      active.dispatchEvent(new Event('change', { bubbles: true }));
    }
    return;
  }

  const origin = active.getBoundingClientRect();
  const x = origin.left + origin.width / 2;
  const y = origin.top + origin.height / 2;
  let nearest: HTMLElement | undefined;
  let nearestScore = Infinity;
  for (const control of controls) {
    if (control === active) continue;
    const bounds = control.getBoundingClientRect();
    const dx = bounds.left + bounds.width / 2 - x;
    const dy = bounds.top + bounds.height / 2 - y;
    const forward = (horizontal ? dx : dy) * sign;
    if (forward < 3) continue;
    const sideways = Math.abs(horizontal ? dy : dx);
    const score = forward + sideways * 3;
    if (score < nearestScore) {
      nearest = control;
      nearestScore = score;
    }
  }
  nearest?.focus();
}
