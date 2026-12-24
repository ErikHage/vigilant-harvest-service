import { dbIntToBoolean, nullableBooleanToDbInt, toApiAuditTimestamp } from '@feral-auth/persistence-tools/database';
import { CategorySubcategoryRow, Plant, PlantRow, PlantUpsertInstruction } from './types';
import { ActivityScheduleRow } from '../schedules/types';
import scheduleMappers from '../schedules/row-mapper';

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
  toParams: (plant: PlantUpsertInstruction): Array<string | number | null> => ([
    plant.plantId,
    plant.subcategoryId,
    JSON.stringify(plant.tags),
    plant.description ?? null,
    plant.friendlyName,
    plant.lifespanType,
    plant.taxonomy.family ?? null,
    plant.taxonomy.genus ?? null,
    plant.taxonomy.species ?? null,
    plant.taxonomy.cultivar ?? null,
    plant.sowing.indoor ?? null,
    plant.sowing.direct ?? null,
    plant.sowing.germinationDaysRange ?? null,
    plant.sowing.germinationTempRange ?? null,
    plant.sowing.sowingNotes ?? null,
    plant.planting.depthInInches ?? null,
    plant.planting.plantSpacingInches ?? null,
    plant.planting.rowSpacingInches ?? null,
    plant.planting.instructions ?? null,
    plant.growing.requiredSun ?? null,
    plant.growing.daysToMaturity ?? null,
    nullableBooleanToDbInt(plant.growing.isClimbing),
    plant.growing.climbingHeightFeet ?? null,
    plant.growing.plantSize ?? null,
    plant.growing.growingNotes ?? null,
    plant.harvesting.defaultHarvestTypeId,
    plant.harvesting.fruitSize ?? null,
    plant.harvesting.shelfStability ?? null,
    plant.harvesting.harvestInstructions ?? null,
  ]),
};

const update = {
  toParams: (plant: PlantUpsertInstruction): Array<string | number | null> => {
    const [ plantId, ...columns ] = insert.toParams(plant);

    return [ ...columns, plantId!, ];
  },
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
