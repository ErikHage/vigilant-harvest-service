/* A map of the garden, and where each plot sits on it.

   Coordinates are integer inches from the map's top-left (northwest) corner: x goes east, y goes
   south. Length is always the x extent and width the y extent. A placement's x/y is the plot's
   top-left corner, and rotated turns the plot 90 degrees, so its length lies on y.

   plot_id is the primary key of map_plots, so a plot is on one map at most. A placement belongs
   to both its map and its plot, so deleting either one deletes it. */

CREATE TABLE IF NOT EXISTS maps (
  map_id           VARCHAR(36) NOT NULL,
  name             VARCHAR(255) NOT NULL,
  description      TEXT,
  length_in_inches INTEGER NOT NULL,
  width_in_inches  INTEGER NOT NULL,
  date_created     TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL,
  date_modified    TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP NOT NULL,

  PRIMARY KEY ( map_id ),
  UNIQUE KEY uk_maps_name ( name )
);

CREATE TABLE IF NOT EXISTS map_plots (
  plot_id       VARCHAR(36) NOT NULL,
  map_id        VARCHAR(36) NOT NULL,
  x             INTEGER NOT NULL,
  y             INTEGER NOT NULL,
  rotated       TINYINT(1) DEFAULT 0 NOT NULL,
  date_created  TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL,
  date_modified TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP NOT NULL,

  PRIMARY KEY ( plot_id ),
  INDEX idx_map_plots_map_id ( map_id ),
  CONSTRAINT fk_map_plots_plots
    FOREIGN KEY ( plot_id ) REFERENCES plots ( plot_id ) ON DELETE CASCADE,
  CONSTRAINT fk_map_plots_maps
    FOREIGN KEY ( map_id ) REFERENCES maps ( map_id ) ON DELETE CASCADE
);
