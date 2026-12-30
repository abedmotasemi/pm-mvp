import { monthDays } from "@/lib/calendar";

it.each([
  [2027, 0, 35, "2026-12-28", "2027-01-31"],
  [2027, 1, 28, "2027-02-01", "2027-02-28"], // exactly four weeks
  [2028, 1, 35, "2028-01-31", "2028-03-05"], // leap year
  [2026, 10, 42, "2026-10-26", "2026-12-06"],
])("covers %i-%i in full weeks", (year, month, count, first, last) => {
  const days = monthDays(year, month);
  expect(days).toHaveLength(count);
  expect([days[0].iso, days.at(-1)?.iso]).toEqual([first, last]);
  expect(new Set(days.map((day) => day.iso)).size).toBe(count);
  expect(days.filter((day) => day.isInMonth)[0].day).toBe(1);
});
