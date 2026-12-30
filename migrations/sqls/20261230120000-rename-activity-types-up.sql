-- The activity log and the schedules now use one list of activity types, with the schedules' names.
-- This renames the types in older log entries to match. Pruning was a type of its own in the log; in
-- the list it's an Action, so its name moves to the subtype, where the entry has none.
--
-- The comparisons ignore case, so an entry in any other case gets the list's spelling too. A type
-- that isn't named here is left as it is.
--
-- Setting date_modified to itself keeps its ON UPDATE CURRENT_TIMESTAMP from firing.

UPDATE garden_activity_log
   SET activity_type = 'Fertilize',
       date_modified = date_modified
 WHERE activity_type = 'FERTILIZE';

UPDATE garden_activity_log
   SET activity_type = 'Treatment',
       date_modified = date_modified
 WHERE activity_type = 'TREAT';

UPDATE garden_activity_log
   SET activity_type = 'Action',
       sub_type = 'Prune',
       date_modified = date_modified
 WHERE activity_type = 'PRUNE'
   AND sub_type IS NULL;
