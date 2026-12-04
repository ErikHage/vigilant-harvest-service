import { group, optional, parseDslArgs, required } from '@feral-auth/ts-simple-dsl';

import { actor, alias, outcome } from './params';
import { aMap, aPlot, fixtureName, NewMap } from '../support/fixtures';
import { MAP_PROBLEMS, MapsDriver } from '../drivers/maps-driver';
import { PlotsDriver } from '../drivers/plots-driver';
import { Placement } from '../support/resources';
import { PlannedPlacement, World } from './world';

/**
 * A layout, as a spec writes it: each plot starts a new placement.
 *
 *   'plot: north-bed', 'x: 0', 'y: 0', 'plot: south-bed', 'x: 96', 'y: 0', 'rotated: true'
 *
 * x and y are the plot's top-left corner, in inches from the map's top-left corner. A rotated plot
 * is turned 90 degrees, so its length lies on y.
 */
function plots() {
  return group({
    plot: alias(),
    x: required().asInteger(),
    y: required().asInteger(),
    rotated: optional().asBoolean().withDefault(false),
  }).identifiedBy('plot');
}

/**
 * Which map each plot is on, as a spec writes it: each plot starts a new entry.
 *
 *   'plot: north-bed', 'map: front', 'plot: east-bed', 'map: back'
 */
function placements() {
  return group({
    plot: alias(),
    map: alias(),
  }).identifiedBy('plot');
}

export interface MapsDsl {
  /** `as`, `map`, the alias, optional `lengthInInches` (200) and `widthInInches` (100), then any plots. */
  createMap(...args: string[]): Promise<void>,
  /** `as`, `map`. Asserts a read matches the map and the layout it was last given. */
  checkMap(...args: string[]): Promise<void>,
  /** `as`, `map`. Asserts the list has the map, without its plots. */
  checkListed(...args: string[]): Promise<void>,
  /** `as`. Asserts a read and an update of an id nothing holds are 404s. */
  checkUnknownMapIsNotFound(...args: string[]): Promise<void>,
  /** `as`, `map`, then the plots that replace every plot on it. */
  placePlots(...args: string[]): Promise<void>,
  /** `as`, `map`. Takes every plot off the map. */
  removeAllPlots(...args: string[]): Promise<void>,
  /** `as`, `map`, `lengthInInches`, `widthInInches`. */
  resizeMap(...args: string[]): Promise<void>,
  /** `as`, `map`. */
  clearDescription(...args: string[]): Promise<void>,
  /** `as`, `map`, `overlapping`, the two plots, then the plots to place. */
  checkOverlapIsRejected(...args: string[]): Promise<void>,
  /** `as`, `map`, `outside`, the plot past the edge, then the plots to place. */
  checkPlotPastEdgeIsRejected(...args: string[]): Promise<void>,
  /** `as`, `map`, `plot`, a plot that is on another map. */
  checkPlotOnAnotherMapIsRejected(...args: string[]): Promise<void>,
  /** `as`, `plot`, a plot that is on another map. Asserts no map is made. */
  checkNewMapWithPlotOnAnotherMapIsRejected(...args: string[]): Promise<void>,
  /** `as`, `map`. */
  checkUnknownPlotIsRejected(...args: string[]): Promise<void>,
  /** `as`, `map`, `plot`. Places the plot twice in one request. */
  checkRepeatedPlotIsRejected(...args: string[]): Promise<void>,
  /** `as`, `map`, `lengthInInches`, `widthInInches`, `cutOff`, the plot the new size leaves out. */
  checkShrinkPastPlotIsRejected(...args: string[]): Promise<void>,
  /** `as`, `map`. Asserts a second map under its name is rejected. */
  checkTakenNameIsRejected(...args: string[]): Promise<void>,
  /** `as`, `problem`, one of the driver's MAP_PROBLEMS. */
  checkInvalidMapIsRejected(...args: string[]): Promise<void>,
  /** `as`, `map`, `plot`. Asserts the plot is not on the map. */
  checkNotOnMap(...args: string[]): Promise<void>,
  /** `as`, then each plot and the map it is on. Asserts the list of placements says so. */
  checkPlacements(...args: string[]): Promise<void>,
  /** `as`, `plot`. Asserts the list of placements leaves the plot out. */
  checkNotPlaced(...args: string[]): Promise<void>,
  /** `as`, `map`. Asserts it is gone. */
  deleteMap(...args: string[]): Promise<void>,
  /**
   * `as`, `maps` (at least 2), `plotsEach` (0 or more). Makes the plots one at a time, then sends
   * every map's create at once, each with its own plots in a row. Each map is long enough for one
   * more plot, which updateMapsTogether adds.
   */
  createMapsTogether(...args: string[]): Promise<void>,
  /**
   * `as`, `expect: every one succeeds`. For each map createMapsTogether made, makes one new plot,
   * then sends every map's PATCH at once: each moves its plots down and adds its new plot.
   */
  updateMapsTogether(...args: string[]): Promise<void>,
}

