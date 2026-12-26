"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock3,
  FilterX,
  Search,
  Users,
  UserRoundCheck,
  UserRoundX,
  UserRoundMinus,
  Eye,
  Loader2,
  RefreshCw,
} from "lucide-react";
import { PageHeader } from "@/src/components/custom/PageHeader";
import { Button } from "@/src/components/ui/button";
import { Card, CardContent } from "@/src/components/ui/card";
import {
  Avatar,
  AvatarFallback,
  AvatarImage,
} from "@/src/components/ui/avatar";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/src/components/ui/table";
import {
  useMarkAttendanceMutation,
  useLazyGetAttendanceQuery,
  useUpdateAttendanceMutation,
} from "@/src/store/action/attendance/attendance";
import { Toast } from "@/src/components/custom/Toast";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/src/components/ui/alert-dialog";

type EmployeeRow = {
  employee: {
    id: string;
    firstName: string;
    middleName?: string | null;
    lastName: string;
    email: string;
    profilePicture?: string | null;
  };
  effectiveStatus: string;
  attendance?: { id: string; statusId: number } | null;
  timeEntry: {
    startTime: string;
    endTime: string | null;
    workingMinutes: number;
  } | null;
};

const APP_TIMEZONE = process.env.NEXT_PUBLIC_APP_TIMEZONE ?? "Asia/Kolkata";

function todayInCompanyTimezone() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: APP_TIMEZONE }).format(new Date());
}

function initials(firstName = "", lastName = "") {
  return `${firstName.trim().charAt(0)}${lastName.trim().charAt(0)}`.toUpperCase() || "E";
}

function displayTime(value?: string | null) {
  if (!value) return "—";
  const [hour, minute] = value.split(":").map(Number);
  if (!Number.isFinite(hour) || !Number.isFinite(minute)) return value;
  return new Date(2000, 0, 1, hour, minute).toLocaleTimeString([], {
    hour: "numeric",
    minute: "2-digit",
  });
}

function displayMinutes(minutes?: number | null) {
  if (minutes === undefined || minutes === null) return "—";
  const safeMinutes = Math.max(0, Math.floor(minutes));
  return `${Math.floor(safeMinutes / 60)}h ${String(safeMinutes % 60).padStart(2, "0")}m`;
}

function statusPresentation(status: string) {
  switch (status) {
    case "present":
      return { label: "Present", styles: "bg-emerald-50 text-emerald-700 ring-emerald-600/20" };
    case "absent":
      return { label: "Absent", styles: "bg-rose-50 text-rose-700 ring-rose-600/20" };
    case "on-leave":
      return { label: "On Leave", styles: "bg-orange-50 text-orange-700 ring-orange-600/20" };
    case "holiday":
      return { label: "Holiday", styles: "bg-slate-100 text-slate-700 ring-slate-500/20" };
    case "weekly-off":
      return { label: "Weekly Off", styles: "bg-slate-100 text-slate-700 ring-slate-500/20" };
    case "future":
      return { label: "Future", styles: "bg-muted text-muted-foreground ring-border" };
    default:
      return { label: "Not Marked", styles: "bg-muted text-muted-foreground ring-border" };
  }
}

function SummaryCard({
  label,
  value,
  helper,
  icon: Icon,
  tone,
}: {
  label: string;
  value: string | number;
  helper: string;
  icon: typeof Users;
  tone: "blue" | "green" | "red" | "orange" | "violet";
}) {
  const tones = {
    blue: "bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300",
    green: "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300",
    red: "bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300",
    orange: "bg-orange-50 text-orange-700 dark:bg-orange-950/40 dark:text-orange-300",
    violet: "bg-violet-50 text-violet-700 dark:bg-violet-950/40 dark:text-violet-300",
  };

  return (
    <Card className="rounded-2xl border-border/70 shadow-sm">
      <CardContent className="flex items-center justify-between gap-3 p-4 sm:p-5">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{label}</p>
          <p className="mt-2 text-2xl font-bold tracking-tight text-foreground">{value}</p>
          <p className="mt-1 truncate text-xs text-muted-foreground">{helper}</p>
        </div>
        <div className={`flex size-11 shrink-0 items-center justify-center rounded-xl ${tones[tone]}`}>
          <Icon className="size-5" aria-hidden="true" />
        </div>
      </CardContent>
    </Card>
  );
}

