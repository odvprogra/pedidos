import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { SecondaryButton, SecondaryButtonTone } from '../button/secondary-button';

const MAPS_SEARCH = 'https://www.google.com/maps/search/?api=1&query=';

export function directionsUrl(place: string, address: string): string {
  return `${MAPS_SEARCH}${encodeURIComponent(`${place}, ${address}`)}`;
}

@Component({
  selector: 'app-directions-link',
  imports: [SecondaryButton],
  templateUrl: './directions-link.html',
  host: { class: 'block' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DirectionsLink {
  readonly place = input.required<string>();
  readonly address = input.required<string>();
  readonly tone = input<SecondaryButtonTone>('neutral');

  protected readonly url = computed(() => directionsUrl(this.place(), this.address()));
}
