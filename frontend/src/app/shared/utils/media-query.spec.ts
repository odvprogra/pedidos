import { TestBed } from '@angular/core/testing';
import { FakeMediaQueryList } from './fake-media-query-list';
import { MATCH_MEDIA, mediaQuery } from './media-query';

describe('mediaQuery', () => {
  function watch(list: FakeMediaQueryList | null, fallback?: boolean) {
    const queries: string[] = [];
    TestBed.configureTestingModule({
      providers: [
        {
          provide: MATCH_MEDIA,
          useValue: (query: string) => {
            queries.push(query);
            return list?.asList() ?? null;
          },
        },
      ],
    });
    const matches = TestBed.runInInjectionContext(() => mediaQuery('(min-width: 64rem)', fallback));
    return { matches, queries };
  }

  it('says whether the screen matches the query now', () => {
    const { matches, queries } = watch(new FakeMediaQueryList(false));

    expect(queries).toEqual(['(min-width: 64rem)']);
    expect(matches()).toBe(false);
  });

  it('follows the screen when it changes size', () => {
    const list = new FakeMediaQueryList(false);
    const { matches } = watch(list);

    list.change(true);

    expect(matches()).toBe(true);
  });

  it('stops listening when its owner is destroyed', () => {
    const list = new FakeMediaQueryList(true);
    watch(list);

    TestBed.resetTestingModule();

    expect(list.listening).toBe(0);
  });

  it('uses the fallback when the browser cannot tell', () => {
    expect(watch(null).matches()).toBe(true);
    TestBed.resetTestingModule();
    expect(watch(null, false).matches()).toBe(false);
  });
});
