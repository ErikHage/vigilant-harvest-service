import { Actor } from '../support/actors';
import { Drivers } from '../drivers/drivers';
import {
  aCategory,
  aPlantingYear,
  aSubcategory,
  TEST_YEAR_FIRST_MAX,
  TEST_YEAR_MAX,
  TEST_YEAR_MIN
} from '../support/fixtures';
import {
  CreatedActivityLogEntry,
  CreatedCategory,
  CreatedHarvest,
  CreatedJournalEntry,
  CreatedMap,
  CreatedPlant,
  CreatedPlanting,
  CreatedPlantingYear,
  CreatedPlot,
  CreatedSchedule,
  CreatedScheduleItem,
  CreatedSubcategory
} from '../support/resources';
import { TestContext, createTestContext } from '../support/test-context';

/**
 * What a spec has named so far, and who it can act as.
 *
 * The DSL modules are stateless; everything a step needs to remember lives
 * here, because a name given in one module is used in another.
 *
 * One world per spec file, alongside the test context it wraps.
 */

/** The `as:` values. Users live in feral, so the suite creates none of its own. */
export const GARDENER = 'gardener';
export const ANONYMOUS = 'anonymous';
export const FORGED = 'forged';
export const MALFORMED = 'malformed';
export const LOGGED_OUT = 'logged-out';

export const RESERVED_ACTORS: readonly string[] = [ GARDENER, ANONYMOUS, FORGED, MALFORMED, LOGGED_OUT, ];

/**
 * A plot on a map, as a spec names it, with the size it was placed at. A placement keeps that size
 * when the plot is resized later, unless its map is in the latest year.
 */
export interface PlannedPlacement {
  plot: string, // the plot's alias
  x: number,
  y: number,
  rotated: boolean,
  lengthInInches: number,
  widthInInches: number,
}

export interface World {
  /**
   * The drivers, so a DSL module can be handed the one it drives. Built once
   * per spec; each of their methods takes the caller as its first argument.
   */
  drivers: Drivers,

  /** Resolves the `as:` parameter to an actor. */
  actorFor(as: string): Promise<Actor>,

  nameCategory(alias: string, category: CreatedCategory): void,
  categoryNamed(alias: string): CreatedCategory,

  nameSubcategory(alias: string, subcategory: CreatedSubcategory): void,
  subcategoryNamed(alias: string): CreatedSubcategory,
  /**
   * The named subcategory, or when a spec names none, one made for it. A plant
   * can't exist without a subcategory, but most specs aren't about that.
   */
  subcategoryFor(caller: Actor, alias: string | undefined): Promise<CreatedSubcategory>,

  namePlant(alias: string, plant: CreatedPlant): void,
  plantNamed(alias: string): CreatedPlant,

  namePlot(alias: string, plot: CreatedPlot): void,
  plotNamed(alias: string): CreatedPlot,

  /**
   * A map, and the layout the spec last gave it: each plot by its alias, with the size it was
   * placed at, so a later read is compared with the plot's name and type as they are then.
   */
  nameMap(alias: string, map: CreatedMap, layout: PlannedPlacement[]): void,
  /**
   * After a plot is resized: its placement on a map in the latest year the spec has made takes the
   * new size, as the service does. Placements in earlier years keep theirs.
   */
  resizePlacementsOf(plotAlias: string): void,
  mapNamed(alias: string): CreatedMap,
  layoutOf(alias: string): PlannedPlacement[],
  /** The aliases of the maps that createMapsTogether made, in order. */
  nameMapsTogether(aliases: string[]): void,
  mapsTogether(): string[],

  nameYear(alias: string, year: CreatedPlantingYear): void,
  yearNamed(alias: string): CreatedPlantingYear,
  /**
   * A year in the test range that nothing holds, not even leftovers. With `after`, one later than
   * it; without, one from the lower part of the range, so a later one can still be found.
   */
  unusedYear(caller: Actor, options?: { after?: number }): Promise<number>,
  /** The named year, or when a spec names none, one made for it. */
  yearFor(caller: Actor, alias: string | undefined): Promise<CreatedPlantingYear>,

  namePlanting(alias: string, planting: CreatedPlanting): void,
  plantingNamed(alias: string): CreatedPlanting,

  nameHarvest(alias: string, harvest: CreatedHarvest): void,
  harvestNamed(alias: string): CreatedHarvest,

  nameJournalEntry(alias: string, entry: CreatedJournalEntry): void,
  journalEntryNamed(alias: string): CreatedJournalEntry,

  nameActivityLogEntry(alias: string, entry: CreatedActivityLogEntry): void,
  activityLogEntryNamed(alias: string): CreatedActivityLogEntry,

