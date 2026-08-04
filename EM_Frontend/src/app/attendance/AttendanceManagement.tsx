"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ColumnDef } from "@tanstack/react-table";
import {
  CalendarDays,
  Check,
  CircleDashed,
  Filter,
  PartyPopper,
  Plane,
  RotateCcw,
  Search,
  Sparkles,
  SquareCheckBig,
  Users,
  X,
  MoonStar,
} from "lucide-react";

import { MonthCalendar } from "@/src/components/custom/MonthCalendar";
import { DataTable } from "@/src/components/custom/DataTable";
import { ConfirmDialog } from "@/src/components/custom/ConfirmDialog";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/src/components/ui/empty";
import { Button } from "@/src/components/ui/button";
import { Badge } from "@/src/components/ui/badge";
import { Input } from "@/src/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/src/components/ui/select";
import { Checkbox } from "@/src/components/ui/checkbox";
import { Progress } from "@/src/components/ui/progress";
import { Skeleton } from "@/src/components/ui/skeleton";
import { Card, CardContent } from "@/src/components/ui/card";
import { StatCard } from "@/src/components/custom/StatCard";
import { Toast } from "@/src/components/custom/Toast";
import { getCookie } from "@/src/lib/cookieStorage";
import { ROLES } from "@/src/constant/role";
import { cn, initials } from "@/src/lib/utils";
import { useLazyGetAttendanceQuery, useMarkAttendanceMutation, useBulkAttendanceMutation } from "@/src/store/action/attendance/attendance";
import { useLazyGetTimeEntriesQuery } from "@/src/store/action/time-entry/timeEntry";
import { useGetWeeklyOffQuery, useLazyGetHolidaysQuery } from "@/src/store/action/holiday/holiday";

type AttendanceStatus = "present" | "absent" | "on-leave" | "holiday" | "weekly-off" | "not-marked";

type AttendanceRow = {
  employee: {
    id: string;
    firstName: string;
    lastName: string;
    email: string;
    role?: { name: string } | null;
  };
  effectiveStatus: AttendanceStatus;
  monthlyPresentDays?: number;
  attendance: {
    id: string;
    statusId: number;
    startTime?: string | null;
    endTime?: string | null;
    duration?: number | null;
    notes?: string | null;
    isActive?: boolean;
  } | null;
  leave: {
    id: string;
    leaveType?: { id: number; name: string } | null;
  } | null;
};

type TimeEntryRow = {
  employeeId: string;
  startTime: string;
  endTime: string | null;
  duration: number;
};

type HolidayRow = {
  id: string;
  name: string;
  date: string;
};

type Summary = {
  total: number;
  present: number;
  absent: number;
  onLeave: number;
  holiday: number;
  notMarked: number;
  totalEmployees: number;
  markedCount: number;
  attendanceRate: number;
};

const PAGE_LIMIT = 10;

const STATUS_META: Record<AttendanceStatus, { label: string; className: string; icon: React.ElementType }> = {
  present: { label: "Present", className: "bg-badge-success text-badge-success-fg border border-badge-success-ring", icon: Check },
  absent: { label: "Absent", className: "bg-badge-danger text-badge-danger-fg border border-badge-danger-ring", icon: X },
  "on-leave": { label: "On Leave", className: "bg-badge-info text-badge-info-fg border border-badge-info-ring", icon: Plane },
  holiday: { label: "Holiday", className: "bg-badge-purple text-badge-purple-fg border border-badge-purple-ring", icon: PartyPopper },
  "weekly-off": { label: "Weekly Off", className: "bg-badge-neutral text-badge-neutral-fg border border-badge-neutral-ring", icon: MoonStar },
  "not-marked": { label: "Not Marked", className: "bg-badge-neutral text-badge-neutral-fg border border-badge-neutral-ring", icon: CircleDashed },
};

function pad(value: number) {
  return String(value).padStart(2, "0");
}

function todayStr() {
  const now = new Date();
  return `${now.getUTCFullYear()}-${pad(now.getUTCMonth() + 1)}-${pad(now.getUTCDate())}`;
}

function monthStrFromDate(dateStr: string) {
  return dateStr.slice(0, 7);
}

function monthLabel(monthStr: string) {
  const [year, month] = monthStr.split("-").map(Number);
  return new Date(year, month - 1, 1).toLocaleDateString("en-IN", { month: "long", year: "numeric" });
}

