import { Request } from 'express';

import {
  BulkActionPlanting,
  BulkActionRequest,
  CreatePlantingRequest,
  PerformActionRequest,
  Planting,
  PlantingResponse,
  PlantingUpdateRequest,
  SowActionData,
  SplitActionData,
  SplitData,
  TransplantActionData
} from '../services/plantings/types';
import { BadRequestError } from '../errors/common';
import constants from '../util/constants';
import {
  blankAsMissing,
  bodyOf,
  clearable,
  ifSent,
  INT_MAX,
  oneOf,
  optionalInteger,
  optionalLocalDate,
  optionalString,
  requiredInteger,
  requiredList,
  requiredLocalDate,
  requiredObject,
  requiredString,
  requiredYear,
  routeParam,
  TEXT_BYTES
} from '../validation';

const { actionTypes, bulkOnlyActionTypes, } = constants.plantings;

// the column sizes: ids are VARCHAR(36), names VARCHAR(255), comments and notes TEXT, counts INT
const ID = { maxLength: 36, };
const NAME = { maxLength: 255, };
const TEXT = { maxBytes: TEXT_BYTES, };
// a planting has a number once it is started or planted, and 0 is none
const PLANTING_COUNT = { min: 1, max: INT_MAX, };
const COUNT = { min: 0, max: INT_MAX, };
// a planting stays within its year, so no more could be right
const SHIFT_WEEKS = { min: -52, max: 52, };
// a RESCHEDULE's comment follows its dates in the same column
const RESCHEDULE_TEXT = { maxBytes: TEXT_BYTES - 100, };

const insert = {
  fromRequest: (req: Request): CreatePlantingRequest => {
    const body = bodyOf(req);

    return {
      plantId: requiredString(body.plantId, 'plantId', ID),
      plantingYear: requiredYear(body.plantingYear, 'plantingYear'),
      name: requiredString(body.name, 'name', NAME),
      seedSource: optionalString(body.seedSource, 'seedSource', NAME),
      lotNumber: optionalString(body.lotNumber, 'lotNumber', NAME),
      targetPlantingDate: optionalLocalDate(blankAsMissing(body.targetPlantingDate), 'targetPlantingDate'),
      // the app's lead time box sends '' when it's cleared
      leadTimeWeeks: optionalInteger(blankAsMissing(body.leadTimeWeeks), 'leadTimeWeeks', COUNT),
    };
  },
};

const list = {
  /** The year to list, or undefined to list every year. */
  fromRequest: (req: Request): number | undefined =>
    optionalInteger(req.query.plantingYear, 'plantingYear', { min: 1, }),
};

const action = {
  fromRequest: (req: Request): PerformActionRequest => {
    const body = bodyOf(req);
    const actionType = oneOf(body.actionType, 'actionType', Object.values(actionTypes));

    return {
      plantingId: routeParam(req, 'plantingId'),
      actionType,
      sowActionData: actionType === actionTypes.start ? _parseSowActionData(body) : undefined,
      splitActionData: actionType === actionTypes.split ? _parseSplitActionData(body) : undefined,
      transplantActionData: actionType === actionTypes.plant ? _parseTransplantActionData(body) : undefined,
      retireActionData: actionType === actionTypes.retire ? { comment: _comment(body), } : undefined,
      commentActionData: actionType === actionTypes.comment ? { comment: _comment(body), } : undefined,
    };
  },
};

/** The actions that make sense with the same data for all: a split needs each planting's own names. */
const bulkActionTypes = [ actionTypes.start, actionTypes.plant, actionTypes.retire, actionTypes.comment, bulkOnlyActionTypes.reschedule, ];

const bulkAction = {
  fromRequest: (req: Request): BulkActionRequest => {
    const body = bodyOf(req);
    const actionType = oneOf(body.actionType, 'actionType', bulkActionTypes);

    return {
      actionType,
      comment: actionType === actionTypes.comment ? requiredString(body.comment, 'comment', TEXT) : _comment(body),
      ...(actionType === actionTypes.start ? { sowDate: requiredLocalDate(body.sowDate, 'sowDate'), } : {}),
      ...(actionType === actionTypes.plant ? {
        transplantDate: requiredLocalDate(body.transplantDate, 'transplantDate'),
        plotId: requiredString(body.plotId, 'plotId', ID),
      } : {}),
      ...(actionType === bulkOnlyActionTypes.reschedule ? _parseReschedule(body) : {}),
      plantings: _parseBulkPlantings(body, actionType),
    };
  },
};

const update = {
  fromRequest: (req: Request): PlantingUpdateRequest => {
    const body = bodyOf(req);

    // A field left out keeps what is stored, and one sent empty is cleared. A planting can't be
    // without its name or its plant, so those two can't be sent empty. Its numbers may be 0 or empty
    // only when they already are, which the service checks.
    return {
      name: ifSent(body.name, value => requiredString(value, 'name', NAME)),
      plantId: ifSent(body.plantId, value => requiredString(value, 'plantId', ID)),
      seedSource: clearable(body.seedSource, value => optionalString(value, 'seedSource', NAME)),
      lotNumber: clearable(body.lotNumber, value => optionalString(value, 'lotNumber', NAME)),
      plotId: clearable(body.plotId, value => optionalString(value, 'plotId', ID)),
      numberTransplanted: clearable(body.numberTransplanted, value => optionalInteger(value, 'numberTransplanted', COUNT)),
      targetPlantingDate: clearable(body.targetPlantingDate, value => optionalLocalDate(value, 'targetPlantingDate')),
      leadTimeWeeks: clearable(body.leadTimeWeeks, value => optionalInteger(value, 'leadTimeWeeks', COUNT)),
      sowDate: clearable(body.sowDate, value => optionalLocalDate(value, 'sowDate')),
      sowType: clearable(body.sowType, value => optionalString(value, 'sowType', NAME)),
      numberSown: clearable(body.numberSown, value => optionalInteger(value, 'numberSown', COUNT)),
      transplantDate: clearable(body.transplantDate, value => optionalLocalDate(value, 'transplantDate')),
      notes: clearable(body.notes, value => optionalString(value, 'notes', TEXT)),
    };
  },
};

