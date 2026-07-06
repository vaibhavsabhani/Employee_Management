import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsDateString, IsOptional, IsString, MaxLength } from 'class-validator';

export class CreateHolidayDto {
  @ApiProperty({ example: 'Diwali' })
  @IsString()
  @MaxLength(100)
  name!: string;

  @ApiProperty({ example: '2026-10-20' })
  @IsDateString()
  date!: string;

  @ApiPropertyOptional()
  @IsString()
  @MaxLength(300)
  @IsOptional()
  description?: string;
}
