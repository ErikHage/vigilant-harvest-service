const allScheduleFields = 'activity_schedule_id, name, description';

const allScheduleItemFields = 'activity_schedule_id, entry_id, activity_type, sub_type, recurrence_rule, start_date, start_date_year_offset, end_date, end_date_year_offset, notes';

const schedules = {
  list:
    `SELECT ${allScheduleFields} ` +
    '  FROM activity_schedules ',

  getById:
    `SELECT ${allScheduleFields} ` +
    '  FROM activity_schedules ' +
    ' WHERE activity_schedule_id = :activityScheduleId',

  // activity_schedule_items and plants_activity_schedules cascade on delete
  delete:
    'DELETE FROM activity_schedules WHERE activity_schedule_id = :activityScheduleId',
};

const scheduleItems = {
  getByEntryId:
    `SELECT ${allScheduleItemFields} ` +
    '  FROM activity_schedule_items ' +
    ' WHERE entry_id = :entryId',

  getByActivityScheduleId:
    `SELECT ${allScheduleItemFields} ` +
    '  FROM activity_schedule_items ' +
    ' WHERE activity_schedule_id = :activityScheduleId',

  countOnSchedule:
    'SELECT COUNT(*) AS count ' +
    '  FROM activity_schedule_items ' +
    ' WHERE activity_schedule_id = :activityScheduleId ' +
    '   AND entry_id = :entryId',

  delete:
    'DELETE ' +
    '  FROM activity_schedule_items ' +
    ' WHERE activity_schedule_id = :activityScheduleId ' +
    '   AND entry_id = :entryId',
};

export default {
  schedules,
  scheduleItems,
}
