import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Put,
  Query,
  Request,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { UserGuard } from '../auth/guards/user.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { HolidayService } from './holiday.service';
import { CreateHolidayDto } from './dto/create-holiday.dto';
import { UpdateHolidayDto } from './dto/update-holiday.dto';
import { GetHolidayDto } from './dto/get-holiday.dto';
import { SetWeeklyOffDto } from './dto/set-weekly-off.dto';

@ApiTags('Holidays')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, UserGuard)
@Controller('holidays')
export class HolidayController {
  constructor(private readonly holidayService: HolidayService) {}

  @ApiOperation({ summary: 'Current weekly off days' })
  @Get('weekly-off')
  getWeeklyOff() {
    return this.holidayService.getWeeklyOff();
  }

  @ApiOperation({ summary: 'Set weekly off days (admin)' })
  @Put('weekly-off')
  @Roles('admin')
  setWeeklyOff(@Request() req: any, @Body() dto: SetWeeklyOffDto) {
    return this.holidayService.setWeeklyOff(req.user.id, dto);
  }

  @ApiOperation({ summary: 'List holidays' })
  @Get()
  getHolidays(@Query() query: GetHolidayDto) {
    return this.holidayService.getHolidays(query);
  }

  @ApiOperation({ summary: 'Create a holiday (admin)' })
  @Post()
  @Roles('admin')
  createHoliday(@Request() req: any, @Body() dto: CreateHolidayDto) {
    return this.holidayService.createHoliday(req.user.id, dto);
  }

  @ApiOperation({ summary: 'Update a holiday (admin)' })
  @Patch(':id')
  @Roles('admin')
  updateHoliday(
    @Param('id') id: string,
    @Request() req: any,
    @Body() dto: UpdateHolidayDto,
  ) {
    return this.holidayService.updateHoliday(id, req.user.id, dto);
  }

  @ApiOperation({ summary: 'Remove a holiday (admin)' })
  @Delete(':id')
  @Roles('admin')
  deleteHoliday(@Param('id') id: string, @Request() req: any) {
    return this.holidayService.deleteHoliday(id, req.user.id);
  }
}
