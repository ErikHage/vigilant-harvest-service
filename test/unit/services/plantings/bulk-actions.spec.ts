import { describe, expect, it } from 'vitest';

import { planBulkAction } from '../../../../src/services/plantings/bulk-actions';
import { BulkActionRequest, LockedPlanting } from '../../../../src/services/plantings/types';

/** A STARTED planting. From before a START needed a number, it may have none, or 0. */
const started = (numberSown?: number | null): LockedPlanting =>
  ({ plantingId: 'p-1', name: 'Row one', currentStatus: 'STARTED', numberSown: numberSown as number | undefined, });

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
