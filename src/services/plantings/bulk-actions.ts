import actions from './actions/planting-action';
import constants from '../../util/constants';
import { addDays } from '../../util/local-dates';
import { ValidationError } from '../../errors/common';
import { BulkActionRequest, LockedPlanting, PlantingChange, PlantingUpdate } from './types';

const { actionTypes, bulkOnlyActionTypes, statuses, } = constants.plantings;

/** The history status of a comment, which leaves the planting's own status alone. */
const COMMENT_HISTORY_STATUS = 'COMMENT';

/**
 * What a bulk action writes to each planting, in the order given. All or nothing: if any planting
 * can't take the action, it throws, naming every one that can't and why.
 *
 * A planting always has a number once it is started or planted, so START needs each one's, and
 * PLANT plants all that were sown. It takes a number only for a planting with none recorded, and a
 * recorded 0 is none.
 *
 * RESCHEDULE moves each planting's target planting date, to one day or by weeks, within its year: the
 * plan counts days in the year it is for.
 */
export function planBulkAction(request: BulkActionRequest, plantings: LockedPlanting[]): PlantingChange[] {
  const sentNumbers = new Map(request.plantings.map(({ plantingId, number, }) => [ plantingId, number, ]));

  const problems = plantings
    .map(planting => ({ planting, problem: problemWith(request, planting, sentNumbers.get(planting.plantingId)), }))
    .filter(({ problem, }) => problem !== undefined)
    .map(({ planting, problem, }) => `"${planting.name}" ${problem}`);

  if (problems.length > 0) {
    throw new ValidationError(`Can't ${request.actionType}: ${problems.join('; ')}`);
  }

  return plantings.map(planting => ({
    plantingId: planting.plantingId,
    update: updateFor(request, planting, sentNumbers.get(planting.plantingId)),
    comment: commentFor(request, planting),
    historyStatus: historyStatusFor(request.actionType),
  }));
}

function problemWith(request: BulkActionRequest, planting: LockedPlanting, sentNumber: number | undefined): string | undefined {
  const { actionType, } = request;

  if (!actions.allowedLifecycleTransitions.get(planting.currentStatus)?.includes(actionType)) {
    return `is ${planting.currentStatus}`;
  }
  if (actionType === actionTypes.start && !sentNumber) {
    return 'needs numberSown';
  }
  if (actionType === actionTypes.plant) {
    if (!planting.numberSown) {
      return sentNumber ? undefined : 'needs numberTransplanted';
    }
    if (sentNumber !== undefined && sentNumber !== planting.numberSown) {
      return `has ${planting.numberSown} sown, not ${sentNumber}`;
    }
  }
  if (actionType === bulkOnlyActionTypes.reschedule) {
    const target = newTargetOf(request, planting);

    if (Number(target.split('-')[0]) !== planting.plantingYear) {
      return `would be due on ${target}, outside its year, ${planting.plantingYear}`;
    }
  }
  return undefined;
}

/** When a planting is due in the ground: its own target, or its year's. */
function targetOf(planting: LockedPlanting): string {
  return planting.targetPlantingDate ?? planting.yearTargetPlantingDate;
}

/** When a RESCHEDULE makes it due: on the date sent, or the weeks sent from when it was. */
function newTargetOf(request: BulkActionRequest, planting: LockedPlanting): string {
  return request.targetPlantingDate ?? addDays(targetOf(planting), 7 * request.shiftWeeks!);
}

/** The history's comment: the one sent, after the old and new dates of a RESCHEDULE. */
function commentFor(request: BulkActionRequest, planting: LockedPlanting): string {
  if (request.actionType !== bulkOnlyActionTypes.reschedule) {
    return request.comment;
  }
  const moved = `Rescheduled from ${targetOf(planting)} to ${newTargetOf(request, planting)}`;

  return request.comment === '' ? moved : `${moved}\n${request.comment}`;
}

/** The planting's new values, or undefined for an action that only adds to its history. */
function updateFor(request: BulkActionRequest, planting: LockedPlanting, sentNumber: number | undefined): PlantingUpdate | undefined {
  switch (request.actionType) {
    case actionTypes.start:
      return { status: statuses.started, sowDate: request.sowDate, numberSown: sentNumber, };
    case actionTypes.plant:
      return {
        status: statuses.planted,
        plotId: request.plotId,
        transplantDate: request.transplantDate,
        numberTransplanted: planting.numberSown || sentNumber,
      };
    case actionTypes.retire:
      return { status: statuses.retired, };
    case bulkOnlyActionTypes.reschedule:
      return { status: planting.currentStatus, targetPlantingDate: newTargetOf(request, planting), };
    default:
      return undefined;
  }
}

function historyStatusFor(actionType: string): string {
  switch (actionType) {
    case actionTypes.start:
      return statuses.started;
    case actionTypes.plant:
      return statuses.planted;
    case actionTypes.retire:
      return statuses.retired;
    default:
      return COMMENT_HISTORY_STATUS;
  }
}
