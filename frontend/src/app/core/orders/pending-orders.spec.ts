import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { FakeEventSources } from '@core/live/fake-event-sources';
import { OPEN_EVENT_SOURCE } from '@core/live/server-events';
import { PendingOrders } from './pending-orders';

const COUNT_URL = '/api/v1/restaurants/mine/orders?status=PLACED&page=0&size=1';
const EVENTS_URL = '/api/v1/restaurants/mine/orders/events';

describe('PendingOrders', () => {
  let events: FakeEventSources;
  let httpTesting: HttpTestingController;
  let pending: PendingOrders;

  beforeEach(() => {
    events = new FakeEventSources();
    TestBed.configureTestingModule({
      providers: [
        { provide: OPEN_EVENT_SOURCE, useValue: events.open },
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    });
    httpTesting = TestBed.inject(HttpTestingController);
    pending = TestBed.inject(PendingOrders);
  });

  afterEach(() => httpTesting.verify());

  function answer(totalItems: number): void {
    httpTesting.expectOne(COUNT_URL).flush({ items: [], page: 0, size: 1, totalItems });
  }

  it('knows nothing until someone watches', () => {
    expect(pending.count()).toBeNull();
    expect(events.opened).toHaveLength(0);
  });

  it('counts the pending orders and then follows the live channel', () => {
    pending.watch();
    expect(events.opened).toHaveLength(0);

    answer(3);

    expect(pending.count()).toBe(3);
    expect(events.latest(EVENTS_URL).closed).toBe(false);
  });

  it('counts again with every change and every reconnection', () => {
    pending.watch();
    answer(3);
    const source = events.latest(EVENTS_URL);
    source.connect();

    source.emit('order', { orderId: 9, status: 'PLACED' });
    answer(4);
    expect(pending.count()).toBe(4);

    source.drop();
    source.connect();
    answer(2);
    expect(pending.count()).toBe(2);
  });

  it('counts again when the server refuses the channel, so an expired session shows', () => {
    pending.watch();
    answer(3);

    events.latest(EVENTS_URL).refuse();

    answer(3);
    expect(pending.count()).toBe(3);
  });

  it('watches only once however many times it is asked', () => {
    pending.watch();
    pending.watch();
    answer(1);
    pending.watch();

    expect(events.opened).toHaveLength(1);
  });

  it('stays unknown and does not follow the channel when the count fails', () => {
    pending.watch();
    httpTesting
      .expectOne(COUNT_URL)
      .flush(
        { status: 404, code: 'restaurant.not_found' },
        { status: 404, statusText: 'Not Found' },
      );

    expect(pending.count()).toBeNull();
    expect(events.opened).toHaveLength(0);

    pending.watch();
    answer(0);
    expect(pending.count()).toBe(0);
  });

  it('keeps the last count when counting again fails', () => {
    pending.watch();
    answer(3);
    const source = events.latest(EVENTS_URL);
    source.connect();

    source.emit('order', { orderId: 9, status: 'PLACED' });
    httpTesting.expectOne(COUNT_URL).flush({ status: 500 }, { status: 500, statusText: 'Error' });

    expect(pending.count()).toBe(3);
  });

  it('closes the channel and forgets the count when it stops', () => {
    pending.watch();
    answer(5);
    const source = events.latest(EVENTS_URL);

    pending.stop();

    expect(source.closed).toBe(true);
    expect(pending.count()).toBeNull();
  });
});
