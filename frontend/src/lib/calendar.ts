import { toIsoDate } from "@/lib/kanban";

/** The days shown for a month, as full weeks from Monday to Sunday. */
export const monthDays = (year: number, month: number) => {
  const first = new Date(year, month, 1);
  const leading = (first.getDay() + 6) % 7;
  const length = new Date(year, month + 1, 0).getDate();
  const count = Math.ceil((leading + length) / 7) * 7;
  return Array.from({ length: count }, (_, index) => {
    const date = new Date(year, month, 1 - leading + index);
    return { iso: toIsoDate(date), day: date.getDate(), isInMonth: date.getMonth() === month };
  });
};
