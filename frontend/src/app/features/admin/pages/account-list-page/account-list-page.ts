import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  afterNextRender,
  computed,
  inject,
  Injector,
  signal,
  viewChild,
} from '@angular/core';
import { SessionStore } from '@core/auth/session-store';
import { EmptyState } from '@shared/ui/empty-state/empty-state';
import { Announce } from '@shared/ui/live-region/announce';
import { LoadError } from '@shared/ui/load-error/load-error';
import { CountPill } from '@shared/ui/page-header/count-pill';
import { PageHeader } from '@shared/ui/page-header/page-header';
import { Pagination } from '@shared/ui/pagination/pagination';
import { Skeleton } from '@shared/ui/skeleton/skeleton';
import { StickyNotice } from '@shared/ui/sticky-notice/sticky-notice';
import { map } from 'rxjs';
import { AccountRow } from '../../components/account-row/account-row';
import { Role } from '@core/auth/account';
import { Button } from '@shared/ui/button/button';
import { Chip } from '@shared/ui/chip/chip';
import { ToggleChip } from '@shared/ui/chip/toggle-chip';
import { SearchField } from '@shared/ui/search-field/search-field';
import { AccountApi } from '../../data-access/account-api';
import {
  ADMIN_SEARCH_LIMIT,
  AccountFilters,
  NO_ACCOUNT_FILTERS,
  ROLE_FILTERS,
  filteringAccounts,
  foundAccounts,
} from '../../models/admin-filters';
import { ModerationList } from '../../data-access/moderation-list';
import { copyFor } from '../../models/account-action';
import { describeAccountError } from '../../models/account-error';
import { AccountSummary } from '../../models/account-summary';

@Component({
  selector: 'app-account-list-page',
  imports: [
    AccountRow,
    Announce,
    Button,
    Chip,
    CountPill,
    EmptyState,
    LoadError,
    PageHeader,
    Pagination,
    SearchField,
    Skeleton,
    ToggleChip,
    StickyNotice,
  ],
  templateUrl: './account-list-page.html',
  host: { class: 'block' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AccountListPage implements OnInit {
  private readonly accountApi = inject(AccountApi);
  private readonly session = inject(SessionStore);
  private readonly header = viewChild(PageHeader);
  private readonly loadError = viewChild(LoadError);
  private readonly searchField = viewChild(SearchField);
  private readonly injector = inject(Injector);

  protected readonly placeholders = [1, 2, 3, 4, 5];
  protected readonly roles = ROLE_FILTERS;
  protected readonly searchLimit = ADMIN_SEARCH_LIMIT;
  protected readonly filters = signal<AccountFilters>(NO_ACCOUNT_FILTERS);
  protected readonly filtering = computed(() => filteringAccounts(this.filters()));
  protected readonly list = new ModerationList<AccountSummary>({
    list: (page, size) => this.accountApi.list(page, size, this.filters()),
    found: foundAccounts,
    apply: (action, account) =>
      this.accountApi
        .apply(action, account.id)
        .pipe(map(() => ({ ...account, suspended: action === 'suspend' }))),
    copyFor,
    describeError: describeAccountError,
    heading: () => this.header(),
    loadError: () => this.loadError(),
  });
  protected readonly ownId = computed(() => this.session.account()?.id);
  protected readonly totalLabel = computed(() => {
    const total = this.list.result()?.totalItems ?? 0;
    return total === 1 ? '1 cuenta' : `${total} cuentas`;
  });

  ngOnInit(): void {
    this.list.start();
  }

  protected search(text: string): void {
    this.update({ ...this.filters(), text });
  }

  protected pickRole(role: Role | null): void {
    this.update({ ...this.filters(), role });
  }

  protected toggleSuspended(): void {
    this.update({ ...this.filters(), onlySuspended: !this.filters().onlySuspended });
  }

  protected clearFilters(): void {
    this.searchField()?.reset();
    this.update(NO_ACCOUNT_FILTERS);
    afterNextRender(() => this.searchField()?.focus(), { injector: this.injector });
  }

  private update(next: AccountFilters): void {
    const current = this.filters();
    if (
      current.text.trim() === next.text.trim() &&
      current.role === next.role &&
      current.onlySuspended === next.onlySuspended
    ) {
      return;
    }
    this.filters.set(next);
    this.list.refine();
  }
}
