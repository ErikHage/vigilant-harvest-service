import { group, optional, parseDslArgs, required } from '@feral-auth/ts-simple-dsl';

import { actor, alias } from './params';
import { BULK_ACTION_PROBLEMS, BULK_ACTION_TYPES, BulkPlantingActionsDriver } from '../drivers/bulk-planting-actions-driver';
import { World } from './world';

/** The plantings acted on, as a spec lists them: each `planting:` starts the next. */
function plantings() {
  return group({ planting: alias(), }).identifiedBy('planting').atLeastOne();
}

export interface BulkPlantingActionsDsl {
  /** `as`, `sowDate`, optional `comment`, and for each planting `planting`, `numberSown`. */
  start(...args: string[]): Promise<void>,
  /**
   * `as`, `plot`, optional `transplantDate`, 2026-05-20 when omitted, optional `comment`, and for each
   * planting `planting` and optional `numberTransplanted`, for one with no number sown.
   */
  plant(...args: string[]): Promise<void>,
  /** `as`, optional `comment`, and each `planting`. */
  retire(...args: string[]): Promise<void>,
  /** `as`, `comment`, and each `planting`. */
  comment(...args: string[]): Promise<void>,
  /** `as`, `day`, as MM-DD in the plantings' year, optional `comment`, and each `planting`. */
  rescheduleTo(...args: string[]): Promise<void>,
  /** `as`, `weeks`, earlier when below 0, optional `comment`, and each `planting`. */
  shift(...args: string[]): Promise<void>,
  /**
   * `as`, `planting`, `from`, `to`, days as MM-DD in its year, optional `comment`. Asserts it is due on
   * `to`, and that its history says so.
   */
  checkRescheduled(...args: string[]): Promise<void>,
  /** `as`, and each `planting`, CREATED. Sends one start twice at once: one is done, and the other rejected. */
  checkStartedOnceWhenSentTwice(...args: string[]): Promise<void>,
  /** `as`, `planting`, `plot`, `numberTransplanted`. Asserts it is PLANTED there, with that number. */
  checkPlantedOut(...args: string[]): Promise<void>,
  /** `as`, `planting`, `status`, `comment`: the last entry of its history. */
  checkLatestHistory(...args: string[]): Promise<void>,
  /** `as`, and each `planting`, all of one year. Asserts the year has no others. */
  checkYearHoldsOnly(...args: string[]): Promise<void>,
  /**
   * `as`, `action`, `because`, what the reason says of each planting in `blames` (comma-separated),
   * optional `weeks`, for a RESCHEDULE, 1 when omitted, and for each planting `planting` and optional
   * `number`. Asserts the reason names those in
   * `blames` and no others, and that no planting changed.
   */
  checkRejected(...args: string[]): Promise<void>,
  /** `as`, and each `planting`. Comments on them and one that does not exist; none changes. */
  checkUnknownPlantingIsRejected(...args: string[]): Promise<void>,
  /** `as`, and each `planting`, STARTED. Plants them in a plot that does not exist; none changes. */
  checkUnknownPlotIsRejected(...args: string[]): Promise<void>,
  /** `as`, one with no token, and `planting`. */
  checkAnonymousIsRejected(...args: string[]): Promise<void>,
  /** `as`, `planting`, a CREATED one, `problem`, one of the driver's BULK_ACTION_PROBLEMS. It doesn't change. */
  checkInvalidActionIsRejected(...args: string[]): Promise<void>,
}

