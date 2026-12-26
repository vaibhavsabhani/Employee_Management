"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Coffee,
  LogIn,
  LogOut,
  Loader2,
  Clock,
  CheckCircle2,
  Utensils,
  CalendarOff,
  PartyPopper,
  AlertTriangle,
} from "lucide-react";

import { Button } from "@/src/components/ui/button";
import { Card, CardContent } from "@/src/components/ui/card";
import { Textarea } from "@/src/components/ui/textarea";
import { Input } from "@/src/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/src/components/ui/dialog";
import { Toast } from "@/src/components/custom/Toast";
import {
  useActiveTimeEntryQuery,
  usePunchMutation,
  useSubmitMissedClockOutCorrectionMutation,
} from "@/src/store/action/time-entry/timeEntry";

type PunchState = "not_clocked_in" | "working" | "on_lunch" | "completed";
type PunchAction = "clock-in" | "lunch-start" | "lunch-end" | "clock-out";
type MissedClockOutEntry = {
  id: string;
  date: string;
  startTime: string;
  breakDuration: number;
};

const APP_TIMEZONE = process.env.NEXT_PUBLIC_APP_TIMEZONE ?? "Asia/Kolkata";

/** Build today's Date from a "HH:mm" string. */
const todayAt = (hhmm?: string | null): Date | null => {
  if (!hhmm) return null;
  const [h, m] = hhmm.split(":").map(Number);
  const d = new Date();
  d.setHours(h, m, 0, 0);
  return d;
};

const fmtDuration = (ms: number): string => {
  const totalMin = Math.max(0, Math.floor(ms / 60000));
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  return `${h}h ${m}m`;
};

