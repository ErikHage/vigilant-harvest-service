import { describe, expect, it } from 'vitest';

import {
  getDirectSowPlanningItems,
  getIndoorSowPlanningItems,
  isAtRiskOfFrost,
  sowingDayOf,
  targetDayOf
} from '../../../../src/services/planning/planning-service';
import { PlanningPlanting } from '../../../../src/services/planning/types';

function aPlanting(overrides: Partial<PlanningPlanting> = {}): PlanningPlanting {
  return {
    plantingId: 'planting-1',
    plantingName: 'row one',
    plantId: 'plant-1',
    plantName: 'tomato',
    currentStatus: 'CREATED',
    plantTags: [],
    ...overrides,
  };
}

describe('targetDayOf', () => {
  it.each([
    [ '2026-05-15', 135, ],
    [ '2028-05-15', 136, ], // after 29 February
    [ '2026-11-01', 305, ], // the autumn clock change
  ])('plants %s on day %i', (targetPlantingDate, day) => {
    expect(targetDayOf(aPlanting({ targetPlantingDate, }), 100)).toBe(day);
  });

  it("falls back to the year's target day when the planting has none", () => {
    expect(targetDayOf(aPlanting(), 100)).toBe(100);
  });
});

describe('isAtRiskOfFrost', () => {
  it.each([
    [ 109, [], true, ],
    [ 110, [], false, ], // the day of the last frost
    [ 111, [], false, ],
    [ 109, [ 'Determinate', ], true, ],
    [ 109, [ 'Determinate', 'Cold Tolerant', ], false, ],
    [ 109, [ ' cold tolerant ', ], false, ], // typed by hand
    [ 109, [ 'Not Cold Tolerant', ], true, ],
  ])('planted on day %i, tagged %j, with the last frost on day 110: %s', (plantingDay, plantTags, atRisk) => {
    expect(isAtRiskOfFrost(aPlanting({ plantTags, }), plantingDay, 110)).toBe(atRisk);
  });
});

describe('sowingDayOf', () => {
  it.each([
    [ '2026-03-20', 2026, 79, ],
    [ '2028-03-20', 2028, 80, ], // after 29 February
    [ '2026-01-01', 2026, 1, ],
    [ '2025-12-31', 2026, 0, ], // sown the winter before
    [ '2025-12-01', 2026, -30, ],
    [ '0999-03-20', 999, 79, ], // a year the service takes
  ])('counts a planting sown on %s, in the plan of %i, as day %i', (sowDate, plantingYear, day) => {
    expect(sowingDayOf(aPlanting({ sowDate, }), plantingYear)).toBe(day);
  });

  it('has none for a planting with no sowing on record', () => {
    expect(sowingDayOf(aPlanting(), 2026)).toBeUndefined();
  });
});

describe('getDirectSowPlanningItems', () => {
  it('plans a planting with no lead time for its target day, counting from today', () => {
    const items = getDirectSowPlanningItems([ aPlanting({ targetPlantingDate: '2026-05-15', }), ], 100, 60, 110);

    expect(items).toEqual([ expect.objectContaining({ plannedActionDay: 135, daysUntilAction: 75, }), ]);
  });

  it("uses the year's target day for a planting without one", () => {
    const items = getDirectSowPlanningItems([ aPlanting(), ], 140, 60, 110);

    expect(items).toEqual([ expect.objectContaining({ plannedActionDay: 140, daysUntilAction: 80, }), ]);
  });

  it('leaves out a planting with a lead time', () => {
    expect(getDirectSowPlanningItems([ aPlanting({ leadTimeDays: 42, }), ], 140, 60, 110)).toEqual([]);
  });
});

describe('getIndoorSowPlanningItems', () => {
  it('plans a planting with a lead time that many days before its target day', () => {
    const items = getIndoorSowPlanningItems([ aPlanting({ targetPlantingDate: '2026-05-15', leadTimeDays: 42, }), ], 100, 60, 110);

    expect(items).toEqual([ expect.objectContaining({ plannedActionDay: 93, daysUntilAction: 33, sowingDay: 93, plantingDay: 135, frostRisk: false, }), ]);
  });

  it('counts a day already past as negative', () => {
    const items = getIndoorSowPlanningItems([ aPlanting({ targetPlantingDate: '2026-03-15', leadTimeDays: 28, }), ], 100, 60, 110);

    expect(items).toEqual([ expect.objectContaining({ plannedActionDay: 46, daysUntilAction: -14, sowingDay: 46, plantingDay: 74, frostRisk: true, }), ]);
  });

  it('leaves out a planting with no lead time', () => {
    expect(getIndoorSowPlanningItems([ aPlanting(), ], 140, 60, 110)).toEqual([]);
  });
});
