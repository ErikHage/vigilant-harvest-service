import { randomUUID } from 'crypto';

import actions, { PlantingAction } from './actions/planting-action';
import constants from '../../util/constants';
import { planBulkAction } from './bulk-actions';
import { BulkActionRequest, CreatePlantingRequest, LockedPlanting, PerformActionRequest, Planting, PlantingUpdate, PlantingUpdateRequest } from './types';
import { LifecycleTransitionViolationError } from './errors';

import { ensureError, FeralError } from '../../errors';
import { getStrategy } from './actions/planting-action-factory';
import { ConflictError, ValidationError } from '../../errors/common';
import db from '../../database';
import datasource from './plantings-mysql-datasource';
import plantingValidation from './planting-validation';

async function createPlanting(createPlantingRequest: CreatePlantingRequest): Promise<Planting> {
  try {
    const planting: Planting = {
      plantingId: randomUUID(),
      plantId: createPlantingRequest.plantId,
      currentPlantingYear: createPlantingRequest.plantingYear,
      plantingYears: [ createPlantingRequest.plantingYear, ],
      name: createPlantingRequest.name,
      targetPlantingDate: createPlantingRequest.targetPlantingDate,
      leadTimeWeeks: createPlantingRequest.leadTimeWeeks,
      seedSource: createPlantingRequest.seedSource,
      lotNumber: createPlantingRequest.lotNumber,
      currentStatus: constants.plantings.statuses.created,
    };

    return await datasource.insertPlanting(planting);
  } catch (err) {
    throw new FeralError('Error creating new planting', ensureError(err))
      .withDebugParams({ createPlantingRequest, });
  }
}

async function performAction(plantingActionRequest: PerformActionRequest): Promise<Planting> {
  const currentPlanting: Planting = await datasource.getPlantingById(plantingActionRequest.plantingId);

  _assertLifecycleTransition(currentPlanting, plantingActionRequest);

  if (plantingActionRequest.actionType === constants.plantings.actionTypes.delete) {
    await _assertNoHarvests(plantingActionRequest.plantingId);
  }

  const strategy: PlantingAction = getStrategy(plantingActionRequest.actionType);

  try {
    return await strategy.performAction(currentPlanting, plantingActionRequest);
  } catch (err) {
    throw new FeralError('Error performing planting action', ensureError(err))
      .withDebugParams({ plantingActionRequest, });
  }
}

/**
 * One action on several plantings, in one transaction: all of them, or none. Their rows are locked
 * first, so what is checked is what is written.
 */
async function performBulkAction(bulkActionRequest: BulkActionRequest): Promise<void> {
  const plantingIds = bulkActionRequest.plantings.map(({ plantingId, }) => plantingId);

  try {
    await db.withTransaction(async transaction => {
      const plantings = await datasource.lockPlantings(transaction, plantingIds);
      _assertAllFound(plantingIds, plantings);

      const { plotId, } = bulkActionRequest;
      if (plotId !== undefined && !await datasource.plotExists(plotId, transaction)) {
        throw new ValidationError(`Unknown plot id: ${plotId}`);
      }

      await datasource.writeChanges(transaction, planBulkAction(bulkActionRequest, plantings));
    });
  } catch (err) {
    throw new FeralError('Error performing bulk planting action', ensureError(err))
      .withDebugParams({ bulkActionRequest, });
  }
}

/** The ids are in the body, so one that isn't there is the request's mistake, not a 404. */
function _assertAllFound(plantingIds: string[], plantings: LockedPlanting[]): void {
  const found = new Set(plantings.map(({ plantingId, }) => plantingId));
  const unknown = plantingIds.filter(plantingId => !found.has(plantingId));

  if (unknown.length > 0) {
    throw new ValidationError(`Unknown planting ids: ${unknown.join(', ')}`);
  }
}

async function getPlantingById(plantingId: string): Promise<Planting> {
  try {
    return await datasource.getPlantingById(plantingId);
  } catch (err) {
    throw new FeralError('Error fetching planting by id', ensureError(err))
      .withDebugParams({ plantingId, });
  }
}