  nameSchedule(alias: string, schedule: CreatedSchedule): void,
  scheduleNamed(alias: string): CreatedSchedule,

  nameScheduleItem(alias: string, item: CreatedScheduleItem): void,
  scheduleItemNamed(alias: string): CreatedScheduleItem,

  /**
   * Tears down what the spec created and forgets every name. The two must
   * happen together, or a later test resolves a name to a resource that has
   * just been deleted.
   */
  cleanup(): Promise<void>,
}

export function createWorld(testContext: TestContext = createTestContext()): World {
  const categoriesByAlias = new Map<string, CreatedCategory>();
  const subcategoriesByAlias = new Map<string, CreatedSubcategory>();
  const plantsByAlias = new Map<string, CreatedPlant>();
  const plotsByAlias = new Map<string, CreatedPlot>();
  const mapsByAlias = new Map<string, { map: CreatedMap, layout: PlannedPlacement[] }>();
  let mapsTogether: string[] = [];
  const yearsByAlias = new Map<string, CreatedPlantingYear>();
  const plantingsByAlias = new Map<string, CreatedPlanting>();
  const harvestsByAlias = new Map<string, CreatedHarvest>();
  const journalEntriesByAlias = new Map<string, CreatedJournalEntry>();
  const activityLogEntriesByAlias = new Map<string, CreatedActivityLogEntry>();
  const schedulesByAlias = new Map<string, CreatedSchedule>();
  const scheduleItemsByAlias = new Map<string, CreatedScheduleItem>();

  let defaultSubcategory: CreatedSubcategory | undefined;
  let defaultYear: CreatedPlantingYear | undefined;

  function lookup<TValue>(known: Map<string, TValue>, alias: string, what: string, create: string): TValue {
    const value = known.get(alias);

    if (value === undefined) {
      throw new Error(`no ${what} called "${alias}" in this spec -- ${create}`);
    }

    return value;
  }

  async function unusedYear(caller: Actor, { after, }: { after?: number } = {}): Promise<number> {
    const taken = await testContext.drivers.plantingYears.listYears(caller);
    const [ min, max, ] = after === undefined ? [ TEST_YEAR_MIN, TEST_YEAR_FIRST_MAX, ] : [ after + 1, TEST_YEAR_MAX, ];
    const free: number[] = [];

    for (let year = min; year <= max; year++) {
      if (!taken.includes(year)) {
        free.push(year);
      }
    }

    if (free.length === 0) {
      throw new Error(`no free planting year from ${min} to ${max} -- look for leftover test years`);
    }

    return free[Math.floor(Math.random() * free.length)]!;
  }

  /** The latest year the spec has made, which is the latest year there is: the test years are last. */
  function latestYear(): number | undefined {
    const years = [ ...yearsByAlias.values(), ...(defaultYear === undefined ? [] : [ defaultYear, ]), ]
      .map(year => year.plantingYear);

    return years.length === 0 ? undefined : Math.max(...years);
  }

  return {
    drivers: testContext.drivers,

    async actorFor(as: string): Promise<Actor> {
      switch (as) {
        case GARDENER:
          return testContext.gardener();
        case ANONYMOUS:
          return testContext.anonymous();
        case FORGED:
          return testContext.forged();
        case MALFORMED:
          return testContext.malformed();
        case LOGGED_OUT:
          return testContext.loggedOut();
        default:
          throw new Error(`no caller called "${as}" -- use one of: ${RESERVED_ACTORS.join(', ')}`);
      }
    },

    nameCategory: (alias, category) => {
      categoriesByAlias.set(alias, category);
    },
    categoryNamed: alias => lookup(
      categoriesByAlias, alias, 'category', `create one first with createCategory('category: ${alias}', ...)`
    ),

    nameSubcategory: (alias, subcategory) => {
      subcategoriesByAlias.set(alias, subcategory);
    },
    subcategoryNamed: alias => lookup(
      subcategoriesByAlias, alias, 'subcategory', `create one first with createSubcategory('subcategory: ${alias}', ...)`
    ),

    async subcategoryFor(caller: Actor, alias: string | undefined): Promise<CreatedSubcategory> {
      if (alias !== undefined) {
        return lookup(
          subcategoriesByAlias, alias, 'subcategory', `create one first with createSubcategory('subcategory: ${alias}', ...)`
        );
      }

      if (defaultSubcategory === undefined) {
        const { plantCategories, } = testContext.drivers;
        const category = await plantCategories.createCategory(caller, aCategory());

        defaultSubcategory = await plantCategories.createSubcategory(caller, category, aSubcategory());
      }

      return defaultSubcategory;
    },

    namePlant: (alias, plant) => {
      plantsByAlias.set(alias, plant);
    },
    plantNamed: alias => lookup(plantsByAlias, alias, 'plant', `create one first with createPlant('plant: ${alias}', ...)`),

    namePlot: (alias, plot) => {
      plotsByAlias.set(alias, plot);
    },
    plotNamed: alias => lookup(plotsByAlias, alias, 'plot', `create one first with createPlot('plot: ${alias}', ...)`),

    nameMap: (alias, map, layout) => {
      mapsByAlias.set(alias, { map, layout, });
    },
    resizePlacementsOf: plotAlias => {
      const plot = lookup(plotsByAlias, plotAlias, 'plot', `create one first with createPlot('plot: ${plotAlias}', ...)`);
      const latest = latestYear();

      for (const [ alias, { map, layout, }, ] of mapsByAlias) {
        if (map.plantingYear === latest && layout.some(placement => placement.plot === plotAlias)) {
          mapsByAlias.set(alias, {
            map,
            layout: layout.map(placement => placement.plot !== plotAlias ? placement : {
              ...placement,
              lengthInInches: plot.lengthInInches,
              widthInInches: plot.widthInInches,
            }),
          });
        }
      }
    },
    mapNamed: alias => lookup(mapsByAlias, alias, 'map', `create one first with createMap('map: ${alias}', ...)`).map,
    layoutOf: alias => lookup(mapsByAlias, alias, 'map', `create one first with createMap('map: ${alias}', ...)`).layout,
    nameMapsTogether: aliases => {
      mapsTogether = aliases;
    },
    mapsTogether: () => {
      if (mapsTogether.length === 0) {
        throw new Error("no maps were made together in this spec -- make them first with createMapsTogether('maps: 8', ...)");
      }
      return mapsTogether;
    },

    nameYear: (alias, year) => {
      yearsByAlias.set(alias, year);
    },
    yearNamed: alias => lookup(yearsByAlias, alias, 'planting year', `create one first with createYear('year: ${alias}', ...)`),

    unusedYear,

    async yearFor(caller: Actor, alias: string | undefined): Promise<CreatedPlantingYear> {
      if (alias !== undefined) {
        return lookup(yearsByAlias, alias, 'planting year', `create one first with createYear('year: ${alias}', ...)`);
      }

      defaultYear ??= await testContext.drivers.plantingYears.createYear(
        caller,
        aPlantingYear(await unusedYear(caller))
      );

      return defaultYear;
    },

    namePlanting: (alias, planting) => {
      plantingsByAlias.set(alias, planting);
    },
    plantingNamed: alias => lookup(
      plantingsByAlias, alias, 'planting', `create one first with createPlanting('planting: ${alias}', ...)`
    ),

    nameHarvest: (alias, harvest) => {
      harvestsByAlias.set(alias, harvest);
    },
    harvestNamed: alias => lookup(harvestsByAlias, alias, 'harvest', `record one first with recordHarvest('harvest: ${alias}', ...)`),

    nameJournalEntry: (alias, entry) => {
      journalEntriesByAlias.set(alias, entry);
    },
    journalEntryNamed: alias => lookup(
      journalEntriesByAlias, alias, 'journal entry', `create one first with createEntry('entry: ${alias}', ...)`
    ),

    nameActivityLogEntry: (alias, entry) => {
      activityLogEntriesByAlias.set(alias, entry);
    },
    activityLogEntryNamed: alias => lookup(
      activityLogEntriesByAlias, alias, 'activity log entry', `create one first with createEntry('entry: ${alias}', ...)`
    ),

    nameSchedule: (alias, schedule) => {
      schedulesByAlias.set(alias, schedule);
    },
    scheduleNamed: alias => lookup(
      schedulesByAlias, alias, 'schedule', `create one first with createSchedule('schedule: ${alias}', ...)`
    ),

    nameScheduleItem: (alias, item) => {
      scheduleItemsByAlias.set(alias, item);
    },
    scheduleItemNamed: alias => lookup(
      scheduleItemsByAlias, alias, 'schedule item', `create one first with addItem('item: ${alias}', ...)`
    ),

    async cleanup(): Promise<void> {
      categoriesByAlias.clear();
      subcategoriesByAlias.clear();
      plantsByAlias.clear();
      plotsByAlias.clear();
      mapsByAlias.clear();
      mapsTogether = [];
      yearsByAlias.clear();
      plantingsByAlias.clear();
      harvestsByAlias.clear();
      journalEntriesByAlias.clear();
      activityLogEntriesByAlias.clear();
      schedulesByAlias.clear();
      scheduleItemsByAlias.clear();
      defaultSubcategory = undefined;
      defaultYear = undefined;

      await testContext.cleanup();
    },
  };
}
