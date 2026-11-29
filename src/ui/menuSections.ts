export function bindMenuSections(root: HTMLElement): (id: string) => void {
  const tabList = root.querySelector<HTMLElement>('[role="tablist"]')!;
  const tabs = Array.from(tabList.querySelectorAll<HTMLButtonElement>('[role="tab"]'));
  const panels = tabs.map((tab) => {
    const id = tab.getAttribute('aria-controls')!;
    const panel = root.querySelector<HTMLElement>(`#${id}`)!;
    tab.id = `${id}-tab`;
    panel.setAttribute('aria-labelledby', tab.id);
    return panel;
  });

  const select = (index: number) => {
    const panel = panels[index];
    if (!panel) return;
    root.dataset.activeSection = panel.id;
    for (const [i, tab] of tabs.entries()) {
      tab.setAttribute('aria-selected', String(i === index));
      tab.tabIndex = i === index ? 0 : -1;
      panels[i].hidden = i !== index;
    }
    const scrollBody = panel.closest('.modal-scroll-body');
    if (scrollBody) scrollBody.scrollTop = 0;
    tabList.dispatchEvent(new Event('sectionchange'));
  };

  tabs.forEach((tab, index) => {
    tab.addEventListener('click', () => select(index));
    tab.addEventListener('keydown', (event) => {
      const vertical = tabList.getAttribute('aria-orientation') === 'vertical';
      if (!vertical && (event.key === 'ArrowUp' || event.key === 'ArrowDown')) return;
      let next = index;
      switch (event.key) {
        case 'Home': next = 0; break;
        case 'End': next = tabs.length - 1; break;
        case 'ArrowDown':
        case 'ArrowRight': next = (index + 1) % tabs.length; break;
        case 'ArrowUp':
        case 'ArrowLeft': next = (index + tabs.length - 1) % tabs.length; break;
        default: return;
      }
      event.preventDefault();
      select(next);
      tabs[next].focus();
    });
  });

  const selectById = (id: string) => {
    select(Math.max(0, panels.findIndex((panel) => panel.id === id)));
  };
  selectById(root.dataset.activeSection ?? '');
  return selectById;
}

export function createMenuSections(
  root: HTMLElement,
  label: string,
  sections: ReadonlyArray<readonly [string, string]>,
  vertical = false
): Record<string, HTMLElement> {
  const tabList = document.createElement('div');
  tabList.className = 'section-tabs';
  tabList.setAttribute('role', 'tablist');
  tabList.setAttribute('aria-label', label);
  if (vertical) tabList.setAttribute('aria-orientation', 'vertical');

  const content = document.createElement('div');
  content.className = 'section-panels';
  const panels: Record<string, HTMLElement> = {};
  for (const [key, title] of sections) {
    const panel = document.createElement('section');
    panel.id = `${root.id}-${key}`;
    panel.className = 'section-content';
    panel.setAttribute('role', 'tabpanel');
    panel.tabIndex = 0;
    content.appendChild(panel);
    panels[key] = panel;

    const tab = document.createElement('button');
    tab.type = 'button';
    tab.textContent = title;
    tab.setAttribute('role', 'tab');
    tab.setAttribute('aria-controls', panel.id);
    tabList.appendChild(tab);
  }

  root.append(tabList, content);
  bindMenuSections(root);
  return panels;
}
