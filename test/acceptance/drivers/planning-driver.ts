import { Actor } from '../support/actors';
import { expectRejection, expectStatus, expectThat } from './assertions';
import { ApiResponse, HttpClient } from '../support/http-client';
import { PLANNING_TODAY } from '../support/fixtures';
import { CreatedPlanting } from '../support/resources';
import { status } from '../support/status-codes';

interface PlannedPlanting {
  plantingId: string,
  currentStatus: string,
  numberSown?: number | null,
  sowingDay?: number,
  plantingDay: number,
  frostRisk: boolean,
}

interface PlanningBody {
  lastFrostDay: number,
  currentDay: number,
  toStart: { plantings: PlannedPlanting[] },
  toPlant: { plantings: PlannedPlanting[] },
}

/** What the plan says of a planting besides its days. No `numberSown` means none is recorded. */
export interface ExpectedInPlan {
  currentStatus: string,
  numberSown: number | undefined,
}

/** Ways the today a plan is made for can be wrong. Each is a test of its own. */
export const PLANNING_TODAY_PROBLEMS = [
  'no today',
  'a today in UTC',
  'a today with a time',
  'a today that does not exist',
] as const;

export type PlanningTodayProblem = (typeof PLANNING_TODAY_PROBLEMS)[number];

// today is the user's own day, so an instant is refused rather than guessed at
const invalidTodays: Record<PlanningTodayProblem, { query: string, reason: string }> = {
  'no today': { query: '', reason: 'today is required', },
  'a today in UTC': { query: '?today=2026-04-01T04%3A00%3A00.000Z', reason: 'today must be a local time, with no Z or offset', },
  'a today with a time': { query: '?today=2026-04-01T09%3A00%3A00', reason: 'today must be a date, as YYYY-MM-DD', },
  'a today that does not exist': { query: '?today=2026-04-31', reason: 'today must be a date, as YYYY-MM-DD', },
};

/** The last frost of a year made for a spec, as fixtures' aPlantingYear has it. */
const LAST_FROST = '05-01';

/** The number of a day, as MM-DD, in its year. */
function dayNumberIn(year: number, day: string): number {
  return (Date.parse(`${year}-${day}T00:00:00Z`) - Date.parse(`${year}-01-01T00:00:00Z`)) / 86400000 + 1;
}

/** The plan of a year, for the user's today. */
function planPath(plantingYear: number | string, today: string = PLANNING_TODAY): string {
  return `/planning/${plantingYear}?today=${encodeURIComponent(today)}`;
}

export interface PlanningDriver {
  toStartIncludes(caller: Actor, planting: CreatedPlanting): Promise<void>,
  toPlantIncludes(caller: Actor, planting: CreatedPlanting): Promise<void>,
  planShows(caller: Actor, planting: CreatedPlanting, expected: ExpectedInPlan): Promise<void>,
  /** `day` as MM-DD, in the planting's year. */
  planWarnsOfFrost(caller: Actor, planting: CreatedPlanting, day: string): Promise<void>,
  planGivesNoFrostWarning(caller: Actor, planting: CreatedPlanting, day: string): Promise<void>,
  /** `day` as MM-DD, in the planting's year, or undefined for none. */
  planShowsSowingDay(caller: Actor, planting: CreatedPlanting, day: string | undefined): Promise<void>,
  getIsNotFoundFor(caller: Actor): Promise<void>,
  getForNonNumericYearIsRejectedAsBadRequest(caller: Actor): Promise<void>,
  currentDayIs(caller: Actor, plantingYear: number, today: string, day: number): Promise<void>,
  getWithInvalidTodayIsRejectedAsBadRequest(caller: Actor, plantingYear: number, problem: PlanningTodayProblem): Promise<void>,
}

