import { randomUUID } from 'crypto';

import { JournalEntry, JournalEntryRequest } from './types';

import datasource from './journal-mysql-datasource';
import { ensureError, FeralError } from '../../errors';

async function upsertJournalEntry(journalEntryRequest: JournalEntryRequest): Promise<JournalEntry> {
  try {
    const journalEntry: JournalEntryRequest = {
      entryId: journalEntryRequest.entryId || randomUUID(),
      plantingYear: journalEntryRequest.plantingYear,
      entry: journalEntryRequest.entry,
      entryDate: journalEntryRequest.entryDate,
    };

    return await datasource.upsertJournalEntry(journalEntry);
  } catch (err) {
    throw new FeralError('Error upserting journal entry', ensureError(err))
      .withDebugParams({ journalEntryRequest, });
  }
}

async function getJournalEntriesForYear(plantingYear: number): Promise<JournalEntry[]> {
  try {
    return await datasource.getJournalEntriesForYear(plantingYear);
  } catch (err) {
    throw new FeralError('Error fetching journal entries for year', ensureError(err))
      .withDebugParams({ plantingYear, });
  }
}

async function deleteJournalEntryById(entryId: string): Promise<void> {
  try {
    await datasource.deleteJournalEntryById(entryId);
  } catch (err) {
    throw new FeralError('Error deleting journal entry', ensureError(err))
      .withDebugParams({ entryId, });
  }
}

export default {
  upsertJournalEntry,
  getJournalEntriesForYear,
  deleteJournalEntryById,
}
