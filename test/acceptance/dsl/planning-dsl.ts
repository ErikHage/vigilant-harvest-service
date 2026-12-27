import { parseDslArgs, required } from '@feral-auth/ts-simple-dsl';

import { actor, alias } from './params';
import { PLANNING_TODAY_PROBLEMS, PlanningDriver } from '../drivers/planning-driver';
import { World } from './world';

export interface PlanningDsl {
  /** `as`, `planting`. Asserts it is due to be started, in its year's plan. */
  checkToStart(...args: string[]): Promise<void>,
  /** `as`, `planting`. Asserts it is due to be planted, in its year's plan. */
  checkToPlant(...args: string[]): Promise<void>,
  /** `as`, `planting`, `status`, `numberSown`: a count, or `none`. Asserts them in its year's plan, in either list. */
  checkPlanned(...args: string[]): Promise<void>,
  /** `as`. */
  checkUnknownYearIsNotFound(...args: string[]): Promise<void>,
  /** `as`. */
  checkYearMustBeANumber(...args: string[]): Promise<void>,
  /** `as`, `today`, `day`: the day of the year planned for `today`, in a year made for the spec. */
  checkCurrentDay(...args: string[]): Promise<void>,
  /** `as`, `problem`, one of the driver's PLANNING_TODAY_PROBLEMS. Plans a year made for the spec. */
  checkInvalidTodayIsRejected(...args: string[]): Promise<void>,
}

export function createPlanningDsl(world: World, planning: PlanningDriver): PlanningDsl {
  return {
    async checkToStart(...args: string[]): Promise<void> {
      const params = parseDslArgs(args, { as: actor(), planting: alias(), });

      await planning.toStartIncludes(await world.actorFor(params.as), world.plantingNamed(params.planting));
    },

    async checkToPlant(...args: string[]): Promise<void> {
      const params = parseDslArgs(args, { as: actor(), planting: alias(), });

      await planning.toPlantIncludes(await world.actorFor(params.as), world.plantingNamed(params.planting));
    },

    async checkPlanned(...args: string[]): Promise<void> {
      const params = parseDslArgs(args, { as: actor(), planting: alias(), status: required(), numberSown: required(), });

      await planning.planShows(await world.actorFor(params.as), world.plantingNamed(params.planting), {
        currentStatus: params.status,
        numberSown: params.numberSown === 'none' ? undefined : Number(params.numberSown),
      });
    },

    async checkUnknownYearIsNotFound(...args: string[]): Promise<void> {
      const params = parseDslArgs(args, { as: actor(), });

      await planning.getIsNotFoundFor(await world.actorFor(params.as));
    },

    async checkYearMustBeANumber(...args: string[]): Promise<void> {
      const params = parseDslArgs(args, { as: actor(), });

      await planning.getForNonNumericYearIsRejectedAsBadRequest(await world.actorFor(params.as));
    },

    async checkCurrentDay(...args: string[]): Promise<void> {
      const params = parseDslArgs(args, { as: actor(), today: required(), day: required().asInteger(), });
      const caller = await world.actorFor(params.as);
      const { plantingYear, } = await world.yearFor(caller, undefined);

      await planning.currentDayIs(caller, plantingYear, params.today, params.day);
    },

    async checkInvalidTodayIsRejected(...args: string[]): Promise<void> {
      const params = parseDslArgs(args, { as: actor(), problem: required().allowedValues(...PLANNING_TODAY_PROBLEMS), });
      const caller = await world.actorFor(params.as);
      const { plantingYear, } = await world.yearFor(caller, undefined);

      await planning.getWithInvalidTodayIsRejectedAsBadRequest(caller, plantingYear, params.problem);
    },
  };
}
