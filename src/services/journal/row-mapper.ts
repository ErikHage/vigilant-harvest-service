import { JournalEntryRow, JournalEntry, JournalEntryRequest } from './types';

import { toApiAuditTimestamp, toApiDateTime } from '@feral-auth/persistence-tools/database';

const journalEntries = {
  upsert: {
    toParams: function(journalEntry: JournalEntryRequest): Array<string | number | null> {
      return [
        journalEntry.entryId!,
        journalEntry.plantingYear,
        journalEntry.entry,
        journalEntry.entryDate,
      ];
    },
  },

  fromRow: function(row: JournalEntryRow): JournalEntry {
    return {
      entryId: row.entry_id,
      plantingYear: row.planting_year,
      entry: row.entry,
      entryDate: toApiDateTime(row.entry_date),
      dateCreated: toApiAuditTimestamp(row.date_created),
      dateModified: toApiAuditTimestamp(row.date_modified),
    }
  },
};

export default {
  journalEntries,
}
