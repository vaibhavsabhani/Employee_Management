import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsInt, IsOptional, IsString, Min } from 'class-validator';

export class UpdateAttendanceDto {
  @ApiPropertyOptional({ description: '1 = Present, 2 = Absent' })
  @IsOptional()
  @IsInt()
  @Min(1)
  statusId?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  notes?: string;

  @ApiPropertyOptional({ description: 'Soft delete the attendance row' })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}