import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

export type ToggleChipTone = 'success' | 'danger';

const TONES: Record<ToggleChipTone, { on: string; dot: string }> = {
  success: { on: 'border-success bg-success text-white', dot: 'bg-success' },
  danger: { on: 'border-danger bg-danger text-white', dot: 'bg-danger' },
};

@Component({
  selector: 'app-toggle-chip',
  templateUrl: './toggle-chip.html',
  host: { class: 'inline-flex shrink-0' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ToggleChip {
  readonly pressed = input(false);
  readonly tone = input<ToggleChipTone>('success');
  readonly toggled = output();

  protected readonly classes = computed(() =>
    this.pressed() ? TONES[this.tone()].on : 'border-line bg-surface text-ink hover:bg-canvas',
  );
  protected readonly dot = computed(() => TONES[this.tone()].dot);
}
