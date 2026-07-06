import { ApiProperty } from '@nestjs/swagger';
import { ArrayUnique, IsArray, IsInt, Max, Min } from 'class-validator';

export class SetWeeklyOffDto {
  @ApiProperty({
    example: [0],
    description: 'Days of week that are off. 0=Sunday .. 6=Saturday',
  })
  @IsArray()
  @ArrayUnique()
  @IsInt({ each: true })
  @Min(0, { each: true })
  @Max(6, { each: true })
  days!: number[];
}