function formatDate(dateStr: string) {
  const [year, month, day] = dateStr.split("-").map(Number);
  return new Date(year, month - 1, day).toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function formatTime(value?: string | null) {
  if (!value) return "-";
  return value;
}

function formatWorkingHours(minutes?: number | null) {
  if (minutes === null || minutes === undefined) return "-";
  const hrs = Math.floor(minutes / 60);
  const mins = minutes % 60;
  if (!hrs) return `${mins}m`;
  if (!mins) return `${hrs}h`;
  return `${hrs}h ${mins}m`;
}

function CircularProgress({ value }: { value: number }) {
  const radius = 50;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (value / 100) * circumference;

  return (
    <div className="relative size-48 shrink-0">
      <svg viewBox="0 0 128 128" className="size-full -rotate-90">
        <circle cx="64" cy="64" r={radius} fill="none" stroke="currentColor" strokeWidth="10" className="text-muted" />
        <circle
          cx="64"
          cy="64"
          r={radius}
          fill="none"
          stroke="url(#attendance-ring)"
          strokeWidth="10"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          className="transition-[stroke-dashoffset] duration-700 ease-out"
        />
        <defs>
          <linearGradient id="attendance-ring" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#22c55e" />
            <stop offset="100%" stopColor="#0f766e" />
          </linearGradient>
        </defs>
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-4xl font-black text-foreground">{value}%</span>
        <span className="mt-1 text-[10px] font-semibold uppercase tracking-[0.22em] text-muted-foreground">
          Attendance Rate
        </span>
      </div>
    </div>
  );
}

function PageSkeleton() {
  return (
    <div className="space-y-6">
      <Skeleton className="h-72 w-full rounded-3xl" />
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, index) => (
          <Skeleton key={index} className="h-32 rounded-3xl" />
        ))}
      </div>
      <Skeleton className="h-20 w-full rounded-2xl" />
      <Skeleton className="h-125 w-full rounded-3xl" />
    </div>
  );
}

function StatusBadge({ status }: { status: AttendanceStatus }) {
  const meta = STATUS_META[status];
  const Icon = meta.icon;
  return (
    <Badge variant="outline" className={cn("gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold", meta.className)}>
      <Icon className="size-3.5" />
      {meta.label}
    </Badge>
  );
}

