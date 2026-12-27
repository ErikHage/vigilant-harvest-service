import { Planting, PlantingUpdateRequest } from './types';
import { PlantingValidationError } from './errors';
import constants from '../../util/constants'

const { plantings: { statuses, }, } = constants;

const allowedUpdateFields = {
  [statuses.created]: [
    'name', 'seedSource', 'lotNumber', 'plantId', 'targetPlantingDate', 'leadTimeWeeks',
  ],
  [statuses.started]: [
    'name', 'seedSource', 'lotNumber', 'sowDate', 'numberSown', 'targetPlantingDate',
  ],
  [statuses.planted]: [
    'name', 'seedSource', 'lotNumber', 'plotId', 'transplantDate', 'numberTransplanted',
  ],
  [statuses.retired]: [
    'name', 'seedSource', 'lotNumber',
  ],
};

function validateUpdateInput(currentStatus: string, updateRequest: PlantingUpdateRequest): void {
  const allowedFields = allowedUpdateFields[currentStatus];

  const notAllowedFields = Object.entries(updateRequest)
    // null clears a field, so it counts as a change like any other value
    .filter(([ , value, ]) => value !== undefined)
    .filter(([ field, , ]) => {
      if (allowedFields!.includes(field)) {
        return;
      }
      return field;
    })
    .map(([ field, , ]) => field);

  if (notAllowedFields.length > 0) {
    throw new PlantingValidationError(`Found fields that are not allowed to be updated for status ${currentStatus}`)
      .withDebugParams({
        updateRequest,
        notAllowedFields,
      })
  }
}

/**
 * A planting keeps a number once it has one, and 0 is none. The app sends the number with every
 * save, so one from before a number was needed may send the none it has.
 */
function validateNumbersKept(
  planting: Pick<Planting, 'numberSown' | 'numberTransplanted'>,
  updateRequest: PlantingUpdateRequest
): void {
  for (const field of [ 'numberSown', 'numberTransplanted', ] as const) {
    const sent = updateRequest[field];
    const isNone = sent === null || sent === 0;

    if (isNone && sent !== (planting[field] ?? null)) {
      throw new PlantingValidationError(`${field} must be at least 1`).withDebugParams({ updateRequest, });
    }
  }
}

export default {
  validateNumbersKept,
  validateUpdateInput,
};
