import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  inject,
  input,
  model,
  output,
  signal,
  viewChild,
  viewChildren,
} from '@angular/core';
import { formatPhone } from '@core/auth/phone';
import { Badge } from '@shared/ui/badge/badge';
import { Button } from '@shared/ui/button/button';
import { SecondaryButton } from '@shared/ui/button/secondary-button';
import { ConfirmPanel } from '@shared/ui/confirm-panel/confirm-panel';
import { Spinner } from '@shared/ui/spinner/spinner';
import { describeUnits } from '@shared/utils/describe-units';
import { formatTime } from '@shared/utils/format-date-time';
import { formatPrice } from '@shared/utils/format-price';
import { ORDER_STATUS_LABELS } from '@shared/utils/order-status';
import {
  REJECTION_REASONS,
  REJECTION_REASON_LABELS,
  RejectionReason,
} from '@shared/utils/rejection-reason';
import {
  Order,
  OrderAction,
  WaitTone,
  actionsFor,
  copyFor,
  minutesSince,
  unitsOf,
  waitLabel,
  waitTone,
} from '../../models/order';

const WAIT_TONES: Record<WaitTone, string> = {
  calm: 'bg-canvas text-muted',
  late: 'bg-warning-soft text-warning',
  overdue: 'bg-danger-soft font-extrabold text-danger',
};

@Component({
  selector: 'app-order-card',
  imports: [Badge, Button, ConfirmPanel, SecondaryButton, Spinner],
  templateUrl: './order-card.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class OrderCard {
  private readonly injector = inject(Injector);
  private readonly element = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly heading = viewChild.required<ElementRef<HTMLElement>>('heading');
  private readonly rejectButton = viewChild<ElementRef<HTMLButtonElement>>('rejectButton');
  private readonly actionButtons = viewChildren<ElementRef<HTMLButtonElement>>('actionButton');

  readonly order = input.required<Order>();
  readonly now = input.required<number>();
  readonly working = input<OrderAction | null>(null);
  readonly locked = input(false);
  readonly fresh = input(false);
  readonly confirming = model(false);
  readonly acted = output<OrderAction>();
  readonly rejected = output<RejectionReason>();

  protected readonly reasons = REJECTION_REASONS.map((value) => ({
    value,
    label: REJECTION_REASON_LABELS[value],
  }));
  protected readonly reason = signal<RejectionReason | null>(null);
  protected readonly missingAttempts = signal(0);
  protected readonly reasonMissing = computed(() => this.missingAttempts() > 0);

  protected readonly actions = computed(() =>
    actionsFor(this.order()).map((action) => ({ action, copy: copyFor(action) })),
  );
  protected readonly confirmingReject = computed(
    () => this.confirming() && this.actions().some(({ action }) => action === 'reject'),
  );
  protected readonly unavailable = computed(() => this.working() !== null || this.locked());
  protected readonly minutes = computed(() => minutesSince(this.order().placedAt, this.now()));
  protected readonly wait = computed(() => waitLabel(this.minutes()));
  protected readonly tone = computed(() => waitTone(this.minutes(), this.order().status));
  protected readonly waitClasses = computed(() => WAIT_TONES[this.tone()]);
  protected readonly arrivedAt = computed(() => formatTime(this.order().placedAt));
  protected readonly statusLabel = computed(() => ORDER_STATUS_LABELS[this.order().status]);
  protected readonly units = computed(() => describeUnits(unitsOf(this.order())));
  protected readonly total = computed(() => formatPrice(this.order().total));
  protected readonly headingId = computed(() => `order-${this.order().id}-heading`);
  protected readonly confirmId = computed(() => `order-${this.order().id}-reject`);
  protected readonly rejectQuestion = computed(() => `¿Rechazar el pedido #${this.order().id}?`);
  protected readonly rejectConsequence = computed(
    () => `${this.order().customerName} verá el motivo en su pedido. Esto no se puede deshacer.`,
  );
  protected readonly reasonErrorId = computed(() => `order-${this.order().id}-reason-error`);
  protected readonly phone = computed(() => {
    const phone = this.order().customerPhone;
    return phone ? { number: phone, label: formatPhone(phone) } : null;
  });

  hasFocus(): boolean {
    return this.element.nativeElement.contains(document.activeElement);
  }

  focus(): void {
    const first = this.actionButtons()[0];
    (first ?? this.heading()).nativeElement.focus();
  }

  protected run(action: OrderAction, event: MouseEvent): void {
    if (this.unavailable() || event.detail > 1) {
      return;
    }
    if (action === 'reject') {
      this.reason.set(null);
      this.missingAttempts.set(0);
      this.confirming.set(!this.confirmingReject());
      return;
    }
    this.confirming.set(false);
    this.acted.emit(action);
  }

  protected dismiss(): void {
    if (this.confirmingReject()) {
      this.keep();
    }
  }

  protected keep(): void {
    this.confirming.set(false);
    afterNextRender(() => this.rejectButton()?.nativeElement.focus(), { injector: this.injector });
  }

  protected choose(reason: RejectionReason): void {
    this.reason.set(reason);
    this.missingAttempts.set(0);
  }

  protected confirmReject(): void {
    if (this.unavailable()) {
      return;
    }
    const reason = this.reason();
    if (!reason) {
      this.missingAttempts.update((attempts) => attempts + 1);
      afterNextRender(
        () =>
          this.element.nativeElement.querySelector<HTMLElement>('[data-confirm-focus]')?.focus(),
        { injector: this.injector },
      );
      return;
    }
    this.confirming.set(false);
    this.rejected.emit(reason);
    afterNextRender(() => this.rejectButton()?.nativeElement.focus(), { injector: this.injector });
  }
}
