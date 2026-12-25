import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, Matches } from 'class-validator';

export class GetEmployeeMonthlyAttendanceDto {
  @ApiPropertyOptional({ example: '2026-12', description: 'Calendar month in YYYY-MM format; defaults to the current month in APP_TIMEZONE.' })
  @IsOptional()
  @Matches(/^\d{4}-(0[1-9]|1[0-2])$/)
  month?: string;
}
