import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ArrayNotEmpty, IsArray, IsInt, IsOptional, IsString, IsUUID, Min } from 'class-validator';

export class BulkAttendanceDto {
  @ApiProperty({ description: 'Attendance date in YYYY-MM-DD format' })
  @IsString()
  date!: string;

  @ApiProperty({ description: 'Selected employee ids' })
  @IsArray()
  @ArrayNotEmpty()
  @IsUUID('4', { each: true })
  employeeIds!: string[];

  @ApiPropertyOptional({ description: '1 = Present, 2 = Absent. Omit to clear.' })
  @IsOptional()
  @IsInt()
  @Min(1)
  statusId?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  notes?: string;
}