const AttendanceManagement = () => {
  const [role, setRole] = useState<string | null>(null);
  const [month, setMonth] = useState(monthStrFromDate(todayStr()));
  const [selectedDate, setSelectedDate] = useState(todayStr());
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(PAGE_LIMIT);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [showOnlyNotMarked, setShowOnlyNotMarked] = useState(false);
  const [rows, setRows] = useState<AttendanceRow[]>([]);
  const [totalPages, setTotalPages] = useState(1);
  const [totalRecords, setTotalRecords] = useState(0);
  const [summary, setSummary] = useState<Summary>({
    total: 0,
    present: 0,
    absent: 0,
    onLeave: 0,
    holiday: 0,
    notMarked: 0,
    totalEmployees: 0,
    markedCount: 0,
    attendanceRate: 0,
  });
  const [holidays, setHolidays] = useState<HolidayRow[]>([]);
  const [weeklyOffDays, setWeeklyOffDays] = useState<number[]>([]);
  const [selection, setSelection] = useState<string[]>([]);
  const [bulkAction, setBulkAction] = useState<"present" | "absent" | "clear" | null>(null);
  const [initialLoading, setInitialLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isSuperAdmin, setIsSuperAdmin] = useState(false);
  const tableSectionRef = useRef<HTMLDivElement | null>(null);

  const [getAttendance, attendanceQuery] = useLazyGetAttendanceQuery();
  const [getTimeEntries] = useLazyGetTimeEntriesQuery();
  const [getHolidays] = useLazyGetHolidaysQuery();
  const { data: weeklyOffData } = useGetWeeklyOffQuery(undefined);
  const [markAttendance, { isLoading: isMarking }] = useMarkAttendanceMutation();
  const [bulkAttendance, { isLoading: isBulkSaving }] = useBulkAttendanceMutation();

  useEffect(() => {
    const cookieRole = getCookie("role") ?? "";
    setRole(cookieRole);
    setIsSuperAdmin(cookieRole === ROLES.SUPER_ADMIN);
  }, []);

  useEffect(() => {
    setWeeklyOffDays(weeklyOffData?.data ?? []);
  }, [weeklyOffData]);

  const selectedDay = useMemo(() => new Date(`${selectedDate}T00:00:00.000Z`).getUTCDay(), [selectedDate]);
  const selectedWeeklyOff = weeklyOffDays.includes(selectedDay);
  const selectedMonthLabel = monthLabel(month);

  const loadData = useCallback(async () => {
    try {
      setLoadError(null);
      const [attendanceResponse, timeEntryResponse, holidayResponse] = await Promise.all([
        getAttendance({ page, limit, date: selectedDate, month, search, statusFilter, showOnlyNotMarked: showOnlyNotMarked ? "true" : "false" }).unwrap(),
        getTimeEntries({ page: 1, limit: 1000, startDate: selectedDate, endDate: selectedDate }).unwrap(),
        getHolidays({ page: 1, limit: 200, year: month.slice(0, 4) }).unwrap(),
      ]);

      const timeMap = new Map<string, TimeEntryRow>();
      (timeEntryResponse?.data ?? []).forEach((entry: any) => {
        timeMap.set(entry.employeeId, {
          employeeId: entry.employeeId,
          startTime: entry.startTime,
          endTime: entry.endTime ?? null,
          duration: entry.duration ?? 0,
        });
      });

      const holidayRows = (holidayResponse?.data ?? []) as HolidayRow[];
      const weeklyDays = weeklyOffData?.data ?? [];
      const selectedHoliday = holidayRows.find((holiday) => holiday.date.slice(0, 10) === selectedDate) ?? null;
      const selectedWeeklyOff = weeklyDays.includes(selectedDay);

      const normalizedRows: AttendanceRow[] = (attendanceResponse?.data ?? []).map((row: any) => {
        const timeEntry = timeMap.get(row.employee.id) ?? null;
        let effectiveStatus: AttendanceStatus = row.effectiveStatus ?? "not-marked";
        if (selectedHoliday) effectiveStatus = "holiday";
        else if (selectedWeeklyOff) effectiveStatus = "weekly-off";
        return {
          ...row,
          effectiveStatus,
          monthlyPresentDays: row.monthlyPresentDays ?? 0,
          attendance: row.attendance
            ? {
                ...row.attendance,
                startTime: timeEntry?.startTime ?? row.attendance.startTime ?? null,
                endTime: timeEntry?.endTime ?? row.attendance.endTime ?? null,
                duration: timeEntry?.duration ?? row.attendance.duration ?? null,
              }
            : timeEntry
              ? {
                  id: row.employee.id,
                  statusId: effectiveStatus === "absent" ? 2 : 1,
                  startTime: timeEntry.startTime,
                  endTime: timeEntry.endTime,
                  duration: timeEntry.duration,
                  notes: null,
                  isActive: true,
                }
              : null,
          leave: row.leave ?? null,
        };
      });

      setRows(normalizedRows);
      setTotalPages(attendanceResponse?.totalPages ?? 1);
      setTotalRecords(attendanceResponse?.total ?? normalizedRows.length);

      const baseStats = attendanceResponse?.stats ?? attendanceResponse?.summary ?? {};
      const totalEmployees = baseStats.total ?? attendanceResponse?.total ?? 0;
      const markedCount = (baseStats.present ?? 0) + (baseStats.absent ?? 0);
      const attendanceRate = markedCount > 0 ? Math.round(((baseStats.present ?? 0) / markedCount) * 100) : 0;

      setSummary({
        total: totalEmployees,
        present: selectedHoliday || selectedWeeklyOff ? 0 : baseStats.present ?? 0,
        absent: selectedHoliday || selectedWeeklyOff ? 0 : baseStats.absent ?? 0,
        onLeave: selectedHoliday || selectedWeeklyOff ? 0 : baseStats.onLeave ?? 0,
        holiday: selectedHoliday || selectedWeeklyOff ? totalEmployees : baseStats.holiday ?? 0,
        notMarked: selectedHoliday || selectedWeeklyOff ? 0 : baseStats.notMarked ?? 0,
        totalEmployees,
        markedCount: selectedHoliday || selectedWeeklyOff ? 0 : markedCount,
        attendanceRate: selectedHoliday || selectedWeeklyOff ? 0 : attendanceRate,
      });

      setHolidays(holidayRows);
      setInitialLoading(false);
    } catch (error: any) {
      setRows([]);
      setTotalPages(1);
      setTotalRecords(0);
      setSummary({
        total: 0,
        present: 0,
        absent: 0,
        onLeave: 0,
        holiday: 0,
        notMarked: 0,
        totalEmployees: 0,
        markedCount: 0,
        attendanceRate: 0,
      });
      setLoadError(error?.message ?? "Failed to load attendance");
      setInitialLoading(false);
    }
  }, [getAttendance, getHolidays, getTimeEntries, limit, month, page, search, selectedDate, selectedDay, statusFilter, showOnlyNotMarked, weeklyOffData?.data]);

  useEffect(() => {
    setSelectedDate(`${month}-01`);
  }, [month]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    setSelection([]);
  }, [selectedDate, page, limit, search, statusFilter, showOnlyNotMarked]);

  const pageRows = rows;

  const selectedSet = useMemo(() => new Set(selection), [selection]);
  const clearFilters = () => {
    setSearch("");
    setStatusFilter("");
    setShowOnlyNotMarked(false);
    setPage(1);
  };

  const handleSingleMark = async (employeeId: string, statusId: number) => {
    try {
      const res = await markAttendance({ employeeId, date: selectedDate, statusId }).unwrap();
      Toast(res);
      await loadData();
    } catch (error: any) {
      Toast({ error }, "error");
    }
  };

  const handleBulkConfirm = async () => {
    if (!bulkAction || !selection.length) return;
    try {
      const payload = {
        date: selectedDate,
        employeeIds: selection,
        ...(bulkAction === "present" ? { statusId: 1 } : bulkAction === "absent" ? { statusId: 2 } : {}),
      };
      const res = await bulkAttendance(payload as any).unwrap();
      Toast(res);
      setSelection([]);
      setBulkAction(null);
      await loadData();
    } catch (error: any) {
      Toast({ error }, "error");
    }
  };

  const columns = useMemo<ColumnDef<AttendanceRow>[]>(() => [
    {
      id: "select",
      header: () => (
        <Checkbox
          checked={pageRows.length > 0 && pageRows.every((row) => selectedSet.has(row.employee.id))}
          onCheckedChange={(checked) => {
            const pageIds = pageRows.map((row) => row.employee.id);
            setSelection((prev) => {
              const next = new Set(prev);
              if (checked) {
                pageIds.forEach((id) => next.add(id));
              } else {
                pageIds.forEach((id) => next.delete(id));
              }
              return Array.from(next);
            });
          }}
        />
      ),
      cell: ({ row }) => (
        <Checkbox
          checked={selectedSet.has(row.original.employee.id)}
          onCheckedChange={(checked) => {
            setSelection((prev) => {
              const next = new Set(prev);
              if (checked) next.add(row.original.employee.id);
              else next.delete(row.original.employee.id);
              return Array.from(next);
            });
          }}
        />
      ),
      size: 44,
    },
    {
      id: "employee",
      header: "Employee Name",
      cell: ({ row }) => (
        <div className="flex items-center gap-3">
          <div className="flex size-9 items-center justify-center rounded-full bg-violet-100 text-xs font-bold text-violet-700 dark:bg-violet-950/40 dark:text-violet-200">
            {initials(row.original.employee)}
          </div>
          <div>
            <p className="text-sm font-semibold text-foreground">
              {row.original.employee.firstName} {row.original.employee.lastName}
            </p>
            <p className="text-xs text-muted-foreground">{row.original.employee.email}</p>
          </div>
        </div>
      ),
    },
    {
      id: "monthlyPresentDays",
      header: "Present Days (Month)",
      cell: ({ row }) => (
        <div className="flex flex-col">
          <span className="text-sm font-semibold text-foreground">{row.original.monthlyPresentDays ?? 0} days</span>
          <span className="text-xs text-muted-foreground">in {selectedMonthLabel}</span>
        </div>
      ),
    },
    {
      id: "status",
      header: "Attendance Status",
      cell: ({ row }) => <StatusBadge status={row.original.effectiveStatus} />,
    },
    {
      id: "checkIn",
      header: "Check In",
      cell: ({ row }) => <span className="text-sm text-foreground/80">{formatTime(row.original.attendance?.startTime)}</span>,
    },
    {
      id: "checkOut",
      header: "Check Out",
      cell: ({ row }) => <span className="text-sm text-foreground/80">{formatTime(row.original.attendance?.endTime)}</span>,
    },
    {
      id: "workingHours",
      header: "Working Hours",
      cell: ({ row }) => <span className="text-sm text-foreground/80">{formatWorkingHours(row.original.attendance?.duration ?? null)}</span>,
    },
    {
      id: "actions",
      header: "Action",
      cell: ({ row }) => {
        const rowStatus = row.original.effectiveStatus;
        const attendanceExists = Boolean(row.original.attendance && row.original.attendance.isActive !== false);
        const canMark = !attendanceExists && rowStatus !== "holiday" && rowStatus !== "weekly-off" && rowStatus !== "on-leave";

        if (!canMark) {
          return <StatusBadge status={rowStatus} />;
        }

        return (
          <div className="flex items-center gap-2">
            <Button size="sm" className="h-8 px-3 text-xs" onClick={() => handleSingleMark(row.original.employee.id, 1)} disabled={isMarking || isBulkSaving}>
              Present
            </Button>
            <Button size="sm" variant="outline" className="h-8 px-3 text-xs" onClick={() => handleSingleMark(row.original.employee.id, 2)} disabled={isMarking || isBulkSaving}>
              Absent
            </Button>
          </div>
        );
      },
    },
  ], [isBulkSaving, isMarking, pageRows, selectedSet]);

  const markedCount = summary.markedCount || summary.present + summary.absent;
  const selectedCount = selection.length;
  const markedText = summary.totalEmployees > 0
    ? `Employees were present on ${summary.present} of ${markedCount || summary.totalEmployees} marked employees`
    : "No employees found for the selected filters.";

  if (role === null) return null;

  if (initialLoading) return <PageSkeleton />;

  return (
    <div className="space-y-6">
      <div className="rounded-[2rem] border border-border bg-card p-5 shadow-sm sm:p-6">
        <MonthCalendar
          month={month}
          onMonthChange={setMonth}
          title="Monthly Calendar"
          renderDay={({ day, dateStr, isFuture, isToday, isWeekend }) => {
            const isSelected = dateStr === selectedDate;
            const dayHoliday = holidays.find((holiday) => holiday.date.slice(0, 10) === dateStr) ?? null;
            const dayWeeklyOff = weeklyOffDays.includes(new Date(`${dateStr}T00:00:00.000Z`).getUTCDay());
            const holidayLabel = dayHoliday?.name ?? (dayWeeklyOff ? "Weekly Off" : null);
            return (
              <button
                key={dateStr}
                type="button"
                onClick={() => {
                  setSelectedDate(dateStr);
                  setPage(1);
                  tableSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
                }}
                className={cn(
                  "flex aspect-square w-full flex-col items-center justify-center rounded-xl border p-1 text-left transition-all duration-150 hover:-translate-y-0.5 hover:shadow-md lg:aspect-auto lg:min-h-20 lg:items-stretch lg:justify-start lg:p-2",
                  isWeekend ? "bg-muted/30" : "bg-background",
                  isToday ? "ring-2 ring-inset ring-violet-500" : isSelected ? "ring-2 ring-inset ring-violet-300" : "",
                  isFuture ? "opacity-80" : "",
                )}
              >
                <div className="flex items-center justify-between gap-1 lg:w-full">
                  <span className="text-sm font-bold text-foreground/80">{day}</span>
                  {holidayLabel && <span className="hidden rounded-full bg-badge-purple px-1.5 py-0.5 text-[8px] font-black uppercase leading-none text-badge-purple-fg lg:inline-flex">{holidayLabel}</span>}
                </div>
                <div className="mt-1 flex items-center gap-1 text-[10px] text-muted-foreground lg:hidden">
                  {holidayLabel ? holidayLabel : isFuture ? "Upcoming" : ""}
                </div>
              </button>
            );
          }}
          legend={
            <div className="flex flex-wrap gap-x-5 gap-y-2 text-xs text-muted-foreground">
              {Object.entries(STATUS_META).map(([key, meta]) => (
                <div key={key} className="flex items-center gap-2">
                  <span className={`size-2.5 rounded-full ${meta.className.includes("success") ? "bg-emerald-500" : meta.className.includes("danger") ? "bg-rose-500" : meta.className.includes("info") ? "bg-sky-500" : meta.className.includes("purple") ? "bg-violet-500" : "bg-slate-500"}`} />
                  <span>{meta.label}</span>
                </div>
              ))}
            </div>
          }
        />
      </div>

      <div className="grid gap-4 xl:grid-cols-[auto_1fr]">
        <div className="flex flex-col items-center justify-center rounded-[2rem] border border-border bg-card p-6 shadow-sm">
          <CircularProgress value={summary.attendanceRate} />
          <div className="mt-4 text-center">
            <p className="text-xs font-semibold uppercase tracking-[0.24em] text-muted-foreground">{selectedMonthLabel}</p>
            <p className="mt-1 text-sm font-semibold text-foreground">{formatDate(selectedDate)}</p>
          </div>
        </div>

        <div className="rounded-[2rem] border border-border bg-card p-6 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="inline-flex items-center gap-1.5 rounded-full bg-violet-500/10 px-3 py-1 text-[11px] font-bold uppercase tracking-widest text-violet-600 dark:text-violet-300">
                <Sparkles className="size-3.5" /> {selectedMonthLabel}
              </div>
              <h2 className="mt-3 text-2xl font-bold tracking-tight text-foreground">Attendance Summary</h2>
              <p className="mt-1 text-sm text-muted-foreground">{markedText}</p>
            </div>
            <div className="w-full max-w-sm">
              <div className="mb-2 flex items-center justify-between text-xs text-muted-foreground">
                <span>Marked attendance</span>
                <span>{summary.markedCount} / {summary.totalEmployees}</span>
              </div>
              <Progress value={summary.attendanceRate} />
            </div>
          </div>

          <div className="mt-5 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            <StatCard icon={Users} label="Present" value={summary.present} color="#10b981" gradient="bg-linear-to-br from-emerald-500 to-emerald-700" sub={`${summary.totalEmployees > 0 ? Math.round((summary.present / summary.totalEmployees) * 100) : 0}%`} />
            <StatCard icon={X} label="Absent" value={summary.absent} color="#ef4444" gradient="bg-linear-to-br from-rose-500 to-rose-700" sub={`${summary.totalEmployees > 0 ? Math.round((summary.absent / summary.totalEmployees) * 100) : 0}%`} />
            <StatCard icon={Plane} label="On Leave" value={summary.onLeave} color="#3b82f6" gradient="bg-linear-to-br from-sky-500 to-sky-700" sub={`${summary.totalEmployees > 0 ? Math.round((summary.onLeave / summary.totalEmployees) * 100) : 0}%`} />
            <StatCard icon={PartyPopper} label="Holiday" value={summary.holiday} color="#8b5cf6" gradient="bg-linear-to-br from-violet-500 to-violet-700" sub={`${summary.totalEmployees > 0 ? Math.round((summary.holiday / summary.totalEmployees) * 100) : 0}%`} />
          </div>

          <div className="mt-4 grid gap-4 md:grid-cols-2">
            <StatCard icon={MoonStar} label="Weekly Off" value={selectedWeeklyOff ? summary.totalEmployees : 0} color="#64748b" gradient="bg-linear-to-br from-slate-600 to-slate-800" sub={selectedWeeklyOff ? "100%" : "0%"} />
            <StatCard icon={CircleDashed} label="Not Marked" value={summary.notMarked} color="#64748b" gradient="bg-linear-to-br from-zinc-600 to-zinc-800" sub={`${summary.totalEmployees > 0 ? Math.round((summary.notMarked / summary.totalEmployees) * 100) : 0}%`} />
          </div>
        </div>
      </div>

      <Card ref={tableSectionRef} className="rounded-[2rem] border-border bg-card shadow-sm">
        <CardContent className="p-5 sm:p-6">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <h3 className="flex items-center gap-2 text-lg font-bold text-foreground">
                <CalendarDays className="size-5 text-violet-500" /> Employee Attendance Table
              </h3>
              <p className="mt-1 text-sm text-muted-foreground">Manage attendance for {formatDate(selectedDate)}.</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="outline" onClick={clearFilters} className="gap-2">
                <RotateCcw className="size-4" /> Reset Filters
              </Button>
              <Button disabled={!selection.length || isBulkSaving} onClick={() => setBulkAction("present")} className="gap-2">
                <SquareCheckBig className="size-4" /> Mark Selected Present
              </Button>
              <Button disabled={!selection.length || isBulkSaving} variant="outline" onClick={() => setBulkAction("absent")} className="gap-2">
                <X className="size-4" /> Mark Selected Absent
              </Button>
              {isSuperAdmin && (
                <Button disabled={!selection.length || isBulkSaving} variant="outline" onClick={() => setBulkAction("clear")} className="gap-2 text-red-600 border-red-200 hover:bg-red-50">
                  Clear Attendance
                </Button>
              )}
            </div>
          </div>

          <div className="mt-5 grid gap-3 xl:grid-cols-4">
            <div className="relative xl:col-span-2">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); }} placeholder="Search employee" className="pl-9" />
            </div>
            <Select value={statusFilter || "all"} onValueChange={(value) => { setStatusFilter(value === "all" ? "" : value); setPage(1); }}>
              <SelectTrigger>
                <SelectValue placeholder="Attendance status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All statuses</SelectItem>
                <SelectItem value="present">Present</SelectItem>
                <SelectItem value="absent">Absent</SelectItem>
                <SelectItem value="on-leave">On Leave</SelectItem>
                <SelectItem value="holiday">Holiday</SelectItem>
                <SelectItem value="weekly-off">Weekly Off</SelectItem>
                <SelectItem value="not-marked">Not Marked</SelectItem>
              </SelectContent>
            </Select>
            <Select value={showOnlyNotMarked ? "true" : "false"} onValueChange={(value) => { setShowOnlyNotMarked(value === "true"); setPage(1); }}>
              <SelectTrigger>
                <SelectValue placeholder="Not marked" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="false">All employees</SelectItem>
                <SelectItem value="true">Show only not marked</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {loadError ? (
            <div className="mt-5 rounded-3xl border border-red-200 bg-red-50 p-6 dark:border-red-500/30 dark:bg-red-500/10">
              <Empty className="border-none p-0">
                <EmptyHeader>
                  <EmptyMedia variant="icon" className="rounded-full bg-red-100 text-red-600 dark:bg-red-500/20 dark:text-red-300">
                    <Filter className="size-4" />
                  </EmptyMedia>
                  <EmptyTitle>Attendance could not be loaded</EmptyTitle>
                  <EmptyDescription>{loadError}</EmptyDescription>
                  <EmptyContent>
                    <Button onClick={loadData} className="mt-2">Try again</Button>
                  </EmptyContent>
                </EmptyHeader>
              </Empty>
            </div>
          ) : (
            <div className="mt-5">
              <DataTable
                data={pageRows}
                columns={columns}
                loading={attendanceQuery.isFetching}
                page={page}
                total={totalPages}
                totalRecords={totalRecords}
                canNext={page < totalPages}
                canPrev={page > 1}
                onNext={() => setPage((current) => Math.min(totalPages, current + 1))}
                onPrev={() => setPage((current) => Math.max(1, current - 1))}
                limit={limit}
                setLimit={(value) => { setLimit(value); setPage(1); }}
                maxHeight={"auto"}
              />
            </div>
          )}

          {!attendanceQuery.isFetching && pageRows.length === 0 && !loadError && (
            <div className="mt-6">
              <Empty className="rounded-3xl border border-dashed border-border bg-muted/20 p-8">
                <EmptyHeader>
                  <EmptyMedia variant="icon" className="rounded-full bg-muted text-muted-foreground">
                    <Users className="size-4" />
                  </EmptyMedia>
                  <EmptyTitle>No attendance rows found</EmptyTitle>
                  <EmptyDescription>Try adjusting the search or filters for this date.</EmptyDescription>
                </EmptyHeader>
              </Empty>
            </div>
          )}
        </CardContent>
      </Card>

      <ConfirmDialog
        open={bulkAction !== null}
        onOpenChange={(open) => !open && setBulkAction(null)}
        title={bulkAction === "clear" ? "Clear selected attendance?" : bulkAction === "present" ? "Mark selected present?" : "Mark selected absent?"}
        description={bulkAction === "clear" ? `This will clear attendance for ${selectedCount} selected employees.` : `This will update ${selectedCount} selected employees.`}
        confirmLabel={bulkAction === "clear" ? "Clear" : "Confirm"}
        variant={bulkAction === "clear" ? "destructive" : "default"}
        isLoading={isBulkSaving}
        onConfirm={handleBulkConfirm}
      />
    </div>
  );
};

export default AttendanceManagement;