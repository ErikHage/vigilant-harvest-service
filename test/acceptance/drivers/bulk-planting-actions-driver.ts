import { Actor } from '../support/actors';
import { expectBodyToContain, expectListEntries, expectRejection, expectStatus, expectThat } from './assertions';
import { ApiResponse, HttpClient } from '../support/http-client';
import { CreatedPlanting, CreatedPlot } from '../support/resources';
import { status } from '../support/status-codes';

const PATH = '/plantings/bulk-actions';

const SOW_DATE = '2026-03-01';
const TRANSPLANT_DATE = '2026-05-20';

export const BULK_ACTION_TYPES = [ 'START', 'PLANT', 'RETIRE', 'COMMENT', 'RESCHEDULE', ] as const;

export type BulkActionType = (typeof BULK_ACTION_TYPES)[number];

/** A planting to act on, with its own number, sown or planted, when the action takes one. */
export interface PlantingToActOn {
  planting: CreatedPlanting,
  number?: number | undefined,
}

/** What a refusal says: `because`, of each planting blamed. */
export interface Refusal {
  blamed: CreatedPlanting[],
  because: string,
}

/** Ways a bulk action can be wrong before its plantings are looked at. Each is a test of its own. */
export const BULK_ACTION_PROBLEMS = [
  'no action type',
  'a split',
  'a delete',
  'no plantings',
  'an empty list of plantings',
  'a planting listed twice',
  'a planting with no id',
  'a start with no sow date',
  'a start of none',
  'a start of a fraction',
  'a plant with no transplant date',
  'a plant with no plot',
  'a plant of none',
  'a comment with no text',
  'a comment that is blank',
  'a reschedule to no date',
  'a reschedule both to a date and by weeks',
  'a reschedule to something that is not a date',
  'a shift of no weeks',
  'a shift of half a week',
  'a shift of over a year',
] as const;

export type BulkActionProblem = (typeof BULK_ACTION_PROBLEMS)[number];

const NOT_A_BULK_ACTION = 'actionType must be one of START, PLANT, RETIRE, COMMENT, RESCHEDULE';

