import { BadRequestException, Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { NotificationService } from '../notification/notification.service';
import { HolidayService } from '../holiday/holiday.service';
import { GetAttendanceDto } from './dto/get-attendance.dto';
import { MarkAttendanceDto } from './dto/mark-attendance.dto';
import { UpdateAttendanceDto } from './dto/update-attendance.dto';
import { BulkAttendanceDto } from './dto/bulk-attendance.dto';

@Injectable()
export class AttendanceService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notificationService: NotificationService,
    private readonly holidayService: HolidayService,
  ) {}

  async getAttendance(query: GetAttendanceDto) {
    const {
      page = '1',
      limit = '10',
      date,
      month,
      employeeName,
      employeeEmail,
      statusFilter,
      search,
      showOnlyNotMarked,
    } = query;

    const skip = (Number(page) - 1) * Number(limit);

    const dateStr = date || (() => {
      const d = new Date();
      return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
    })();

    const targetDate = new Date(`${dateStr}T00:00:00.000Z`);
    const endOfDay = new Date(`${dateStr}T23:59:59.999Z`);
    const monthStr = month || dateStr.slice(0, 7);
    const [monthYear, monthIndex] = monthStr.split('-').map(Number);
    const monthStart = new Date(Date.UTC(monthYear, monthIndex - 1, 1));
    const monthEnd = new Date(Date.UTC(monthYear, monthIndex, 0, 23, 59, 59, 999));
    const dateKey = (d: Date) =>
      `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;

    const holiday = await this.holidayService.isHolidayForDate(dateStr);
    const { holidays, weeklyOffDays } = await this.holidayService.getHolidaysAndWeeklyOffForRange(monthStart, monthEnd);

    const leaveFilter = {
      statusId: 2,
      startDate: { lte: endOfDay },
      endDate: { gte: targetDate },
      isActive: true,
    };
    const hasLeave = { some: leaveFilter };
    const noLeave = { none: leaveFilter };

    const attendanceFilter = { date: targetDate, isActive: true };
    const hasPresentRecord = { some: { ...attendanceFilter, statusId: 1 } };
    const hasAbsentRecord = { some: { ...attendanceFilter, statusId: 2 } };
    const noAttendanceRecord = { none: attendanceFilter };

    const employeeRole = await this.prisma.role.findUnique({ where: { name: 'employee' } });
    if (!employeeRole) {
      return this.emptyResponse(dateStr, 0);
    }

    const baseWhere: any = { isActive: true, roleId: employeeRole.id };
    const searchText = (search || employeeName || employeeEmail || '').trim();
    if (searchText) {
      baseWhere.OR = [
        { firstName: { contains: searchText, mode: 'insensitive' } },
        { lastName: { contains: searchText, mode: 'insensitive' } },
        { email: { contains: searchText, mode: 'insensitive' } },
      ];
    }
    if (employeeEmail && !searchText) {
      baseWhere.email = { contains: employeeEmail, mode: 'insensitive' };
    }

    const queryWhere = { ...baseWhere };

    if (statusFilter === 'present') {
      queryWhere.attendances = hasPresentRecord;
      queryWhere.employeeLeaves = noLeave;
    } else if (statusFilter === 'absent') {
      queryWhere.attendances = hasAbsentRecord;
      queryWhere.employeeLeaves = noLeave;
    } else if (statusFilter === 'on-leave') {
      queryWhere.employeeLeaves = hasLeave;
    } else if (statusFilter === 'not-marked' || String(showOnlyNotMarked).toLowerCase() === 'true') {
      queryWhere.attendances = noAttendanceRecord;
      queryWhere.employeeLeaves = noLeave;
    }

    const [employees, total] = await Promise.all([
      this.prisma.user.findMany({
        where: queryWhere,
        select: { id: true, firstName: true, lastName: true, email: true, role: { select: { name: true } } },
        skip,
        take: Number(limit),
        orderBy: { firstName: 'asc' },
      }),
      this.prisma.user.count({ where: queryWhere }),
    ]);

    // Stats always from baseWhere (no status condition)
    const [totalAll, presentAll, onLeaveAll, absentAll] = await Promise.all([
      this.prisma.user.count({ where: baseWhere }),
      this.prisma.user.count({ where: { ...baseWhere, attendances: hasPresentRecord, employeeLeaves: noLeave } }),
      this.prisma.user.count({ where: { ...baseWhere, employeeLeaves: hasLeave } }),
      this.prisma.user.count({ where: { ...baseWhere, attendances: hasAbsentRecord, employeeLeaves: noLeave } }),
    ]);

    const stats = {
      total: totalAll,
      present: presentAll,
      onLeave: onLeaveAll,
      absent: absentAll,
      notMarked: totalAll - presentAll - onLeaveAll - absentAll,
    };

    if (!employees.length) {
      return { ...this.emptyResponse(dateStr, total), stats, holiday };
    }

    const employeeIds = employees.map((e) => e.id);

    const [attendances, leaves, monthlyAttendances, monthlyLeaves] = await Promise.all([
      this.prisma.attendance.findMany({
        where: { employeeId: { in: employeeIds }, date: targetDate, isActive: true },
        include: {
          markedBy: { select: { id: true, firstName: true, lastName: true } },
          status: true,
        },
      }),
      this.prisma.leave.findMany({
        where: {
          employeeId: { in: employeeIds },
          ...leaveFilter,
        },
        include: { leaveType: true },
      }),
      this.prisma.attendance.findMany({
        where: {
          employeeId: { in: employeeIds },
          date: { gte: monthStart, lte: monthEnd },
          isActive: true,
        },
        select: { employeeId: true, date: true, statusId: true },
      }),
      this.prisma.leave.findMany({
        where: {
          employeeId: { in: employeeIds },
          statusId: 2,
          startDate: { lte: monthEnd },
          endDate: { gte: monthStart },
          isActive: true,
        },
        select: {
          employeeId: true,
          startDate: true,
          endDate: true,
          isHalfDay: true,
        },
      }),
    ]);

    const attendanceMap = new Map(attendances.map((a) => [a.employeeId, a]));
    const leaveMap = new Map(leaves.map((l) => [l.employeeId, l]));
    const holidayKeySet = new Set(holidays.map((h) => dateKey(h.date)));
    const monthlyAttendanceMap = new Map<string, Map<string, number>>();
    for (const record of monthlyAttendances) {
      const employeeAttendanceMap = monthlyAttendanceMap.get(record.employeeId) ?? new Map<string, number>();
      employeeAttendanceMap.set(dateKey(record.date), record.statusId);
      monthlyAttendanceMap.set(record.employeeId, employeeAttendanceMap);
    }

    const monthlyLeaveMap = new Map<string, Array<{ startDate: Date; endDate: Date; isHalfDay: boolean }>>();
    for (const leaveRecord of monthlyLeaves) {
      const employeeLeaves = monthlyLeaveMap.get(leaveRecord.employeeId) ?? [];
      employeeLeaves.push({
        startDate: leaveRecord.startDate,
        endDate: leaveRecord.endDate,
        isHalfDay: leaveRecord.isHalfDay,
      });
      monthlyLeaveMap.set(leaveRecord.employeeId, employeeLeaves);
    }

    const monthDayKeys: string[] = [];
    for (let day = new Date(monthStart); day <= monthEnd; day.setUTCDate(day.getUTCDate() + 1)) {
      monthDayKeys.push(dateKey(day));
    }

    const data = employees.map((emp) => {
      const attendance = attendanceMap.get(emp.id) || null;
      const leave = leaveMap.get(emp.id) || null;
      const employeeAttendanceMap = monthlyAttendanceMap.get(emp.id) ?? new Map<string, number>();
      const employeeLeaves = monthlyLeaveMap.get(emp.id) ?? [];

      let monthlyPresentDays = 0;
      for (const dayKey of monthDayKeys) {
        if (holidayKeySet.has(dayKey)) {
          monthlyPresentDays++;
          continue;
        }

        const dayOfWeek = new Date(`${dayKey}T00:00:00.000Z`).getUTCDay();
        if (weeklyOffDays.has(dayOfWeek)) {
          monthlyPresentDays++;
          continue;
        }

        const dayStart = new Date(`${dayKey}T00:00:00.000Z`);
        const dayEnd = new Date(`${dayKey}T23:59:59.999Z`);
        const approvedLeave = employeeLeaves.find(
          (leaveRecord) => leaveRecord.startDate <= dayEnd && leaveRecord.endDate >= dayStart,
        );

        if (approvedLeave) {
          monthlyPresentDays += approvedLeave.isHalfDay ? 0.5 : 0;
          continue;
        }

        if (employeeAttendanceMap.get(dayKey) === 1) {
          monthlyPresentDays++;
        }
      }

      let effectiveStatus: 'present' | 'absent' | 'on-leave' | 'not-marked' | 'holiday';
      if (holiday.isHoliday) effectiveStatus = 'holiday';
      else if (leave) effectiveStatus = 'on-leave';
      else if (attendance?.statusId === 1) effectiveStatus = 'present';
      else if (attendance?.statusId === 2) effectiveStatus = 'absent';
      else effectiveStatus = 'not-marked';

      return {
        employee: emp,
        effectiveStatus,
        attendance,
        leave,
        monthlyPresentDays,
      };
    });

    return {
      success: true,
      date: dateStr,
      page: Number(page),
      limit: Number(limit),
      total,
      totalPages: Math.ceil(total / Number(limit)),
      data,
      stats,
      holiday,
      month: monthStr,
    };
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
