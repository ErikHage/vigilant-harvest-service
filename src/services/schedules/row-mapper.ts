import {
  ActivitySchedule,
  ActivityScheduleCreateRequest,
  ActivityScheduleItem,
  ActivityScheduleItemCreateRequest,
  ActivityScheduleItemRow,
  ActivityScheduleItemUpdateRequest,
  ActivityScheduleRow,
  ActivityScheduleUpdateRequest
} from './types';
import { Columns, ColumnValue, Row } from '../../database/row-writes';

/** The columns whose field was sent: undefined means left out, and keeps what is stored. */
function sentColumns(columns: Array<[ string, ColumnValue | undefined ]>): Columns {
  return columns.filter((column): column is [ string, ColumnValue ] => column[1] !== undefined);
}

const scheduleItems = {
  insert: {
    toRow: function(entryId: string, createRequest: ActivityScheduleItemCreateRequest): Row {
      return {
        activity_schedule_id: createRequest.activityScheduleId,
        entry_id: entryId,
        activity_type: createRequest.activityType,
        sub_type: createRequest.subType ?? null,
        recurrence_rule: createRequest.recurrenceRule ?? null,
        start_date: createRequest.startDate ?? null,
        start_date_year_offset: createRequest.startDateYearOffset,
        end_date: createRequest.endDate ?? null,
        end_date_year_offset: createRequest.endDateYearOffset,
        notes: createRequest.notes ?? null,
      };
    },
  },

  update: {
    /** The columns a PATCH writes, each with its value: every field it sent. A null empties its column. */
    toColumns: function(updateRequest: ActivityScheduleItemUpdateRequest): Columns {
      return sentColumns([
        [ 'activity_type', updateRequest.activityType, ],
        [ 'sub_type', updateRequest.subType, ],
        [ 'recurrence_rule', updateRequest.recurrenceRule, ],
        [ 'start_date', updateRequest.startDate, ],
        [ 'start_date_year_offset', updateRequest.startDateYearOffset, ],
        [ 'end_date', updateRequest.endDate, ],
        [ 'end_date_year_offset', updateRequest.endDateYearOffset, ],
        [ 'notes', updateRequest.notes, ],
      ]);
    },
  },

  fromRow: function(row: ActivityScheduleItemRow): ActivityScheduleItem {
    return {
      activityScheduleId: row.activity_schedule_id,
      entryId: row.entry_id,
      activityType: row.activity_type,
      subType: row.sub_type,
      recurrenceRule: row.recurrence_rule,
      startDate: row.start_date,
      startDateYearOffset: row.start_date_year_offset,
      endDate: row.end_date,
      endDateYearOffset: row.end_date_year_offset,
      notes: row.notes,
    };
  },
};

const schedules = {
  insert: {
    toRow: function(activityScheduleId: string, schedule: ActivityScheduleCreateRequest): Row {
      return {
        activity_schedule_id: activityScheduleId,
        name: schedule.name,
        description: schedule.description ?? null,
      };
    },
  },

  update: {
    /** As for an item: the columns a PATCH sent, each with its value. */
    toColumns: function(scheduleUpdateRequest: ActivityScheduleUpdateRequest): Columns {
      return sentColumns([
        [ 'name', scheduleUpdateRequest.name, ],
        [ 'description', scheduleUpdateRequest.description, ],
      ]);
    },
  },

  list: {
    fromRow: function(row: ActivityScheduleRow): ActivitySchedule {
      return {
        activityScheduleId: row.activity_schedule_id,
        name: row.name,
        description: row.description,
        items: [],
      };
    },
  },

  getById: {
    fromRows: function(row: ActivityScheduleRow, items: ActivityScheduleItemRow[]): ActivitySchedule {
      return {
        activityScheduleId: row.activity_schedule_id,
        name: row.name,
        description: row.description,
        items: items.map(scheduleItems.fromRow),
      };
    },
  },
};

export default {
  schedules,
  scheduleItems,
};
