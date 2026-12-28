import { ensureError, FeralError } from '../../errors';
import { PlanningDetails, PlanningInstance, PlanningPlanting, PlanningRequest } from './types';
import plantingYearsMysqlDatasource from '../planting-years/planting-years-mysql-datasource';
import plantingsMysqlDatasource from '../plantings/plantings-mysql-datasource';
import { PlantingYear } from '../planting-years/types';
import constants from '../../util/constants';
import { dayOfYear, daysBetween } from '../../util/local-dates';

async function getPlanningDetailsForYear({ plantingYear: year, today, }: PlanningRequest): Promise<PlanningDetails> {
  try {
    const currentDay = dayOfYear(today);
    const plantingYear = await plantingYearsMysqlDatasource.getPlantingYear(year);
    const targetPlantingDay = dayOfYear(plantingYear.targetPlantingDate);
    const lastFrostDay = dayOfYear(plantingYear.lastFrostDate);

    const createdStatusPlantings: PlanningPlanting[] = await plantingsMysqlDatasource.getPlanningPlantings(
      plantingYear.plantingYear,
      constants.plantings.statuses.created);

    const directSowPlanningInstances = getDirectSowPlanningItems(createdStatusPlantings, targetPlantingDay, currentDay, lastFrostDay);
    const indoorSowPlanningInstances = getIndoorSowPlanningItems(createdStatusPlantings, targetPlantingDay, currentDay, lastFrostDay);
    const startedInstances = await getPropagationStageItems(plantingYear, targetPlantingDay, currentDay, lastFrostDay);

    return {
      plantingYear: year,
      targetPlantingDay,
      lastFrostDay,
      currentDay,
      toStart: {
        plantings: indoorSowPlanningInstances
          .sort(sortByDaysUntilAction),
      },
      toPlant: {
        plantings: directSowPlanningInstances
          .concat(startedInstances)
          .sort(sortByDaysUntilAction),
      },
    }
  } catch (err) {
    throw new FeralError('Error getting planning details for year', ensureError(err))
      .withDebugParams({ plantingYear: year, today, });
  }
}

export function getDirectSowPlanningItems(plantings: PlanningPlanting[], defaultTargetPlantingDay: number, currentDay: number, lastFrostDay: number): PlanningInstance[] {
  return plantings
    .filter(hasNoLeadTime)
    .map(planting => {
      const targetPlantingDay = targetDayOf(planting, defaultTargetPlantingDay);
      const daysUntilAction = targetPlantingDay - currentDay;

      return {
        plantingId: planting.plantingId,
        plantingName: planting.plantingName,
        plantId: planting.plantId,
        plantName: planting.plantName,
        currentStatus: planting.currentStatus,
        numberSown: planting.numberSown,
        plannedActionDay: targetPlantingDay,
        daysUntilAction,
        plantingDay: targetPlantingDay,
        frostRisk: isAtRiskOfFrost(planting, targetPlantingDay, lastFrostDay),
      }
    });
}

export function getIndoorSowPlanningItems(plantings: PlanningPlanting[], defaultTargetPlantingDay: number, currentDay: number, lastFrostDay: number): PlanningInstance[] {
   return plantings
    .filter(hasDefinedLeadTime)
    .map(planting => {
      const targetPlantingDay = targetDayOf(planting, defaultTargetPlantingDay);
      const plannedActionDay = planting.leadTimeDays ? targetPlantingDay - planting.leadTimeDays : undefined
      const daysUntilAction = plannedActionDay ? plannedActionDay - currentDay : undefined

      return {
        plantingId: planting.plantingId,
        plantingName: planting.plantingName,
        plantId: planting.plantId,
        plantName: planting.plantName,
        currentStatus: planting.currentStatus,
        numberSown: planting.numberSown,
        plannedActionDay,
        daysUntilAction,
        sowingDay: plannedActionDay,
        plantingDay: targetPlantingDay,
        frostRisk: isAtRiskOfFrost(planting, targetPlantingDay, lastFrostDay),
      }
    });
}

async function getPropagationStageItems(plantingYear: PlantingYear, defaultTargetPlantingDay: number, currentDay: number, lastFrostDay: number): Promise<PlanningInstance[]> {
  const plantings: PlanningPlanting[] = await plantingsMysqlDatasource.getPlanningPlantings(
    plantingYear.plantingYear,
    constants.plantings.statuses.started);

  return plantings
    .map(planting => {
      const targetPlantingDay = targetDayOf(planting, defaultTargetPlantingDay);

      return {
        plantingId: planting.plantingId,
        plantingName: planting.plantingName,
        plantId: planting.plantId,
        plantName: planting.plantName,
        currentStatus: planting.currentStatus,
        numberSown: planting.numberSown,
        plannedActionDay: targetPlantingDay,
        daysUntilAction: targetPlantingDay - currentDay,
        sowingDay: sowingDayOf(planting, plantingYear.plantingYear),
        plantingDay: targetPlantingDay,
        frostRisk: isAtRiskOfFrost(planting, targetPlantingDay, lastFrostDay),
      };
    });
}

function sortByDaysUntilAction(a: PlanningInstance, b: PlanningInstance) {
  const aVal = a.daysUntilAction;
  const bVal = b.daysUntilAction;

  // push nulls/undefined to bottom
  if (aVal == null && bVal == null) return 0;
  if (aVal == null) return 1;
  if (bVal == null) return -1;

  return aVal - bVal;
}

/** The day of the year a planting is due in the ground: its own target, or the year's. */
export function targetDayOf(planting: PlanningPlanting, defaultTargetPlantingDay: number): number {
  return planting.targetPlantingDate ? dayOfYear(planting.targetPlantingDate) : defaultTargetPlantingDay;
}

/**
 * The day a planting was sown, counted in the plan's year: 0 or below when that was in a year before.
 * Undefined with no sowing on record.
 */
export function sowingDayOf(planting: PlanningPlanting, plantingYear: number): number | undefined {
  const newYearsDay = `${String(plantingYear).padStart(4, '0')}-01-01`;

  return planting.sowDate ? daysBetween(newYearsDay, planting.sowDate) + 1 : undefined;
}

/** Whether a planting is due in the ground before the year's last frost, and its plant isn't tagged to take it. */
export function isAtRiskOfFrost(planting: PlanningPlanting, plantingDay: number, lastFrostDay: number): boolean {
  const coldTolerant = constants.plants.coldTolerantTag.toLowerCase();

  return plantingDay < lastFrostDay && !planting.plantTags.some(tag => tag.trim().toLowerCase() === coldTolerant);
}

function hasNoLeadTime(planting: PlanningPlanting) {
  return planting.leadTimeDays === undefined || planting.leadTimeDays === 0;
}

function hasDefinedLeadTime(planting: PlanningPlanting) {
  return planting.leadTimeDays !== undefined;
}

export default {
  getPlanningDetailsForYear,
};
