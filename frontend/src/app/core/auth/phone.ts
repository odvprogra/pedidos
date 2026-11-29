import { AbstractControl, ValidationErrors } from '@angular/forms';
import { ProblemDetails } from '@core/http/problem-details';

export const MAX_PHONE_INPUT_LENGTH = 30;

const SEPARATORS = /[ \t\n\v\f\r.()-]/g;
const PHONE = /^\+?\d{7,15}$/;
const READABLE = /^(\+591)?(\d{4})(\d{4})$/;

export function phoneValidator(control: AbstractControl<string>): ValidationErrors | null {
  const value = control.value;
  if (value.trim() === '') {
    return { required: true };
  }
  return PHONE.test(value.replace(SEPARATORS, '')) ? null : { phone: true };
}

export function formatPhone(phone: string): string {
  const parts = READABLE.exec(phone);
  if (!parts) {
    return phone;
  }
  const [, prefix, first, second] = parts;
  return [prefix, first, second].filter(Boolean).join(' ');
}

export function isPhoneRejected(problem: ProblemDetails): boolean {
  return (
    problem.code === 'identity.invalid_phone' ||
    (problem.errors ?? []).some((violation) => violation.field === 'phone')
  );
}
