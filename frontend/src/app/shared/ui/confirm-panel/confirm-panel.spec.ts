import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ConfirmPanel } from './confirm-panel';

@Component({
  imports: [ConfirmPanel],
  template: `
    <app-confirm-panel
      panelId="reject"
      question="¿Rechazar el pedido #15?"
      consequence="Ana Rojas verá el motivo en su pedido."
      confirmLabel="Sí, rechazar"
      (cancelled)="cancelled.set(cancelled() + 1)"
    >
      @if (withChoice()) {
        <label
          ><input type="radio" name="reason" data-confirm-focus /> Hay demasiados pedidos</label
        >
      }
    </app-confirm-panel>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class Host {
  readonly withChoice = signal(false);
  readonly cancelled = signal(0);
}

async function render(withChoice: boolean) {
  const fixture = TestBed.createComponent(Host);
  fixture.componentInstance.withChoice.set(withChoice);
  await fixture.whenStable();
  return { host: fixture.componentInstance, element: fixture.nativeElement as HTMLElement };
}

describe('ConfirmPanel', () => {
  it('puts the focus on the button that keeps things as they are', async () => {
    const { element } = await render(false);

    expect(document.activeElement?.textContent?.trim()).toBe('Cancelar');
    expect(element.querySelector('[role="group"]')?.textContent).toContain(
      '¿Rechazar el pedido #15?',
    );
  });

  it('shows the content it receives and gives the focus to the choice it marks', async () => {
    const { element } = await render(true);
    const choice = element.querySelector<HTMLInputElement>('[data-confirm-focus]');

    expect(choice?.closest('[role="group"]')).not.toBeNull();
    expect(document.activeElement).toBe(choice);
  });

  it('closes with Escape from its own content too', async () => {
    const { host, element } = await render(true);

    element
      .querySelector('[data-confirm-focus]')
      ?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));

    expect(host.cancelled()).toBe(1);
  });
});
