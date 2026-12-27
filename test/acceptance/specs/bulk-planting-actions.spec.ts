import { afterEach, beforeEach, describe, it } from 'vitest';

import { createAcceptanceDsl } from '../dsl/acceptance-dsl';

// One action on several plantings, all of them or none. Every step that expects a rejection also
// checks that not one of the plantings it names has changed.
describe('bulk planting actions', () => {
  const { plants, plots, plantings, bulkActions, cleanup, } = createAcceptanceDsl();

  beforeEach(async () => {
    await plants.createPlant('as: gardener', 'plant: tomato');
    await plots.createPlot('as: gardener', 'plot: north-bed');
    await plantings.createPlanting('as: gardener', 'planting: row-one', 'plant: tomato');
    await plantings.createPlanting('as: gardener', 'planting: row-two', 'plant: tomato');
  });

  afterEach(cleanup);

  it('starts plantings on one day, each with its own number sown', async () => {
    await bulkActions.start('as: gardener', 'sowDate: 2026-03-04', 'comment: under lights',
      'planting: row-one', 'numberSown: 6', 'planting: row-two', 'numberSown: 12');

    await plantings.checkStatus('as: gardener', 'planting: row-one', 'status: STARTED');
    await plantings.checkNumberSown('as: gardener', 'planting: row-one', 'numberSown: 6');
    await plantings.checkDates('as: gardener', 'planting: row-one', 'sowDate: 2026-03-04');
    await bulkActions.checkLatestHistory('as: gardener', 'planting: row-one', 'status: STARTED', 'comment: under lights');

    await plantings.checkStatus('as: gardener', 'planting: row-two', 'status: STARTED');
    await plantings.checkNumberSown('as: gardener', 'planting: row-two', 'numberSown: 12');
    await plantings.checkDates('as: gardener', 'planting: row-two', 'sowDate: 2026-03-04');
    await bulkActions.checkLatestHistory('as: gardener', 'planting: row-two', 'status: STARTED', 'comment: under lights');
  });

  it('plants all that were sown of each, and splits nothing off', async () => {
    await plantings.start('as: gardener', 'planting: row-one', 'numberSown: 6');
    await plantings.start('as: gardener', 'planting: row-two', 'numberSown: 12');

    await bulkActions.plant('as: gardener', 'plot: north-bed', 'transplantDate: 2026-05-22', 'comment: after the rain',
      'planting: row-one', 'planting: row-two');

    await bulkActions.checkPlantedOut('as: gardener', 'planting: row-one', 'plot: north-bed', 'numberTransplanted: 6');
    await plantings.checkDates('as: gardener', 'planting: row-one', 'transplantDate: 2026-05-22');
    await bulkActions.checkLatestHistory('as: gardener', 'planting: row-one', 'status: PLANTED', 'comment: after the rain');
    await bulkActions.checkPlantedOut('as: gardener', 'planting: row-two', 'plot: north-bed', 'numberTransplanted: 12');
    await plantings.checkDates('as: gardener', 'planting: row-two', 'transplantDate: 2026-05-22');
    await bulkActions.checkLatestHistory('as: gardener', 'planting: row-two', 'status: PLANTED', 'comment: after the rain');
    await bulkActions.checkYearHoldsOnly('as: gardener', 'planting: row-one', 'planting: row-two');
  });

  // a recorded 0 is none too, but only the unit suite can make one
  it('plants the number given for a planting never started', async () => {
    await bulkActions.plant('as: gardener', 'plot: north-bed',
      'planting: row-one', 'numberTransplanted: 3', 'planting: row-two', 'numberTransplanted: 5');

    await bulkActions.checkPlantedOut('as: gardener', 'planting: row-one', 'plot: north-bed', 'numberTransplanted: 3');
    await bulkActions.checkPlantedOut('as: gardener', 'planting: row-two', 'plot: north-bed', 'numberTransplanted: 5');
  });

  it('retires plantings', async () => {
    await plantings.start('as: gardener', 'planting: row-one', 'numberSown: 6');
    await plantings.start('as: gardener', 'planting: row-two', 'numberSown: 12');

    await bulkActions.retire('as: gardener', 'comment: damping off', 'planting: row-one', 'planting: row-two');

    await bulkActions.checkLatestHistory('as: gardener', 'planting: row-one', 'status: RETIRED', 'comment: damping off');
    await plantings.checkStatus('as: gardener', 'planting: row-one', 'status: RETIRED');
    await bulkActions.checkLatestHistory('as: gardener', 'planting: row-two', 'status: RETIRED', 'comment: damping off');
    await plantings.checkStatus('as: gardener', 'planting: row-two', 'status: RETIRED');
  });

  it('comments on plantings without changing their status', async () => {
    await plantings.start('as: gardener', 'planting: row-two', 'numberSown: 12');

    await bulkActions.comment('as: gardener', 'comment: fed today', 'planting: row-one', 'planting: row-two');

    await bulkActions.checkLatestHistory('as: gardener', 'planting: row-one', 'status: COMMENT', 'comment: fed today');
    await plantings.checkStatus('as: gardener', 'planting: row-one', 'status: CREATED');
    await bulkActions.checkLatestHistory('as: gardener', 'planting: row-two', 'status: COMMENT', 'comment: fed today');
    await plantings.checkStatus('as: gardener', 'planting: row-two', 'status: STARTED');
  });

  // a test's year is planted out on May 15, the day of a planting with none of its own
  it('reschedules plantings to one day', async () => {
    await plantings.createPlanting('as: gardener', 'planting: early', 'plant: tomato', 'targetDay: 05-01');
    await plantings.start('as: gardener', 'planting: early', 'numberSown: 6');

    await bulkActions.rescheduleTo('as: gardener', 'day: 06-10', 'comment: cold spring', 'planting: early', 'planting: row-one');

    await bulkActions.checkRescheduled('as: gardener', 'planting: early', 'from: 05-01', 'to: 06-10', 'comment: cold spring');
    await plantings.checkStatus('as: gardener', 'planting: early', 'status: STARTED');
    await bulkActions.checkRescheduled('as: gardener', 'planting: row-one', 'from: 05-15', 'to: 06-10', 'comment: cold spring');
    await plantings.checkStatus('as: gardener', 'planting: row-one', 'status: CREATED');
  });

  it('shifts plantings by weeks, each from its own day, or its year\'s', async () => {
    await plantings.createPlanting('as: gardener', 'planting: early', 'plant: tomato', 'targetDay: 04-24');

    await bulkActions.shift('as: gardener', 'weeks: 2', 'planting: early', 'planting: row-one');
    await bulkActions.checkRescheduled('as: gardener', 'planting: early', 'from: 04-24', 'to: 05-08');
    await bulkActions.checkRescheduled('as: gardener', 'planting: row-one', 'from: 05-15', 'to: 05-29');

    await bulkActions.shift('as: gardener', 'weeks: -3', 'planting: early', 'planting: row-one');
    await bulkActions.checkRescheduled('as: gardener', 'planting: early', 'from: 05-08', 'to: 04-17');
    await bulkActions.checkRescheduled('as: gardener', 'planting: row-one', 'from: 05-29', 'to: 05-08');
  });

  it('reschedules nothing when a planting is in the ground', async () => {
    await plantings.plant('as: gardener', 'planting: row-two', 'plot: north-bed', 'numberTransplanted: 4');

    await bulkActions.checkRejected('as: gardener', 'action: RESCHEDULE', 'because: is PLANTED', 'blames: row-two',
      'planting: row-one', 'planting: row-two');
  });

  // the plan counts days within its own year
  it('reschedules nothing when a planting would leave its year', async () => {
    await plantings.createPlanting('as: gardener', 'planting: late', 'plant: tomato', 'targetDay: 12-20');

    await bulkActions.checkRejected('as: gardener', 'action: RESCHEDULE', 'because: would be due on', 'blames: late',
      'weeks: 2', 'planting: row-one', 'planting: late');
  });

  it('changes nothing when one status does not allow the action, and names each that does not', async () => {
    await plantings.createPlanting('as: gardener', 'planting: row-three', 'plant: tomato');
    await plantings.start('as: gardener', 'planting: row-two', 'numberSown: 12');

    await bulkActions.checkRejected('as: gardener', 'action: RETIRE', 'because: is CREATED', 'blames: row-one, row-three',
      'planting: row-one', 'planting: row-two', 'planting: row-three');
    await bulkActions.checkRejected('as: gardener', 'action: START', 'because: is STARTED', 'blames: row-two',
      'planting: row-one', 'number: 6', 'planting: row-two', 'number: 12');
  });

  it('changes nothing when a planting would be left with no number', async () => {
    await bulkActions.checkRejected('as: gardener', 'action: START', 'because: needs numberSown', 'blames: row-one',
      'planting: row-one');
    await bulkActions.checkRejected('as: gardener', 'action: PLANT', 'because: needs numberTransplanted', 'blames: row-one, row-two',
      'planting: row-one', 'planting: row-two');
  });

  it('changes nothing when a number is not all that were sown', async () => {
    await plantings.start('as: gardener', 'planting: row-one', 'numberSown: 6');
    await plantings.start('as: gardener', 'planting: row-two', 'numberSown: 12');

    await bulkActions.checkRejected('as: gardener', 'action: PLANT', 'because: has 12 sown, not 5', 'blames: row-two',
      'planting: row-one', 'number: 6', 'planting: row-two', 'number: 5');
  });

  // the second waits for the first's rows, then finds them STARTED
  it('starts plantings once when the same start is sent twice at once', async () => {
    await bulkActions.checkStartedOnceWhenSentTwice('as: gardener', 'planting: row-one', 'planting: row-two');

    await plantings.checkHistory('as: gardener', 'planting: row-one', 'entries: 2');
    await plantings.checkHistory('as: gardener', 'planting: row-two', 'entries: 2');
  });

  it('changes nothing when a planting does not exist', async () => {
    await bulkActions.checkUnknownPlantingIsRejected('as: gardener', 'planting: row-one', 'planting: row-two');
  });

  it('changes nothing when the plot does not exist', async () => {
    await plantings.start('as: gardener', 'planting: row-one', 'numberSown: 6');

    await bulkActions.checkUnknownPlotIsRejected('as: gardener', 'planting: row-one');
  });

  it('rejects a caller with no token', async () => {
    await bulkActions.checkAnonymousIsRejected('as: anonymous', 'planting: row-one');
  });

  it.each([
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
  ])('rejects %s', async problem => {
    await bulkActions.checkInvalidActionIsRejected('as: gardener', 'planting: row-one', `problem: ${problem}`);
  });
});
