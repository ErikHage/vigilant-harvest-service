import actions from './actions/planting-action';
import constants from '../../util/constants';
import { ValidationError } from '../../errors/common';
import { BulkActionRequest, LockedPlanting, PlantingChange, PlantingUpdate } from './types';

const { actionTypes, statuses, } = constants.plantings;

/** The history status of a comment, which leaves the planting's own status alone. */
const COMMENT_HISTORY_STATUS = 'COMMENT';

/**
 * What a bulk action writes to each planting, in the order given. All or nothing: if any planting
 * can't take the action, it throws, naming every one that can't and why.
 *
 * A planting always has a number once it is started or planted, so START needs each one's, and
 * PLANT plants all that were sown. It takes a number only for a planting with none recorded, and a
 * recorded 0 is none.
 */
export function planBulkAction(request: BulkActionRequest, plantings: LockedPlanting[]): PlantingChange[] {
  const sentNumbers = new Map(request.plantings.map(({ plantingId, number, }) => [ plantingId, number, ]));

  const problems = plantings
    .map(planting => ({ planting, problem: problemWith(request.actionType, planting, sentNumbers.get(planting.plantingId)), }))
    .filter(({ problem, }) => problem !== undefined)
    .map(({ planting, problem, }) => `"${planting.name}" ${problem}`);

  if (problems.length > 0) {
    throw new ValidationError(`Can't ${request.actionType}: ${problems.join('; ')}`);
  }

  return plantings.map(planting => ({
    plantingId: planting.plantingId,
    update: updateFor(request, planting, sentNumbers.get(planting.plantingId)),
    comment: request.comment,
    historyStatus: historyStatusFor(request.actionType),
  }));
}

function problemWith(actionType: string, planting: LockedPlanting, sentNumber: number | undefined): string | undefined {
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
  return undefined;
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
