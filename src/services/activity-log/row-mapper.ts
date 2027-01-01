import { ActivityLogEntry, ActivityLogEntryRequest, ActivityLogEntryRow } from './types';

import { toApiAuditTimestamp, toApiDateTime } from '@feral-auth/persistence-tools/database';
import { ColumnValue } from '../../database/row-writes';

const activityLogEntries = {
  upsert: {
    toParams: function(activityLogEntry: ActivityLogEntryRequest): Record<string, ColumnValue> {
      return {
        entryId: activityLogEntry.entryId!,
        plantingYear: activityLogEntry.plantingYear,
        entryDate: activityLogEntry.entryDate,
        activityType: activityLogEntry.activityType,
        subType: activityLogEntry.subType,
        comments: activityLogEntry.comments,
      };
    },
  },

  fromRow: function(row: ActivityLogEntryRow): ActivityLogEntry {
    return {
      entryId: row.entry_id,
      plantingYear: row.planting_year,
      entryDate: toApiDateTime(row.entry_date),
      activityType: row.activity_type,
      subType: row.sub_type,
      comments: row.comments,
      dateCreated: toApiAuditTimestamp(row.date_created),
      dateModified: toApiAuditTimestamp(row.date_modified),
    }
  },
};

export default {
  activityLogEntries,
}
