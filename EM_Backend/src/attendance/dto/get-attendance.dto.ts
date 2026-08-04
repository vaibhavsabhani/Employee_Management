import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString } from 'class-validator';

export class GetAttendanceDto {
  @ApiPropertyOptional()
  @IsOptional()
  page?: string = '1';

  @ApiPropertyOptional()
  @IsOptional()
  limit?: string = '10';

  @ApiPropertyOptional({ description: 'YYYY-MM-DD, defaults to today' })
  @IsOptional()
  @IsString()
  date?: string;

  @ApiPropertyOptional({ description: 'YYYY-MM, defaults to the month from date/today' })
  @IsOptional()
  @IsString()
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
  @IsString()
  statusFilter?: string;

  @ApiPropertyOptional({ description: 'Show only employees without attendance' })
  @IsOptional()
  @IsString()
  showOnlyNotMarked?: string;

  @ApiPropertyOptional({ description: 'Role filter placeholder for future use' })
  @IsOptional()
  @IsString()
  role?: string;

  @ApiPropertyOptional({ description: 'Department filter placeholder for future use' })
  @IsOptional()
  @IsString()
  department?: string;
}
