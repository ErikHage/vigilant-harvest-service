import { RowDataPacket } from '@feral-auth/persistence-tools/database';

export interface CreatePlantingRequest {
  plantId: string,
  plantingYear: number, // int
  name: string,
  targetPlantingDate?: string, // YYYY-MM-DD
  leadTimeWeeks?: number, // int
  seedSource?: string,
  lotNumber?: string,
}

export interface PerformActionRequest {
  plantingId: string,
  actionType: string,
  sowActionData?: SowActionData,
  splitActionData?: SplitActionData,
  transplantActionData?: TransplantActionData,
  retireActionData?: RetireActionData,
  commentActionData?: CommentActionData,
}

export interface SowActionData {
  sowDate: string, // YYYY-MM-DD
  numberSown: number, // int
  comment: string
}

export interface TransplantActionData {
  plotId?: string,
  transplantDate: string, // YYYY-MM-DD
  numberTransplanted: number, // int
  comment: string
}

export interface SplitActionData {
  sourcePlantingId?: string, // the service uses the planting in the path
  comment: string,
  splits: SplitData[],
}

export interface SplitData {
  name: string,
  count: number, // int
}

export interface RetireActionData {
  comment: string
}

export interface CommentActionData {
  comment: string,
}

/** One action on several plantings: the same data for all, but for each one's own number. */
export interface BulkActionRequest {
  actionType: string,
  comment: string,
  sowDate?: string, // YYYY-MM-DD, for START
  transplantDate?: string, // YYYY-MM-DD, for PLANT
  plotId?: string, // for PLANT
  targetPlantingDate?: string, // YYYY-MM-DD, for RESCHEDULE, or shiftWeeks
  shiftWeeks?: number, // int, earlier when below 0
  plantings: BulkActionPlanting[],
}

export interface BulkActionPlanting {
  plantingId: string,
  number?: number, // int, the number sown for START, or transplanted for PLANT
}

/** What a bulk action checks of a planting, whose row it has locked. */
export interface LockedPlanting {
  plantingId: string,
  name: string,
  currentStatus: string,
  numberSown?: number, // int
  plantingYear: number, // int
  targetPlantingDate?: string, // YYYY-MM-DD, its own
  yearTargetPlantingDate: string, // YYYY-MM-DD, when it's due with none of its own
}

/** What a bulk action writes to one planting. */
export interface PlantingChange {
  plantingId: string,
  update: PlantingUpdate | undefined,
  historyStatus: string,
  comment: string,
}

export interface PlantingResponse {
  plantingId: string,
  plotId?: string,
  plantId: string,
  numberTransplanted?: number, // int
  currentPlantingYear: number, // int
  plantingYears: number[], // int
  name: string,
  seedSource?: string,
  lotNumber?: string,
  targetPlantingDate?: string, // YYYY-MM-DD
  leadTimeWeeks?: number, // int
  sowDate?: string, // YYYY-MM-DD
  sowType?: string,
  numberSown?: number, //int
  transplantDate?: string, // YYYY-MM-DD
  currentStatus?: string,
  notes?: string,
  dateCreated: string,
  dateModified: string,
  statusHistory?: PlantingStatusHistoryRecord[],
}

export interface Planting {
  plantingId: string,
  plotId?: string,
  plantId: string,
  numberTransplanted?: number, // int
  currentPlantingYear: number, // int
  plantingYears: number[], // int
  name: string,
  seedSource?: string,
  lotNumber?: string,
  targetPlantingDate?: string, // YYYY-MM-DD
  leadTimeWeeks?: number, // int
  sowDate?: string, // YYYY-MM-DD
  sowType?: string,
  numberSown?: number, //int
  transplantDate?: string, // YYYY-MM-DD
  currentStatus: string,
  notes?: string,
  dateCreated?: string,
  dateModified?: string,
  statusHistory?: PlantingStatusHistoryRecord[],
}

/** A field left out is undefined, and keeps what is stored; one that is null is cleared. */
export interface PlantingUpdateRequest {
  plantId?: string,
  name?: string,
  seedSource?: string | null,
  lotNumber?: string | null,
  targetPlantingDate?: string | null, // YYYY-MM-DD
  plotId?: string | null,
  numberTransplanted?: number | null, // int
  leadTimeWeeks?: number | null, // int
  sowDate?: string | null, // YYYY-MM-DD
  sowType?: string | null,
  numberSown?: number | null, //int
  transplantDate?: string | null, // YYYY-MM-DD
  notes?: string | null,
}

/** As PlantingUpdateRequest: undefined keeps what is stored, and null clears it. */
export interface PlantingUpdate {
  status: string,
  name?: string,
  plantId?: string,
  seedSource?: string | null,
  lotNumber?: string | null,
  plotId?: string | null,
  numberTransplanted?: number | null, // int
  targetPlantingDate?: string | null, // YYYY-MM-DD
  leadTimeWeeks?: number | null, // int
  sowDate?: string | null, // YYYY-MM-DD
  sowType?: string | null,
  numberSown?: number | null, //int
  transplantDate?: string | null, // YYYY-MM-DD
  notes?: string | null,
}

export interface PlantingIdRow extends RowDataPacket {
  planting_id: string,
}

export interface LockedPlantingRow extends RowDataPacket {
  planting_id: string,
  planting_name: string,
  current_status: string,
  number_sown: number | null, // int
  current_planting_year: number, // int
  target_planting_date: string | null,
  year_target_planting_date: string,
}

export interface PlantingRow extends RowDataPacket  {
  planting_id: string,
  plot_id: string,
  plant_id: string,
  number_transplanted: number, // int
  current_planting_year: number, // int
  planting_name: string,
  seed_source: string,
  target_planting_date: string,
  lot_number: string,
  lead_time_weeks: number, // int
  sow_date: string,
  sow_type: string,
  number_sown: number, //int
  transplant_date: string,
  current_status: string,
  notes: string,
  date_created: string,
  date_modified: string,
}

export interface PlantingStatusHistoryRecord {
  plantingHistoryId: number, //int
  plantingId: string,
  plantingStatus: string,
  comment: string,
  dateCreated: string,
  dateModified: string,
}

export interface PlantingStatusHistoryRow extends RowDataPacket {
  planting_history_id: number, //int
  planting_id: string,
  planting_status: string,
  comment: string,
  date_created: string,
  date_modified: string,
}

export interface PlantingPlantingYearRow extends RowDataPacket {
  planting_id: string,
  planting_year: number,
}
