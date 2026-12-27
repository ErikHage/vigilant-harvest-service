export default {
  plantings: {
    statuses: {
      created: 'CREATED',
      started: 'STARTED',
      planted: 'PLANTED',
      retired: 'RETIRED',
    },
    actionTypes: {
      comment: 'COMMENT',
      start: 'START',
      plant: 'PLANT',
      split: 'SPLIT',
      delete: 'DELETE',
      retire: 'RETIRE',
    },
    // only a bulk action takes these: for one planting, an update does the same
    bulkOnlyActionTypes: {
      reschedule: 'RESCHEDULE',
    },
  },
};