export function createBulkPlantingActionsDsl(world: World, bulkActions: BulkPlantingActionsDriver): BulkPlantingActionsDsl {
  const named = (listed: { planting: string }[]) => listed.map(({ planting, }) => world.plantingNamed(planting));

  return {
    async start(...args: string[]): Promise<void> {
      const params = parseDslArgs(args, {
        as: actor(),
        sowDate: required(),
        comment: optional(),
        plantings: group({ planting: alias(), numberSown: required().asInteger(), }).identifiedBy('planting').atLeastOne(),
      });

      await bulkActions.start(
        await world.actorFor(params.as),
        params.plantings.map(({ planting, numberSown, }) => ({ planting: world.plantingNamed(planting), number: numberSown, })),
        params.sowDate,
        params.comment
      );
    },

    async plant(...args: string[]): Promise<void> {
      const params = parseDslArgs(args, {
        as: actor(),
        plot: alias(),
        transplantDate: optional(),
        comment: optional(),
        plantings: group({ planting: alias(), numberTransplanted: optional().asInteger(), }).identifiedBy('planting').atLeastOne(),
      });

      await bulkActions.plantInPlot(
        await world.actorFor(params.as),
        params.plantings.map(({ planting, numberTransplanted, }) =>
          ({ planting: world.plantingNamed(planting), number: numberTransplanted, })),
        world.plotNamed(params.plot),
        params.transplantDate,
        params.comment
      );
    },

    async retire(...args: string[]): Promise<void> {
      const params = parseDslArgs(args, { as: actor(), comment: optional(), plantings: plantings(), });

      await bulkActions.retire(await world.actorFor(params.as), named(params.plantings), params.comment);
    },

    async comment(...args: string[]): Promise<void> {
      const params = parseDslArgs(args, { as: actor(), comment: required(), plantings: plantings(), });

      await bulkActions.comment(await world.actorFor(params.as), named(params.plantings), params.comment);
    },

    async rescheduleTo(...args: string[]): Promise<void> {
      const params = parseDslArgs(args, { as: actor(), day: required(), comment: optional(), plantings: plantings(), });

      await bulkActions.rescheduleTo(await world.actorFor(params.as), named(params.plantings), params.day, params.comment);
    },

    async shift(...args: string[]): Promise<void> {
      const params = parseDslArgs(args, { as: actor(), weeks: required().asInteger(), comment: optional(), plantings: plantings(), });

      await bulkActions.shift(await world.actorFor(params.as), named(params.plantings), params.weeks, params.comment);
    },

    async checkRescheduled(...args: string[]): Promise<void> {
      const params = parseDslArgs(args, { as: actor(), planting: alias(), from: required(), to: required(), comment: optional(), });

      await bulkActions.getReportsRescheduled(
        await world.actorFor(params.as),
        world.plantingNamed(params.planting),
        { from: params.from, to: params.to, },
        params.comment
      );
    },

    async checkStartedOnceWhenSentTwice(...args: string[]): Promise<void> {
      const params = parseDslArgs(args, { as: actor(), plantings: plantings(), });

      await bulkActions.startSentTwiceIsDoneOnce(await world.actorFor(params.as), named(params.plantings));
    },

    async checkPlantedOut(...args: string[]): Promise<void> {
      const params = parseDslArgs(args, {
        as: actor(),
        planting: alias(),
        plot: alias(),
        numberTransplanted: required().asInteger(),
      });

      await bulkActions.getReportsPlantedOut(
        await world.actorFor(params.as),
        world.plantingNamed(params.planting),
        world.plotNamed(params.plot),
        params.numberTransplanted
      );
    },

    async checkLatestHistory(...args: string[]): Promise<void> {
      const params = parseDslArgs(args, { as: actor(), planting: alias(), status: required(), comment: required(), });

      await bulkActions.getReportsLatestHistory(
        await world.actorFor(params.as),
        world.plantingNamed(params.planting),
        params.status,
        params.comment
      );
    },

    async checkYearHoldsOnly(...args: string[]): Promise<void> {
      const params = parseDslArgs(args, { as: actor(), plantings: plantings(), });

      await bulkActions.listForYearIsExactly(await world.actorFor(params.as), named(params.plantings));
    },

    async checkRejected(...args: string[]): Promise<void> {
      const params = parseDslArgs(args, {
        as: actor(),
        action: required().allowedValues(...BULK_ACTION_TYPES),
        because: required(),
        blames: required().multiple({ separator: ',', }),
        weeks: optional().asInteger(),
        plantings: group({ planting: alias(), number: optional().asInteger(), }).identifiedBy('planting').atLeastOne(),
      });

      await bulkActions.actionIsRejectedAsBadRequest(
        await world.actorFor(params.as),
        params.action,
        params.plantings.map(({ planting, number, }) => ({ planting: world.plantingNamed(planting), number, })),
        { blamed: params.blames.map(blamed => world.plantingNamed(blamed)), because: params.because, },
        params.weeks
      );
    },

    async checkUnknownPlantingIsRejected(...args: string[]): Promise<void> {
      const params = parseDslArgs(args, { as: actor(), plantings: plantings(), });

      await bulkActions.actionOnUnknownPlantingIsRejectedAsBadRequest(await world.actorFor(params.as), named(params.plantings));
    },

    async checkUnknownPlotIsRejected(...args: string[]): Promise<void> {
      const params = parseDslArgs(args, { as: actor(), plantings: plantings(), });

      await bulkActions.plantInUnknownPlotIsRejectedAsBadRequest(await world.actorFor(params.as), named(params.plantings));
    },

    async checkAnonymousIsRejected(...args: string[]): Promise<void> {
      const params = parseDslArgs(args, { as: actor(), planting: alias(), });

      await bulkActions.actionIsRejectedAsUnauthorized(await world.actorFor(params.as), world.plantingNamed(params.planting));
    },

    async checkInvalidActionIsRejected(...args: string[]): Promise<void> {
      const params = parseDslArgs(args, {
        as: actor(),
        planting: alias(),
        problem: required().allowedValues(...BULK_ACTION_PROBLEMS),
      });

      await bulkActions.actionOfInvalidBodyIsRejectedAsBadRequest(
        await world.actorFor(params.as),
        world.plantingNamed(params.planting),
        params.problem
      );
    },
  };
}
