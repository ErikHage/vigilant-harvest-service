/* A map belongs to one planting year, and a placement keeps the plot's size it was placed at.

   The garden is rearranged between years, and each year's maps are kept as a record. A new year
   can copy the maps of the year before, so the same map name can be in many years, but only once
   in each. A plot is on one map at most in each year, so map_plots is keyed by plot and year.

   A placement's length and width are the plot's own extents, before any turn, as they were when
   it was placed. Resizing a plot changes its placement in the latest year only, so an earlier
   year's map keeps the beds as they were.

   Every map already here goes to the latest planting year. The migration's JS refuses to run when
   there are maps and no planting year. Each placement takes its plot's current size. */

ALTER TABLE maps
  ADD COLUMN planting_year INTEGER NULL AFTER map_id;

UPDATE maps
   SET planting_year = (SELECT MAX(planting_year) FROM planting_years),
       date_modified = date_modified;

ALTER TABLE maps
  MODIFY COLUMN planting_year INTEGER NOT NULL,
  DROP INDEX uk_maps_name,
  ADD UNIQUE KEY uk_maps_year_name ( planting_year, name ),
  -- the target of map_plots' foreign key, which names the year as well as the map
  ADD UNIQUE KEY uk_maps_id_year ( map_id, planting_year ),
  -- no cascade: a year with maps is refused delete, as a year in use is
  ADD CONSTRAINT fk_maps_planting_years
    FOREIGN KEY ( planting_year ) REFERENCES planting_years ( planting_year );

ALTER TABLE map_plots
  ADD COLUMN planting_year    INTEGER NULL AFTER map_id,
  ADD COLUMN length_in_inches INTEGER NULL AFTER rotated,
  ADD COLUMN width_in_inches  INTEGER NULL AFTER length_in_inches;

UPDATE map_plots mp
  JOIN maps m ON m.map_id = mp.map_id
  JOIN plots p ON p.plot_id = mp.plot_id
   SET mp.planting_year = m.planting_year,
       mp.length_in_inches = p.length_in_inches,
       mp.width_in_inches = p.width_in_inches,
       mp.date_modified = mp.date_modified;

ALTER TABLE map_plots
  DROP FOREIGN KEY fk_map_plots_maps;

ALTER TABLE map_plots
  MODIFY COLUMN planting_year    INTEGER NOT NULL,
  MODIFY COLUMN length_in_inches INTEGER NOT NULL,
  MODIFY COLUMN width_in_inches  INTEGER NOT NULL,
  DROP PRIMARY KEY,
  ADD PRIMARY KEY ( plot_id, planting_year ),
  DROP INDEX idx_map_plots_map_id,
  ADD INDEX idx_map_plots_map_year ( map_id, planting_year );

-- the year must be the map's: a placement can't name one map and another map's year
ALTER TABLE map_plots
  ADD CONSTRAINT fk_map_plots_maps
    FOREIGN KEY ( map_id, planting_year ) REFERENCES maps ( map_id, planting_year ) ON DELETE CASCADE;
