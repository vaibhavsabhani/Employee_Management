import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateHolidayDto } from './dto/create-holiday.dto';
import { UpdateHolidayDto } from './dto/update-holiday.dto';
import { GetHolidayDto } from './dto/get-holiday.dto';
import { SetWeeklyOffDto } from './dto/set-weekly-off.dto';

@Injectable()
export class HolidayService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Normalises either a plain "YYYY-MM-DD" or a full ISO datetime string
   * (the frontend date picker sends the latter) to UTC midnight of that
   * calendar date, matching the convention used by Attendance/Leave/TimeEntry.
   */
  private dayStart(dateStr: string): Date {
    return new Date(`${dateStr.slice(0, 10)}T00:00:00.000Z`);
  }

  async getHolidays(query: GetHolidayDto) {
    const { page = '1', limit = '10', year } = query;
    const skip = (Number(page) - 1) * Number(limit);

    const where: any = { isActive: true };
    if (year) {
      where.date = {
        gte: new Date(`${year}-01-01T00:00:00.000Z`),
        lte: new Date(`${year}-12-31T23:59:59.999Z`),
      };
    }

    const [holidays, total] = await Promise.all([
      this.prisma.holiday.findMany({
        where,
        skip,
        take: Number(limit),
        orderBy: { date: 'asc' },
      }),
      this.prisma.holiday.count({ where }),
    ]);

    return {
      success: true,
      page: Number(page),
      limit: Number(limit),
      total,
      totalPages: Math.ceil(total / Number(limit)),
      data: holidays,
    };
  }

  async createHoliday(adminId: string, dto: CreateHolidayDto) {
    const date = this.dayStart(dto.date);

    const existing = await this.prisma.holiday.findUnique({ where: { date } });
    if (existing && existing.isActive) {
      throw new BadRequestException('A holiday is already defined for this date');
    }

    const holiday = existing
      ? await this.prisma.holiday.update({
          where: { id: existing.id },
          data: {
            name: dto.name,
            description: dto.description,
            isActive: true,
            updatedBy: adminId,
          },
        })
      : await this.prisma.holiday.create({
          data: {
            name: dto.name,
            date,
            description: dto.description,
            createdBy: adminId,
          },
        });

    return { success: true, message: 'Holiday created successfully', data: holiday };
  }

  async updateHoliday(id: string, adminId: string, dto: UpdateHolidayDto) {
    const holiday = await this.prisma.holiday.findUnique({ where: { id } });
    if (!holiday || !holiday.isActive) {
      throw new NotFoundException('Holiday not found');
    }

    const data: any = { updatedBy: adminId };
    if (dto.name !== undefined) data.name = dto.name;
    if (dto.description !== undefined) data.description = dto.description;
    if (dto.date !== undefined) {
      const date = this.dayStart(dto.date);
      const clash = await this.prisma.holiday.findUnique({ where: { date } });
      if (clash && clash.isActive && clash.id !== id) {
        throw new BadRequestException('A holiday is already defined for this date');
      }
      data.date = date;
    }

    const updated = await this.prisma.holiday.update({ where: { id }, data });
    return { success: true, message: 'Holiday updated successfully', data: updated };
  }

  async deleteHoliday(id: string, adminId: string) {
    const holiday = await this.prisma.holiday.findUnique({ where: { id } });
    if (!holiday || !holiday.isActive) {
      throw new NotFoundException('Holiday not found');
    }

    await this.prisma.holiday.update({
      where: { id },
      data: { isActive: false, updatedBy: adminId },
    });

    return { success: true, message: 'Holiday removed successfully' };
  }

  async getWeeklyOff() {
    const rows = await this.prisma.weeklyOff.findMany({
      where: { isActive: true },
      orderBy: { dayOfWeek: 'asc' },
    });
    return { success: true, data: rows.map((r) => r.dayOfWeek) };
  }

  async setWeeklyOff(adminId: string, dto: SetWeeklyOffDto) {
    const days = [...new Set(dto.days)];

    await this.prisma.$transaction(async (tx) => {
      await tx.weeklyOff.updateMany({
        where: { dayOfWeek: { notIn: days } },
        data: { isActive: false, updatedBy: adminId },
      });

      for (const dayOfWeek of days) {
        await tx.weeklyOff.upsert({
          where: { dayOfWeek },
          create: { dayOfWeek, createdBy: adminId },
          update: { isActive: true, updatedBy: adminId },
        });
      }
    });

    const current = await this.getWeeklyOff();
    return {
      ...current,
      message: 'Weekly off days updated successfully',
    };
  }

  /** Whether `dateStr` (YYYY-MM-DD) is a holiday or the weekly off day. */
  async isHolidayForDate(
    dateStr: string,
  ): Promise<{ isHoliday: boolean; isWeeklyOff: boolean; name: string | null }> {
    const date = this.dayStart(dateStr);
    const dayOfWeek = date.getUTCDay();

    const [holiday, weeklyOff] = await Promise.all([
      this.prisma.holiday.findFirst({ where: { date, isActive: true } }),
      this.prisma.weeklyOff.findFirst({ where: { dayOfWeek, isActive: true } }),
    ]);

    if (holiday) {
      return { isHoliday: true, isWeeklyOff: false, name: holiday.name };
    }
    if (weeklyOff) {
      return { isHoliday: true, isWeeklyOff: true, name: 'Weekly Off' };
    }
    return { isHoliday: false, isWeeklyOff: false, name: null };
  }

  /** Batch fetch for a date range, so callers can compute per-day status in memory. */
  async getHolidaysAndWeeklyOffForRange(start: Date, end: Date) {
    const [holidays, weeklyOffs] = await Promise.all([
      this.prisma.holiday.findMany({
        where: { date: { gte: start, lte: end }, isActive: true },
      }),
      this.prisma.weeklyOff.findMany({ where: { isActive: true } }),
    ]);

    return {
      holidays,
      weeklyOffDays: new Set(weeklyOffs.map((w) => w.dayOfWeek)),
    };
  }
}
