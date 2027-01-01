import {
  CategorySubcategoryRow,
  Plant,
  PlantCategory,
  PlantCategoryRequest,
  PlantRow,
  PlantScheduleAssignmentRequest,
  PlantSubcategory,
  PlantSubcategoryRequest,
  PlantUpsertInstruction
} from './types';
import { QueryPayload } from '../../database/types';
import { insertInto, updateOf } from '../../database/row-writes';

import queries from './queries';
import db, { execAll, RowNotFoundError } from '../../database'
import rowMapper from './row-mapper';
import { ResultSetHeader } from '@feral-auth/persistence-tools/database';
import { ActivityScheduleRow } from '../schedules/types';

/** A new plant. A name another plant holds is a duplicate entry, never an overwrite. */
async function insertPlant(plant: PlantUpsertInstruction): Promise<Plant> {
  await db.execQuery(insertInto('plants', rowMapper.insert.toRow(plant)));

  return getPlantById(plant.plantId!);
}

/** An existing plant, by its id. An id nothing holds is a 404, and writes nothing. */
async function updatePlant(plant: PlantUpsertInstruction): Promise<Plant> {
  const result = await db.execQuery<ResultSetHeader>(
    updateOf('plants', { plant_id: plant.plantId, }, rowMapper.update.toColumns(plant)));

  // mysql2 counts the rows matched, so a save that changes nothing still finds its plant
  if (result.affectedRows === 0) {
    throw new RowNotFoundError('Plant not found', { plantId: plant.plantId, });
  }

  return getPlantById(plant.plantId!);
}

async function plantExists(plantId: string): Promise<boolean> {
  return await db.execCountQuery({ sql: queries.countById, params: { plantId, }, }) > 0;
}

async function updateScheduleAssignment(scheduleAssignmentRequest: PlantScheduleAssignmentRequest): Promise<Plant> {
  const assignQueries: QueryPayload[] = scheduleAssignmentRequest.assign.map(activityScheduleId =>
    insertInto('plants_activity_schedules', {
      plant_id: scheduleAssignmentRequest.plantId,
      activity_schedule_id: activityScheduleId,
    }));
  const unassignQueries: QueryPayload[] = scheduleAssignmentRequest.unassign.map(activityScheduleId => ({
    sql: queries.unassignSchedule,
    params: { plantId: scheduleAssignmentRequest.plantId, activityScheduleId, },
  }));

  await db.withTransaction(transaction => execAll(transaction, [
    ...assignQueries,
    ...unassignQueries,
  ]));

  return await getPlantById(scheduleAssignmentRequest.plantId);
}

async function getPlantSchedules(plantId: string): Promise<ActivityScheduleRow[]> {
  const query = {
    sql: queries.getSchedulesByPlantId,
    params: { plantId, },
  };

  return await db.execQuery<ActivityScheduleRow[]>(query);
}

async function getPlantById(plantId: string): Promise<Plant> {
  const query = {
    sql: queries.getById,
    params: { plantId, },
  };

  const results = await db.execQuery<PlantRow[]>(query);

  if (results.length < 1) {
    throw new RowNotFoundError('Plant not found', { plantId, })
  }

  const scheduleResults = await getPlantSchedules(plantId);

  return rowMapper.fromRow(results[0]!, scheduleResults);
}

async function getPlantByFriendlyName(friendlyName: string): Promise<Plant | undefined> {
  const query = {
    sql: queries.getByFriendlyName,
    params: { friendlyName, },
  };

  const results = await db.execQuery<PlantRow[]>(query);

  if (results.length < 1) {
    return undefined;
  }

  const scheduleResults = await getPlantSchedules(results[0]!.plant_id);

  return rowMapper.fromRow(results[0]!, scheduleResults);
}

async function getPlants(): Promise<Plant[]> {
  const query = {
    sql: queries.getAll,
  };

  const results = await db.execQuery<PlantRow[]>(query);

  return results.map(r => rowMapper.fromRow(r, []));
}

async function countPlantingsByPlantId(plantId: string): Promise<number> {
  const query = {
    sql: queries.countPlantingsByPlantId,
    params: { plantId, },
  };

  return await db.execCountQuery(query);
}

// schedule links go with the plant, by ON DELETE CASCADE
async function deletePlantById(plantId: string): Promise<void> {
  const query = {
    sql: queries.deleteById,
    params: { plantId, },
  };

  await db.execQuery(query);
}

async function insertCategory(category: PlantCategoryRequest): Promise<PlantCategory> {
  const { categoryName, } = category;

  const query = insertInto('plant_categories', { category_name: categoryName, });

  const header = await db.execQuery<ResultSetHeader>(query);

  return {
    categoryId: header.insertId,
    categoryName: category.categoryName,
    subcategories: [],
  };
}

async function insertSubcategory(subcategory: PlantSubcategoryRequest): Promise<PlantSubcategory> {
  const query = insertInto('plant_subcategories', {
    subcategory_name: subcategory.subcategoryName,
    category_id: subcategory.categoryId,
  });

  const header = await db.execQuery<ResultSetHeader>(query);

  return {
    subcategoryId: header.insertId,
    subcategoryName: subcategory.subcategoryName,
    categoryId: subcategory.categoryId,
  };
}

async function getCategories(): Promise<PlantCategory[]> {
  const query = {
    sql: queries.categories.getAll,
  };

  const results = await db.execQuery<CategorySubcategoryRow[]>(query);

  return rowMapper.categories.fromCategorySubcategoryRows(results);
}

async function countSubcategoriesByCategoryId(categoryId: number): Promise<number> {
  const query = {
    sql: queries.categories.countSubcategoriesByCategoryId,
    params: { categoryId, },
  };

  return await db.execCountQuery(query);
}

async function countPlantsBySubcategoryId(subcategoryId: number): Promise<number> {
  const query = {
    sql: queries.categories.countPlantsBySubcategoryId,
    params: { subcategoryId, },
  };

  return await db.execCountQuery(query);
}

async function deleteCategoryById(categoryId: number): Promise<void> {
  const query = {
    sql: queries.categories.deleteCategoryById,
    params: { categoryId, },
  };

  await db.execQuery(query);
}

async function deleteSubcategoryById(categoryId: number, subcategoryId: number): Promise<void> {
  const query = {
    sql: queries.categories.deleteSubcategoryById,
    params: { categoryId, subcategoryId, },
  };

  await db.execQuery(query);
}

export default {
  insertPlant,
  updatePlant,
  plantExists,
  updateScheduleAssignment,
  getPlantById,
  getPlantByFriendlyName,
  getPlants,
  countPlantingsByPlantId,
  deletePlantById,

  insertCategory,
  insertSubcategory,
  getCategories,
  countSubcategoriesByCategoryId,
  countPlantsBySubcategoryId,
  deleteCategoryById,
  deleteSubcategoryById,
}