async function getPlantingsByYear(plantingYear: number): Promise<Planting[]> {
  try {
    return await datasource.getPlantingsByYear(plantingYear);
  } catch (err) {
    throw new FeralError('Error fetching plantings by planting year', ensureError(err))
      .withDebugParams({ plantingYear, });
  }
}

async function getPlantings(): Promise<Planting[]> {
  try {
    return await datasource.getPlantings();
  } catch (err) {
    throw new FeralError('Error fetching all plantings', ensureError(err));
  }
}

async function updatePlanting(plantingId: string, plantingUpdateRequest: PlantingUpdateRequest): Promise<Planting> {
  try {
    const planting: Planting = await getPlantingById(plantingId);

    plantingValidation.validateUpdateInput(planting.currentStatus, plantingUpdateRequest);
    plantingValidation.validateNumbersKept(planting, plantingUpdateRequest);

    const plantingUpdate: PlantingUpdate = {
      status: planting.currentStatus,
      name: plantingUpdateRequest.name,
      plantId: plantingUpdateRequest.plantId,
      seedSource: plantingUpdateRequest.seedSource,
      lotNumber: plantingUpdateRequest.lotNumber,
      plotId: plantingUpdateRequest.plotId,
      targetPlantingDate: plantingUpdateRequest.targetPlantingDate,
      leadTimeWeeks: plantingUpdateRequest.leadTimeWeeks,
      sowDate: plantingUpdateRequest.sowDate,
      sowType: plantingUpdateRequest.sowType,
      numberSown: plantingUpdateRequest.numberSown,
      transplantDate: plantingUpdateRequest.transplantDate,
      numberTransplanted: plantingUpdateRequest.numberTransplanted,
      notes: plantingUpdateRequest.notes,
    };

    const updateComment = _buildUpdateComment(plantingUpdateRequest);
    await datasource.updatePlanting(plantingId, plantingUpdate, updateComment);
    return await datasource.getPlantingById(plantingId);
  } catch (err) {
    throw new FeralError('Error updating planting', ensureError(err))
      .withDebugParams({
        plantingId,
        plantingUpdateRequest,
      });
  }
}

function _buildUpdateComment(plantingUpdateRequest: PlantingUpdateRequest): string {
  const filteredObject = Object.fromEntries(
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    Object.entries(plantingUpdateRequest).filter(([ _, value, ]) => value !== undefined)
  );
  return `Updated: ${JSON.stringify(filteredObject)}`;
}

async function deletePlantingById(plantingId: string): Promise<void> {
  await _assertNoHarvests(plantingId);

  try {
    await datasource.deletePlantingById(plantingId);
  } catch (err) {
    throw new FeralError('Error deleting planting by id', ensureError(err))
      .withDebugParams({ plantingId, });
  }
}

async function _assertNoHarvests(plantingId: string): Promise<void> {
  const harvestCount: number = await datasource.countHarvestsByPlantingId(plantingId);

  if (harvestCount > 0) {
    throw new ConflictError('Planting has harvests').withDebugParams({ plantingId, harvestCount, });
  }
}

function _assertLifecycleTransition(planting: Planting, plantingActionRequest: PerformActionRequest) {
  const allowedActions: string[] | undefined = actions.allowedLifecycleTransitions.get(planting.currentStatus);

  if (!allowedActions) {
    throw new ValidationError(`Invalid action type ${plantingActionRequest.actionType}`)
      .withDebugParams({ plantingActionRequest, });
  }

  if (!allowedActions.includes(plantingActionRequest.actionType)) {
    throw new LifecycleTransitionViolationError(planting.currentStatus, plantingActionRequest.actionType)
      .withDebugParams({ planting, plantingActionRequest, });
  }
}

export default {
  createPlanting,
  performAction,
  performBulkAction,
  getPlantingById,
  getPlantingsByYear,
  getPlantings,
  updatePlanting,
  deletePlantingById,
}