/** For each problem: a body wrong in that one way, for a CREATED planting, and the reason given. */
const invalidActions: Record<BulkActionProblem, { body: (plantingId: string) => object, reason: string }> = {
  'no action type': {
    body: plantingId => ({ comment: 'no type', plantings: [ { plantingId, }, ], }),
    reason: 'actionType is required',
  },
  'a split': {
    body: plantingId => ({ actionType: 'SPLIT', splits: [ { name: 'acc-split', count: 1, }, ], plantings: [ { plantingId, }, ], }),
    reason: NOT_A_BULK_ACTION,
  },
  'a delete': {
    body: plantingId => ({ actionType: 'DELETE', plantings: [ { plantingId, }, ], }),
    reason: NOT_A_BULK_ACTION,
  },
  'no plantings': {
    body: () => ({ actionType: 'COMMENT', comment: 'on nothing', }),
    reason: 'plantings is required',
  },
  'an empty list of plantings': {
    body: () => ({ actionType: 'COMMENT', comment: 'on nothing', plantings: [], }),
    reason: 'plantings must have at least one planting',
  },
  'a planting listed twice': {
    body: plantingId => ({ actionType: 'COMMENT', comment: 'twice', plantings: [ { plantingId, }, { plantingId, }, ], }),
    reason: 'plantings[1].plantingId is already listed',
  },
  'a planting with no id': {
    body: plantingId => ({ actionType: 'COMMENT', comment: 'on what?', plantings: [ { plantingId, }, {}, ], }),
    reason: 'plantings[1].plantingId is required',
  },
  'a start with no sow date': {
    body: plantingId => ({ actionType: 'START', plantings: [ { plantingId, numberSown: 4, }, ], }),
    reason: 'sowDate is required',
  },
  'a start of none': {
    body: plantingId => ({ actionType: 'START', sowDate: SOW_DATE, plantings: [ { plantingId, numberSown: 0, }, ], }),
    reason: 'plantings[0].numberSown must be at least 1',
  },
  'a start of a fraction': {
    body: plantingId => ({ actionType: 'START', sowDate: SOW_DATE, plantings: [ { plantingId, numberSown: 1.5, }, ], }),
    reason: 'plantings[0].numberSown must be an integer',
  },
  // the plot does not exist, but its absence is not what these are refused for
  'a plant with no transplant date': {
    body: plantingId => ({ actionType: 'PLANT', plotId: 'no-such-plot', plantings: [ { plantingId, numberTransplanted: 4, }, ], }),
    reason: 'transplantDate is required',
  },
  'a plant with no plot': {
    body: plantingId =>
      ({ actionType: 'PLANT', transplantDate: TRANSPLANT_DATE, plotId: null, plantings: [ { plantingId, numberTransplanted: 4, }, ], }),
    reason: 'plotId is required',
  },
  'a plant of none': {
    body: plantingId => ({
      actionType: 'PLANT',
      transplantDate: TRANSPLANT_DATE,
      plotId: 'no-such-plot',
      plantings: [ { plantingId, numberTransplanted: 0, }, ],
    }),
    reason: 'plantings[0].numberTransplanted must be at least 1',
  },
  'a comment with no text': {
    body: plantingId => ({ actionType: 'COMMENT', comment: null, plantings: [ { plantingId, }, ], }),
    reason: 'comment is required',
  },
  'a comment that is blank': {
    body: plantingId => ({ actionType: 'COMMENT', comment: '  ', plantings: [ { plantingId, }, ], }),
    reason: 'comment is required',
  },
  'a reschedule to no date': {
    body: plantingId => ({ actionType: 'RESCHEDULE', plantings: [ { plantingId, }, ], }),
    reason: 'one of targetPlantingDate and shiftWeeks is required',
  },
  'a reschedule both to a date and by weeks': {
    body: plantingId =>
      ({ actionType: 'RESCHEDULE', targetPlantingDate: TRANSPLANT_DATE, shiftWeeks: 1, plantings: [ { plantingId, }, ], }),
    reason: 'only one of targetPlantingDate and shiftWeeks is allowed',
  },
  'a reschedule to something that is not a date': {
    body: plantingId => ({ actionType: 'RESCHEDULE', targetPlantingDate: 'in May', plantings: [ { plantingId, }, ], }),
    reason: 'targetPlantingDate must be a date, as YYYY-MM-DD',
  },
  'a shift of no weeks': {
    body: plantingId => ({ actionType: 'RESCHEDULE', shiftWeeks: 0, plantings: [ { plantingId, }, ], }),
    reason: 'shiftWeeks must not be 0',
  },
  'a shift of half a week': {
    body: plantingId => ({ actionType: 'RESCHEDULE', shiftWeeks: 0.5, plantings: [ { plantingId, }, ], }),
    reason: 'shiftWeeks must be an integer',
  },
  'a shift of over a year': {
    body: plantingId => ({ actionType: 'RESCHEDULE', shiftWeeks: -53, plantings: [ { plantingId, }, ], }),
    reason: 'shiftWeeks must be at least -52',
  },
};

