// ─────────────────────────────────────────────────────────────
// Real calendar for FY 2027-28 (1 Apr 2027 – 31 Mar 2028, 366 days:
// 2028 is a leap year). Day 1 = 1 Apr 2027; day 0 = opening position.
// Plants work Monday–Saturday; banks close on Sundays, 2nd & 4th
// Saturdays and national holidays; the FX market trades Mon–Fri.
// ─────────────────────────────────────────────────────────────
export type HubCode = 'KOCHI' | 'PUNE';

const DAY_MS = 86_400_000;
export const FY_START = Date.UTC(2027, 3, 1);
const FY_END = Date.UTC(2028, 2, 31);
export const TOTAL_DAYS = Math.round((FY_END - FY_START) / DAY_MS) + 1; // 366
export const QUARTERS = 4;
export const MONTHS = ['Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec', 'Jan', 'Feb', 'Mar'];
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function dateOf(day: number): Date {
  return new Date(FY_START + (day - 1) * DAY_MS);
}

export function dayOfDate(iso: string): number {
  const [y, m, d] = iso.split('-').map(Number);

  return Math.round((Date.UTC(y, m - 1, d) - FY_START) / DAY_MS) + 1;
}

export const weekday = (day: number) => dateOf(day).getUTCDay(); // 0 = Sunday
export const dayOfMonth = (day: number) => dateOf(day).getUTCDate();
export const monthIndex = (day: number) => (dateOf(Math.max(1, day)).getUTCMonth() + 9) % 12; // Apr = 0
export const monthName = (day: number) => MONTHS[monthIndex(day)];
export const isMonthEnd = (day: number) => day >= 1 && dateOf(day + 1).getUTCDate() === 1;

/** Last day of each quarter: 30 Jun, 30 Sep, 31 Dec, 31 Mar */
export const QUARTER_END = ['2027-06-30', '2027-09-30', '2027-12-31', '2028-03-31'].map(dayOfDate);
export const quarterOf = (day: number) => (day <= 0 ? 1 : Math.min(QUARTERS, QUARTER_END.findIndex((e) => day <= e) + 1 || QUARTERS));
export const quarterStart = (q: number) => (q <= 1 ? 1 : QUARTER_END[q - 2] + 1);
export const quarterLength = (q: number) => QUARTER_END[q - 1] - quarterStart(q) + 1;
export const dayInQuarter = (day: number) => (day <= 0 ? 0 : day - quarterStart(quarterOf(day)) + 1);
export const isQuarterEnd = (day: number) => QUARTER_END.includes(day);

/** Gazetted holidays in FY 2027-28 that close the plants (hubs) and banks. */
export const HOLIDAYS: { date: string; name: string; hubs: HubCode[]; national: boolean }[] = [
  { date: '2027-05-01', name: 'Maharashtra Day', hubs: ['PUNE'], national: false },
  { date: '2027-08-15', name: 'Independence Day', hubs: ['KOCHI', 'PUNE'], national: true },
  { date: '2027-10-02', name: 'Gandhi Jayanti', hubs: ['KOCHI', 'PUNE'], national: true },
  { date: '2027-10-29', name: 'Diwali / Deepavali', hubs: ['KOCHI', 'PUNE'], national: true },
  { date: '2027-12-25', name: 'Christmas', hubs: ['KOCHI', 'PUNE'], national: true },
  { date: '2028-01-26', name: 'Republic Day', hubs: ['KOCHI', 'PUNE'], national: true },
  { date: '2028-03-11', name: 'Holi', hubs: ['PUNE'], national: false },
];

const HOLIDAY_DAYS = HOLIDAYS.map((h) => ({ ...h, day: dayOfDate(h.date) }));

export function holidayName(day: number, hub?: HubCode): string | null {
  const h = HOLIDAY_DAYS.find((x) => x.day === day && (hub ? x.hubs.includes(hub) : x.national));

  return h ? h.name : null;
}

export const isNationalHoliday = (day: number) => HOLIDAY_DAYS.some((h) => h.day === day && h.national);

/** Plant runs (Mon–Sat, not a holiday at that hub) */
export const isPlantDay = (day: number, hub: HubCode) => weekday(day) !== 0 && !holidayName(day, hub);

/** Head office / dispatch / customers' purchasing open */
export const isWorkingDay = (day: number) => weekday(day) !== 0 && !isNationalHoliday(day);

/** Banks: closed Sundays, 2nd & 4th Saturdays and national holidays */
export function isBankDay(day: number): boolean {
  const wd = weekday(day);

  if (wd === 0 || isNationalHoliday(day)) return false;

  if (wd === 6) {
    const nth = Math.ceil(dayOfMonth(day) / 7);

    if (nth === 2 || nth === 4) return false;
  }

  return true;
}

/** Interbank FX market: Mon–Fri */
export const isFxDay = (day: number) => {
  const wd = weekday(day);

  return wd >= 1 && wd <= 5 && !isNationalHoliday(day);
};

export function nextWorkingDay(day: number): number {
  let d = day;

  while (!isWorkingDay(d)) d++;

  return d;
}

/** A payment due on a bank holiday is on time if made on the next bank day */
export function nextBankDay(day: number): number {
  let d = Math.max(1, day);

  while (!isBankDay(d) && d < TOTAL_DAYS + 7) d++;

  return d;
}

export function prevBankDay(day: number): number {
  let d = day;

  while (d > 1 && !isBankDay(d)) d--;

  return d;
}

/** "12 Apr" */
export function dateLabel(day: number): string {
  if (day <= 0) return '31 Mar 2027 (opening)';
  const d = dateOf(day);

  return `${d.getUTCDate()} ${MONTHS[monthIndex(day)]}`;
}

/** "Mon 12 Apr 2027" */
export function longDate(day: number): string {
  if (day <= 0) return 'Wed 31 Mar 2027';
  const d = dateOf(day);

  return `${WEEKDAYS[d.getUTCDay()]} ${d.getUTCDate()} ${MONTHS[monthIndex(day)]} ${d.getUTCFullYear()}`;
}

export function dayNote(day: number): string | null {
  if (day <= 0) return null;

  if (weekday(day) === 0) return 'Sunday – plants & banks closed';
  const h = HOLIDAY_DAYS.filter((x) => x.day === day);

  if (h.length) return `${h[0].name} – ${h[0].national ? 'holiday' : `holiday at ${h[0].hubs.map((x) => (x === 'KOCHI' ? 'Kochi' : 'Pune')).join(' & ')}`}`;

  if (!isBankDay(day)) return 'Bank holiday (2nd/4th Saturday)';

  return null;
}

/** Advance-tax due dates (Sec 211): cumulative 15 / 45 / 75 / 100 % */
export const ADVANCE_TAX = [
  { date: '2027-06-15', cum: 0.15 },
  { date: '2027-09-15', cum: 0.45 },
  { date: '2027-12-15', cum: 0.75 },
  { date: '2028-03-15', cum: 1.0 },
].map((x) => ({ ...x, day: prevBankDay(dayOfDate(x.date)) }));
