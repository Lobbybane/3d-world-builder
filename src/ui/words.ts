/** Numbers and dates the way players read them. */
import { MONTH, YEAR } from '../config/balance.ts';

const MONTHS = ['March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December', 'January', 'February'];

export const count = (n: number): string => Math.round(n).toLocaleString('en');
export const money = (n: number): string => `${n < 0 ? '−' : ''}$${count(Math.abs(n))}`;
export const signed = (n: number): string => (n > 0 ? `+${money(n)}` : money(n));

/** Cities are founded on the first day of spring. */
export function date(tick: number): string {
  return `${(tick % MONTH) + 1} ${MONTHS[Math.floor(tick / MONTH) % 12]}, year ${Math.floor(tick / YEAR) + 1}`;
}