/** Every action but DELETE takes one; the app sends null when it's left empty. */
function _comment(body: Record<string, unknown>): string {
  return optionalString(body.comment, 'comment', TEXT) ?? '';
}

/** The field each planting's own number comes in, for the actions that take one. */
const bulkNumberFields: Record<string, string> = {
  [actionTypes.start]: 'numberSown',
  [actionTypes.plant]: 'numberTransplanted',
};

function _parseReschedule(body: Record<string, unknown>): Pick<BulkActionRequest, 'comment' | 'targetPlantingDate' | 'shiftWeeks'> {
  const comment = optionalString(body.comment, 'comment', RESCHEDULE_TEXT) ?? '';
  const targetPlantingDate = optionalLocalDate(body.targetPlantingDate, 'targetPlantingDate');
  const shiftWeeks = optionalInteger(body.shiftWeeks, 'shiftWeeks', SHIFT_WEEKS);

  if (targetPlantingDate !== undefined && shiftWeeks !== undefined) {
    throw new BadRequestError('only one of targetPlantingDate and shiftWeeks is allowed');
  }
  if (targetPlantingDate !== undefined) {
    return { comment, targetPlantingDate, };
  }
  if (shiftWeeks === undefined) {
    throw new BadRequestError('one of targetPlantingDate and shiftWeeks is required');
  }
  if (shiftWeeks === 0) {
    throw new BadRequestError('shiftWeeks must not be 0');
  }
  return { comment, shiftWeeks, };
}

function _parseBulkPlantings(body: Record<string, unknown>, actionType: string): BulkActionPlanting[] {
  const numberField = bulkNumberFields[actionType];
  const listed = new Set<string>();

  const plantings = requiredList(body.plantings, 'plantings').map((entry, index): BulkActionPlanting => {
    const field = `plantings[${index}]`;
    const planting = requiredObject(entry, field);
    const plantingId = requiredString(planting.plantingId, `${field}.plantingId`, ID);

    if (listed.has(plantingId)) {
      throw new BadRequestError(`${field}.plantingId is already listed`);
    }
    listed.add(plantingId);

    return {
      plantingId,
      // the service says which plantings need one, by name
      number: numberField === undefined ? undefined :
        optionalInteger(blankAsMissing(planting[numberField]), `${field}.${numberField}`, PLANTING_COUNT),
    };
  });

  if (plantings.length === 0) {
    throw new BadRequestError('plantings must have at least one planting');
  }
  return plantings;
}

function _parseSowActionData(body: Record<string, unknown>): SowActionData {
  return {
    sowDate: requiredLocalDate(body.sowDate, 'sowDate'),
    numberSown: requiredInteger(blankAsMissing(body.numberSown), 'numberSown', PLANTING_COUNT),
    comment: _comment(body),
  };
}

function _parseSplitActionData(body: Record<string, unknown>): SplitActionData {
  return {
    sourcePlantingId: optionalString(body.sourcePlantingId, 'sourcePlantingId', ID),
    comment: _comment(body),
    splits: requiredList(body.splits, 'splits').map((entry, index): SplitData => {
      const field = `splits[${index}]`;
      const split = requiredObject(entry, field);

      return {
        name: requiredString(split.name, `${field}.name`, NAME),
        // each is a started planting; the service checks the total against what was sown
        count: requiredInteger(split.count, `${field}.count`, PLANTING_COUNT),
      };
    }),
  };
}

function _parseTransplantActionData(body: Record<string, unknown>): TransplantActionData {
  return {
    // the service checks that it exists; the app sends null when no plot is picked
    plotId: optionalString(body.plotId, 'plotId', ID),
    transplantDate: requiredLocalDate(body.transplantDate, 'transplantDate'),
    numberTransplanted: requiredInteger(blankAsMissing(body.numberTransplanted), 'numberTransplanted', PLANTING_COUNT),
    comment: _comment(body),
  };
}

export default {
  insert,
  list,
  action,
  bulkAction,
  update,

  toResponse: (planting: Planting): PlantingResponse => ({
    plantingId: planting.plantingId,
    plotId: planting.plotId,
    plantId: planting.plantId,
    currentPlantingYear: planting.currentPlantingYear,
    plantingYears: planting.plantingYears,
    name: planting.name,
    seedSource: planting.seedSource,
    lotNumber: planting.lotNumber,
    targetPlantingDate: planting.targetPlantingDate,
    leadTimeWeeks: planting.leadTimeWeeks,
    sowDate: planting.sowDate,
    sowType: planting.sowType,
    numberSown: planting.numberSown,
    transplantDate: planting.transplantDate,
    numberTransplanted: planting.numberTransplanted,
    currentStatus: planting.currentStatus,
    notes: planting.notes,
    statusHistory: planting.statusHistory,
    dateCreated: planting.dateCreated!,
    dateModified: planting.dateModified!,
  }),
}