export interface BulkPlantingActionsDriver {
  start(caller: Actor, plantings: PlantingToActOn[], sowDate: string, comment?: string): Promise<void>,
  plantInPlot(
    caller: Actor,
    plantings: PlantingToActOn[],
    plot: CreatedPlot,
    transplantDate?: string,
    comment?: string
  ): Promise<void>,
  retire(caller: Actor, plantings: CreatedPlanting[], comment?: string): Promise<void>,
  comment(caller: Actor, plantings: CreatedPlanting[], comment: string): Promise<void>,
  /** `day` as MM-DD, in the plantings' year. */
  rescheduleTo(caller: Actor, plantings: CreatedPlanting[], day: string, comment?: string): Promise<void>,
  shift(caller: Actor, plantings: CreatedPlanting[], weeks: number, comment?: string): Promise<void>,
  /** The days as MM-DD, in the planting's year. */
  getReportsRescheduled(caller: Actor, planting: CreatedPlanting, days: { from: string, to: string }, comment?: string): Promise<void>,
  startSentTwiceIsDoneOnce(caller: Actor, plantings: CreatedPlanting[]): Promise<void>,
  getReportsPlantedOut(caller: Actor, planting: CreatedPlanting, plot: CreatedPlot, numberTransplanted: number): Promise<void>,
  getReportsLatestHistory(caller: Actor, planting: CreatedPlanting, plantingStatus: string, comment: string): Promise<void>,
  listForYearIsExactly(caller: Actor, plantings: CreatedPlanting[]): Promise<void>,
  /** Every rejection but the unauthorized one also asserts that none of its plantings changed. */
  actionIsRejectedAsBadRequest(
    caller: Actor,
    actionType: BulkActionType,
    plantings: PlantingToActOn[],
    refusal: Refusal,
    shiftWeeks?: number
  ): Promise<void>,
  actionOnUnknownPlantingIsRejectedAsBadRequest(caller: Actor, plantings: CreatedPlanting[]): Promise<void>,
  plantInUnknownPlotIsRejectedAsBadRequest(caller: Actor, plantings: CreatedPlanting[]): Promise<void>,
  actionIsRejectedAsUnauthorized(caller: Actor, planting: CreatedPlanting): Promise<void>,
  actionOfInvalidBodyIsRejectedAsBadRequest(caller: Actor, planting: CreatedPlanting, problem: BulkActionProblem): Promise<void>,
}

const names = (plantings: CreatedPlanting[]): string => plantings.map(({ name, }) => `"${name}"`).join(', ');

