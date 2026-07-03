import { Controller, Get, Query, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { UserGuard } from '../auth/guards/user.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { ActivityLogService } from './activity-log.service';
import { GetLogsDto } from './dto/get-logs.dto';

@ApiTags('Activity Logs')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, UserGuard)
@Controller('activity-log')
export class ActivityLogController {
  constructor(private readonly activityLogService: ActivityLogService) {}

  @Get()
  @Roles('super_admin', 'admin', 'employee')
  @ApiOperation({ summary: 'Get activity logs visible to the current role' })
  findAll(@Query() query: GetLogsDto, @Req() req: any) {
    return this.activityLogService.findAll(query, req.user);
  }
}
