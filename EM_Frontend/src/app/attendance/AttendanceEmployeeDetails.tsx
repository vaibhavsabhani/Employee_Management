"use client";

import { useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  CalendarCheck2,
  CalendarDays,
  CalendarOff,
  CheckCircle2,
  Clock3,
  Loader2,
  Timer,
  UserRoundX,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { Button } from "@/src/components/ui/button";
import { PageHeader } from "@/src/components/custom/PageHeader";
import MonthCalendar, { CalendarDayInfo } from "@/src/components/custom/MonthCalendar";
import {
  Avatar,
  AvatarFallback,
  AvatarImage,
} from "@/src/components/ui/avatar";
import { Card, CardContent } from "@/src/components/ui/card";
import { useLazyGetEmployeeMonthlyAttendanceQuery } from "@/src/store/action/attendance/attendance";

type Employee = {
  id: string;
  firstName: string;
  middleName?: string | null;
  lastName: string;
  email: string;
  profilePicture?: string | null;
};

type AttendanceDay = {
  date: string;
  effectiveStatus: string;
  isFuture: boolean;
  attendance?: { notes?: string | null } | null;
  timeEntry?: { startTime: string; endTime: string | null; workingMinutes: number } | null;
  leave?: { reason?: string | null; leaveType?: { name?: string } | null; isHalfDay?: boolean } | null;
  holidayName?: string | null;
};

const todayNow = () => new Intl.DateTimeFormat("en-CA", { timeZone: process.env.NEXT_PUBLIC_APP_TIMEZONE ?? "Asia/Kolkata" }).format(new Date());
const monthNow = () => todayNow().slice(0, 7);

function initials(firstName: string, lastName: string) {
  return `${firstName.charAt(0)}${lastName.charAt(0)}`.toUpperCase();
}

function formatTime(value?: string | null) {
  if (!value) return "Not recorded";
  const [hours, minutes] = value.split(":").map(Number);
  if (!Number.isFinite(hours) || !Number.isFinite(minutes)) return value;
  return new Date(2000, 0, 1, hours, minutes).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}

function formatMinutes(value?: number | null) {
  if (value === undefined || value === null) return "Not recorded";
  const minutes = Math.max(0, Math.floor(value));
  return `${Math.floor(minutes / 60)}h ${String(minutes % 60).padStart(2, "0")}m`;
}

function statusLabel(day?: AttendanceDay) {
  if (!day) return "No data";
  switch (day.effectiveStatus) {
    case "present": return "Present";
    case "absent": return "Absent";
    case "approved-leave": return "Approved leave";
    case "on-leave": return "Approved leave";
    case "half-day": return "Half day";
    case "holiday": return "Holiday";
    case "weekly-off": return "Weekly off";
    case "future": return "Future date";
    default: return "Not marked";
  }
}

function statusStyles(status: string, selected: boolean) {
  const colors: Record<string, string> = {
    present: "border-emerald-300 bg-emerald-100 text-emerald-900 hover:bg-emerald-200 dark:border-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-200 dark:hover:bg-emerald-900/80",
    absent: "border-rose-300 bg-rose-100 text-rose-900 hover:bg-rose-200 dark:border-rose-700 dark:bg-rose-950/70 dark:text-rose-200 dark:hover:bg-rose-900/80",
    "approved-leave": "border-orange-300 bg-orange-100 text-orange-900 hover:bg-orange-200 dark:border-orange-700 dark:bg-orange-950/70 dark:text-orange-200 dark:hover:bg-orange-900/80",
    "on-leave": "border-orange-300 bg-orange-100 text-orange-900 hover:bg-orange-200 dark:border-orange-700 dark:bg-orange-950/70 dark:text-orange-200 dark:hover:bg-orange-900/80",
    "half-day": "border-amber-300 bg-amber-100 text-amber-900 hover:bg-amber-200 dark:border-amber-700 dark:bg-amber-950/70 dark:text-amber-200 dark:hover:bg-amber-900/80",
    holiday: "border-sky-300 bg-sky-100 text-sky-900 hover:bg-sky-200 dark:border-sky-700 dark:bg-sky-950/70 dark:text-sky-200 dark:hover:bg-sky-900/80",
    "weekly-off": "border-slate-300 bg-slate-200 text-slate-800 hover:bg-slate-300 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700",
    future: "border-border bg-background text-muted-foreground hover:bg-muted dark:bg-background/70",
    "not-marked": "border-border bg-muted/50 text-muted-foreground hover:bg-muted dark:bg-muted/30 dark:hover:bg-muted/50",
  };
  return `${colors[status] ?? colors["not-marked"]} ${selected ? "ring-2 ring-primary ring-offset-1" : ""}`;
}

function SummaryTile({
  label,
  value,
  icon: Icon,
}: {
  label: string;
  value: string | number;
  icon: typeof CalendarDays;
}) {
  return (
    <Card className="rounded-xl border-border/70 shadow-none">
      <CardContent className="flex min-h-20 items-center gap-3 p-3">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary"><Icon className="size-4" /></span>
        <div className="min-w-0">
          <p className="truncate text-[11px] font-medium text-muted-foreground">{label}</p>
          <p className="mt-0.5 truncate text-base font-bold tabular-nums text-foreground">{value}</p>
        </div>
      </CardContent>
    </Card>
  );
}

function LegendItem({ label, color }: { label: string; color: string }) {
  return <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground"><i className={`size-2.5 rounded-full ${color}`} />{label}</span>;
}

export default function AttendanceEmployeeDetails({
  employeeId,
}: {
  employeeId: string;
}) {
  const router = useRouter();
  const [month, setMonth] = useState(monthNow);
  const [selectedDate, setSelectedDate] = useState(todayNow);
  const [getMonthlyAttendance, result] = useLazyGetEmployeeMonthlyAttendanceQuery();
  const data = result.data;
  const employee: Employee | undefined = data?.employee;
  const days: AttendanceDay[] = data?.data ?? [];
  const byDate = useMemo(() => new Map(days.map((day) => [day.date, day])), [days]);

  useEffect(() => {
    void getMonthlyAttendance({ employeeId, month });
  }, [employeeId, getMonthlyAttendance, month]);

  useEffect(() => {
    setSelectedDate(month === monthNow() ? todayNow() : `${month}-01`);
  }, [month]);

  const selectedDay = byDate.get(selectedDate);
  const fullName = employee
    ? [employee.firstName, employee.middleName, employee.lastName].filter(Boolean).join(" ")
    : "Employee";
  const summary = data?.summary;
  const workingHours = summary ? `${Number(summary.totalWorkingHours ?? 0).toFixed(1)}h` : "—";
  const tiles = [
    { label: "Working days", value: summary?.totalWorkingDays ?? "—", icon: CalendarCheck2 },
    { label: "Present days", value: summary?.totalPresentDays ?? "—", icon: CheckCircle2 },
    { label: "Absent days", value: summary?.totalAbsentDays ?? "—", icon: UserRoundX },
    { label: "Leave days", value: summary?.totalLeaveDays ?? "—", icon: CalendarOff },
    { label: "Half days", value: summary?.totalHalfDays ?? "—", icon: Timer },
    { label: "Holidays", value: summary?.totalHolidays ?? "—", icon: CalendarDays },
    { label: "Weekly offs", value: summary?.totalWeeklyOffs ?? "—", icon: CalendarOff },
    { label: "Working hours", value: workingHours, icon: Clock3 },
    { label: "Attendance", value: summary ? `${summary.attendancePercentage ?? 0}%` : "—", icon: CheckCircle2 },
  ];

  const renderCalendarDay = (info: CalendarDayInfo) => {
    const item = byDate.get(info.dateStr);
    const effectiveStatus = item?.effectiveStatus ?? (info.isFuture ? "future" : "not-marked");
    const selected = selectedDate === info.dateStr;
    const tooltip = [info.dateStr, statusLabel(item), item?.holidayName, item?.leave?.leaveType?.name].filter(Boolean).join(" · ");
    return (
      <button
        key={info.dateStr}
        type="button"
        onClick={() => setSelectedDate(info.dateStr)}
        aria-label={`${info.dateStr}: ${statusLabel(item)}`}
        aria-pressed={selected}
        title={tooltip}
        className={`flex min-h-[3.35rem] flex-col items-center justify-center rounded-lg border px-0.5 py-1 transition sm:min-h-[4.5rem] sm:rounded-xl ${statusStyles(effectiveStatus, selected)} ${info.isToday ? "font-bold" : ""}`}
      >
        <span className="text-xs font-semibold sm:text-sm">{info.day}</span>
        <span className="mt-0.5 max-w-full truncate px-0.5 text-[8px] leading-tight sm:text-[10px]">{effectiveStatus === "approved-leave" || effectiveStatus === "on-leave" ? "Leave" : effectiveStatus === "weekly-off" ? "Off" : effectiveStatus === "not-marked" ? "—" : statusLabel(item)}</span>
      </button>
    );
  };

  if (result.isError || (!employee && !result.isFetching && !result.isUninitialized)) {
    return (
      <main className="space-y-6">
        <PageHeader
          title="Employee attendance"
          description="Monthly attendance calendar and recorded working hours."
          action={<Button variant="outline" onClick={() => router.push("/attendance")}><ArrowLeft className="mr-2 size-4" />Back to attendance</Button>}
        />
        <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-10 text-center text-sm text-rose-800">
          Could not load this employee&apos;s attendance. Return to the attendance list and try again.
        </div>
      </main>
    );
  }

  if (!employee) {
    return (
      <main className="space-y-6">
        <PageHeader title="Employee attendance" description="Loading employee attendance details…" />
        <div className="flex min-h-60 items-center justify-center gap-2 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" />Loading employee attendance…</div>
      </main>
    );
  }

  return (
    <main className="space-y-6 pb-8">
      <PageHeader
        title={`${fullName} · Attendance`}
        description="Monthly attendance calendar and recorded working hours."
        action={<Button variant="outline" onClick={() => router.push("/attendance")}><ArrowLeft className="mr-2 size-4" />Back to attendance</Button>}
      />

        <div className="flex flex-col gap-3 rounded-xl border border-border/70 bg-muted/20 p-3 sm:flex-row sm:items-center sm:p-4">
          <Avatar className="size-12 shrink-0 sm:size-14">
            {employee.profilePicture && <AvatarImage src={employee.profilePicture} alt={`${fullName} profile`} />}
            <AvatarFallback className="bg-primary/10 font-semibold text-primary">{initials(employee.firstName, employee.lastName)}</AvatarFallback>
          </Avatar>
          <div className="min-w-0 flex-1">
            <h2 className="truncate text-base font-bold text-foreground sm:text-lg">{fullName}</h2>
            <p className="truncate text-xs text-muted-foreground">{employee.email}</p>
          </div>
        </div>

        <section aria-label="Monthly attendance summary" className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5 xl:grid-cols-9">
          {tiles.map((tile) => <SummaryTile key={tile.label} {...tile} />)}
        </section>

        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-foreground">Attendance calendar</h2>
            <p className="mt-1 text-xs text-muted-foreground">Select a date to review its time and leave details.</p>
          </div>
          <label className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
            Month
            <input
              type="month"
              value={month}
              onChange={(event) => { if (event.target.value) setMonth(event.target.value); }}
              className="h-9 rounded-lg border border-input bg-background px-2 text-sm text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-primary/15"
            />
          </label>
        </div>

        <div className="relative">
            <MonthCalendar
              month={month}
              onMonthChange={setMonth}
              title="Monthly view"
              loading={result.isFetching}
              renderDay={renderCalendarDay}
              legend={(
                <>
                  <LegendItem label="Present" color="bg-emerald-500" />
                  <LegendItem label="Absent" color="bg-rose-500" />
                  <LegendItem label="Approved leave" color="bg-orange-500" />
                  <LegendItem label="Half day" color="bg-amber-500" />
                  <LegendItem label="Holiday" color="bg-sky-500" />
                  <LegendItem label="Weekly off" color="bg-slate-400" />
                  <LegendItem label="Future / not marked" color="bg-muted-foreground/30" />
                </>
              )}
            />
        </div>

        <Card className="rounded-xl border-border/70 shadow-none">
          <CardContent className="p-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <p className="text-xs font-medium text-muted-foreground">Selected date</p>
                <h3 className="mt-1 text-sm font-semibold text-foreground">
                  {selectedDate ? new Date(`${selectedDate}T12:00:00`).toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long", year: "numeric" }) : "Choose a date"}
                </h3>
              </div>
              <span className="w-fit rounded-full bg-muted px-2.5 py-1 text-xs font-semibold text-foreground">{statusLabel(selectedDay)}</span>
            </div>
            {result.isFetching && !data ? (
              <div className="mt-4 flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" /> Loading date details…</div>
            ) : (
              <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="rounded-lg bg-muted/40 p-3"><p className="text-xs text-muted-foreground">Check-in</p><p className="mt-1 text-sm font-semibold text-foreground">{formatTime(selectedDay?.timeEntry?.startTime)}</p></div>
                <div className="rounded-lg bg-muted/40 p-3"><p className="text-xs text-muted-foreground">Check-out</p><p className="mt-1 text-sm font-semibold text-foreground">{formatTime(selectedDay?.timeEntry?.endTime)}</p></div>
                <div className="rounded-lg bg-muted/40 p-3"><p className="text-xs text-muted-foreground">Working hours</p><p className="mt-1 text-sm font-semibold text-foreground">{formatMinutes(selectedDay?.timeEntry?.workingMinutes)}</p></div>
              </div>
            )}
            {selectedDay?.leave?.reason && (
              <div className="mt-3 rounded-lg border border-orange-200 bg-orange-50 p-3 text-sm text-orange-900">
                <p className="text-xs font-semibold uppercase tracking-wide text-orange-700">Leave reason</p>
                <p className="mt-1">{selectedDay.leave.reason}</p>
              </div>
            )}
            {selectedDay?.holidayName && (selectedDay.effectiveStatus === "holiday" || selectedDay.effectiveStatus === "weekly-off") && (
              <p className="mt-3 text-sm text-muted-foreground">{selectedDay.holidayName}</p>
            )}
            {selectedDay?.attendance?.notes && <p className="mt-3 text-xs text-muted-foreground">Attendance note: {selectedDay.attendance.notes}</p>}
          </CardContent>
        </Card>
    </main>
  );
}
