import React, { useEffect, useMemo, useState } from "react";
import { DayRecord } from "../app/attendance/MyAttendancePage";

type Cell = {
  day: number;
  dateStr: string;
  record: DayRecord | null;
  isFuture: boolean;
  isToday: boolean;
  isWeekend: boolean;
} | null;

/* ── date helpers ───────────────────────────────── */
const pad = (n: number) => String(n).padStart(2, "0");

function currentMonthStr(): string {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
}

function todayStr(): string {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

const useCells = () => {
  const today = todayStr();
  const thisMonth = currentMonthStr();
  const [data, setData] = useState<DayRecord[]>([]);
  const [month, setMonth] = useState(thisMonth);
  const [selectedDate, setSelectedDate] = useState(today);
  
  useEffect(() => {
    setSelectedDate(month === thisMonth ? today : `${month}-01`);
  }, [month, thisMonth, today]);

  const cells = useMemo<Cell[]>(() => {
    const [y, m] = month.split("-").map(Number);
    const startWeekday = new Date(y, m - 1, 1).getDay();
    const daysInMonth = new Date(y, m, 0).getDate();
    const recordMap = new Map(data.map((d) => [d.date, d]));
    const out: Cell[] = [];
    for (let i = 0; i < startWeekday; i++) out.push(null);
    for (let d = 1; d <= daysInMonth; d++) {
      const dateStr = `${y}-${pad(m)}-${pad(d)}`;
      const weekday = new Date(y, m - 1, d).getDay();
      out.push({
        day: d,
        dateStr,
        record: recordMap.get(dateStr) ?? null,
        isFuture: dateStr > today,
        isToday: dateStr === today,
        isWeekend: weekday === 0 || weekday === 6,
      });
    }
    return out;
  }, [month, data, today]);

  return { cells, month, setMonth, thisMonth, today, data, setData , selectedDate , setSelectedDate };
};

export default useCells;
