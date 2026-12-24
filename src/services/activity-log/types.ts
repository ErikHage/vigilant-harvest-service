import { RowDataPacket } from '@feral-auth/persistence-tools/database';

export interface ActivityLogEntryRequest {
  entryId: string | undefined,
  plantingYear: number, // int
  entryDate: string, // YYYY-MM-DDTHH:mm:ss, the user's own wall-clock time
  activityType: string,
  subType: string | null,
  comments: string | null,
}

export interface ActivityLogEntryResponse {
  entryId: string,
  plantingYear: number, // int
  entryDate: string,
  activityType: string,
  subType: string,
  comments: string,
  dateCreated: string,
  dateModified: string,
}

export interface ActivityLogEntry {
  entryId: string,
  plantingYear: number, // int
  entryDate: string,
  activityType: string,
  subType: string,
  comments: string,
  dateCreated: string,
  dateModified: string,
}

export interface ActivityLogEntryRow extends RowDataPacket {
  entry_id: string,
  planting_year: number, // int
  entry_date: string,
  activity_type: string,
  sub_type: string,
  comments: string,
  date_created: string,
  date_modified: string,
}

