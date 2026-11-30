import {
  NO_ACCOUNT_FILTERS,
  NO_RESTAURANT_FILTERS,
  accountParams,
  filteringAccounts,
  filteringRestaurants,
  foundAccounts,
  foundOrders,
  restaurantParams,
  statusesOf,
} from './admin-filters';

describe('the filters of the admin panel', () => {
  it('asks for the accounts only with the filters in use', () => {
    expect(accountParams(NO_ACCOUNT_FILTERS)).toEqual({});
    expect(accountParams({ text: ' ana ', role: 'OWNER', onlySuspended: true })).toEqual({
      q: 'ana',
      role: 'OWNER',
      suspended: 'true',
    });
    expect(filteringAccounts({ ...NO_ACCOUNT_FILTERS, text: '   ' })).toBe(false);
  });

  it('asks for the restaurants only with the filters in use', () => {
    expect(restaurantParams(NO_RESTAURANT_FILTERS)).toEqual({});
    expect(restaurantParams({ text: 'casona', state: 'SUSPENDED' })).toEqual({
      q: 'casona',
      state: 'SUSPENDED',
    });
    expect(filteringRestaurants({ text: '', state: 'OPEN' })).toBe(true);
  });

  it('turns each group of orders into its statuses', () => {
    expect(statusesOf('all')).toEqual([]);
    expect(statusesOf('active')).toEqual(['PLACED', 'ACCEPTED', 'IN_PREPARATION', 'READY']);
    expect(statusesOf('finished')).toEqual(['PICKED_UP', 'REJECTED', 'CANCELLED']);
  });

  it('says how many it found', () => {
    expect(foundAccounts(0)).toBe('No encontramos cuentas con esos filtros.');
    expect(foundAccounts(1)).toBe('Encontramos 1 cuenta.');
    expect(foundOrders(12)).toBe('Encontramos 12 pedidos.');
    expect(foundOrders(0, 'active')).toBe('No hay pedidos en curso.');
  });
});
