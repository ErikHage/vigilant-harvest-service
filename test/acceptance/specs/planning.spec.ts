import { afterEach, describe, it } from 'vitest';

import { createAcceptanceDsl } from '../dsl/acceptance-dsl';

describe('planning', () => {
  const { plants, plantings, planning, cleanup, } = createAcceptanceDsl();

  afterEach(cleanup);

  it('plans to start a planting with a lead time', async () => {
    await plants.createPlant('as: gardener', 'plant: tomato');
    await plantings.createPlanting('as: gardener', 'planting: indoors', 'plant: tomato', 'leadTimeWeeks: 6');

    await planning.checkToStart('as: gardener', 'planting: indoors');
  });

  it('plans to plant a planting with no lead time', async () => {
    await plants.createPlant('as: gardener', 'plant: tomato');
    await plantings.createPlanting('as: gardener', 'planting: direct', 'plant: tomato');

    await planning.checkToPlant('as: gardener', 'planting: direct');
  });

  it('plans to plant a planting that has started', async () => {
    await plants.createPlant('as: gardener', 'plant: tomato');
    await plantings.createPlanting('as: gardener', 'planting: indoors', 'plant: tomato', 'leadTimeWeeks: 6');
    await plantings.start('as: gardener', 'planting: indoors', 'numberSown: 4');

    await planning.checkToPlant('as: gardener', 'planting: indoors');
  });

  // what a client needs to know which actions a planned planting allows
  it('plans each planting with its status and the number sown', async () => {
    await plants.createPlant('as: gardener', 'plant: tomato');
    await plantings.createPlanting('as: gardener', 'planting: indoors', 'plant: tomato', 'leadTimeWeeks: 6');
    await plantings.createPlanting('as: gardener', 'planting: direct', 'plant: tomato');
    await plantings.createPlanting('as: gardener', 'planting: started', 'plant: tomato', 'leadTimeWeeks: 6');
    await plantings.start('as: gardener', 'planting: started', 'numberSown: 4');

    await planning.checkPlanned('as: gardener', 'planting: indoors', 'status: CREATED', 'numberSown: none');
    await planning.checkPlanned('as: gardener', 'planting: direct', 'status: CREATED', 'numberSown: none');
    await planning.checkPlanned('as: gardener', 'planting: started', 'status: STARTED', 'numberSown: 4');
  });

  // a test's year has its last frost on May 1 and is planted out on May 15
  it('warns of frost for a planting due in the ground before the last one', async () => {
    await plants.createPlant('as: gardener', 'plant: tomato');
    await plantings.createPlanting('as: gardener', 'planting: indoors', 'plant: tomato', 'leadTimeWeeks: 6', 'targetDay: 04-30');
    await plantings.createPlanting('as: gardener', 'planting: direct', 'plant: tomato', 'targetDay: 04-30');
    await plantings.createPlanting('as: gardener', 'planting: started', 'plant: tomato', 'leadTimeWeeks: 6', 'targetDay: 04-30');
    await plantings.start('as: gardener', 'planting: started', 'numberSown: 4');

    await planning.checkFrostRisk('as: gardener', 'planting: indoors', 'plantingDay: 04-30', 'expect: at risk');
    await planning.checkFrostRisk('as: gardener', 'planting: direct', 'plantingDay: 04-30', 'expect: at risk');
    await planning.checkFrostRisk('as: gardener', 'planting: started', 'plantingDay: 04-30', 'expect: at risk');
  });

  it('gives no frost warning from the day of the last frost on', async () => {
    await plants.createPlant('as: gardener', 'plant: tomato');
    await plantings.createPlanting('as: gardener', 'planting: on-the-day', 'plant: tomato', 'leadTimeWeeks: 6', 'targetDay: 05-01');
    await plantings.createPlanting('as: gardener', 'planting: with-the-year', 'plant: tomato', 'leadTimeWeeks: 6');

    await planning.checkFrostRisk('as: gardener', 'planting: on-the-day', 'plantingDay: 05-01', 'expect: not at risk');
    await planning.checkFrostRisk('as: gardener', 'planting: with-the-year', 'plantingDay: 05-15', 'expect: not at risk');
  });

  it('gives no frost warning for a plant tagged Cold Tolerant', async () => {
    await plants.createPlant('as: gardener', 'plant: kale', 'tags: Heirloom, Cold Tolerant');
    await plantings.createPlanting('as: gardener', 'planting: early', 'plant: kale', 'targetDay: 04-01');

    await planning.checkFrostRisk('as: gardener', 'planting: early', 'plantingDay: 04-01', 'expect: not at risk');
  });

  // a test's year is planted out on May 15, and six weeks before is April 3
  it('plans the day to sow a planting with a lead time, and none for one sown in place', async () => {
    await plants.createPlant('as: gardener', 'plant: tomato');
    await plantings.createPlanting('as: gardener', 'planting: indoors', 'plant: tomato', 'leadTimeWeeks: 6');
    await plantings.createPlanting('as: gardener', 'planting: direct', 'plant: tomato');

    await planning.checkSowingDay('as: gardener', 'planting: indoors', 'sowingDay: 04-03');
    await planning.checkSowingDay('as: gardener', 'planting: direct', 'sowingDay: none');
  });

  it('has the day a started planting was really sown', async () => {
    await plants.createPlant('as: gardener', 'plant: tomato');
    await plantings.createPlanting('as: gardener', 'planting: indoors', 'plant: tomato', 'leadTimeWeeks: 6');
    await plantings.start('as: gardener', 'planting: indoors', 'numberSown: 4', 'sowDay: 03-20');

    await planning.checkSowingDay('as: gardener', 'planting: indoors', 'sowingDay: 03-20');
  });

  it('finds no plan for a year that was never created', async () => {
    await planning.checkUnknownYearIsNotFound('as: gardener');
  });

  it('rejects a year that is not a number', async () => {
    await planning.checkYearMustBeANumber('as: gardener');
  });

  it('plans from the day the app sends as today', async () => {
    await planning.checkCurrentDay('as: gardener', 'today: 2026-03-01', 'day: 60');
  });

  it('counts 29 February in a leap year', async () => {
    await planning.checkCurrentDay('as: gardener', 'today: 2028-03-01', 'day: 61');
  });

  it.each([
    'no today',
    'a today in UTC',
    'a today with a time',
    'a today that does not exist',
  ])('rejects a plan with %s', async problem => {
    await planning.checkInvalidTodayIsRejected('as: gardener', `problem: ${problem}`);
  });
});
