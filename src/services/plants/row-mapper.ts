import { dbIntToBoolean, nullableBooleanToDbInt, toApiAuditTimestamp } from '@feral-auth/persistence-tools/database';
import { CategorySubcategoryRow, Plant, PlantRow, PlantUpsertInstruction } from './types';
import { ActivityScheduleRow } from '../schedules/types';
import scheduleMappers from '../schedules/row-mapper';
import { Columns, Row } from '../../database/row-writes';

function fromRow(row: PlantRow, activityScheduleRows: ActivityScheduleRow[]): Plant {
  return {
    plantId: row.plant_id,
    category: row.category_name,
    categoryId: row.category_id,
    subcategory: row.subcategory_name,
    subcategoryId: row.subcategory_id,
    tags: row.tags === '' ? [] : JSON.parse(row.tags),
    description: row.plant_description,
    friendlyName: row.friendly_name,
    lifespanType: row.lifespan_type,
    activitySchedules: activityScheduleRows.map(scheduleMappers.schedules.list.fromRow),
    dateCreated: toApiAuditTimestamp(row.date_created),
    dateModified: toApiAuditTimestamp(row.date_modified),
    taxonomy: {
      family: row.family,
      genus: row.genus,
      species: row.species,
      cultivar: row.cultivar,
    },
    sowing: {
      indoor: row.indoor_sowing,
      direct: row.direct_sowing,
      germinationDaysRange: row.germination_days_range,
      germinationTempRange: row.germination_temp_range,
      sowingNotes: row.sowing_notes,
    },
    planting: {
      depthInInches: row.planting_depth_inches === null ? null : Number(row.planting_depth_inches),
      plantSpacingInches: row.plant_spacing_inches,
      rowSpacingInches: row.row_spacing_inches,
      instructions: row.planting_instructions,
    },
    growing: {
      requiredSun: row.required_sun,
      daysToMaturity: row.days_to_maturity,
      isClimbing: dbIntToBoolean(row.is_climbing),
      climbingHeightFeet: row.climbing_height_feet,
      plantSize: row.plant_size,
      growingNotes: row.growing_notes,
    },
    harvesting: {
      defaultHarvestTypeId: row.default_harvest_type_id,
      defaultHarvestType: row.default_harvest_type_name,
      fruitSize: row.fruit_size,
      shelfStability: row.shelf_stability,
      harvestInstructions: row.harvest_instructions,
    },
  }
}

const insert = {
  toRow: (plant: PlantUpsertInstruction): Row => ({
    plant_id: plant.plantId,
    subcategory_id: plant.subcategoryId,
    tags: JSON.stringify(plant.tags),
    plant_description: plant.description ?? null,
    friendly_name: plant.friendlyName,
    lifespan_type: plant.lifespanType,
    family: plant.taxonomy.family ?? null,
    genus: plant.taxonomy.genus ?? null,
    species: plant.taxonomy.species ?? null,
    cultivar: plant.taxonomy.cultivar ?? null,
    indoor_sowing: plant.sowing.indoor ?? null,
    direct_sowing: plant.sowing.direct ?? null,
    germination_days_range: plant.sowing.germinationDaysRange ?? null,
    germination_temp_range: plant.sowing.germinationTempRange ?? null,
    sowing_notes: plant.sowing.sowingNotes ?? null,
    planting_depth_inches: plant.planting.depthInInches ?? null,
    plant_spacing_inches: plant.planting.plantSpacingInches ?? null,
    row_spacing_inches: plant.planting.rowSpacingInches ?? null,
    planting_instructions: plant.planting.instructions ?? null,
    required_sun: plant.growing.requiredSun ?? null,
    days_to_maturity: plant.growing.daysToMaturity ?? null,
    is_climbing: nullableBooleanToDbInt(plant.growing.isClimbing),
    climbing_height_feet: plant.growing.climbingHeightFeet ?? null,
    plant_size: plant.growing.plantSize ?? null,
    growing_notes: plant.growing.growingNotes ?? null,
    default_harvest_type_id: plant.harvesting.defaultHarvestTypeId,
    fruit_size: plant.harvesting.fruitSize ?? null,
    shelf_stability: plant.harvesting.shelfStability ?? null,
    harvest_instructions: plant.harvesting.harvestInstructions ?? null,
  }),
};

const update = {
  /** Every column but the id. */
  toColumns: (plant: PlantUpsertInstruction): Columns =>
    Object.entries(insert.toRow(plant)).filter(([ column, ]) => column !== 'plant_id'),
};

const categories = {
  fromCategorySubcategoryRows: function(rows: CategorySubcategoryRow[]){
    const categoryMap = new Map();

    for (const row of rows) {
      if (!categoryMap.has(row.category_id)) {
        categoryMap.set(row.category_id, {
          categoryId: row.category_id,
          categoryName: row.category_name,
          subcategories: [],
        });
      }

      if (row.subcategory_id != null) {
        categoryMap.get(row.category_id).subcategories.push({
          subcategoryId: row.subcategory_id,
          subcategoryName: row.subcategory_name,
        });
      }
    }

    return Array.from(categoryMap.values());
  },
};

export default {
  insert,
  update,
  fromRow,

  categories,
}