/** Plots in a row along x, 100 inches apart: a plot is 96 long, so neighbors do not touch. */
const PLOT_SPACING = 100;
/** Where updateMapsTogether moves the plots: a plot is 48 wide, and the map 100, so they still fit. */
const MOVED_Y = 52;

export function createMapsDsl(world: World, maps: MapsDriver, plotsDriver: PlotsDriver): MapsDsl {
  const toPlanned = (sent: Array<{ plot: string, x: number, y: number, rotated: boolean }>): PlannedPlacement[] =>
    sent.map(({ plot, x, y, rotated, }) => ({ plot, x, y, rotated, }));

  // each plot as it is now, so a resize since the layout was given is what a read is compared with
  const resolve = (layout: PlannedPlacement[]): Placement[] =>
    layout.map(planned => ({ ...planned, plot: world.plotNamed(planned.plot), }));

  return {
    async createMap(...args: string[]): Promise<void> {
      const params = parseDslArgs(args, {
        as: actor(),
        map: alias(),
        lengthInInches: optional().asInteger(),
        widthInInches: optional().asInteger(),
        plots: plots(),
      });
      const layout = toPlanned(params.plots);
      const input = aMap({
        name: fixtureName(params.map),
        ...(params.lengthInInches === undefined ? {} : { lengthInInches: params.lengthInInches, }),
        ...(params.widthInInches === undefined ? {} : { widthInInches: params.widthInInches, }),
      });

      world.nameMap(params.map, await maps.createMap(await world.actorFor(params.as), input, resolve(layout)), layout);
    },

    async checkMap(...args: string[]): Promise<void> {
      const params = parseDslArgs(args, { as: actor(), map: alias(), });

      await maps.getReturnsMap(await world.actorFor(params.as), world.mapNamed(params.map), resolve(world.layoutOf(params.map)));
    },

    async checkListed(...args: string[]): Promise<void> {
      const params = parseDslArgs(args, { as: actor(), map: alias(), });

      await maps.listIncludesMapWithoutPlots(await world.actorFor(params.as), world.mapNamed(params.map));
    },

    async checkUnknownMapIsNotFound(...args: string[]): Promise<void> {
      const params = parseDslArgs(args, { as: actor(), });

      await maps.getIsNotFoundFor(await world.actorFor(params.as));
    },

    async placePlots(...args: string[]): Promise<void> {
      const params = parseDslArgs(args, { as: actor(), map: alias(), plots: plots().atLeastOne(), });
      const map = world.mapNamed(params.map);
      const layout = toPlanned(params.plots);

      await maps.updateReplacesLayout(await world.actorFor(params.as), map, resolve(layout));
      world.nameMap(params.map, map, layout);
    },

    async removeAllPlots(...args: string[]): Promise<void> {
      const params = parseDslArgs(args, { as: actor(), map: alias(), });
      const map = world.mapNamed(params.map);

      await maps.updateReplacesLayout(await world.actorFor(params.as), map, []);
      world.nameMap(params.map, map, []);
    },

    async resizeMap(...args: string[]): Promise<void> {
      const params = parseDslArgs(args, {
        as: actor(),
        map: alias(),
        lengthInInches: required().asInteger(),
        widthInInches: required().asInteger(),
      });
      const caller = await world.actorFor(params.as);
      const map = world.mapNamed(params.map);

      world.nameMap(
        params.map,
        await maps.updateChangesSize(caller, map, params.lengthInInches, params.widthInInches),
        world.layoutOf(params.map)
      );
    },

    async clearDescription(...args: string[]): Promise<void> {
      const params = parseDslArgs(args, { as: actor(), map: alias(), });
      const caller = await world.actorFor(params.as);

      world.nameMap(params.map, await maps.updateClearsDescription(caller, world.mapNamed(params.map)), world.layoutOf(params.map));
    },

    async checkOverlapIsRejected(...args: string[]): Promise<void> {
      const params = parseDslArgs(args, {
        as: actor(),
        map: alias(),
        overlapping: required().multiple({ separator: ',', }),
        plots: plots().atLeastOne(),
      });
      const [ a, b, ] = params.overlapping;

      if (params.overlapping.length !== 2) {
        throw new Error(`overlapping names two plots, as 'overlapping: north-bed, south-bed' -- got ${params.overlapping.length}`);
      }

      await maps.updateWithOverlapIsRejectedAsBadRequest(
        await world.actorFor(params.as),
        world.mapNamed(params.map),
        resolve(toPlanned(params.plots)),
        [ world.plotNamed(a!), world.plotNamed(b!), ],
        resolve(world.layoutOf(params.map))
      );
    },

    async checkPlotPastEdgeIsRejected(...args: string[]): Promise<void> {
      const params = parseDslArgs(args, { as: actor(), map: alias(), outside: alias(), plots: plots().atLeastOne(), });

      await maps.updateWithPlotPastEdgeIsRejectedAsBadRequest(
        await world.actorFor(params.as),
        world.mapNamed(params.map),
        resolve(toPlanned(params.plots)),
        world.plotNamed(params.outside),
        resolve(world.layoutOf(params.map))
      );
    },

    async checkPlotOnAnotherMapIsRejected(...args: string[]): Promise<void> {
      const params = parseDslArgs(args, { as: actor(), map: alias(), plot: alias(), });

      await maps.updateWithPlotOnAnotherMapIsRejectedAsConflict(
        await world.actorFor(params.as),
        world.mapNamed(params.map),
        world.plotNamed(params.plot),
        resolve(world.layoutOf(params.map))
      );
    },

    async checkNewMapWithPlotOnAnotherMapIsRejected(...args: string[]): Promise<void> {
      const params = parseDslArgs(args, { as: actor(), plot: alias(), });

      await maps.createWithPlotOnAnotherMapIsRejectedAsConflict(
        await world.actorFor(params.as),
        aMap(),
        world.plotNamed(params.plot)
      );
    },

    async checkUnknownPlotIsRejected(...args: string[]): Promise<void> {
      const params = parseDslArgs(args, { as: actor(), map: alias(), });

      await maps.updateWithUnknownPlotIsRejectedAsBadRequest(
        await world.actorFor(params.as),
        world.mapNamed(params.map),
        resolve(world.layoutOf(params.map))
      );
    },

    async checkRepeatedPlotIsRejected(...args: string[]): Promise<void> {
      const params = parseDslArgs(args, { as: actor(), map: alias(), plot: alias(), });

      await maps.updateWithRepeatedPlotIsRejectedAsBadRequest(
        await world.actorFor(params.as),
        world.mapNamed(params.map),
        world.plotNamed(params.plot),
        resolve(world.layoutOf(params.map))
      );
    },

    async checkShrinkPastPlotIsRejected(...args: string[]): Promise<void> {
      const params = parseDslArgs(args, {
        as: actor(),
        map: alias(),
        lengthInInches: required().asInteger(),
        widthInInches: required().asInteger(),
        cutOff: alias(),
      });

      await maps.updateOfSizePastPlotIsRejectedAsBadRequest(
        await world.actorFor(params.as),
        world.mapNamed(params.map),
        params.lengthInInches,
        params.widthInInches,
        world.plotNamed(params.cutOff)
      );
    },

    async checkTakenNameIsRejected(...args: string[]): Promise<void> {
      const params = parseDslArgs(args, { as: actor(), map: alias(), });

      await maps.createOfTakenNameIsRejectedAsBadRequest(await world.actorFor(params.as), world.mapNamed(params.map));
    },

    async checkInvalidMapIsRejected(...args: string[]): Promise<void> {
      const params = parseDslArgs(args, { as: actor(), problem: required().allowedValues(...MAP_PROBLEMS), });

      await maps.saveOfInvalidMapIsRejectedAsBadRequest(await world.actorFor(params.as), aMap(), params.problem);
    },

    async checkNotOnMap(...args: string[]): Promise<void> {
      const params = parseDslArgs(args, { as: actor(), map: alias(), plot: alias(), });

      await maps.getExcludesPlot(await world.actorFor(params.as), world.mapNamed(params.map), world.plotNamed(params.plot));
    },

    async checkPlacements(...args: string[]): Promise<void> {
      const params = parseDslArgs(args, { as: actor(), placements: placements().atLeastOne(), });

      await maps.placementsListIncludes(
        await world.actorFor(params.as),
        params.placements.map(({ plot, map, }) => ({ plot: world.plotNamed(plot), map: world.mapNamed(map), }))
      );
    },

    async checkNotPlaced(...args: string[]): Promise<void> {
      const params = parseDslArgs(args, { as: actor(), plot: alias(), });

      await maps.placementsListExcludesPlot(await world.actorFor(params.as), world.plotNamed(params.plot));
    },

    async deleteMap(...args: string[]): Promise<void> {
      const params = parseDslArgs(args, { as: actor(), map: alias(), });

      await maps.deleteRemovesMap(await world.actorFor(params.as), world.mapNamed(params.map));
    },

    async createMapsTogether(...args: string[]): Promise<void> {
      const params = parseDslArgs(args, { as: actor(), maps: required().asInteger(), plotsEach: required().asInteger(), });

      if (params.maps < 2 || params.plotsEach < 0) {
        throw new Error(`createMapsTogether needs 'maps: 2' or more and 'plotsEach: 0' or more -- got ${params.maps} and ${params.plotsEach}`);
      }

      const caller = await world.actorFor(params.as);
      const batch: Array<{ mapAlias: string, input: NewMap, layout: PlannedPlacement[] }> = [];

      for (let i = 1; i <= params.maps; i++) {
        const layout: PlannedPlacement[] = [];

        for (let j = 0; j < params.plotsEach; j++) {
          const plot = `together-${i}-${j + 1}`;

          world.namePlot(plot, await plotsDriver.createPlot(caller, aPlot({ friendlyName: fixtureName(plot), })));
          layout.push({ plot, x: PLOT_SPACING * j, y: 0, rotated: false, });
        }

        const mapAlias = `together-${i}`;
        const input = aMap({ name: fixtureName(mapAlias), lengthInInches: PLOT_SPACING * (params.plotsEach + 1), widthInInches: 100, });

        batch.push({ mapAlias, input, layout, });
      }

      const created = await maps.createMapsAtOnce(caller, batch.map(({ input, layout, }) => ({ input, layout: resolve(layout), })));

      created.forEach((map, i) => world.nameMap(batch[i]!.mapAlias, map, batch[i]!.layout));
      world.nameMapsTogether(batch.map(({ mapAlias, }) => mapAlias));
    },

    async updateMapsTogether(...args: string[]): Promise<void> {
      const params = parseDslArgs(args, { as: actor(), expect: outcome('every one succeeds'), });
      const caller = await world.actorFor(params.as);
      const together = world.mapsTogether();
      const layouts = new Map<string, PlannedPlacement[]>();

      for (const mapAlias of together) {
        const current = world.layoutOf(mapAlias);
        const added = `${mapAlias}-added`;

        world.namePlot(added, await plotsDriver.createPlot(caller, aPlot({ friendlyName: fixtureName(added), })));
        layouts.set(mapAlias, [
          ...current.map(placement => ({ ...placement, y: MOVED_Y, })),
          { plot: added, x: PLOT_SPACING * current.length, y: 0, rotated: false, },
        ]);
      }

      await maps.updatesAtOnceReplaceLayouts(
        caller,
        together.map(mapAlias => ({ map: world.mapNamed(mapAlias), layout: resolve(layouts.get(mapAlias)!), }))
      );

      for (const mapAlias of together) {
        world.nameMap(mapAlias, world.mapNamed(mapAlias), layouts.get(mapAlias)!);
      }
    },
  };
}
