import { FormControl } from '@angular/forms';
import { formatPhone, isPhoneRejected, phoneValidator } from './phone';

function errorsOf(value: string) {
  return phoneValidator(new FormControl(value, { nonNullable: true }));
}

describe('phone', () => {
  it.each(['71234567', '+591 712-34567', '(3) 345.6789', '1234567', '+123456789012345'])(
    'accepts %s',
    (phone) => {
      expect(errorsOf(phone)).toBeNull();
    },
  );

  it.each(['', '   '])('asks for a phone when it is blank (%j)', (phone) => {
    expect(errorsOf(phone)).toEqual({ required: true });
  });

  it.each(['123456', '1234567890123456', '7123456a', '++71234567', '7123 4567 +'])(
    'refuses %s because it is not 7 to 15 digits',
    (phone) => {
      expect(errorsOf(phone)).toEqual({ phone: true });
    },
  );

  it.each([
    ['71234567', '7123 4567'],
    ['+59171234567', '+591 7123 4567'],
    ['+123456789012345', '+123456789012345'],
    ['3345678', '3345678'],
  ])('shows %s as %s', (phone, shown) => {
    expect(formatPhone(phone)).toBe(shown);
  });

  it('knows when the account rejected the phone', () => {
    expect(isPhoneRejected({ status: 422, detail: '', code: 'identity.invalid_phone' })).toBe(true);
    expect(
      isPhoneRejected({
        status: 400,
        detail: '',
        code: 'validation_failed',
        errors: [{ field: 'phone', message: 'must not be blank' }],
      }),
    ).toBe(true);
    expect(isPhoneRejected({ status: 500, detail: 'Algo salió mal' })).toBe(false);
  });
});
