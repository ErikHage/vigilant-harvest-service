import { randomUUID } from 'crypto';

import { ActivityLogEntry, ActivityLogEntryRequest } from './types';

import datasource from './activity-log-mysql-datasource';
import { ensureError, FeralError } from '../../errors';

async function upsertActivityLogEntry(activityLogEntryRequest: ActivityLogEntryRequest): Promise<ActivityLogEntry> {
  try {
    const activityLogEntry: ActivityLogEntryRequest = {
      entryId: activityLogEntryRequest.entryId || randomUUID(),
      plantingYear: activityLogEntryRequest.plantingYear,
      entryDate: activityLogEntryRequest.entryDate,
      activityType: activityLogEntryRequest.activityType,
      subType: activityLogEntryRequest.subType,
      comments: activityLogEntryRequest.comments,
    };

    return await datasource.upsertActivityLogEntry(activityLogEntry);
  } catch (err) {
    throw new FeralError('Error upserting activity log entry', ensureError(err))
      .withDebugParams({ activityLogEntryRequest, });
  }
}

async function getActivityLogEntriesForYear(plantingYear: number): Promise<ActivityLogEntry[]> {
  try {
    return await datasource.getActivityLogEntriesForYear(plantingYear);
  } catch (err) {
    throw new FeralError('Error fetching activity log entries for year', ensureError(err))
      .withDebugParams({ plantingYear, });
  }
}

async function deleteActivityLogEntryById(entryId: string): Promise<void> {
  try {
    await datasource.deleteActivityLogEntryById(entryId);
  } catch (err) {
    throw new FeralError('Error deleting activity log entry', ensureError(err))
      .withDebugParams({ entryId, });
  }
}

export default {
  upsertActivityLogEntry,
  getActivityLogEntriesForYear,
  deleteActivityLogEntryById,
}
