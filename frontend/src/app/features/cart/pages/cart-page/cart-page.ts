import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  inject,
  signal,
  viewChild,
  viewChildren,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';
import { Title } from '@angular/platform-browser';
import { Router, RouterLink } from '@angular/router';
import { canShop } from '@core/auth/account';
import { LOG_IN_PATH, REGISTER_PATH } from '@core/auth/auth-paths';
import {
  MAX_PHONE_INPUT_LENGTH,
  formatPhone,
  isPhoneRejected,
  phoneValidator,
} from '@core/auth/phone';
import { SessionStore } from '@core/auth/session-store';
import { CartItem, MAX_NOTE_LENGTH } from '@core/cart/cart';
import { CART_PATH } from '@core/cart/cart-paths';
import { CartStore } from '@core/cart/cart-store';
import { toProblemDetails } from '@core/http/problem-details';
import { Alert } from '@shared/ui/alert/alert';
import { Button } from '@shared/ui/button/button';
import { SecondaryButton } from '@shared/ui/button/secondary-button';
import { EmptyState } from '@shared/ui/empty-state/empty-state';
import { FormField } from '@shared/ui/form-field/form-field';
import { Announce } from '@shared/ui/live-region/announce';
import { Spinner } from '@shared/ui/spinner/spinner';
import { TextInput } from '@shared/ui/text-input/text-input';
import { describeUnits } from '@shared/utils/describe-units';
import { focusFirstInvalid } from '@shared/utils/focus-first-invalid';
import { formatPrice } from '@shared/utils/format-price';
import { ValidationMessages, validationMessage } from '@shared/utils/validation-message';
import { Observable, map, of, switchMap, tap } from 'rxjs';
import { CartLine } from '../../components/cart-line/cart-line';
import { OrderPlaced } from '../../components/order-placed/order-placed';
import { OrderApi } from '../../data-access/order-api';
import { Order, orderRequestOf } from '../../models/order';
import {
  describeOrderError,
  isPhoneRequired,
  isProductUnavailable,
} from '../../models/order-error';

type Buyer = 'guest' | 'customer' | 'other';

interface Failure {
  message: string;
  showsMenuLink: boolean;
}

const PLACED_TITLE = 'Pedido confirmado | Pedidos';

const PHONE_MESSAGES: ValidationMessages = {
  required: 'Escribe tu teléfono para confirmar el pedido.',
  phone: 'Escribe un teléfono de 7 a 15 dígitos, como 7123 4567.',
};

