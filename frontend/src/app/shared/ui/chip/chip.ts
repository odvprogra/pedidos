import { Directive } from '@angular/core';

@Directive({
  selector: 'button[appChip]',
  host: {
    class:
      'inline-flex min-h-11 shrink-0 items-center gap-2 rounded-full border border-line bg-surface px-4 text-sm font-bold whitespace-nowrap text-ink transition hover:border-brand focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand aria-pressed:border-brand aria-pressed:bg-brand aria-pressed:text-white aria-[current=true]:border-brand aria-[current=true]:bg-brand aria-[current=true]:text-white',
  },
})
export class Chip {}