export const PunchClock = ({ onChanged }: { onChanged?: () => void }) => {
  const { data: active, refetch, isLoading } = useActiveTimeEntryQuery(undefined);

  const [punch, { isLoading: busy }] = usePunchMutation();
  const [submitMissedCorrection, { isLoading: correctionBusy }] = useSubmitMissedClockOutCorrectionMutation();
  // which action is currently in-flight (for per-button spinners)
  const [pending, setPending] = useState<PunchAction | null>(null);

  const [showClockOut, setShowClockOut] = useState(false);
  const [notes, setNotes] = useState("");
  const [notesError, setNotesError] = useState("");
  const [correctionEntry, setCorrectionEntry] = useState<MissedClockOutEntry | null>(null);
  const [autoPromptedMissedClockOut, setAutoPromptedMissedClockOut] = useState(false);
  const [correctionEndTime, setCorrectionEndTime] = useState("");
  const [correctionBreakDuration, setCorrectionBreakDuration] = useState("0");
  const [correctionNotes, setCorrectionNotes] = useState("");
  const missedClockOutEntries: MissedClockOutEntry[] = active?.missedClockOutEntries ?? [];

  // re-render every second so the live timer ticks
  const [, setTick] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setTick((t) => t + 1), 1000);
    return () => clearInterval(id);
  }, []);

  const state: PunchState = (active?.state as PunchState) ?? "not_clocked_in";
  const entry = active?.data;

  const leave = active?.leave;
  const onFullDayLeave = !!leave && !leave.isHalfDay;
  const onHalfDayLeave = !!leave && leave.isHalfDay;
  const leaveTypeName = leave?.leaveType?.name ?? "leave";

  const holiday = active?.holiday;
  const onHoliday = !!holiday?.isHoliday;
  const holidayLabel = holiday?.isWeeklyOff
    ? "your weekly off"
    : `a holiday (${holiday?.name})`;

  const runPunch = async (
    action: PunchAction,
    fallbackMsg: string,
    notesArg?: string,
  ) => {
    setPending(action);
    const res = await punch(
      notesArg !== undefined ? { action, notes: notesArg } : { action },
    );
    setPending(null);
    if (res?.error) {
      Toast(res, "error");
      return false;
    }
    Toast(res?.data?.message ? res : { message: fallbackMsg }, "success");
    await refetch();
    onChanged?.();
    return true;
  };

  const handleClockIn = () => runPunch("clock-in", "Clocked in");
  const handleLunchStart = () => runPunch("lunch-start", "Lunch started");
  const handleLunchEnd = () => runPunch("lunch-end", "Back from lunch");

  const handleClockOut = async () => {
    const trimmed = notes.trim();
    if (!trimmed) {
      setNotesError("Please add a note about today's work before clocking out.");
      return;
    }
    const ok = await runPunch("clock-out", "Clocked out", trimmed);
    if (ok) {
      setShowClockOut(false);
      setNotes("");
      setNotesError("");
    }
  };

  const openCorrection = useCallback((missedEntry: MissedClockOutEntry) => {
    setCorrectionEntry(missedEntry);
    setCorrectionEndTime("");
    setCorrectionBreakDuration(String(missedEntry.breakDuration ?? 0));
    setCorrectionNotes("");
  }, []);

  useEffect(() => {
    if (
      !isLoading &&
      state === "not_clocked_in" &&
      missedClockOutEntries.length > 0 &&
      !correctionEntry &&
      !autoPromptedMissedClockOut
    ) {
      setAutoPromptedMissedClockOut(true);
      openCorrection(missedClockOutEntries[0]);
    }
  }, [isLoading, state, missedClockOutEntries, correctionEntry, autoPromptedMissedClockOut, openCorrection]);

  const closeCorrection = (open: boolean) => {
    if (open || correctionBusy) return;
    setCorrectionEntry(null);
    setCorrectionEndTime("");
    setCorrectionBreakDuration("0");
    setCorrectionNotes("");
  };

  const handleCorrectionSubmit = async () => {
    if (!correctionEntry || !correctionEndTime || !correctionNotes.trim()) return;
    const breakDuration = Number(correctionBreakDuration);
    if (!Number.isInteger(breakDuration) || breakDuration < 0 || breakDuration > 1440) {
      Toast({ message: "Break minutes must be between 0 and 1440." }, "error");
      return;
    }

    try {
      const result = await submitMissedCorrection({
        id: correctionEntry.id,
        endTime: correctionEndTime,
        breakDuration,
        notes: correctionNotes.trim(),
      }).unwrap();
      Toast(result, "success");
      const refreshed = await refetch();
      const nextMissedEntry = refreshed.data?.missedClockOutEntries?.[0];
      if (nextMissedEntry) {
        openCorrection(nextMissedEntry);
      } else {
        setCorrectionEntry(null);
        setCorrectionEndTime("");
        setCorrectionBreakDuration("0");
        setCorrectionNotes("");
      }
      onChanged?.();
    } catch (error) {
      Toast(error, "error");
    }
  };

  const closeClockOut = (open: boolean) => {
    setShowClockOut(open);
    if (!open) {
      setNotes("");
      setNotesError("");
    }
  };

  // ---- live worked / break time ----
  const { workedLabel, breakLabel, statusMeta } = useMemo(() => {
    const now = Date.now();
    const start = todayAt(entry?.startTime);
    const lunchOut = entry?.lunchOutAt ? new Date(entry.lunchOutAt) : null;
    const storedBreakMs = (entry?.breakDuration ?? 0) * 60000;

    // total break so far (stored + currently-running lunch)
    let breakMs = storedBreakMs;
    if (state === "on_lunch" && lunchOut) {
      breakMs = now - lunchOut.getTime();
    }

    let workedMs = 0;
    if (state === "completed") {
      workedMs = (entry?.duration ?? 0) * 60000;
    } else if (start) {
      const elapsed = now - start.getTime();
      workedMs = elapsed - breakMs;
    }

    const meta: Record<PunchState, { label: string; className: string }> = {
      not_clocked_in: {
        label: "Not clocked in",
        className: "bg-stat-amber-icon text-stat-amber-icon-fg",
      },
      working: {
        label: "Working",
        className: "bg-stat-green-icon text-stat-green-icon-fg",
      },
      on_lunch: {
        label: "On lunch",
        className: "bg-stat-amber-icon text-stat-amber-icon-fg",
      },
      completed: {
        label: "Day complete",
        className: "bg-stat-green-icon text-stat-green-icon-fg",
      },
    };

    return {
      workedLabel: fmtDuration(workedMs),
      breakLabel: fmtDuration(breakMs),
      statusMeta: meta[state],
    };
  }, [entry, state]);

  return (
    <Card className="border border-stat-green-ring bg-stat-green-card">
      <CardContent className="p-5">
        {missedClockOutEntries.length > 0 && (
          <section aria-label="Missed clock-out corrections" className="mb-5 rounded-xl border border-amber-300 bg-amber-50 p-4 dark:border-amber-800 dark:bg-amber-950/35">
            <div className="flex items-start gap-3">
              <div className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-lg bg-amber-100 text-amber-700 dark:bg-amber-900/60 dark:text-amber-200">
                <AlertTriangle className="size-4" />
              </div>
              <div className="min-w-0 flex-1">
                <h3 className="text-sm font-semibold text-amber-950 dark:text-amber-100">Previous clock-out needs correction</h3>
                <p className="mt-1 text-xs leading-relaxed text-amber-900/80 dark:text-amber-200/80">
                  Submit the actual clock-out time and a note for admin review before clocking in today.
                </p>
                <div className="mt-3 space-y-2">
                  {missedClockOutEntries.map((missedEntry) => {
                    const dateKey = missedEntry.date.slice(0, 10);
                    const dateLabel = new Date(`${dateKey}T12:00:00`).toLocaleDateString("en-IN", {
                      timeZone: APP_TIMEZONE,
                      day: "numeric",
                      month: "long",
                      year: "numeric",
                    });
                    return (
                      <div key={missedEntry.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-200/80 bg-background/70 px-3 py-2 dark:border-amber-800/80 dark:bg-black/10">
                        <p className="text-xs font-medium text-foreground">{dateLabel} · Clocked in at {missedEntry.startTime}</p>
                        <Button type="button" size="sm" variant="outline" className="h-7 border-amber-400 px-2.5 text-xs text-amber-900 hover:bg-amber-100 dark:border-amber-700 dark:text-amber-100 dark:hover:bg-amber-900/50" onClick={() => openCorrection(missedEntry)}>
                          Submit correction
                        </Button>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </section>
        )}

        <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          {/* Status + live stats */}
          <div className="flex items-center gap-4">
            <div className={`p-3 rounded-xl ${statusMeta.className}`}>
              {state === "not_clocked_in" && onHoliday ? (
                <PartyPopper className="size-6" />
              ) : onFullDayLeave && state === "not_clocked_in" ? (
                <CalendarOff className="size-6" />
              ) : (
                <Clock className="size-6" />
              )}
            </div>
            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-stat-green-label">
                Today&apos;s Status
              </p>
              <p className="text-2xl font-bold text-stat-green-value">
                {state === "not_clocked_in" && onHoliday
                  ? "Holiday"
                  : onFullDayLeave && state === "not_clocked_in"
                    ? "On Leave"
                    : statusMeta.label}
              </p>
              {state === "not_clocked_in" && onHoliday ? (
                <p className="text-sm text-muted-foreground mt-0.5">
                  Today is {holidayLabel} — no time entry needed.
                </p>
              ) : onFullDayLeave ? (
                <p className="text-sm text-muted-foreground mt-0.5 capitalize">
                  You&apos;re on {leaveTypeName} today.
                </p>
              ) : onHalfDayLeave && state === "not_clocked_in" ? (
                <p className="text-sm text-amber-600 dark:text-amber-400 mt-0.5 capitalize">
                  Half-day {leaveTypeName} today — you can still clock in.
                </p>
              ) : state !== "not_clocked_in" ? (
                <p className="text-sm text-muted-foreground mt-0.5">
                  {entry?.startTime && <>In {entry.startTime}</>}
                  {entry?.endTime && <> · Out {entry.endTime}</>}
                  {" · "}Worked {workedLabel}
                  {" · "}Break {breakLabel}
                </p>
              ) : null}
            </div>
          </div>

          {/* Action buttons */}
          <div className="flex flex-wrap gap-3">
            {isLoading ? (
              <Loader2 className="size-5 animate-spin text-muted-foreground" />
            ) : state === "not_clocked_in" ? (
              onHoliday ? (
                <div className="flex items-center gap-2 text-muted-foreground font-medium">
                  <PartyPopper className="size-5" />
                  Clock-in disabled — {holidayLabel}
                </div>
              ) : onFullDayLeave ? (
                <div className="flex items-center gap-2 text-muted-foreground font-medium">
                  <CalendarOff className="size-5" />
                  Clock-in disabled while on leave
                </div>
              ) : missedClockOutEntries.length > 0 ? (
                <div className="flex items-center gap-2 text-amber-700 font-medium dark:text-amber-300">
                  <AlertTriangle className="size-5" />
                  Submit previous clock-out corrections before clocking in
                </div>
              ) : (
                <Button onClick={handleClockIn} disabled={busy} className="h-11 px-6">
                  {pending === "clock-in" ? (
                    <Loader2 className="size-4 animate-spin" />
                  ) : (
                    <LogIn className="size-4" />
                  )}
                  Clock In
                </Button>
              )
            ) : state === "working" ? (
              <>
                {!entry?.lunchOutAt && (
                  <Button
                    onClick={handleLunchStart}
                    disabled={busy}
                    variant="outline"
                    className="h-11 px-6"
                  >
                    {pending === "lunch-start" ? (
                      <Loader2 className="size-4 animate-spin" />
                    ) : (
                      <Coffee className="size-4" />
                    )}
                    Leaving for Lunch
                  </Button>
                )}
                <Button
                  onClick={() => setShowClockOut(true)}
                  disabled={busy}
                  variant="destructive"
                  className="h-11 px-6"
                >
                  <LogOut className="size-4" />
                  Clock Out
                </Button>
              </>
            ) : state === "on_lunch" ? (
              <Button onClick={handleLunchEnd} disabled={busy} className="h-11 px-6">
                {pending === "lunch-end" ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <Utensils className="size-4" />
                )}
                Back from Lunch
              </Button>
            ) : (
              <div className="flex items-center gap-2 text-stat-green-value font-semibold">
                <CheckCircle2 className="size-5" />
                You&apos;re done for today
              </div>
            )}
          </div>
        </div>
      </CardContent>

      {/* Clock-out notes dialog */}
      <Dialog open={showClockOut} onOpenChange={closeClockOut}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader className="flex-row items-center gap-3 space-y-0">
            <div className="flex size-11 shrink-0 items-center justify-center rounded-full bg-stat-green-icon text-stat-green-icon-fg">
              <LogOut className="size-5" />
            </div>
            <div className="space-y-1">
              <DialogTitle className="text-lg">Clock Out</DialogTitle>
              <DialogDescription>
                Wrap up your day. Working hours and break are calculated
                automatically.
              </DialogDescription>
            </div>
          </DialogHeader>

          {/* Summary of today's totals */}
          <div className="flex gap-3">
            <div className="flex-1 rounded-lg border border-stat-green-ring bg-stat-green-card px-3 py-2">
              <p className="text-[11px] font-medium uppercase tracking-wide text-stat-green-label">
                Worked
              </p>
              <p className="text-lg font-bold text-stat-green-value">
                {workedLabel}
              </p>
            </div>
            <div className="flex-1 rounded-lg border border-stat-amber-ring bg-stat-amber-card px-3 py-2">
              <p className="text-[11px] font-medium uppercase tracking-wide text-stat-amber-label">
                Break
              </p>
              <p className="text-lg font-bold text-stat-amber-value">
                {breakLabel}
              </p>
            </div>
          </div>

          {/* Required work notes */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label htmlFor="clockout-notes" className="text-sm font-medium">
                Work Notes <span className="text-red-500">*</span>
              </label>
              <span className="text-xs text-muted-foreground">
                {notes.length}/3000
              </span>
            </div>
            <Textarea
              id="clockout-notes"
              value={notes}
              onChange={(e) => {
                setNotes(e.target.value);
                if (notesError) setNotesError("");
              }}
              placeholder="Describe what you worked on today..."
              rows={5}
              maxLength={3000}
              aria-invalid={!!notesError}
              className={
                notesError
                  ? "border-red-500 focus-visible:ring-red-500/30"
                  : ""
              }
            />
            {notesError && (
              <p className="text-xs font-medium text-red-500">{notesError}</p>
            )}
          </div>

          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => closeClockOut(false)}
              disabled={pending === "clock-out"}
            >
              Cancel
            </Button>
            <Button
              onClick={handleClockOut}
              disabled={pending === "clock-out" || !notes.trim()}
            >
              {pending === "clock-out" ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <LogOut className="size-4" />
              )}
              Confirm Clock Out
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={correctionEntry !== null} onOpenChange={closeCorrection}>
        <DialogContent className="sm:max-w-lg" showCloseButton={false}>
          <DialogHeader className="flex-row items-start gap-3 space-y-0">
            <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-200">
              <AlertTriangle className="size-5" />
            </div>
            <div className="space-y-1">
              <DialogTitle className="text-lg">Submit missed clock-out</DialogTitle>
              <DialogDescription>
                Clock-in is locked until you submit the actual clock-out time and a note. An admin will review the correction afterward.
              </DialogDescription>
            </div>
          </DialogHeader>

          {correctionEntry && (
            <div className="space-y-4">
              <div className="rounded-lg border border-border bg-muted/40 px-3 py-2 text-sm">
                <span className="text-muted-foreground">Work date: </span>
                <span className="font-medium text-foreground">
                  {new Date(`${correctionEntry.date.slice(0, 10)}T12:00:00`).toLocaleDateString("en-IN", { timeZone: APP_TIMEZONE, dateStyle: "long" })}
                </span>
                <span className="text-muted-foreground"> · Clock-in: </span>
                <span className="font-medium text-foreground">{correctionEntry.startTime}</span>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="space-y-1.5">
                  <span className="text-sm font-medium">Actual clock-out time <span className="text-destructive">*</span></span>
                  <Input type="time" value={correctionEndTime} onChange={(event) => setCorrectionEndTime(event.target.value)} required />
                </label>
                <label className="space-y-1.5">
                  <span className="text-sm font-medium">Total break (minutes)</span>
                  <Input type="number" min={0} max={1440} step={1} value={correctionBreakDuration} onChange={(event) => setCorrectionBreakDuration(event.target.value)} />
                </label>
              </div>

              <label className="block space-y-1.5">
                <span className="text-sm font-medium">Correction note <span className="text-destructive">*</span></span>
                <Textarea
                  value={correctionNotes}
                  onChange={(event) => setCorrectionNotes(event.target.value)}
                  placeholder="Explain why the clock-out was missed and add any work details for admin review."
                  rows={4}
                  maxLength={3000}
                />
                <span className="block text-right text-xs text-muted-foreground">{correctionNotes.length}/3000</span>
              </label>
            </div>
          )}

          <DialogFooter>
            <Button type="button" onClick={handleCorrectionSubmit} disabled={correctionBusy || !correctionEndTime || !correctionNotes.trim()}>
              {correctionBusy && <Loader2 className="size-4 animate-spin" />}
              Submit for review
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
};

export default PunchClock;