@Component({
  selector: 'app-cart-page',
  imports: [
    ReactiveFormsModule,
    RouterLink,
    Alert,
    Announce,
    Button,
    CartLine,
    EmptyState,
    FormField,
    OrderPlaced,
    SecondaryButton,
    Spinner,
    TextInput,
  ],
  templateUrl: './cart-page.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CartPage {
  private readonly cart = inject(CartStore);
  private readonly session = inject(SessionStore);
  private readonly orderApi = inject(OrderApi);
  private readonly title = inject(Title);
  private readonly injector = inject(Injector);
  private readonly destroyRef = inject(DestroyRef);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly formBuilder = inject(NonNullableFormBuilder);
  private readonly changePhoneButton =
    viewChild<ElementRef<HTMLButtonElement>>('changePhoneButton');
  private readonly heading = viewChild<ElementRef<HTMLElement>>('heading');
  private readonly orderPlaced = viewChild(OrderPlaced);
  private readonly lines = viewChildren(CartLine);

  protected readonly logInPath = LOG_IN_PATH;
  protected readonly registerPath = REGISTER_PATH;
  protected readonly returnUrl = CART_PATH;
  protected readonly restaurant = this.cart.restaurant;
  protected readonly items = this.cart.items;
  protected readonly units = this.cart.count;
  protected readonly subtotal = computed(() => formatPrice(this.cart.subtotal()));
  protected readonly placing = signal(false);
  protected readonly announcement = signal('');
  protected readonly failure = signal<Failure | null>(null);
  protected readonly placement = signal<Order | null>(null);
  protected readonly noteLimit = MAX_NOTE_LENGTH;
  protected readonly noteControl = this.formBuilder.control(this.cart.note());
  protected readonly noteLength = toSignal(
    this.noteControl.valueChanges.pipe(map((note) => note.length)),
    { initialValue: this.noteControl.value.length },
  );
  protected readonly phoneLimit = MAX_PHONE_INPUT_LENGTH;
  protected readonly phoneControl = this.formBuilder.control('', phoneValidator);
  protected readonly changingPhone = signal(false);
  protected readonly savedPhone = computed(() => this.session.account()?.phone ?? null);
  protected readonly shownPhone = computed(() => {
    const phone = this.savedPhone();
    return phone ? formatPhone(phone) : null;
  });
  protected readonly buyer = computed<Buyer>(() => {
    const account = this.session.account();
    if (!account) {
      return 'guest';
    }
    return canShop(account) ? 'customer' : 'other';
  });
  protected readonly askingPhone = computed(
    () => this.buyer() === 'customer' && (this.savedPhone() === null || this.changingPhone()),
  );

  constructor() {
    if (inject(Router).currentNavigation()?.previousNavigation) {
      afterNextRender(() => this.heading()?.nativeElement.focus());
    }
    this.noteControl.valueChanges
      .pipe(takeUntilDestroyed())
      .subscribe((note) => this.cart.setNote(note));
  }

  protected phoneMessage(): string | null {
    return validationMessage(this.phoneControl, PHONE_MESSAGES);
  }

  protected changePhone(): void {
    if (this.placing()) {
      return;
    }
    this.phoneControl.reset(this.shownPhone() ?? '');
    this.changingPhone.set(true);
    this.focusPhoneField();
  }

  protected keepPhone(): void {
    if (this.placing() || this.savedPhone() === null) {
      return;
    }
    this.changingPhone.set(false);
    afterNextRender(() => this.changePhoneButton()?.nativeElement.focus(), {
      injector: this.injector,
    });
  }

  protected setQuantity(item: CartItem, quantity: number): void {
    this.failure.set(null);
    this.cart.setQuantity(item.productId, quantity);
    this.announcement.set(
      `${item.name}: ${describeQuantity(this.cart.quantityOf(item.productId))}. Total del carrito ${this.subtotal()}.`,
    );
  }

  protected remove(item: CartItem): void {
    const position = this.items().indexOf(item);
    this.failure.set(null);
    this.cart.remove(item.productId);
    this.announcement.set(
      this.cart.count() > 0
        ? `Quitaste ${item.name} del carrito. Tienes ${describeUnits(this.cart.count())}.`
        : `Quitaste ${item.name}. Tu carrito quedó vacío.`,
    );
    afterNextRender(() => this.focusAfterRemoving(position), { injector: this.injector });
  }

  protected empty(): void {
    this.cart.clear();
    this.announcement.set('Vaciaste el carrito.');
    afterNextRender(() => this.heading()?.nativeElement.focus(), { injector: this.injector });
  }

  protected confirm(): void {
    const restaurant = this.restaurant();
    if (this.placing() || !restaurant || this.buyer() !== 'customer') {
      return;
    }
    if (this.askingPhone()) {
      this.phoneControl.markAsTouched();
      if (this.phoneControl.invalid) {
        focusFirstInvalid(this.host.nativeElement, this.injector);
        return;
      }
    }
    this.placing.set(true);
    this.failure.set(null);
    this.savePhoneIfAsked()
      .pipe(
        switchMap(() =>
          this.orderApi.place(orderRequestOf(restaurant.id, this.items(), this.cart.note())),
        ),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (order) => {
          this.placing.set(false);
          this.cart.clear();
          this.placement.set(order);
          this.title.setTitle(PLACED_TITLE);
          afterNextRender(() => this.orderPlaced()?.focus(), { injector: this.injector });
        },
        error: (error: unknown) => {
          const problem = toProblemDetails(error);
          this.placing.set(false);
          if (isPhoneRejected(problem)) {
            this.changingPhone.set(true);
            this.phoneControl.setErrors({ server: PHONE_MESSAGES['phone'] });
            focusFirstInvalid(this.host.nativeElement, this.injector);
            return;
          }
          if (isPhoneRequired(problem)) {
            this.phoneControl.reset('');
            this.changingPhone.set(true);
            this.focusPhoneField();
          }
          this.failure.set({
            message: describeOrderError(problem, restaurant.name),
            showsMenuLink: isProductUnavailable(problem),
          });
        },
      });
  }

  private savePhoneIfAsked(): Observable<unknown> {
    const phone = this.phoneControl.value.trim();
    if (!this.askingPhone() || phone === this.shownPhone()) {
      return of(null);
    }
    return this.session.changePhone(phone).pipe(tap(() => this.changingPhone.set(false)));
  }

  private focusPhoneField(): void {
    afterNextRender(
      () => this.host.nativeElement.querySelector<HTMLElement>('#cart-phone')?.focus(),
      { injector: this.injector },
    );
  }

  private focusAfterRemoving(position: number): void {
    const remaining = this.lines();
    const next = remaining[Math.min(position, remaining.length - 1)];
    if (next) {
      next.focusStepper();
    } else {
      this.heading()?.nativeElement.focus();
    }
  }
}

function describeQuantity(quantity: number): string {
  return quantity === 1 ? '1 unidad' : `${quantity} unidades`;
}
