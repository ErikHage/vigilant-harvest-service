-- Back to the names the log's own list had, which the app before this filters by. Pruning stays an
-- Action: that list never offered it, so nothing looks for its old name.

UPDATE garden_activity_log
   SET activity_type = 'FERTILIZE',
       date_modified = date_modified
 WHERE activity_type = 'Fertilize';

UPDATE garden_activity_log
   SET activity_type = 'TREAT',
       date_modified = date_modified
 WHERE activity_type = 'Treatment';
