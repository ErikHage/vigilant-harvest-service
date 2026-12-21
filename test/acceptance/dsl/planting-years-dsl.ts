import { optional, parseDslArgs, required } from '@feral-auth/ts-simple-dsl';

import { actor, alias } from './params';
import { aPlantingYear } from '../support/fixtures';
import { NEW_YEAR_PROBLEMS, PlantingYearsDriver } from '../drivers/planting-years-driver';
import { MapsDriver } from '../drivers/maps-driver';
import { World } from './world';

export interface PlantingYearsDsl {
  /**
   * `as`, `year`, the alias; the real year is chosen from the test range, and is later than
   * `previous` when there is one. Optional `previous`, a year to carry from; `carry`, the plantings
   * carried forward from it; and `copy`, its maps copied into the new year. Both lists are
   * separated by commas. Each copy is named `<map>-<year>`: `copy: front` into `year: later` is
   * `front-later`, with the layout of the map it was copied from.
   */
  createYear(...args: string[]): Promise<void>,
  /** `as`, `previous`, `carry`: plantings that can't be carried forward from that year. */
  checkCarryForwardIsRejected(...args: string[]): Promise<void>,
  /** `as`, `previous`, `copy`: maps that can't be copied from that year. */
  checkMapCopyIsRejected(...args: string[]): Promise<void>,
  /** `as`, `year`. */
  checkYear(...args: string[]): Promise<void>,
  /** `as`, `year`. */
  checkListed(...args: string[]): Promise<void>,
  /** `as`. */
  checkUnknownYearIsNotFound(...args: string[]): Promise<void>,
  /** `as`. */
  checkYearMustBeANumber(...args: string[]): Promise<void>,
  /** `as`, `year`, and `created`, `started`, `planted`, `retired`, each 0 when omitted. */
  checkDetails(...args: string[]): Promise<void>,
  /** `as`, `year`. */
  checkDuplicateIsRejected(...args: string[]): Promise<void>,
  /** `as`, `year`. */
  checkDeleteIsRejectedWhileInUse(...args: string[]): Promise<void>,
  /** `as`, `year`. Asserts it is gone. */
  deleteYear(...args: string[]): Promise<void>,
  /** `as`, `problem`, one of the driver's NEW_YEAR_PROBLEMS. For a year from the test range. */
  checkInvalidYearIsRejected(...args: string[]): Promise<void>,
  /** `as`. Creates a year from the test range the way vigilant-harvest-app does. */
  checkYearAsTheAppSendsItIsAccepted(...args: string[]): Promise<void>,
}

