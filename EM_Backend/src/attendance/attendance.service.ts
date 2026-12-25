import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { NotificationService } from '../notification/notification.service';
import { HolidayService } from '../holiday/holiday.service';
import { GetAttendanceDto } from './dto/get-attendance.dto';
import { MarkAttendanceDto } from './dto/mark-attendance.dto';
import { UpdateAttendanceDto } from './dto/update-attendance.dto';
import { BulkAttendanceDto } from './dto/bulk-attendance.dto';
import { GetEmployeeMonthlyAttendanceDto } from './dto/get-employee-monthly-attendance.dto';

@Injectable()
export class AttendanceService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notificationService: NotificationService,
    private readonly holidayService: HolidayService,
  ) {}

  private readonly timezone = process.env.APP_TIMEZONE ?? 'Asia/Kolkata';

  private dateInTimezone(date = new Date()): string {
    return new Intl.DateTimeFormat('en-CA', { timeZone: this.timezone }).format(date);
  }

  private dateKey(date: Date): string {
    return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}-${String(date.getUTCDate()).padStart(2, '0')}`;
  }

  private dateFromKey(value: string): Date {
    const [year, month, day] = value.split('-').map(Number);
    const date = new Date(Date.UTC(year, month - 1, day));
    if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) {
      throw new BadRequestException('Invalid date. Use YYYY-MM-DD.');
    }
    return date;
  }

  private timeToMinutes(value?: string | null): number | null {
    if (!value) return null;
    const [hours, minutes] = value.split(':').map(Number);
    return Number.isFinite(hours) && Number.isFinite(minutes) ? hours * 60 + minutes : null;
  }

  private currentTimeInTimezone(date = new Date()): string {
    return new Intl.DateTimeFormat('en-GB', {
      timeZone: this.timezone,
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    }).format(date);
  }

  private timeEntryMinutes(entry: {
    duration: number;
    startTime: string;
    endTime: string | null;
    breakDuration: number;
    lunchOutAt: Date | null;
    lunchInAt: Date | null;
  }, now = new Date()): number {
    if (entry.endTime) return Math.max(0, entry.duration);

    const start = this.timeToMinutes(entry.startTime);
    const current = this.timeToMinutes(this.currentTimeInTimezone(now));
    if (start === null || current === null || current < start) return Math.max(0, entry.duration);

    let breaks = entry.breakDuration;
    if (entry.lunchOutAt && !entry.lunchInAt) {
      const lunchOut = this.timeToMinutes(this.currentTimeInTimezone(entry.lunchOutAt));
      if (lunchOut !== null) breaks += Math.max(0, current - lunchOut);
    }
    return Math.max(0, current - start - breaks);
  }

  async getAdminAttendance(query: GetAttendanceDto) {
    const page = Math.max(1, Number(query.page ?? 1));
    const limit = Math.min(100, Math.max(1, Number(query.limit ?? 10)));
    const dateStr = query.date ?? this.dateInTimezone();
    const targetDate = this.dateFromKey(dateStr);
    const isFutureDate = dateStr > this.dateInTimezone();
    const dayEnd = new Date(targetDate.getTime() + 86400000 - 1);

    const employeeRole = await this.prisma.role.findUnique({ where: { name: 'employee' } });
    if (!employeeRole) return this.emptyResponse(dateStr, 0);

    const baseWhere: any = { isActive: true, roleId: employeeRole.id };
    const search = (query.search || query.employeeName || query.employeeEmail || '').trim();
    if (search) {
      baseWhere.OR = [
        { id: { contains: search, mode: 'insensitive' } },
        { firstName: { contains: search, mode: 'insensitive' } },
        { middleName: { contains: search, mode: 'insensitive' } },
        { lastName: { contains: search, mode: 'insensitive' } },
        { email: { contains: search, mode: 'insensitive' } },
      ];
    }

    const holiday = await this.holidayService.isHolidayForDate(dateStr);

    const attendanceFilter = { date: targetDate, isActive: true };
    const approvedLeaveFilter = {
      statusId: 2,
      startDate: { lte: dayEnd },
      endDate: { gte: targetDate },
      isActive: true,
    };
    const noApprovedLeave = { none: approvedLeaveFilter };
    const presentWhere: any = { ...baseWhere, attendances: { some: { ...attendanceFilter, statusId: 1 } }, employeeLeaves: noApprovedLeave };
    const absentWhere: any = { ...baseWhere, attendances: { some: { ...attendanceFilter, statusId: 2 } }, employeeLeaves: noApprovedLeave };
    const leaveWhere: any = { ...baseWhere, employeeLeaves: { some: approvedLeaveFilter } };

    const [allCount, presentCount, absentCount, leaveCount] = await Promise.all([
      this.prisma.user.count({ where: baseWhere }),
      holiday.isHoliday || isFutureDate ? Promise.resolve(0) : this.prisma.user.count({ where: presentWhere }),
      holiday.isHoliday || isFutureDate ? Promise.resolve(0) : this.prisma.user.count({ where: absentWhere }),
      holiday.isHoliday ? Promise.resolve(0) : this.prisma.user.count({ where: leaveWhere }),
    ]);
    const stats = {
      total: allCount,
      present: presentCount,
      absent: absentCount,
      onLeave: leaveCount,
      notMarked: Math.max(0, allCount - presentCount - absentCount - leaveCount),
      attendancePercentage: allCount - leaveCount > 0
        ? Math.round((presentCount / (allCount - leaveCount)) * 1000) / 10
        : 0,
    };

    const statusWhere: any = { ...baseWhere };
    if (isFutureDate && ['present', 'absent', 'not-marked'].includes(query.statusFilter ?? '')) {
      statusWhere.id = { in: [] };
    } else if (holiday.isHoliday && query.statusFilter && query.statusFilter !== 'holiday') {
      statusWhere.id = { in: [] };
    } else if (query.statusFilter === 'present') {
      Object.assign(statusWhere, { attendances: presentWhere.attendances, employeeLeaves: noApprovedLeave });
    } else if (query.statusFilter === 'absent') {
      Object.assign(statusWhere, { attendances: absentWhere.attendances, employeeLeaves: noApprovedLeave });
    } else if (query.statusFilter === 'on-leave') {
      statusWhere.employeeLeaves = { some: approvedLeaveFilter };
    } else if (query.statusFilter === 'not-marked' || String(query.showOnlyNotMarked).toLowerCase() === 'true') {
      statusWhere.attendances = { none: attendanceFilter };
      statusWhere.employeeLeaves = noApprovedLeave;
    } else if (query.statusFilter === 'holiday' && !holiday.isHoliday) {
      statusWhere.id = { in: [] };
    }

    const [employees, total] = await Promise.all([
      this.prisma.user.findMany({
        where: statusWhere,
        select: {
          id: true,
          firstName: true,
          middleName: true,
          lastName: true,
          email: true,
          profilePicture: true,
          attendances: {
            where: attendanceFilter,
            include: {
              status: true,
              markedBy: { select: { id: true, firstName: true, lastName: true } },
            },
            take: 1,
          },
          employeeLeaves: {
            where: approvedLeaveFilter,
            include: { leaveType: true },
            take: 1,
          },
          employeeTimeEntries: {
            where: { date: targetDate, isActive: true },
            select: {
              id: true,
              date: true,
              startTime: true,
              endTime: true,
              breakDuration: true,
              duration: true,
              lunchOutAt: true,
              lunchInAt: true,
            },
            take: 1,
          },
        },
        skip: (page - 1) * limit,
        take: limit,
        orderBy: [{ firstName: 'asc' }, { lastName: 'asc' }],
      }),
      this.prisma.user.count({ where: statusWhere }),
    ]);

    const data = employees.map((employee) => {
      const attendance = employee.attendances[0] ?? null;
      const leave = employee.employeeLeaves[0] ?? null;
      const timeEntry = employee.employeeTimeEntries[0] ?? null;
      const effectiveStatus = holiday.isHoliday
        ? (holiday.isWeeklyOff ? 'weekly-off' : 'holiday')
        : leave
          ? 'on-leave'
          : isFutureDate
            ? 'future'
            : attendance?.statusId === 1
            ? 'present'
            : attendance?.statusId === 2
              ? 'absent'
              : 'not-marked';
      return {
        employee: {
          id: employee.id,
          firstName: employee.firstName,
          middleName: employee.middleName,
          lastName: employee.lastName,
          email: employee.email,
          profilePicture: employee.profilePicture,
        },
        effectiveStatus,
        isFuture: isFutureDate,
        attendance,
        leave,
        timeEntry: timeEntry ? { ...timeEntry, workingMinutes: this.timeEntryMinutes(timeEntry) } : null,
      };
    });

    return {
      success: true,
      date: dateStr,
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
      data,
      stats,
      holiday,
    };
  }

  async getEmployeeMonthlyAttendance(employeeId: string, query: GetEmployeeMonthlyAttendanceDto) {
    const currentDate = this.dateInTimezone();
    const monthStr = query.month ?? currentDate.slice(0, 7);
    const [year, month] = monthStr.split('-').map(Number);
    if (year < 1 || month < 1 || month > 12) throw new BadRequestException('Invalid month. Use YYYY-MM.');

    const firstDay = new Date(Date.UTC(year, month - 1, 1));
    const lastDay = new Date(Date.UTC(year, month, 0));
    const lastDayEnd = new Date(lastDay.getTime() + 86400000 - 1);
    const employee = await this.prisma.user.findFirst({
      where: { id: employeeId, role: { name: 'employee' } },
      select: {
        id: true,
        firstName: true,
        middleName: true,
        lastName: true,
        email: true,
        profilePicture: true,
      },
    });
    if (!employee) throw new NotFoundException('Employee not found');

    const [attendances, leaves, timeEntries, { holidays, weeklyOffDays }] = await Promise.all([
      this.prisma.attendance.findMany({
        where: { employeeId, date: { gte: firstDay, lte: lastDayEnd }, isActive: true },
        include: { status: true, markedBy: { select: { id: true, firstName: true, lastName: true } } },
      }),
      this.prisma.leave.findMany({
        where: { employeeId, statusId: 2, isActive: true, startDate: { lte: lastDayEnd }, endDate: { gte: firstDay } },
        include: { leaveType: true },
      }),
      this.prisma.timeEntry.findMany({
        where: { employeeId, date: { gte: firstDay, lte: lastDayEnd }, isActive: true },
        select: { id: true, date: true, startTime: true, endTime: true, duration: true, breakDuration: true, lunchOutAt: true, lunchInAt: true },
      }),
      this.holidayService.getHolidaysAndWeeklyOffForRange(firstDay, lastDayEnd),
    ]);

    const attendanceMap = new Map(attendances.map((record) => [this.dateKey(record.date), record]));
    const timeEntryMap = new Map(timeEntries.map((entry) => [this.dateKey(entry.date), entry]));
    const holidayMap = new Map(holidays.map((holiday) => [this.dateKey(holiday.date), holiday]));
    const leaveMap = new Map<string, (typeof leaves)[number]>();
    for (const leave of leaves) {
      const start = leave.startDate < firstDay ? firstDay : leave.startDate;
      const end = leave.endDate > lastDayEnd ? lastDayEnd : leave.endDate;
      for (let date = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), start.getUTCDate())); date <= end; date.setUTCDate(date.getUTCDate() + 1)) {
        const key = this.dateKey(date);
        if (!leaveMap.has(key)) leaveMap.set(key, leave);
      }
    }

    const summary = {
      totalWorkingDays: 0,
      totalPresentDays: 0,
      totalAbsentDays: 0,
      totalLeaveDays: 0,
      totalHalfDays: 0,
      totalHolidays: 0,
      totalWeeklyOffs: 0,
      totalWorkingHours: 0,
      attendancePercentage: 0,
    };
    const days: Array<Record<string, any>> = [];
    let denominator = 0;
    let presentEquivalent = 0;
    for (let date = new Date(firstDay); date <= lastDay; date.setUTCDate(date.getUTCDate() + 1)) {
      const day = new Date(date);
      const key = this.dateKey(day);
      const isFuture = key > currentDate;
      const holiday = holidayMap.get(key) ?? null;
      const isWeeklyOff = weeklyOffDays.has(day.getUTCDay());
      const attendance = attendanceMap.get(key) ?? null;
      const leave = leaveMap.get(key) ?? null;
      const entry = timeEntryMap.get(key) ?? null;
      const holidayStatus = holiday ? 'holiday' : isWeeklyOff ? 'weekly-off' : null;
      if (!holidayStatus) summary.totalWorkingDays += 1;

      let effectiveStatus: string;
      if (holidayStatus) {
        effectiveStatus = holidayStatus;
        if (holiday) summary.totalHolidays += 1;
        else summary.totalWeeklyOffs += 1;
      } else if (leave) {
        effectiveStatus = leave.isHalfDay ? 'half-day' : 'approved-leave';
        if (leave.isHalfDay) {
          summary.totalHalfDays += 1;
          if (!isFuture) denominator += 0.5;
        } else {
          summary.totalLeaveDays += 1;
        }
        if (leave.isHalfDay && !isFuture && attendance?.statusId === 1) {
          summary.totalPresentDays += 0.5;
          presentEquivalent += 0.5;
        }
      } else if (isFuture) {
        effectiveStatus = 'future';
      } else {
        denominator += 1;
        if (attendance?.statusId === 1) {
          effectiveStatus = 'present';
          summary.totalPresentDays += 1;
          presentEquivalent += 1;
        } else if (attendance?.statusId === 2) {
          effectiveStatus = 'absent';
          summary.totalAbsentDays += 1;
        } else {
          effectiveStatus = 'not-marked';
        }
      }

      if (entry) {
        const workingMinutes = this.timeEntryMinutes(entry);
        if (!isFuture) summary.totalWorkingHours += workingMinutes / 60;
        days.push({
          date: key,
          effectiveStatus,
          attendance,
          timeEntry: { ...entry, workingMinutes },
          leave: leave ? { id: leave.id, reason: leave.reason, leaveType: leave.leaveType, isHalfDay: leave.isHalfDay } : null,
          holidayName: holiday?.name ?? (isWeeklyOff ? 'Weekly Off' : null),
          isFuture,
        });
      } else {
        days.push({
          date: key,
          effectiveStatus,
          attendance,
          timeEntry: null,
          leave: leave ? { id: leave.id, reason: leave.reason, leaveType: leave.leaveType, isHalfDay: leave.isHalfDay } : null,
          holidayName: holiday?.name ?? (isWeeklyOff ? 'Weekly Off' : null),
          isFuture,
        });
      }
    }

    summary.totalWorkingHours = Math.round(summary.totalWorkingHours * 100) / 100;
    summary.attendancePercentage = denominator > 0
      ? Math.round((presentEquivalent / denominator) * 1000) / 10
      : 0;

    return { success: true, month: monthStr, employee, summary, data: days };
  }

  async getAttendance(query: GetAttendanceDto) {
    return this.getAdminAttendance(query);
  }

  async markAttendance(
    adminId: string,
    roleName: string | undefined,
    dto: MarkAttendanceDto,
  ) {
    const { employeeId, date, statusId, notes } = dto;
    const targetDate = new Date(`${date}T00:00:00.000Z`);
    const endOfDay = new Date(`${date}T23:59:59.999Z`);

    // Once attendance is marked (incl. auto-marked via clock-in), only a
    // super admin can change it.
    const existing = await this.prisma.attendance.findUnique({
      where: { employeeId_date: { employeeId, date: targetDate } },
    });
    if (existing && existing.isActive && roleName !== 'super_admin') {
      throw new BadRequestException(
        'Attendance is already marked. Only a super admin can change it.',
      );
    }

    // Block marking on a holiday or the configured weekly off day
    const holiday = await this.holidayService.isHolidayForDate(date);
    if (holiday.isHoliday) {
      throw new BadRequestException(
        holiday.isWeeklyOff
          ? 'Cannot mark attendance on the weekly off day'
          : `Cannot mark attendance on a holiday (${holiday.name})`,
      );
    }

    // Block marking if employee has approved leave on this date
    const leave = await this.prisma.leave.findFirst({
      where: {
        employeeId,
        statusId: 2,
        startDate: { lte: endOfDay },
        endDate: { gte: targetDate },
        isActive: true,
      },
    });

    if (leave) {
      throw new BadRequestException(
        'Cannot manually mark attendance for an employee on approved leave',
      );
    }

    const attendance = await this.prisma.attendance.upsert({
      where: { employeeId_date: { employeeId, date: targetDate } },
      create: { employeeId, date: targetDate, statusId, markedById: adminId, notes },
      update: { statusId, markedById: adminId, notes },
      include: {
        status: true,
        markedBy: { select: { id: true, firstName: true, lastName: true } },
      },
    });

    await this.notificationService.create(
      employeeId,
      'Attendance Marked',
      `Your attendance for ${date} has been marked as ${attendance.status.name}`,
      'attendance_marked',
      { date, statusId },
    );

    return {
      success: true,
      message: `Employee marked as ${attendance.status.name}`,
      data: attendance,
    };
  }

  async updateAttendance(
    attendanceId: string,
    adminId: string,
    roleName: string | undefined,
    dto: UpdateAttendanceDto,
  ) {
    const existing = await this.prisma.attendance.findUnique({ where: { id: attendanceId } });

    if (!existing || !existing.isActive) {
      throw new BadRequestException('Attendance record not found');
    }

    if (dto.isActive === false && roleName !== 'super_admin') {
      throw new BadRequestException('Only a super admin can clear attendance');
    }

    const attendance = await this.prisma.attendance.update({
      where: { id: attendanceId },
      data: {
        ...(dto.statusId !== undefined ? { statusId: dto.statusId } : {}),
        ...(dto.notes !== undefined ? { notes: dto.notes } : {}),
        ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
        markedById: adminId,
      },
      include: {
        status: true,
        markedBy: { select: { id: true, firstName: true, lastName: true } },
      },
    });

    return {
      success: true,
      message: 'Attendance updated successfully',
      data: attendance,
    };
  }

  async bulkAttendance(
    adminId: string,
    roleName: string | undefined,
    dto: BulkAttendanceDto,
  ) {
    const { employeeIds, date, statusId, notes } = dto;
    const targetDate = new Date(`${date}T00:00:00.000Z`);
    const endOfDay = new Date(`${date}T23:59:59.999Z`);

    const holiday = await this.holidayService.isHolidayForDate(date);
    if (holiday.isHoliday) {
      throw new BadRequestException(
        holiday.isWeeklyOff
          ? 'Cannot mark attendance on the weekly off day'
          : `Cannot mark attendance on a holiday (${holiday.name})`,
      );
    }

    if (!employeeIds.length) {
      return { success: true, message: 'No employees selected', data: [] };
    }

    if (statusId === undefined) {
      if (roleName !== 'super_admin') {
        throw new BadRequestException('Only a super admin can clear attendance');
      }

      const cleared = await this.prisma.attendance.updateMany({
        where: { employeeId: { in: employeeIds }, date: targetDate, isActive: true },
        data: { isActive: false, markedById: adminId },
      });

      return {
        success: true,
        message: 'Attendance cleared successfully',
        data: cleared,
      };
    }

    const blockedLeaves = await this.prisma.leave.findMany({
      where: {
        employeeId: { in: employeeIds },
        statusId: 2,
        startDate: { lte: endOfDay },
        endDate: { gte: targetDate },
        isActive: true,
      },
      select: { employeeId: true },
    });
    const blockedSet = new Set(blockedLeaves.map((leave) => leave.employeeId));

    const records = await this.prisma.$transaction(
      employeeIds
        .filter((employeeId) => !blockedSet.has(employeeId))
        .map((employeeId) =>
          this.prisma.attendance.upsert({
            where: { employeeId_date: { employeeId, date: targetDate } },
            create: {
              employeeId,
              date: targetDate,
              statusId,
              markedById: adminId,
              notes,
            },
            update: {
              statusId,
              markedById: adminId,
              notes,
              isActive: true,
            },
            include: {
              status: true,
              markedBy: { select: { id: true, firstName: true, lastName: true } },
            },
          }),
        ),
    );

    return {
      success: true,
      message: 'Attendance updated successfully',
      data: records,
    };
  }

  async getMyAttendance(employeeId: string, query: { month?: string }) {
    const now = new Date();
    const monthStr =
      query.month ||
      `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}`;

    const [year, month] = monthStr.split('-').map(Number);

    const firstDay = new Date(Date.UTC(year, month - 1, 1));
    const lastDayOfMonth = new Date(Date.UTC(year, month, 0));
    const rangeEnd = new Date(lastDayOfMonth);
    rangeEnd.setUTCHours(23, 59, 59, 999);
    const todayUtc = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()),
    );

    // Holidays and (pending/approved) leave are known ahead of time, so the
    // whole month is queried and rendered — not just days up to today — so
    // an upcoming holiday or leave request shows on the calendar in advance.
    // Attendance (present/absent) can only exist for days that happened, and
    // `stats` below only tallies days up to today.
    const [attendances, leaves, { holidays, weeklyOffDays }] = await Promise.all([
      this.prisma.attendance.findMany({
        where: {
          employeeId,
          date: { gte: firstDay, lte: rangeEnd },
          isActive: true,
        },
        include: {
          status: true,
          markedBy: { select: { firstName: true, lastName: true } },
        },
      }),
      this.prisma.leave.findMany({
        where: {
          employeeId,
          statusId: { in: [1, 2] }, // pending or approved — not rejected
          isActive: true,
          startDate: { lte: rangeEnd },
          endDate: { gte: firstDay },
        },
        include: { leaveType: true },
      }),
      this.holidayService.getHolidaysAndWeeklyOffForRange(firstDay, rangeEnd),
    ]);

    const dateKey = (d: Date) =>
      `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;

    const attendanceMap = new Map(attendances.map((a) => [dateKey(a.date), a]));
    const holidayMap = new Map(holidays.map((h) => [dateKey(h.date), h]));

    const stats = {
      totalDays: 0,
      present: 0,
      absent: 0,
      onLeave: 0,
      notMarked: 0,
      holiday: 0,
    };
    const data: any[] = [];

    // Walk the whole month, most recent day first.
    for (let t = lastDayOfMonth.getTime(); t >= firstDay.getTime(); t -= 86400000) {
      const day = new Date(t);
      const dayStart = new Date(t);
      const dayEnd = new Date(t);
      dayEnd.setUTCHours(23, 59, 59, 999);
      const isFuture = t > todayUtc.getTime();

      const approvedLeave = leaves.find(
        (l) => l.statusId === 2 && l.startDate <= dayEnd && l.endDate >= dayStart,
      );
      const pendingLeave =
        !approvedLeave &&
        leaves.find(
          (l) => l.statusId === 1 && l.startDate <= dayEnd && l.endDate >= dayStart,
        );
      const attendance = attendanceMap.get(dateKey(day)) || null;
      const holidayRecord = holidayMap.get(dateKey(day)) || null;
      const isWeeklyOff = weeklyOffDays.has(day.getUTCDay());

      let effectiveStatus: 'present' | 'absent' | 'on-leave' | 'not-marked' | 'holiday';
      let leaveType: any = null;
      let markedBy: any = null;
      let holidayName: string | null = null;
      let pendingLeaveType: any = null;

      if (holidayRecord || isWeeklyOff) {
        effectiveStatus = 'holiday';
        holidayName = holidayRecord?.name ?? 'Weekly Off';
        if (!isFuture) stats.holiday++;
      } else if (approvedLeave) {
        effectiveStatus = 'on-leave';
        leaveType = approvedLeave.leaveType;
        if (!isFuture) stats.onLeave++;
      } else if (!isFuture && attendance?.statusId === 1) {
        effectiveStatus = 'present';
        markedBy = attendance.markedBy;
        stats.present++;
      } else if (!isFuture && attendance?.statusId === 2) {
        effectiveStatus = 'absent';
        markedBy = attendance.markedBy;
        stats.absent++;
      } else {
        effectiveStatus = 'not-marked';
        if (pendingLeave) pendingLeaveType = pendingLeave.leaveType;
        if (!isFuture) stats.notMarked++;
      }

      if (!isFuture) stats.totalDays++;

      data.push({
        date: dateKey(day),
        effectiveStatus,
        leaveType,
        markedBy,
        holidayName,
        pendingLeaveType,
        isFuture,
        notes: attendance?.notes ?? null,
      });
    }

    return { success: true, month: monthStr, data, stats };
  }

  private emptyResponse(dateStr: string, total: number) {
    return {
      success: true,
      date: dateStr,
      page: 1,
      limit: 10,
      total,
      totalPages: 0,
      data: [],
      stats: { total: 0, present: 0, onLeave: 0, absent: 0, notMarked: 0 },
    };
  }
}
