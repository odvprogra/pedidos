import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  afterNextRender,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { ROLE_LABELS } from '@core/auth/account';
import { SessionStore } from '@core/auth/session-store';
import { Alert } from '@shared/ui/alert/alert';
import { SecondaryButton } from '@shared/ui/button/secondary-button';
import { PageHeader } from '@shared/ui/page-header/page-header';
import { Spinner } from '@shared/ui/spinner/spinner';

@Component({
  selector: 'app-account-page',
  imports: [Alert, PageHeader, SecondaryButton, Spinner],
  templateUrl: './account-page.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AccountPage {
  private readonly session = inject(SessionStore);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly header = viewChild.required(PageHeader);

  protected readonly account = this.session.account;
  protected readonly initial = computed(
    () => this.account()?.name.trim().charAt(0).toUpperCase() ?? '',
  );
  protected readonly roleLabel = computed(() => {
    const account = this.account();
    return account ? ROLE_LABELS[account.role] : '';
  });
  protected readonly loggingOut = signal(false);
  protected readonly failed = signal(false);

  constructor() {
    if (inject(Router).currentNavigation()?.previousNavigation) {
      afterNextRender(() => this.header().focus());
    }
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
}
