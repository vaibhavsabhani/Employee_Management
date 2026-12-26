import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Request,
  UseGuards,
} from '@nestjs/common';

import {
  ApiBearerAuth,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';

import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';

import { TimeEntryService } from './time-entry.service';

import { CreateTimeEntryDto } from './dto/create-time-entry.dto';
import { GetTimeEntryDto } from './dto/get-time-entry.dto';
import { UpdateTimeEntryDto } from './dto/update-time-entry.dto';
import { UpdateTimeEntryStatusDto } from './dto/update-time-entry-status.dto';
import { PunchDto } from './dto/punch.dto';
import { MissedClockOutCorrectionDto } from './dto/missed-clock-out-correction.dto';

import { UserGuard } from '../auth/guards/user.guard';
import { Roles } from '../auth/decorators/roles.decorator';

@ApiTags('Time Entries')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, UserGuard)
@Controller('time-entries')
export class TimeEntryController {
  constructor(
    private readonly timeEntryService: TimeEntryService,
  ) {}

  @ApiOperation({
    summary: 'Create Time Entry',
  })
  @Post()
  @Roles('employee')
  create(
    @Request() req: any,
    @Body() dto: CreateTimeEntryDto,
  ) {
    return this.timeEntryService.create(
      req.user.id,
      dto,
    );
  }

  @ApiOperation({
    summary: 'My Time Entries',
  })
  @Get('me')
  getMyEntries(
    @Request() req: any,
    @Query() query: GetTimeEntryDto,
  ) {
    return this.timeEntryService.getMyEntries(
      req.user.id,
      query,
    );
  }

  @ApiOperation({ summary: "Today's punch entry & state" })
  @Get('active')
  @Roles('employee')
  getActive(@Request() req: any) {
    return this.timeEntryService.getActive(req.user.id);
  }

  @ApiOperation({
    summary: 'Punch (clock-in / lunch-start / lunch-end / clock-out)',
  })
  @Post('punch')
  @Roles('employee')
  punch(@Request() req: any, @Body() dto: PunchDto) {
    return this.timeEntryService.punch(req.user.id, dto);
  }

  @ApiOperation({ summary: 'Submit a correction for a previous missed clock-out' })
  @Patch(':id/missed-clock-out')
  @Roles('employee')
  submitMissedClockOutCorrection(
    @Param('id') id: string,
    @Request() req: any,
    @Body() dto: MissedClockOutCorrectionDto,
  ) {
    return this.timeEntryService.submitMissedClockOutCorrection(
      id,
      req.user.id,
      dto,
    );
  }

  @ApiOperation({
    summary: 'All Time Entries',
  })
  @Get()
  findAll(
    @Query() query: GetTimeEntryDto,
  ) {
    return this.timeEntryService.findAll(
      query,
    );
  }

  @ApiOperation({ summary: 'Get My Time Entry by ID' })
  @Get(':id')
  @Roles('employee')
  findOne(
    @Param('id') id: string,
    @Request() req: any,
  ) {
    return this.timeEntryService.findOne(id, req.user.id);
  }

  @ApiOperation({ summary: 'Resubmit Rejected Time Entry' })
  @Patch(':id')
  @Roles('employee')
  resubmit(
    @Param('id') id: string,
    @Request() req: any,
    @Body() dto: UpdateTimeEntryDto,
  ) {
    return this.timeEntryService.resubmit(id, req.user.id, dto);
  }

  @ApiOperation({
    summary: 'Approve / Reject Time Entry',
  })
  @Patch(':id/status')
  updateStatus(
    @Param('id') id: string,
    @Request() req: any,
    @Body()
    dto: UpdateTimeEntryStatusDto,
  ) {
    return this.timeEntryService.updateStatus(
      id,
      req.user.id,
      dto,
    );
  }
}
