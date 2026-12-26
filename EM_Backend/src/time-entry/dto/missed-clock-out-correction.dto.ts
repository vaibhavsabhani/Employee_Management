import { ApiProperty } from '@nestjs/swagger';
import { IsInt, IsNotEmpty, IsString, Matches, Max, MaxLength, Min } from 'class-validator';

export class MissedClockOutCorrectionDto {
  @ApiProperty({ example: '17:30', description: 'Actual clock-out time in HH:mm format' })
  @IsString()
  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/)
  endTime!: string;

  @ApiProperty({ example: 30, description: 'Total unpaid break duration in minutes' })
  @IsInt()
  @Min(0)
  @Max(1440)
  breakDuration!: number;

  @ApiProperty({ example: 'Forgot to clock out after finishing the client report.' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(3000)
  notes!: string;
}
