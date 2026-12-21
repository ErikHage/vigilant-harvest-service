-- Back to one set of maps for every year. Only the latest year's maps can be kept: a plot can be
-- on one map in each year, and a map name can be in many years, and neither fits the old keys.
-- Every map of an earlier year is deleted, with its placements. Placements lose their own size,
-- and are drawn at their plot's size again.

DELETE m FROM maps m
  JOIN (SELECT MAX(planting_year) AS latest_year FROM maps) l
 WHERE m.planting_year < l.latest_year;

ALTER TABLE map_plots
  DROP FOREIGN KEY fk_map_plots_maps;

ALTER TABLE map_plots
  DROP PRIMARY KEY,
  ADD PRIMARY KEY ( plot_id ),
  DROP INDEX idx_map_plots_map_year,
  ADD INDEX idx_map_plots_map_id ( map_id ),
  DROP COLUMN planting_year,
  DROP COLUMN length_in_inches,
  DROP COLUMN width_in_inches;

ALTER TABLE map_plots
  ADD CONSTRAINT fk_map_plots_maps
    FOREIGN KEY ( map_id ) REFERENCES maps ( map_id ) ON DELETE CASCADE;

ALTER TABLE maps
  DROP FOREIGN KEY fk_maps_planting_years;

ALTER TABLE maps
  DROP INDEX uk_maps_id_year,
  DROP INDEX uk_maps_year_name,
  ADD UNIQUE KEY uk_maps_name ( name ),
  DROP COLUMN planting_year;
