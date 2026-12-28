import { Request } from 'express';

import { requiredLocalDate, requiredYear } from '../validation';
import {
  PlanningDetails,
  PlanningDetailsResponse,
  PlanningInstance,
  PlanningInstanceResponse,
  PlanningRequest
} from '../services/planning/types';

function toPlanningInstanceResponse(instance: PlanningInstance): PlanningInstanceResponse {
  return {
    plantingId: instance.plantingId,
    plantingName: instance.plantingName,
    plantId: instance.plantId,
    plantName: instance.plantName,
    currentStatus: instance.currentStatus,
    numberSown: instance.numberSown,
    plannedActionDay: instance.plannedActionDay,
    daysUntilAction: instance.daysUntilAction,
    sowingDay: instance.sowingDay,
    plantingDay: instance.plantingDay,
    frostRisk: instance.frostRisk,
  };
}

export default {
  planningDetails: {
    fromRequest: (req: Request): PlanningRequest => ({
      plantingYear: requiredYear(req.params.plantingYear, 'plantingYear'),
      // the service's own clock would be the server's day, not the user's
      today: requiredLocalDate(req.query.today, 'today'),
    }),

    toResponse: (planningDetails: PlanningDetails): PlanningDetailsResponse => ({
      plantingYear: planningDetails.plantingYear,
      targetPlantingDay: planningDetails.targetPlantingDay,
      lastFrostDay: planningDetails.lastFrostDay,
      currentDay: planningDetails.currentDay,
      toStart: {
        plantings: planningDetails.toStart.plantings.map(toPlanningInstanceResponse),
      },
      toPlant: {
        plantings: planningDetails.toPlant.plantings.map(toPlanningInstanceResponse),
      },
    }),
  },
};
