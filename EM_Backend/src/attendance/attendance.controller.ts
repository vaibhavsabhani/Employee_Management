import { Body, Controller, Get, Param, Patch, Post, Query, Request, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { UserGuard } from '../auth/guards/user.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { AttendanceService } from './attendance.service';
import { BulkAttendanceDto } from './dto/bulk-attendance.dto';
import { GetAttendanceDto } from './dto/get-attendance.dto';
import { MarkAttendanceDto } from './dto/mark-attendance.dto';
import { UpdateAttendanceDto } from './dto/update-attendance.dto';
import { GetEmployeeMonthlyAttendanceDto } from './dto/get-employee-monthly-attendance.dto';

@ApiTags('Attendance')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, UserGuard)
@Controller('attendance')
export class AttendanceController {
  constructor(private readonly attendanceService: AttendanceService) {}

  @ApiOperation({ summary: 'My attendance history (employee)' })
  @Get('me')
  @Roles('employee')
  getMyAttendance(@Request() req: any, @Query('month') month?: string) {
    return this.attendanceService.getMyAttendance(req.user.id, { month });
  }

  @ApiOperation({ summary: 'Get date-wise attendance for all employees (admin)' })
  @Get()
  @Roles('admin')
  getAttendance(@Query() query: GetAttendanceDto) {
    return this.attendanceService.getAttendance(query);
  }

  @ApiOperation({ summary: 'Employee attendance calendar and monthly summary (admin)' })
  @Get(':employeeId/monthly')
  @Roles('admin')
  getEmployeeMonthlyAttendance(
    @Param('employeeId') employeeId: string,
    @Query() query: GetEmployeeMonthlyAttendanceDto,
  ) {
    return this.attendanceService.getEmployeeMonthlyAttendance(employeeId, query);
  }

  @ApiOperation({ summary: 'Mark employee attendance (admin)' })
  @Post('mark')
  @Roles('admin')
  markAttendance(@Request() req: any, @Body() dto: MarkAttendanceDto) {
    return this.attendanceService.markAttendance(
      req.user.id,
      req.user.role?.name,
      dto,
    );
  }

  @ApiOperation({ summary: 'Update attendance by id (admin / super admin)' })
  @Patch(':id')
  @Roles('admin')
  updateAttendance(@Param('id') id: string, @Request() req: any, @Body() dto: UpdateAttendanceDto) {
    return this.attendanceService.updateAttendance(id, req.user.id, req.user.role?.name, dto);
  }

  @ApiOperation({ summary: 'Bulk mark or clear attendance (admin / super admin)' })
  @Post('bulk')
  @Roles('admin')
  bulkAttendance(@Request() req: any, @Body() dto: BulkAttendanceDto) {
    return this.attendanceService.bulkAttendance(req.user.id, req.user.role?.name, dto);
  }
}
