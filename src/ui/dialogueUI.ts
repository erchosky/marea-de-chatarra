import type { DialogueChoice, DialogueNode, DialogueSpeaker } from '../data/campaign';
export type { DialogueNode };

export interface DialogueCallbacks {
  onChoice: (choiceId: string) => void;
  onComplete: (nodeId: string) => void;
  onDismiss: (nodeId: string) => void;
  onAdvanceLine?: () => void;
}

const SPEAKER_META: Record<DialogueSpeaker, { role: string; cls: string }> = {
  Mara: { role: 'Andén 6 · Radio y Despacho', cls: 'spk-mara' },
  Nueve: { role: 'Operador (Fallecido según RR. HH.)', cls: 'spk-nueve' },
  Teo: { role: 'Mantenimiento y Burocracia', cls: 'spk-teo' },
  Grabación: { role: 'Cinta del Turno de Noche · Reproducción', cls: 'spk-tape' },
  Altavoz: { role: 'Megafonía · Aduana de Bajamar', cls: 'spk-pa' },
  Lina: { role: 'Balicera · Superviviente en Bajamar', cls: 'spk-lina' },
  Braulio: { role: 'Técnico de Boyas · Estación Sur', cls: 'spk-braulio' },
  Xavier: { role: 'Mercader & Mercado Negro · Andén 6', cls: 'spk-teo' },
};

/**
 * Accessible line-by-line dialogue controller using native <dialog>.
 * Supports mouse click, Enter/Space/E to advance lines, 1/2/3 & Arrow keys for choices, and Esc to close.
 */
export class DialogueController {
  private dialog: HTMLDialogElement;
  private titleEl: HTMLElement;
  private speakerBadgeEl: HTMLElement;
  private speakerRoleEl: HTMLElement;
  private progressEl: HTMLElement;
  private subtitleEl: HTMLElement;
  private choicesWrap: HTMLElement;
  private nextBtn: HTMLButtonElement;
  private closeBtn: HTMLButtonElement;

  private currentNode: DialogueNode | null = null;
  private lineIndex = 0;
  private callbacks: DialogueCallbacks | null = null;
  private closedByAction = false;

  constructor() {
    this.dialog = document.getElementById('dialogue-modal') as HTMLDialogElement;
    this.titleEl = document.getElementById('dialogue-title')!;
    this.speakerBadgeEl = document.getElementById('dialogue-speaker')!;
    this.speakerRoleEl = document.getElementById('dialogue-role')!;
    this.progressEl = document.getElementById('dialogue-progress')!;
    this.subtitleEl = document.getElementById('dialogue-subtitle')!;
    this.choicesWrap = document.getElementById('dialogue-choices')!;
    this.nextBtn = document.getElementById('dialogue-next-btn') as HTMLButtonElement;
    this.closeBtn = document.getElementById('dialogue-close-btn') as HTMLButtonElement;

    this.nextBtn.addEventListener('click', () => this.advance());
    this.closeBtn.addEventListener('click', () => {
      this.dialog.close('dismiss');
    });

    // Clicking the subtitle box also advances when not on choices
    this.subtitleEl.addEventListener('click', () => {
      if (!this.isShowingChoices()) this.advance();
    });

    this.dialog.addEventListener('keydown', (e) => {
      if (!this.dialog.open || !this.currentNode) return;
      const showingChoices = this.isShowingChoices();
      if (showingChoices) {
        const btns = Array.from(this.choicesWrap.querySelectorAll<HTMLButtonElement>('button.dialogue-choice-btn'));
        if (e.key === '1' && btns[0]) {
          e.preventDefault();
          btns[0].click();
        } else if (e.key === '2' && btns[1]) {
          e.preventDefault();
          btns[1].click();
        } else if (e.key === '3' && btns[2]) {
          e.preventDefault();
          btns[2].click();
        } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
          e.preventDefault();
          const idx = btns.indexOf(document.activeElement as HTMLButtonElement);
          const delta = e.key === 'ArrowDown' ? 1 : -1;
          const next = btns[(idx + delta + btns.length) % btns.length];
          next?.focus();
        }
        return;
      }

      if (e.code === 'KeyE' || e.code === 'Space' || e.code === 'Enter') {
        // Avoid double-triggering if focus is already on Close button
        if (document.activeElement === this.closeBtn && (e.code === 'Enter' || e.code === 'Space')) {
          return;
        }
        e.preventDefault();
        this.advance();
      }
    });

