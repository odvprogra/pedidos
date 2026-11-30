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
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { ROLE_LABELS } from '@core/auth/account';
import {
  MAX_PHONE_INPUT_LENGTH,
  formatPhone,
  isPhoneRejected,
  phoneValidator,
} from '@core/auth/phone';
import { SessionStore } from '@core/auth/session-store';
import { toProblemDetails } from '@core/http/problem-details';
import { Alert } from '@shared/ui/alert/alert';
import { Button } from '@shared/ui/button/button';
import { SecondaryButton } from '@shared/ui/button/secondary-button';
import { FormField } from '@shared/ui/form-field/form-field';
import { PageHeader } from '@shared/ui/page-header/page-header';
import { Spinner } from '@shared/ui/spinner/spinner';
import { NoticeSlot } from '@shared/ui/sticky-notice/notice-slot';
import { StickyNotice } from '@shared/ui/sticky-notice/sticky-notice';
import { TextInput } from '@shared/ui/text-input/text-input';
import { focusFirstInvalid } from '@shared/utils/focus-first-invalid';
import { ValidationMessages, validationMessage } from '@shared/utils/validation-message';

const PHONE_MESSAGES: ValidationMessages = {
  required: 'Escribe tu teléfono.',
  phone: 'Escribe un teléfono de 7 a 15 dígitos, como 7123 4567.',
};

@Component({
  selector: 'app-account-page',
  imports: [
    ReactiveFormsModule,
    Alert,
    Button,
    FormField,
    PageHeader,
    SecondaryButton,
    Spinner,
    StickyNotice,
    TextInput,
  ],
  templateUrl: './account-page.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AccountPage {
  private readonly session = inject(SessionStore);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly header = viewChild.required(PageHeader);
  private readonly phoneButton = viewChild<ElementRef<HTMLButtonElement>>('phoneButton');

  protected readonly account = this.session.account;
  protected readonly initial = computed(
    () => this.account()?.name.trim().charAt(0).toUpperCase() ?? '',
  );
  protected readonly roleLabel = computed(() => {
    const account = this.account();
    return account ? ROLE_LABELS[account.role] : '';
  });
  protected readonly isCustomer = computed(() => this.account()?.role === 'CUSTOMER');
  protected readonly phone = computed(() => {
    const phone = this.account()?.phone;
    return phone ? formatPhone(phone) : null;
  });
  protected readonly phoneLimit = MAX_PHONE_INPUT_LENGTH;
  protected readonly phoneForm = inject(NonNullableFormBuilder).group({
    phone: ['', phoneValidator],
  });
  protected readonly editingPhone = signal(false);
  protected readonly savingPhone = signal(false);
  protected readonly phoneFailure = signal<string | null>(null);
  protected readonly notice = new NoticeSlot();
  protected readonly loggingOut = signal(false);
  protected readonly failed = signal(false);

  constructor() {
    if (inject(Router).currentNavigation()?.previousNavigation) {
      afterNextRender(() => this.header().focus());
    }
  }

  protected phoneMessage(): string | null {
    return validationMessage(this.phoneForm.controls.phone, PHONE_MESSAGES);
  }

  protected editPhone(): void {
    this.phoneForm.reset({ phone: this.phone() ?? '' });
    this.phoneFailure.set(null);
    this.notice.clear();
    this.editingPhone.set(true);
    afterNextRender(() => this.host.nativeElement.querySelector<HTMLElement>('#phone')?.focus(), {
      injector: this.injector,
    });
  }

  protected cancelPhone(): void {
    if (this.savingPhone()) {
      return;
    }
    this.editingPhone.set(false);
    this.focusPhoneButton();
  }

  protected savePhone(): void {
    if (this.savingPhone()) {
      return;
    }
    this.phoneForm.markAllAsTouched();
    if (this.phoneForm.invalid) {
      focusFirstInvalid(this.host.nativeElement, this.injector);
      return;
    }
    this.savingPhone.set(true);
    this.phoneFailure.set(null);
    this.session
      .changePhone(this.phoneForm.controls.phone.value.trim())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.savingPhone.set(false);
          this.editingPhone.set(false);
          this.notice.show('success', 'Guardamos tu teléfono.');
          this.focusPhoneButton();
        },
        error: (error: unknown) => {
          const problem = toProblemDetails(error);
          this.savingPhone.set(false);
          if (isPhoneRejected(problem)) {
            this.phoneForm.controls.phone.setErrors({ server: PHONE_MESSAGES['phone'] });
            focusFirstInvalid(this.host.nativeElement, this.injector);
          } else {
            this.phoneFailure.set(problem.detail);
          }
        },
      });
  }

  protected logOut(): void {
    if (this.loggingOut()) {
      return;
    }
    this.loggingOut.set(true);
    this.failed.set(false);
    this.session
      .logOut()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.loggingOut.set(false);
          this.router.navigateByUrl('/');
        },
        error: () => {
          this.loggingOut.set(false);
          this.failed.set(true);
        },
      });
  }

  private focusPhoneButton(): void {
    afterNextRender(() => this.phoneButton()?.nativeElement.focus(), { injector: this.injector });
  }
}
