import {
  NO_FILTERS,
  filterParams,
  filtersFromUrl,
  filtersToUrl,
  foundMessage,
  isFiltering,
} from './restaurant-filters';

function urlOf(values: Record<string, string>) {
  return { get: (name: string) => values[name] ?? null };
}

describe('the filters of the restaurant list', () => {
  it('asks the API only for the filters in use', () => {
    expect(filterParams()).toEqual({});
    expect(filterParams(NO_FILTERS)).toEqual({});
    expect(filterParams({ text: '  pizza ', category: 'PIZZA', onlyOpen: true })).toEqual({
      q: 'pizza',
      category: 'PIZZA',
      open: 'true',
    });
  });

  it('knows when the customer is filtering', () => {
    expect(isFiltering(NO_FILTERS)).toBe(false);
    expect(isFiltering({ ...NO_FILTERS, text: '   ' })).toBe(false);
    expect(isFiltering({ ...NO_FILTERS, onlyOpen: true })).toBe(true);
  });

  it('reads the filters of a shared link and ignores what it does not know', () => {
    expect(filtersFromUrl(urlOf({ q: 'pollo', tipo: 'CHICKEN', abiertos: '1' }))).toEqual({
      text: 'pollo',
      category: 'CHICKEN',
      onlyOpen: true,
    });
    expect(filtersFromUrl(urlOf({ tipo: 'TACOS', abiertos: 'si' }))).toEqual(NO_FILTERS);
    expect(filtersFromUrl(urlOf({ q: 'a'.repeat(80) })).text).toHaveLength(60);
  });

  it('writes in the address only the filters in use', () => {
    expect(filtersToUrl(NO_FILTERS)).toEqual({ q: null, tipo: null, abiertos: null });
    expect(filtersToUrl({ text: ' pollo ', category: 'CHICKEN', onlyOpen: true })).toEqual({
      q: 'pollo',
      tipo: 'CHICKEN',
      abiertos: '1',
    });
  });

  it('says how many restaurants it found', () => {
    expect(foundMessage(0)).toBe('No encontramos restaurantes con esos filtros.');
    expect(foundMessage(1)).toBe('Encontramos 1 restaurante.');
    expect(foundMessage(6)).toBe('Encontramos 6 restaurantes.');
  });
});
