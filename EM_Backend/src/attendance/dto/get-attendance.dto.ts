import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString, Matches } from 'class-validator';

export class GetAttendanceDto {
  @ApiPropertyOptional()
  @IsOptional()
  @Matches(/^\d+$/)
  page?: string = '1';

  @ApiPropertyOptional()
  @IsOptional()
  @Matches(/^\d+$/)
  limit?: string = '10';

  @ApiPropertyOptional({ description: 'YYYY-MM-DD, defaults to today' })
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  date?: string;

  @ApiPropertyOptional({ description: 'YYYY-MM, defaults to the month from date/today' })
  @IsOptional()
  @Matches(/^\d{4}-(0[1-9]|1[0-2])$/)
  month?: string;

  @ApiPropertyOptional({ description: 'Search employees by name or email' })
  @IsOptional()
  @IsString()
  search?: string;

  @ApiPropertyOptional({ description: 'Alias for search by employee name' })
  @IsOptional()
  @IsString()
  employeeName?: string;

  @ApiPropertyOptional({ description: 'Alias for search by email' })
  @IsOptional()
  @IsString()
  employeeEmail?: string;

  @ApiPropertyOptional({ description: 'present | absent | on-leave | not-marked | holiday' })
  @IsOptional()
  @IsIn(['present', 'absent', 'on-leave', 'not-marked', 'holiday'])
  statusFilter?: string;

  @ApiPropertyOptional({ description: 'Show only employees without attendance' })
  @IsOptional()
  @IsString()
  showOnlyNotMarked?: string;

  @ApiPropertyOptional({ description: 'Role filter placeholder for future use' })
  @IsOptional()
  @IsString()
  role?: string;

}
