import { HttpClient } from '@angular/common/http';
import { DestroyRef, Injectable, inject, signal } from '@angular/core';
import { LiveConnection } from '@core/live/live-connection';
import { OPEN_EVENT_SOURCE } from '@core/live/server-events';
import { environment } from '@env/environment';
import { Subscription } from 'rxjs';

export const OWNER_ORDERS_URL = `${environment.apiUrl}/v1/restaurants/mine/orders`;

interface Counted {
  totalItems: number;
}

@Injectable({ providedIn: 'root' })
export class PendingOrders {
  private readonly http = inject(HttpClient);
  private readonly openEventSource = inject(OPEN_EVENT_SOURCE);
  private readonly current = signal<number | null>(null);
  private connection: LiveConnection<unknown> | null = null;
  private listening = new Subscription();
  private request: Subscription | null = null;
  private watching = false;

  readonly count = this.current.asReadonly();

  constructor() {
    inject(DestroyRef).onDestroy(() => this.stop());
  }

  watch(): void {
    if (this.watching && (this.connection || this.request)) {
      return;
    }
    this.watching = true;
    this.refresh();
  }

  stop(): void {
    this.watching = false;
    this.listening.unsubscribe();
    this.request?.unsubscribe();
    this.request = null;
    this.connection?.close();
    this.connection = null;
    this.current.set(null);
  }

  private refresh(): void {
    this.request?.unsubscribe();
    this.request = this.http
      .get<Counted>(OWNER_ORDERS_URL, { params: { status: 'PLACED', page: 0, size: 1 } })
      .subscribe({
        next: ({ totalItems }) => {
          this.request = null;
          this.current.set(totalItems);
          this.follow();
        },
        error: () => {
          this.request = null;
        },
      });
  }

  private follow(): void {
    if (this.connection || !this.watching) {
      return;
    }
    const connection = new LiveConnection<unknown>(
      this.openEventSource,
      `${OWNER_ORDERS_URL}/events`,
      'order',
    );
    this.connection = connection;
    this.listening = new Subscription();
    this.listening.add(connection.messages$.subscribe(() => this.refresh()));
    this.listening.add(connection.reconnected$.subscribe(() => this.refresh()));
    this.listening.add(connection.refused$.subscribe(() => this.refresh()));
  }
}