export function createPlanningDriver(client: HttpClient): PlanningDriver {
  const as = (caller: Actor): HttpClient => client.withToken(caller.token);

  async function plan(caller: Actor, planting: CreatedPlanting, what: string): Promise<ApiResponse> {
    const response = await as(caller).get(planPath(planting.plantingYear));

    expectStatus(response, status.OK, what);

    return response;
  }

  async function planSaysOfFrost(caller: Actor, planting: CreatedPlanting, day: string, frostRisk: boolean): Promise<void> {
    const what = `reading the frost risk of "${planting.name}", due on ${day}, from the plan`;
    const response = await plan(caller, planting, what);
    const { lastFrostDay, toStart, toPlant, } = response.body as PlanningBody;
    const planned = [ ...toStart.plantings, ...toPlant.plantings, ].find(each => each.plantingId === planting.plantingId);
    const lastFrost = dayNumberIn(planting.plantingYear, LAST_FROST);
    const plantingDay = dayNumberIn(planting.plantingYear, day);

    expectThat(lastFrostDay === lastFrost, `lastFrostDay ${lastFrost}`, response, what);
    expectThat(planned?.plantingDay === plantingDay, `plantingDay ${plantingDay}`, response, what);
    expectThat(planned?.frostRisk === frostRisk, `frostRisk ${frostRisk}`, response, what);
  }

  return {
    planWarnsOfFrost: (caller, planting, day) => planSaysOfFrost(caller, planting, day, true),
    planGivesNoFrostWarning: (caller, planting, day) => planSaysOfFrost(caller, planting, day, false),

    async toStartIncludes(caller: Actor, planting: CreatedPlanting): Promise<void> {
      const what = `finding "${planting.name}" among the plantings to start`;
      const response = await plan(caller, planting, what);
      const { toStart, } = response.body as PlanningBody;

      expectThat(toStart.plantings.some(each => each.plantingId === planting.plantingId), 'the planting to start', response, what);
    },

    async toPlantIncludes(caller: Actor, planting: CreatedPlanting): Promise<void> {
      const what = `finding "${planting.name}" among the plantings to plant`;
      const response = await plan(caller, planting, what);
      const { toPlant, } = response.body as PlanningBody;

      expectThat(toPlant.plantings.some(each => each.plantingId === planting.plantingId), 'the planting to plant', response, what);
    },

    async planShows(caller: Actor, planting: CreatedPlanting, expected: ExpectedInPlan): Promise<void> {
      const what = `reading "${planting.name}" from the plan`;
      const response = await plan(caller, planting, what);
      const { toStart, toPlant, } = response.body as PlanningBody;
      const planned = [ ...toStart.plantings, ...toPlant.plantings, ].find(each => each.plantingId === planting.plantingId);

      expectThat(planned !== undefined, 'the planting in the plan', response, what);
      expectThat(planned?.currentStatus === expected.currentStatus, `currentStatus ${expected.currentStatus}`, response, what);
      expectThat((planned?.numberSown ?? undefined) === expected.numberSown,
        `numberSown ${expected.numberSown ?? 'none'}`, response, what);
    },

    async planShowsSowingDay(caller: Actor, planting: CreatedPlanting, day: string | undefined): Promise<void> {
      const what = `reading the sowing day of "${planting.name}" from the plan`;
      const response = await plan(caller, planting, what);
      const { toStart, toPlant, } = response.body as PlanningBody;
      const planned = [ ...toStart.plantings, ...toPlant.plantings, ].find(each => each.plantingId === planting.plantingId);
      const sowingDay = day === undefined ? undefined : dayNumberIn(planting.plantingYear, day);

      expectThat(planned !== undefined, 'the planting in the plan', response, what);
      expectThat(planned?.sowingDay === sowingDay, `sowingDay ${sowingDay ?? 'left out'}`, response, what);
    },

    async getIsNotFoundFor(caller: Actor): Promise<void> {
      expectStatus(await as(caller).get(planPath(8999)), status.NOT_FOUND, 'planning a year that does not exist');
    },

    async getForNonNumericYearIsRejectedAsBadRequest(caller: Actor): Promise<void> {
      expectRejection(
        await as(caller).get(planPath('not-a-year')),
        status.BAD_REQUEST,
        'plantingYear must be an integer',
        'planning a year that is not a number'
      );
    },

    async currentDayIs(caller: Actor, plantingYear: number, today: string, day: number): Promise<void> {
      const what = `planning ${plantingYear} on ${today}`;
      const response = await as(caller).get(planPath(plantingYear, today));

      expectStatus(response, status.OK, what);
      expectThat((response.body as PlanningBody).currentDay === day, `currentDay ${day}`, response, what);
    },

    async getWithInvalidTodayIsRejectedAsBadRequest(
      caller: Actor,
      plantingYear: number,
      problem: PlanningTodayProblem
    ): Promise<void> {
      const { query, reason, } = invalidTodays[problem];

      expectRejection(
        await as(caller).get(`/planning/${plantingYear}${query}`),
        status.BAD_REQUEST,
        reason,
        `planning ${plantingYear} with ${problem}`
      );
    },
  };
}
