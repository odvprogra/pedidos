import { ChangeDetectionStrategy, Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Page } from '@core/http/page';
import { Announcer } from '@shared/ui/live-region/announcer';
import { Observable, Subject, of } from 'rxjs';
import { ModerationList } from './moderation-list';

interface Item {
  id: number;
  name: string;
}

function pageOf(items: Item[], page = 0): Page<Item> {
  return { items, page, size: 20, totalItems: items.length, totalPages: 1 };
}

@Component({ template: '', changeDetection: ChangeDetectionStrategy.OnPush })
class Host {
  readonly requests: { page: number; answer: Subject<Page<Item>> }[] = [];
  readonly list = new ModerationList<Item>({
    list: (page) => {
      const answer = new Subject<Page<Item>>();
      this.requests.push({ page, answer });
      return answer as Observable<Page<Item>>;
    },
    apply: (_action, item) => of(item),
    copyFor: () => ({
      label: '',
      target: '',
      working: '',
      question: '',
      consequence: '',
      confirm: '',
      done: '',
    }),
    describeError: (problem) => problem.detail,
    found: (total) => `Encontramos ${total}.`,
    heading: () => undefined,
    loadError: () => undefined,
  });
}

describe('ModerationList', () => {
  let host: Host;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    host = TestBed.createComponent(Host).componentInstance;
  });

  function announced(): string[] {
    return TestBed.inject(Announcer)
      .shown()
      .map(({ message }) => message);
  }

  it('loads the first page when it starts', () => {
    host.list.start();
    host.requests[0].answer.next(pageOf([{ id: 1, name: 'Ana' }]));

    expect(host.requests.map(({ page }) => page)).toEqual([0]);
    expect(host.list.result()?.items).toEqual([{ id: 1, name: 'Ana' }]);
    expect(announced()).toEqual([]);
  });

  it('loads the first page again with new filters and announces what it found', () => {
    host.list.start();
    host.requests[0].answer.next(
      pageOf([
        { id: 1, name: 'Ana' },
        { id: 2, name: 'Luis' },
      ]),
    );

    host.list.refine();
    host.requests[1].answer.next(pageOf([{ id: 2, name: 'Luis' }]));

    expect(host.requests[1].page).toBe(0);
    expect(host.list.result()?.items).toEqual([{ id: 2, name: 'Luis' }]);
    expect(announced()).toEqual(['Encontramos 1.']);
  });

  it('drops the answer of an older search that arrives late', () => {
    host.list.start();
    host.requests[0].answer.next(pageOf([]));
    host.list.refine();
    host.list.refine();

    host.requests[2].answer.next(pageOf([{ id: 3, name: 'Carla' }]));
    host.requests[1].answer.next(pageOf([{ id: 9, name: 'Vieja' }]));

    expect(host.list.result()?.items).toEqual([{ id: 3, name: 'Carla' }]);
  });
});