export function createPlantingYearsDsl(world: World, plantingYears: PlantingYearsDriver, maps: MapsDriver): PlantingYearsDsl {
  return {
    async createYear(...args: string[]): Promise<void> {
      const params = parseDslArgs(args, {
        as: actor(),
        year: alias(),
        previous: optional(),
        carry: optional().multiple({ separator: ',', }),
        copy: optional().multiple({ separator: ',', }),
      });
      if (params.previous === undefined && (params.carry.length > 0 || params.copy.length > 0)) {
        throw new Error("createYear: 'carry:' and 'copy:' need a 'previous:' year to bring them from");
      }
      const caller = await world.actorFor(params.as);
      const previousYear = params.previous === undefined ? undefined : world.yearNamed(params.previous).plantingYear;
      const previous = previousYear === undefined ? {} : {
        previousPlantingYear: previousYear,
        carryForwardPlantingIds: params.carry.map(name => world.plantingNamed(name).plantingId),
        copyMapIds: params.copy.map(name => world.mapNamed(name).mapId),
      };
      const input = aPlantingYear(await world.unusedYear(caller, { after: previousYear, }), previous);
      const year = await plantingYears.createYear(caller, input);

      world.nameYear(params.year, year);

      const copies = await maps.copiesInYear(caller, year.plantingYear, params.copy.map(name => world.mapNamed(name)));

      params.copy.forEach((name, i) => world.nameMap(`${name}-${params.year}`, copies[i]!, world.layoutOf(name)));
    },

    async checkMapCopyIsRejected(...args: string[]): Promise<void> {
      const params = parseDslArgs(args, {
        as: actor(),
        previous: alias(),
        copy: required().multiple({ separator: ',', }),
      });
      const caller = await world.actorFor(params.as);
      const previousPlantingYear = world.yearNamed(params.previous).plantingYear;
      const input = aPlantingYear(await world.unusedYear(caller, { after: previousPlantingYear, }), {
        previousPlantingYear,
        copyMapIds: params.copy.map(name => world.mapNamed(name).mapId),
      });

      await plantingYears.createCopyingMapsIsRejectedAsBadRequest(caller, input, params.copy.map(name => world.mapNamed(name).name));
    },

    async checkCarryForwardIsRejected(...args: string[]): Promise<void> {
      const params = parseDslArgs(args, {
        as: actor(),
        previous: alias(),
        carry: required().multiple({ separator: ',', }),
      });
      const caller = await world.actorFor(params.as);
      const previousPlantingYear = world.yearNamed(params.previous).plantingYear;
      const input = aPlantingYear(await world.unusedYear(caller, { after: previousPlantingYear, }), {
        previousPlantingYear,
        carryForwardPlantingIds: params.carry.map(name => world.plantingNamed(name).plantingId),
      });

      await plantingYears.createCarryingForwardIsRejectedAsBadRequest(
        caller,
        input,
        params.carry.map(name => world.plantingNamed(name).name)
      );
    },

    async checkInvalidYearIsRejected(...args: string[]): Promise<void> {
      const params = parseDslArgs(args, { as: actor(), problem: required().allowedValues(...NEW_YEAR_PROBLEMS), });
      const caller = await world.actorFor(params.as);

      await plantingYears.createOfInvalidYearIsRejectedAsBadRequest(
        caller,
        aPlantingYear(await world.unusedYear(caller)),
        params.problem
      );
    },

    async checkYearAsTheAppSendsItIsAccepted(...args: string[]): Promise<void> {
      const params = parseDslArgs(args, { as: actor(), });
      const caller = await world.actorFor(params.as);

      await plantingYears.createAsTheAppSendsItSucceeds(caller, aPlantingYear(await world.unusedYear(caller)));
    },

    async checkYear(...args: string[]): Promise<void> {
      const params = parseDslArgs(args, { as: actor(), year: alias(), });

      await plantingYears.getReturnsYear(await world.actorFor(params.as), world.yearNamed(params.year));
    },

    async checkListed(...args: string[]): Promise<void> {
      const params = parseDslArgs(args, { as: actor(), year: alias(), });

      await plantingYears.listIncludes(await world.actorFor(params.as), world.yearNamed(params.year));
    },

    async checkUnknownYearIsNotFound(...args: string[]): Promise<void> {
      const params = parseDslArgs(args, { as: actor(), });

      await plantingYears.getIsNotFoundFor(await world.actorFor(params.as));
    },

    async checkYearMustBeANumber(...args: string[]): Promise<void> {
      const params = parseDslArgs(args, { as: actor(), });

      await plantingYears.getForNonNumericYearIsRejectedAsBadRequest(await world.actorFor(params.as));
    },

    async checkDetails(...args: string[]): Promise<void> {
      const params = parseDslArgs(args, {
        as: actor(),
        year: alias(),
        created: optional().asInteger().withDefault(0),
        started: optional().asInteger().withDefault(0),
        planted: optional().asInteger().withDefault(0),
        retired: optional().asInteger().withDefault(0),
      });

      await plantingYears.listReportsDetails(await world.actorFor(params.as), world.yearNamed(params.year), {
        createdPlantings: params.created,
        startedPlantings: params.started,
        plantedPlantings: params.planted,
        retiredPlantings: params.retired,
      });
    },

    async checkDuplicateIsRejected(...args: string[]): Promise<void> {
      const params = parseDslArgs(args, { as: actor(), year: alias(), });

      await plantingYears.createOfTakenYearIsRejectedAsConflict(await world.actorFor(params.as), world.yearNamed(params.year));
    },

    async checkDeleteIsRejectedWhileInUse(...args: string[]): Promise<void> {
      const params = parseDslArgs(args, { as: actor(), year: alias(), });

      await plantingYears.deleteOfYearInUseIsRejectedAsConflict(await world.actorFor(params.as), world.yearNamed(params.year));
    },

    async deleteYear(...args: string[]): Promise<void> {
      const params = parseDslArgs(args, { as: actor(), year: alias(), });

      await plantingYears.deleteRemovesYear(await world.actorFor(params.as), world.yearNamed(params.year));
    },
  };
}