export function createBulkPlantingActionsDriver(client: HttpClient): BulkPlantingActionsDriver {
  const as = (caller: Actor): HttpClient => client.withToken(caller.token);

  async function get(caller: Actor, planting: CreatedPlanting, what: string): Promise<ApiResponse> {
    const response = await as(caller).get(`/plantings/${planting.plantingId}`);

    expectStatus(response, status.OK, what);

    return response;
  }

  async function act(caller: Actor, body: object, what: string): Promise<void> {
    expectStatus(await as(caller).post(PATH, body), status.NO_CONTENT, what);
  }

  /** Sends what should be rejected, and compares each planting, history included, before and after. */
  async function rejected(caller: Actor, plantings: CreatedPlanting[], body: object, reason: string, what: string): Promise<ApiResponse> {
    const before: string[] = [];
    for (const planting of plantings) {
      before.push((await get(caller, planting, `${what}: reading "${planting.name}" before`)).rawBody);
    }

    const rejection = await as(caller).post(PATH, body);

    expectRejection(rejection, status.BAD_REQUEST, reason, what);

    for (const [ index, planting, ] of plantings.entries()) {
      const after = await get(caller, planting, `${what}: reading "${planting.name}" after`);

      expectThat(after.rawBody === before[index], `"${planting.name}" unchanged, as ${before[index]}`, after, what);
    }

    return rejection;
  }

  return {
    async start(caller: Actor, plantings: PlantingToActOn[], sowDate: string, comment?: string): Promise<void> {
      await act(caller, {
        actionType: 'START',
        sowDate,
        comment,
        plantings: plantings.map(({ planting, number, }) => ({ plantingId: planting.plantingId, numberSown: number, })),
      }, `starting ${names(plantings.map(({ planting, }) => planting))}`);
    },

    async plantInPlot(
      caller: Actor,
      plantings: PlantingToActOn[],
      plot: CreatedPlot,
      transplantDate = TRANSPLANT_DATE,
      comment?: string
    ): Promise<void> {
      await act(caller, {
        actionType: 'PLANT',
        plotId: plot.plotId,
        transplantDate,
        comment,
        plantings: plantings.map(({ planting, number, }) => ({ plantingId: planting.plantingId, numberTransplanted: number, })),
      }, `planting out ${names(plantings.map(({ planting, }) => planting))}`);
    },

    async retire(caller: Actor, plantings: CreatedPlanting[], comment?: string): Promise<void> {
      await act(
        caller,
        { actionType: 'RETIRE', comment, plantings: plantings.map(({ plantingId, }) => ({ plantingId, })), },
        `retiring ${names(plantings)}`
      );
    },

    async comment(caller: Actor, plantings: CreatedPlanting[], comment: string): Promise<void> {
      await act(
        caller,
        { actionType: 'COMMENT', comment, plantings: plantings.map(({ plantingId, }) => ({ plantingId, })), },
        `commenting on ${names(plantings)}`
      );
    },

    async rescheduleTo(caller: Actor, plantings: CreatedPlanting[], day: string, comment?: string): Promise<void> {
      await act(caller, {
        actionType: 'RESCHEDULE',
        targetPlantingDate: `${plantings[0]!.plantingYear}-${day}`,
        comment,
        plantings: plantings.map(({ plantingId, }) => ({ plantingId, })),
      }, `rescheduling ${names(plantings)} to ${day}`);
    },

    async shift(caller: Actor, plantings: CreatedPlanting[], weeks: number, comment?: string): Promise<void> {
      await act(caller, {
        actionType: 'RESCHEDULE',
        shiftWeeks: weeks,
        comment,
        plantings: plantings.map(({ plantingId, }) => ({ plantingId, })),
      }, `shifting ${names(plantings)} by ${weeks} weeks`);
    },

    async getReportsRescheduled(
      caller: Actor,
      planting: CreatedPlanting,
      { from, to, }: { from: string, to: string },
      comment?: string
    ): Promise<void> {
      const { plantingYear, } = planting;
      const what = `reading when planting "${planting.name}" was rescheduled to`;

      expectBodyToContain(await get(caller, planting, what), { targetPlantingDate: `${plantingYear}-${to}`, }, what);
      await this.getReportsLatestHistory(caller, planting, 'COMMENT',
        `Rescheduled from ${plantingYear}-${from} to ${plantingYear}-${to}${comment === undefined ? '' : `\n${comment}`}`);
    },

    async startSentTwiceIsDoneOnce(caller: Actor, plantings: CreatedPlanting[]): Promise<void> {
      const what = `starting ${names(plantings)} twice at once`;
      const send = (): Promise<ApiResponse> => as(caller).post(PATH, {
        actionType: 'START',
        sowDate: SOW_DATE,
        plantings: plantings.map(({ plantingId, }) => ({ plantingId, numberSown: 4, })),
      });
      const [ first, second, ] = await Promise.all([ send(), send(), ]);
      const [ done, refused, ] = first.status === status.NO_CONTENT ? [ first, second, ] : [ second, first, ];

      expectStatus(done, status.NO_CONTENT, what);
      expectRejection(refused, status.BAD_REQUEST, 'is STARTED', what);
    },

    async getReportsPlantedOut(
      caller: Actor,
      planting: CreatedPlanting,
      plot: CreatedPlot,
      numberTransplanted: number
    ): Promise<void> {
      const what = `reading where planting "${planting.name}" was planted out`;

      expectBodyToContain(
        await get(caller, planting, what),
        { currentStatus: 'PLANTED', plotId: plot.plotId, numberTransplanted, },
        what
      );
    },

    async getReportsLatestHistory(
      caller: Actor,
      planting: CreatedPlanting,
      plantingStatus: string,
      comment: string
    ): Promise<void> {
      const what = `reading the latest history of planting "${planting.name}"`;
      const response = await get(caller, planting, what);
      const latest = (response.body as { statusHistory: Record<string, unknown>[] }).statusHistory.at(-1);

      expectThat(
        latest?.plantingStatus === plantingStatus && latest.comment === comment,
        `a last entry of ${plantingStatus}, "${comment}"`,
        response,
        what
      );
    },

    async listForYearIsExactly(caller: Actor, plantings: CreatedPlanting[]): Promise<void> {
      const { plantingYear, } = plantings[0]!;
      const what = `listing the plantings of ${plantingYear}`;
      const response = await as(caller).get(`/plantings?plantingYear=${plantingYear}`);

      expectStatus(response, status.OK, what);

      const listed = expectListEntries(response, what).map(entry => entry.plantingId as string).sort();
      const expected = plantings.map(({ plantingId, }) => plantingId).sort();

      expectThat(JSON.stringify(listed) === JSON.stringify(expected), `only ${names(plantings)}`, response, what);
    },

    async actionIsRejectedAsBadRequest(
      caller: Actor,
      actionType: BulkActionType,
      plantings: PlantingToActOn[],
      { blamed, because, }: Refusal,
      shiftWeeks = 1
    ): Promise<void> {
      const what = `${actionType} of ${names(plantings.map(({ planting, }) => planting))}`;
      const response = await rejected(caller, plantings.map(({ planting, }) => planting), {
        actionType,
        // each action's own data is good; START and PLANT read a date and a number, PLANT a plot, and
        // RESCHEDULE the weeks
        shiftWeeks,
        sowDate: SOW_DATE,
        transplantDate: TRANSPLANT_DATE,
        plotId: await anyPlotId(caller, what),
        comment: 'refused',
        plantings: plantings.map(({ planting: { plantingId, }, number, }) =>
          ({ plantingId, numberSown: number, numberTransplanted: number, })),
      }, because, what);

      for (const { planting, } of plantings) {
        const isBlamed = blamed.some(({ plantingId, }) => plantingId === planting.plantingId);
        // JSON escapes the quotes round the name, so what follows it is checked from the escape on
        const blames = response.rawBody.includes(`${planting.name}\\" ${because}`);

        expectThat(blames === isBlamed, `a reason that ${isBlamed ? 'says' : 'does not say'} "${planting.name}" ${because}`, response, what);
        expectThat(response.rawBody.includes(planting.name) === isBlamed,
          `a reason that ${isBlamed ? 'names' : 'does not name'} "${planting.name}"`, response, what);
      }
    },

    async actionOnUnknownPlantingIsRejectedAsBadRequest(caller: Actor, plantings: CreatedPlanting[]): Promise<void> {
      await rejected(caller, plantings, {
        actionType: 'COMMENT',
        comment: 'on one that is not there',
        plantings: [ ...plantings.map(({ plantingId, }) => ({ plantingId, })), { plantingId: 'no-such-planting', }, ],
      }, 'Unknown planting ids: no-such-planting', `commenting on ${names(plantings)} and a planting that does not exist`);
    },

    async plantInUnknownPlotIsRejectedAsBadRequest(caller: Actor, plantings: CreatedPlanting[]): Promise<void> {
      await rejected(caller, plantings, {
        actionType: 'PLANT',
        transplantDate: TRANSPLANT_DATE,
        plotId: 'no-such-plot',
        plantings: plantings.map(({ plantingId, }) => ({ plantingId, })),
      }, 'Unknown plot id: no-such-plot', `planting out ${names(plantings)} in a plot that does not exist`);
    },

    async actionIsRejectedAsUnauthorized(caller: Actor, planting: CreatedPlanting): Promise<void> {
      expectStatus(
        await as(caller).post(PATH, { actionType: 'COMMENT', comment: 'no token', plantings: [ { plantingId: planting.plantingId, }, ], }),
        status.UNAUTHORIZED,
        `commenting on "${planting.name}" with no token`
      );
    },

    async actionOfInvalidBodyIsRejectedAsBadRequest(
      caller: Actor,
      planting: CreatedPlanting,
      problem: BulkActionProblem
    ): Promise<void> {
      const { body, reason, } = invalidActions[problem];

      await rejected(caller, [ planting, ], body(planting.plantingId), reason, `a bulk action on "${planting.name}": ${problem}`);
    },
  };

  /** Any plot there is: a rejection for its plantings must not be one for its plot. */
  async function anyPlotId(caller: Actor, what: string): Promise<string> {
    const response = await as(caller).get('/plots');

    expectStatus(response, status.OK, `${what}: finding a plot`);

    const [ first, ] = expectListEntries(response, what);

    expectThat(first !== undefined, 'at least one plot', response, what);

    return first!.plotId as string;
  }
}