    this.dialog.addEventListener('close', () => {
      const ret = this.dialog.returnValue;
      this.dialog.returnValue = '';
      const node = this.currentNode;
      const cb = this.callbacks;
      if (!this.closedByAction && node && cb) {
        this.currentNode = null;
        cb.onDismiss(node.id);
      }
      this.closedByAction = false;
      void ret;
    });
  }

  public get isOpen(): boolean {
    return this.dialog.open;
  }

  public open(node: DialogueNode, callbacks: DialogueCallbacks): void {
    this.currentNode = node;
    this.lineIndex = 0;
    this.callbacks = callbacks;
    this.closedByAction = false;
    this.titleEl.textContent = node.title;
    this.renderCurrentLine();
    if (!this.dialog.open) {
      this.dialog.showModal();
    }
    this.focusPrimaryControl();
  }

  public close(): void {
    if (this.dialog.open) {
      this.closedByAction = true;
      this.currentNode = null;
      this.dialog.close('done');
    }
  }

  private isShowingChoices(): boolean {
    if (!this.currentNode) return false;
    const isLast = this.lineIndex >= this.currentNode.lines.length - 1;
    return isLast && !!this.currentNode.choices && this.currentNode.choices.length > 0;
  }

  private renderCurrentLine(): void {
    const node = this.currentNode;
    if (!node || node.lines.length === 0) return;

    const idx = Math.min(this.lineIndex, node.lines.length - 1);
    const line = node.lines[idx];
    const meta = SPEAKER_META[line.speaker] ?? { role: '', cls: 'spk-mara' };

    this.speakerBadgeEl.textContent = line.speaker.toUpperCase();
    this.speakerBadgeEl.className = `dialogue-speaker-badge ${meta.cls}`;
    this.speakerRoleEl.textContent = meta.role;
    this.progressEl.textContent = `${idx + 1} / ${node.lines.length}`;
    this.subtitleEl.textContent = line.text;

    const isLast = idx >= node.lines.length - 1;
    const hasChoices = isLast && !!node.choices && node.choices.length > 0;

    this.choicesWrap.innerHTML = '';
    this.choicesWrap.hidden = !hasChoices;
    this.nextBtn.hidden = hasChoices;

    if (hasChoices && node.choices) {
      node.choices.forEach((ch: DialogueChoice, i: number) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'dialogue-choice-btn';
        btn.dataset.choiceId = ch.id;
        btn.innerHTML = `
          <span class="choice-key"><kbd>${i + 1}</kbd></span>
          <span class="choice-copy">
            <strong>${ch.label}</strong>
            ${ch.hint ? `<small>${ch.hint}</small>` : ''}
          </span>
        `;
        btn.addEventListener('click', () => {
          this.selectChoice(ch.id);
        });
        this.choicesWrap.appendChild(btn);
      });
    } else {
      this.nextBtn.textContent = isLast ? 'Terminar [Enter / E]' : 'Siguiente [Enter / E]';
    }
  }

  private focusPrimaryControl(): void {
    window.requestAnimationFrame(() => {
      if (!this.dialog.open) return;
      if (this.isShowingChoices()) {
        const first = this.choicesWrap.querySelector<HTMLButtonElement>('button.dialogue-choice-btn');
        first?.focus();
      } else {
        this.nextBtn.focus();
      }
    });
  }

  private advance(): void {
    const node = this.currentNode;
    if (!node) return;

    if (this.lineIndex < node.lines.length - 1) {
      this.lineIndex++;
      this.callbacks?.onAdvanceLine?.();
      this.renderCurrentLine();
      this.focusPrimaryControl();
      return;
    }

    if (node.choices && node.choices.length > 0) return;

    // Final line with no choices -> finish node
    const cb = this.callbacks;
    this.closedByAction = true;
    this.currentNode = null;
    if (this.dialog.open) this.dialog.close('complete');
    cb?.onComplete(node.id);
  }

  private selectChoice(choiceId: string): void {
    const cb = this.callbacks;
    this.callbacks?.onAdvanceLine?.();
    this.closedByAction = true;
    this.currentNode = null;
    if (this.dialog.open) this.dialog.close(choiceId);
    cb?.onChoice(choiceId);
  }
}
