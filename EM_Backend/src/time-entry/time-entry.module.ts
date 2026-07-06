import { Module } from '@nestjs/common';

import { NotificationModule } from '../notification/notification.module';
import { HolidayModule } from '../holiday/holiday.module';

import { TimeEntryController } from './time-entry.controller';
import { TimeEntryService } from './time-entry.service';

@Module({
  imports: [NotificationModule, HolidayModule],
  controllers: [TimeEntryController],
  providers: [TimeEntryService],
})
export class TimeEntryModule {}