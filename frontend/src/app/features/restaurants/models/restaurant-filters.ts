import { RESTAURANT_CATEGORIES, RestaurantCategory } from '@shared/utils/restaurant-category';

export interface RestaurantFilters {
  text: string;
  category: RestaurantCategory | null;
  onlyOpen: boolean;
}

export const NO_FILTERS: RestaurantFilters = { text: '', category: null, onlyOpen: false };

export const SEARCH_LIMIT = 60;

export function filterParams(filters?: RestaurantFilters): Record<string, string> {
  if (!filters) {
    return {};
  }
  const params: Record<string, string> = {};
  const text = filters.text.trim();
  if (text) {
    params['q'] = text;
  }
  if (filters.category) {
    params['category'] = filters.category;
  }
  if (filters.onlyOpen) {
    params['open'] = 'true';
  }
  return params;
}

export function sameFilters(first: RestaurantFilters, second: RestaurantFilters): boolean {
  return (
    first.text.trim() === second.text.trim() &&
    first.category === second.category &&
    first.onlyOpen === second.onlyOpen
  );
}

export function onlyOpenFilter(filters: RestaurantFilters): boolean {
  return filters.onlyOpen && filters.text.trim() === '' && filters.category === null;
}

export function isFiltering(filters: RestaurantFilters): boolean {
  return filters.text.trim() !== '' || filters.category !== null || filters.onlyOpen;
}

export function filtersFromUrl(params: { get(name: string): string | null }): RestaurantFilters {
  const category = params.get('tipo');
  return {
    text: (params.get('q') ?? '').slice(0, SEARCH_LIMIT),
    category: RESTAURANT_CATEGORIES.includes(category as RestaurantCategory)
      ? (category as RestaurantCategory)
      : null,
    onlyOpen: params.get('abiertos') === '1',
  };
}

export function filtersToUrl(filters: RestaurantFilters): Record<string, string | null> {
  const text = filters.text.trim();
  return {
    q: text || null,
    tipo: filters.category,
    abiertos: filters.onlyOpen ? '1' : null,
  };
}

export function foundMessage(total: number): string {
  if (total === 0) {
    return 'No encontramos restaurantes con esos filtros.';
  }
  return total === 1 ? 'Encontramos 1 restaurante.' : `Encontramos ${total} restaurantes.`;
}
