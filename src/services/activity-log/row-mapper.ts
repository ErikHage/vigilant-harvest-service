import { ActivityLogEntry, ActivityLogEntryRequest, ActivityLogEntryRow } from './types';

import { toApiAuditTimestamp, toApiDateTime } from '@feral-auth/persistence-tools/database';

const activityLogEntries = {
  upsert: {
    toParams: function(activityLogEntry: ActivityLogEntryRequest): Array<string | number | null> {
      return [
        activityLogEntry.entryId!,
        activityLogEntry.plantingYear,
        activityLogEntry.entryDate,
        activityLogEntry.activityType,
        activityLogEntry.subType,
        activityLogEntry.comments,
      ];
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