export default function AttendanceManagement() {
  const router = useRouter();
  const [date, setDate] = useState(todayInCompanyTimezone);
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [status, setStatus] = useState("all");
  const [page, setPage] = useState(1);
  const [getAttendance, attendanceQuery] = useLazyGetAttendanceQuery();
  const [markAttendance] = useMarkAttendanceMutation();
  const [updateAttendance] = useUpdateAttendanceMutation();
  const [savingEmployeeId, setSavingEmployeeId] = useState<string | null>(null);
  const [savingStatusId, setSavingStatusId] = useState<number | null>(null);
  const [pendingStatusChange, setPendingStatusChange] = useState<{ row: EmployeeRow; statusId: number } | null>(null);
  const response = attendanceQuery.data;
  const rows: EmployeeRow[] = response?.data ?? [];

  useEffect(() => {
    const timeout = window.setTimeout(() => setDebouncedSearch(search.trim()), 250);
    return () => window.clearTimeout(timeout);
  }, [search]);

  useEffect(() => {
    const params: Record<string, string | number> = { date, page, limit: 10 };
    if (debouncedSearch) params.search = debouncedSearch;
    if (status !== "all") params.statusFilter = status;
    void getAttendance(params);
  }, [date, page, debouncedSearch, status, getAttendance]);

  const resetFilters = () => {
    setDate(todayInCompanyTimezone());
    setSearch("");
    setDebouncedSearch("");
    setStatus("all");
    setPage(1);
  };

  const saveStatus = async (row: EmployeeRow, statusId: number) => {
    setSavingEmployeeId(row.employee.id);
    setSavingStatusId(statusId);
    try {
      if (row.attendance?.id) {
        await updateAttendance({ id: row.attendance.id, statusId }).unwrap();
      } else {
        await markAttendance({ employeeId: row.employee.id, date, statusId }).unwrap();
      }
      Toast({ message: `Attendance marked as ${statusId === 1 ? "Present" : "Absent"}.` });
      const params: Record<string, string | number> = { date, page, limit: 10 };
      if (debouncedSearch) params.search = debouncedSearch;
      if (status !== "all") params.statusFilter = status;
      void getAttendance(params);
      return true;
    } catch (error) {
      Toast({ error }, "error");
      return false;
    } finally {
      setSavingEmployeeId(null);
      setSavingStatusId(null);
    }
  };

  const confirmStatusChange = async () => {
    if (!pendingStatusChange) return;
    const saved = await saveStatus(pendingStatusChange.row, pendingStatusChange.statusId);
    if (saved) setPendingStatusChange(null);
  };

  const errorMessage = attendanceQuery.error
    ? "The attendance data could not be loaded. Check your connection and try again."
    : null;

  return (
    <main className="space-y-6 pb-8">
      <PageHeader
        title="Attendance Management"
        description="Review daily attendance, working hours, and employee schedules."
      />

      <section aria-label="Attendance summary" className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <SummaryCard label="Total Employees" value={response?.stats?.total ?? "—"} helper="Active employees in this view" icon={Users} tone="blue" />
        <SummaryCard label="Present" value={response?.stats?.present ?? "—"} helper="Marked present today" icon={UserRoundCheck} tone="green" />
        <SummaryCard label="Absent" value={response?.stats?.absent ?? "—"} helper="Marked absent today" icon={UserRoundX} tone="red" />
        <SummaryCard label="On Leave" value={response?.stats?.onLeave ?? "—"} helper="Approved leave for this date" icon={UserRoundMinus} tone="orange" />
        <SummaryCard label="Attendance" value={response ? `${response.stats?.attendancePercentage ?? 0}%` : "—"} helper="Present, excluding approved leave" icon={CheckCircle2} tone="violet" />
      </section>

      <Card className="rounded-2xl border-border/70 shadow-sm">
        <CardContent className="p-4 sm:p-5">
          <div className="mb-4 flex items-center gap-2 text-sm font-semibold text-foreground">
            <CalendarDays className="size-4 text-primary" />
            Attendance filters
          </div>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-[minmax(220px,1.5fr)_minmax(150px,1fr)_minmax(155px,0.9fr)_auto] xl:items-end">
            <label className="space-y-1.5">
              <span className="text-xs font-medium text-muted-foreground">Employee</span>
              <span className="relative block">
                <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                <input
                  value={search}
                  onChange={(event) => { setSearch(event.target.value); setPage(1); }}
                  placeholder="Search name or employee ID"
                  className="h-10 w-full rounded-lg border border-input bg-background pl-9 pr-3 text-sm outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/15"
                />
              </span>
            </label>

            <label className="space-y-1.5">
              <span className="text-xs font-medium text-muted-foreground">Attendance status</span>
              <select
                value={status}
                onChange={(event) => { setStatus(event.target.value); setPage(1); }}
                className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/15"
              >
                <option value="all">All statuses</option>
                <option value="present">Present</option>
                <option value="absent">Absent</option>
                <option value="on-leave">On Leave</option>
              </select>
            </label>

            <label className="space-y-1.5">
              <span className="text-xs font-medium text-muted-foreground">Date</span>
              <input
                type="date"
                value={date}
                onChange={(event) => { setDate(event.target.value); setPage(1); }}
                className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/15"
              />
            </label>

            <Button type="button" variant="outline" onClick={resetFilters} className="h-10 gap-2">
              <FilterX className="size-4" />
              Reset
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card className="overflow-hidden rounded-2xl border-border/70 shadow-sm">
        <div className="flex flex-col gap-2 border-b border-border/70 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
          <div>
            <h2 className="font-semibold text-foreground">Employee attendance</h2>
            <p className="mt-1 text-xs text-muted-foreground">
              {response ? `${response.total} employee${response.total === 1 ? "" : "s"} · ${new Date(`${response.date}T12:00:00`).toLocaleDateString("en-IN", { dateStyle: "long" })}` : "Loading daily records…"}
            </p>
          </div>
          {attendanceQuery.isFetching && <span className="inline-flex items-center gap-2 text-xs text-muted-foreground"><Loader2 className="size-3.5 animate-spin" /> Updating</span>}
        </div>

        {errorMessage ? (
          <div role="alert" className="flex flex-col items-center gap-3 px-5 py-14 text-center">
            <div className="rounded-full bg-rose-50 p-3 text-rose-600"><RefreshCw className="size-5" /></div>
            <p className="text-sm font-medium text-foreground">{errorMessage}</p>
            <Button variant="outline" size="sm" onClick={() => void getAttendance({ date, page, limit: 10 })}>Try again</Button>
          </div>
        ) : attendanceQuery.isLoading && !response ? (
          <div className="flex min-h-56 items-center justify-center gap-2 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" /> Loading attendance…</div>
        ) : rows.length === 0 ? (
          <div className="flex min-h-56 flex-col items-center justify-center px-4 text-center">
            <div className="rounded-full bg-muted p-3 text-muted-foreground"><Clock3 className="size-5" /></div>
            <p className="mt-3 font-medium text-foreground">No attendance records found</p>
            <p className="mt-1 max-w-sm text-sm text-muted-foreground">Try another date or clear a filter. Employees without a mark remain listed as Not Marked.</p>
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/40 hover:bg-muted/40">
                    <TableHead className="min-w-56 px-4 py-3 text-xs font-semibold uppercase tracking-wide">Employee</TableHead>
                    <TableHead className="min-w-28 px-4 py-3 text-xs font-semibold uppercase tracking-wide">Check-in</TableHead>
                    <TableHead className="min-w-28 px-4 py-3 text-xs font-semibold uppercase tracking-wide">Check-out</TableHead>
                    <TableHead className="min-w-32 px-4 py-3 text-xs font-semibold uppercase tracking-wide">Working hours</TableHead>
                    <TableHead className="min-w-32 px-4 py-3 text-xs font-semibold uppercase tracking-wide">Status</TableHead>
                    <TableHead className="min-w-24 px-4 py-3 text-right text-xs font-semibold uppercase tracking-wide">Action</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((row) => {
                    const person = row.employee;
                    const fullName = [person.firstName, person.middleName, person.lastName].filter(Boolean).join(" ");
                    const badge = statusPresentation(row.effectiveStatus);
                    const canEditStatus = !["on-leave", "holiday", "weekly-off"].includes(row.effectiveStatus);
                    const isSaving = savingEmployeeId === person.id;
                    return (
                      <TableRow key={person.id} className="hover:bg-muted/20">
                        <TableCell className="px-4 py-3.5">
                          <div className="flex min-w-48 items-center gap-3">
                            <Avatar className="size-9">
                              {person.profilePicture && <AvatarImage src={person.profilePicture} alt={`${fullName} profile`} />}
                              <AvatarFallback className="bg-primary/10 text-xs font-semibold text-primary">{initials(person.firstName, person.lastName)}</AvatarFallback>
                            </Avatar>
                            <div className="min-w-0">
                              <p className="truncate text-sm font-semibold text-foreground">{fullName}</p>
                              <p className="truncate text-xs text-muted-foreground">{person.email}</p>
                            </div>
                          </div>
                        </TableCell>
                        <TableCell className="px-4 py-3.5 text-sm tabular-nums text-foreground">{displayTime(row.timeEntry?.startTime)}</TableCell>
                        <TableCell className="px-4 py-3.5 text-sm tabular-nums text-foreground">{displayTime(row.timeEntry?.endTime)}</TableCell>
                        <TableCell className="px-4 py-3.5 text-sm tabular-nums text-foreground">{displayMinutes(row.timeEntry?.workingMinutes)}</TableCell>
                        <TableCell className="px-4 py-3.5"><span className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${badge.styles}`}>{badge.label}</span></TableCell>
                        <TableCell className="px-4 py-3.5 text-right">
                          <div className="flex flex-wrap justify-end gap-1.5">
                            {canEditStatus && (
                              <>
                                <Button
                                  type="button"
                                  size="sm"
                                  variant={row.effectiveStatus === "present" ? "default" : "outline"}
                                  className="h-8 px-2.5 text-xs"
                                  disabled={isSaving || row.effectiveStatus === "present"}
                                  onClick={() => setPendingStatusChange({ row, statusId: 1 })}
                                  aria-label={`Mark ${fullName} present on ${date}`}
                                >
                                  {isSaving && savingStatusId === 1 ? <Loader2 className="size-3 animate-spin" /> : "Present"}
                                </Button>
                                <Button
                                  type="button"
                                  size="sm"
                                  variant={row.effectiveStatus === "absent" ? "destructive" : "outline"}
                                  className="h-8 px-2.5 text-xs"
                                  disabled={isSaving || row.effectiveStatus === "absent"}
                                  onClick={() => setPendingStatusChange({ row, statusId: 2 })}
                                  aria-label={`Mark ${fullName} absent on ${date}`}
                                >
                                  {isSaving && savingStatusId === 2 ? <Loader2 className="size-3 animate-spin" /> : "Absent"}
                                </Button>
                              </>
                            )}
                            <Button variant="outline" size="sm" className="h-8 gap-1.5 px-2.5 text-xs" onClick={() => router.push(`/attendance/${encodeURIComponent(person.id)}`)} aria-label={`View attendance for ${fullName}`}>
                              <Eye className="size-3.5" /> View
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
            <div className="flex flex-col gap-3 border-t border-border/70 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-5">
              <p className="text-xs text-muted-foreground">Page {response?.page ?? page} of {Math.max(1, response?.totalPages ?? 1)} · {response?.total ?? 0} employees</p>
              <div className="flex items-center gap-2 self-end sm:self-auto">
                <Button variant="outline" size="sm" className="gap-1" disabled={page <= 1 || attendanceQuery.isFetching} onClick={() => setPage((current) => Math.max(1, current - 1))}><ChevronLeft className="size-4" />Previous</Button>
                <Button variant="outline" size="sm" className="gap-1" disabled={page >= (response?.totalPages ?? 1) || attendanceQuery.isFetching} onClick={() => setPage((current) => current + 1)}>Next<ChevronRight className="size-4" /></Button>
              </div>
            </div>
          </>
        )}
      </Card>

      <AlertDialog
        open={pendingStatusChange !== null}
        onOpenChange={(open) => { if (!open && !savingEmployeeId) setPendingStatusChange(null); }}
      >
        <AlertDialogContent className="gap-0 overflow-hidden p-0 sm:max-w-md">
          <div className="flex items-start gap-3 border-b border-border px-5 py-5 sm:px-6">
            <div className={`flex size-10 shrink-0 items-center justify-center rounded-xl ${pendingStatusChange?.statusId === 2 ? "bg-rose-100 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300" : "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300"}`}>
              {pendingStatusChange?.statusId === 2 ? <UserRoundX className="size-5" /> : <CheckCircle2 className="size-5" />}
            </div>
            <AlertDialogHeader className="place-items-start gap-1 text-left">
              <AlertDialogTitle className="text-base font-semibold">Confirm status change</AlertDialogTitle>
              <AlertDialogDescription>
                Review this attendance update before saving.
              </AlertDialogDescription>
            </AlertDialogHeader>
          </div>

          {pendingStatusChange && (
            <div className="space-y-3 px-5 py-4 sm:px-6">
              <div className="rounded-xl border border-border bg-muted/30 p-3.5">
                <dl className="grid grid-cols-[5.5rem_1fr] gap-x-3 gap-y-3 text-sm">
                  <dt className="text-muted-foreground">Employee</dt>
                  <dd className="font-medium text-foreground">{[pendingStatusChange.row.employee.firstName, pendingStatusChange.row.employee.middleName, pendingStatusChange.row.employee.lastName].filter(Boolean).join(" ")}</dd>
                  <dt className="text-muted-foreground">Date</dt>
                  <dd className="font-medium text-foreground">{new Date(`${date}T12:00:00`).toLocaleDateString("en-IN", { dateStyle: "long" })}</dd>
                  <dt className="text-muted-foreground">Current</dt>
                  <dd className="font-medium text-foreground">{statusPresentation(pendingStatusChange.row.effectiveStatus).label}</dd>
                  <dt className="text-muted-foreground">New status</dt>
                  <dd>
                    <span className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-semibold ${pendingStatusChange.statusId === 2 ? "bg-rose-100 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300" : "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300"}`}>
                      {pendingStatusChange.statusId === 1 ? "Present" : "Absent"}
                    </span>
                  </dd>
                </dl>
              </div>
              <p className="text-sm text-muted-foreground">Are you sure you want to apply this change?</p>
            </div>
          )}

          <AlertDialogFooter className="mx-0 mb-0 border-t border-border bg-muted/20 px-5 py-4 sm:px-6">
            <AlertDialogCancel disabled={savingEmployeeId !== null}>Cancel</AlertDialogCancel>
            <Button
              type="button"
              variant={pendingStatusChange?.statusId === 2 ? "destructive" : "default"}
              className="h-8 px-3"
              disabled={!pendingStatusChange || savingEmployeeId !== null}
              onClick={() => void confirmStatusChange()}
            >
              {savingEmployeeId !== null && <Loader2 className="size-4 animate-spin" />}
              {pendingStatusChange?.statusId === 1 ? "Confirm Present" : "Confirm Absent"}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

    </main>
  );
}
