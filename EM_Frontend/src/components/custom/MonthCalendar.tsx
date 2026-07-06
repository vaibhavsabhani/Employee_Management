"use client";

import { ReactNode, useMemo } from "react";
import { ChevronLeft, ChevronRight, Loader2 } from "lucide-react";

export type CalendarDayInfo = {
  day: number;
  dateStr: string;
  isToday: boolean;
  isFuture: boolean;
  isWeekend: boolean;
};

type MonthCalendarProps = {
  month: string;
  onMonthChange: (month: string) => void;
  title?: string;
  loading?: boolean;
  renderDay: (info: CalendarDayInfo) => ReactNode;
  legend?: ReactNode;
  /** Disable navigating past the current month (e.g. attendance history, which has no future data). Defaults to false — most calendars (holidays, leave) need to browse forward. */
  disableFuture?: boolean;
};

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

const pad = (n: number) => String(n).padStart(2, "0");

function currentMonthStr(): string {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
}
function todayStr(): string {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
function addMonth(monthStr: string, delta: number): string {
  const [y, m] = monthStr.split("-").map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
}
function formatMonthLabel(monthStr: string): string {
  const [y, m] = monthStr.split("-").map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString("en-IN", {
    month: "long",
    year: "numeric",
  });
}

/**
 * Reusable month-grid calendar. Cell content/coloring is fully delegated to
 * `renderDay` so this component stays agnostic of what's being displayed
 * (attendance, holidays, leave, ...). Mirrors the responsive grid mechanics
 * already proven in MyAttendancePage.
 */
export function MonthCalendar({
  month,
  onMonthChange,
  title,
  loading,
  renderDay,
  legend,
  disableFuture = false,
}: MonthCalendarProps) {
  const thisMonth = currentMonthStr();
  const today = todayStr();

  const days = useMemo<CalendarDayInfo[]>(() => {
    const [y, m] = month.split("-").map(Number);
    const daysInMonth = new Date(y, m, 0).getDate();
    const out: CalendarDayInfo[] = [];
    for (let d = 1; d <= daysInMonth; d++) {
      const dateStr = `${y}-${pad(m)}-${pad(d)}`;
      const weekday = new Date(y, m - 1, d).getDay();
      out.push({
        day: d,
        dateStr,
        isToday: dateStr === today,
        isFuture: dateStr > today,
        isWeekend: weekday === 0 || weekday === 6,
      });
    }
    return out;
  }, [month, today]);

  const leadingBlanks = useMemo(() => {
    const [y, m] = month.split("-").map(Number);
    return new Date(y, m - 1, 1).getDay();
  }, [month]);

  return (
    <div className="relative rounded-3xl border border-border bg-card p-4 sm:p-6">
      {loading && (
        <div className="absolute inset-0 z-10 flex items-center justify-center rounded-3xl bg-card/60 backdrop-blur-[1px]">
          <Loader2 className="size-7 animate-spin text-violet-500" />
        </div>
      )}

      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        {title && (
          <h2 className="text-base font-bold text-foreground">{title}</h2>
        )}

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => onMonthChange(addMonth(month, -1))}
            className="flex size-9 shrink-0 items-center justify-center rounded-xl border border-border bg-card text-foreground transition hover:bg-muted"
            aria-label="Previous month"
          >
            <ChevronLeft className="size-4" />
          </button>
          <div className="min-w-36 rounded-xl border border-border bg-card px-3 py-2 text-center text-sm font-semibold text-foreground">
            {formatMonthLabel(month)}
          </div>
          <button
            onClick={() => onMonthChange(addMonth(month, 1))}
            disabled={disableFuture && month >= thisMonth}
            className="flex size-9 shrink-0 items-center justify-center rounded-xl border border-border bg-card text-foreground transition hover:bg-muted disabled:cursor-not-allowed disabled:opacity-40"
            aria-label="Next month"
          >
            <ChevronRight className="size-4" />
          </button>
          {month !== thisMonth && (
            <button
              onClick={() => onMonthChange(thisMonth)}
              className="h-9 shrink-0 rounded-xl bg-sidebar-primary px-3 text-xs font-semibold text-white transition hover:opacity-90"
            >
              Today
            </button>
          )}
        </div>
      </div>

      <div className="mt-5 grid grid-cols-7 gap-1.5 sm:gap-2.5">
        {WEEKDAYS.map((w, i) => (
          <div
            key={w}
            className={`text-center text-[10px] font-bold uppercase tracking-wider ${
              i === 0 || i === 6 ? "text-violet-400" : "text-muted-foreground"
            }`}
          >
            {w}
          </div>
        ))}
      </div>

      <div className="mt-2 grid grid-cols-7 gap-1.5 sm:gap-2.5">
        {Array.from({ length: leadingBlanks }).map((_, i) => (
          <div key={`b-${i}`} />
        ))}
        {days.map((info) => renderDay(info))}
      </div>

      {legend && (
        <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2">{legend}</div>
      )}
    </div>
  );
}

export default MonthCalendar;
