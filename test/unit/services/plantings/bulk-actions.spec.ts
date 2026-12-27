import { describe, expect, it } from 'vitest';

import { planBulkAction } from '../../../../src/services/plantings/bulk-actions';
import { BulkActionRequest, LockedPlanting } from '../../../../src/services/plantings/types';

/** A STARTED planting. From before a START needed a number, it may have none, or 0. */
const started = (numberSown?: number | null): LockedPlanting =>
  ({
    plantingId: 'p-1', name: 'Row one', currentStatus: 'STARTED', numberSown: numberSown as number | undefined,
    plantingYear: 2026, yearTargetPlantingDate: '2026-05-15',
  });

const plant = (number?: number): BulkActionRequest => ({
  actionType: 'PLANT', comment: '', plotId: 'a-plot', transplantDate: '2026-05-20', plantings: [ { plantingId: 'p-1', number, }, ],
});

// The acceptance suite covers the rest: through the API, a started planting always has a number
describe('planning a bulk PLANT of a started planting with none sown on record', () => {
  it.each([ 0, null, undefined, ])('refuses it with no number, when %s is recorded', recorded => {
    expect(() => planBulkAction(plant(), [ started(recorded), ])).toThrow('"Row one" needs numberTransplanted');
  });

  it.each([ 0, null, undefined, ])('plants the number given, when %s is recorded', recorded => {
    expect(planBulkAction(plant(5), [ started(recorded), ])[0]!.update).toMatchObject({ status: 'PLANTED', numberTransplanted: 5, });
  });

  it('plants all that were sown, when some are', () => {
    expect(planBulkAction(plant(), [ started(12), ])[0]!.update).toMatchObject({ numberTransplanted: 12, });
  });
});

describe('planning a bulk RESCHEDULE', () => {
  const due = (targetPlantingDate?: string): LockedPlanting => ({
    plantingId: 'p-1', name: 'Row one', currentStatus: 'CREATED', plantingYear: 2026, targetPlantingDate, yearTargetPlantingDate: '2026-05-15',
  });
  const reschedule = (to: { targetPlantingDate?: string, shiftWeeks?: number }): BulkActionRequest =>
    ({ actionType: 'RESCHEDULE', comment: '', plantings: [ { plantingId: 'p-1', }, ], ...to, });

  it.each([
    [ { shiftWeeks: 2, }, '2026-12-18', '2027-01-01', ],
    [ { shiftWeeks: -1, }, '2026-01-07', '2025-12-31', ],
    [ { targetPlantingDate: '2027-05-01', }, '2026-05-01', '2027-05-01', ],
  ])('refuses %j of a planting due on %s', (to, from, reached) => {
    expect(() => planBulkAction(reschedule(to), [ due(from), ]))
      .toThrow(`"Row one" would be due on ${reached}, outside its year, 2026`);
  });

  it.each([
    [ { shiftWeeks: 2, }, '2026-12-17', '2026-12-31', ],
    [ { shiftWeeks: -1, }, '2026-01-08', '2026-01-01', ],
  ])('allows %j as far as the ends of the year', (to, from, reached) => {
    expect(planBulkAction(reschedule(to), [ due(from), ])[0]!.update).toEqual({ status: 'CREATED', targetPlantingDate: reached, });
  });
});
