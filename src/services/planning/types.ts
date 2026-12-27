import { RowDataPacket } from '@feral-auth/persistence-tools/database';

export interface PlanningRequest {
  plantingYear: number, // int
  today: string, // YYYY-MM-DD, the user's own day; the plan counts from it
}

export interface PlanningPlanting {
  plantingId: string,
  plantingName: string,
  plantId: string,
  plantName: string,
  currentStatus: string,
  targetPlantingDate?: string,
  leadTimeDays?: number, // int
  numberSown?: number, // int
  plantTags: string[],
}

export interface PlanningPlantingRow extends RowDataPacket {
  plantingId: string,
  plantingName: string,
  plantId: string,
  plantName: string,
  currentStatus: string,
  targetPlantingDate?: string,
  leadTimeWeeks?: number // int
}

export interface PlanningInstance {
  plantingId: string,
  plantingName: string,
  plantId: string,
  plantName: string,
  currentStatus: string,
  numberSown?: number, // int
  plannedActionDay?: number, // int (day of year)
  daysUntilAction?: number, // int
  plantingDay: number, // int (day of year) it is due in the ground
  frostRisk: boolean, // due in the ground before the last frost, and not cold tolerant
}

export interface PlanningDetails {
  plantingYear: number, // int
  targetPlantingDay: number, // int (day of year)
  lastFrostDay: number, // int (day of year)
  currentDay: number, // int (day of year)

  toStart: {
    plantings: PlanningInstance[],
  },

  toPlant: {
    plantings: PlanningInstance[],
  },
}

export interface PlanningInstanceResponse {
  plantingId: string,
  plantingName: string,
  plantId: string,
  plantName: string,
  currentStatus: string,
  numberSown?: number, // int
  plannedActionDay?: number, // int (day of year)
  daysUntilAction?: number, // int
  plantingDay: number, // int (day of year) it is due in the ground
  frostRisk: boolean, // due in the ground before the last frost, and not cold tolerant
}

export interface PlanningDetailsResponse {
  plantingYear: number, // int
  targetPlantingDay: number, // int (day of year)
  lastFrostDay: number, // int (day of year)
  currentDay: number, // int (day of year)

  toStart: {
    plantings: PlanningInstanceResponse[],
  },

  toPlant: {
    plantings: PlanningInstanceResponse[],
  },
}
