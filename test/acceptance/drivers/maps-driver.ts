import { Actor } from '../support/actors';
import {
  expectBodyToContain,
  expectBodyToHaveKeys,
  expectEntriesToMatch,
  expectEveryStatus,
  expectListEntries,
  expectRejection,
  expectStatus,
  expectThat
} from './assertions';
import { NewMap, withoutField } from '../support/fixtures';
import { ApiResponse, HttpClient } from '../support/http-client';
import { CreatedMap, CreatedPlot, Placement, ResourceRegistry } from '../support/resources';
import { status } from '../support/status-codes';

/** Ways a map request can be wrong before any plot is looked up. Each is a test of its own. */
export const MAP_PROBLEMS = [
  'no planting year',
  'a planting year that does not exist',
  'no name',
  'a length of 0',
  'a width that is not a whole number',
  'plots that are not a list',
  'a plot with no plotId',
  'a plot with a negative x',
  'a rotated that is not true or false',
] as const;

export type MapProblem = (typeof MAP_PROBLEMS)[number];

// a request is checked before any plot is looked up, so these plot ids need not exist
const somePlot = { plotId: 'no-such-plot', x: 0, y: 0, };

/** A year below the test range, which no test makes; real years are far below it too. */
const NO_SUCH_YEAR = 8999;

const invalidMaps: Record<MapProblem, { body: (good: NewMap) => object, reason: string }> = {
  'no planting year': { body: good => withoutField(good, 'plantingYear'), reason: 'plantingYear is required', },
  'a planting year that does not exist': {
    body: good => ({ ...good, plantingYear: NO_SUCH_YEAR, }),
    reason: `No planting year ${NO_SUCH_YEAR}`,
  },
  'no name': { body: good => withoutField(good, 'name'), reason: 'name is required', },
  'a length of 0': { body: good => ({ ...good, lengthInInches: 0, }), reason: 'lengthInInches must be at least 1', },
  'a width that is not a whole number': {
    body: good => ({ ...good, widthInInches: 12.5, }),
    reason: 'widthInInches must be an integer',
  },
  'plots that are not a list': { body: good => ({ ...good, plots: somePlot, }), reason: 'plots must be a list', },
  'a plot with no plotId': {
    body: good => ({ ...good, plots: [ withoutField(somePlot, 'plotId'), ], }),
    reason: 'plots[0].plotId is required',
  },
  'a plot with a negative x': {
    body: good => ({ ...good, plots: [ { ...somePlot, x: -1, }, ], }),
    reason: 'plots[0].x must be at least 0',
  },
  'a rotated that is not true or false': {
    body: good => ({ ...good, plots: [ { ...somePlot, rotated: 'yes', }, ], }),
    reason: 'plots[0].rotated must be true or false',
  },
};

export interface MapsDriver {
  /** Creates the map with these plots on it, and asserts it answers them. */
  createMap(caller: Actor, input: NewMap, layout: Placement[]): Promise<CreatedMap>,
  getReturnsMap(caller: Actor, map: CreatedMap, layout: Placement[]): Promise<void>,
  /**
   * Sends every create at once, so their transactions run side by side. Each must answer 201 with
   * its plots, and a re-read of each must show them.
   */
  createMapsAtOnce(caller: Actor, maps: Array<{ input: NewMap, layout: Placement[] }>): Promise<CreatedMap[]>,
  /** Sends every PATCH at once. Each must answer 200 with its new plots, and a re-read of each must show them. */
  updatesAtOnceReplaceLayouts(caller: Actor, updates: Array<{ map: CreatedMap, layout: Placement[] }>): Promise<void>,
  getIsNotFoundFor(caller: Actor): Promise<void>,
  /** The list of the map's year has the map's own fields, and no plots. */
  listIncludesMapWithoutPlots(caller: Actor, map: CreatedMap): Promise<void>,
  /** The list of another year leaves the map out. */
  listOfYearExcludesMap(caller: Actor, plantingYear: number, map: CreatedMap): Promise<void>,
  /** The year has no maps. */
  listOfYearIsEmpty(caller: Actor, plantingYear: number): Promise<void>,
  /**
   * The copies a new year was given: one for each of `sources`, found by name in the year, with a
   * new id and the source's description and size. Each is filed for teardown, and so is anything
   * else the year holds, before anything is asserted.
   */
  copiesInYear(caller: Actor, plantingYear: number, sources: CreatedMap[]): Promise<CreatedMap[]>,
  /** A list of maps, and a list of placements, without `?plantingYear=`. */
  listWithoutYearIsRejectedAsBadRequest(caller: Actor): Promise<void>,
  /** A PATCH that sends a year; the map stays in its own. */
  updateOfYearIsRejectedAsBadRequest(caller: Actor, map: CreatedMap): Promise<void>,
  /** A PATCH with these plots, which replace every plot on the map. */
  updateReplacesLayout(caller: Actor, map: CreatedMap, layout: Placement[]): Promise<void>,
  updateChangesSize(caller: Actor, map: CreatedMap, lengthInInches: number, widthInInches: number): Promise<CreatedMap>,
  updateChangesName(caller: Actor, map: CreatedMap, name: string): Promise<CreatedMap>,
  updateClearsDescription(caller: Actor, map: CreatedMap): Promise<CreatedMap>,
  /** Rejected, the reason names both plots, and the map keeps `current`. */
  updateWithOverlapIsRejectedAsBadRequest(
    caller: Actor, map: CreatedMap, layout: Placement[], overlapping: [ CreatedPlot, CreatedPlot ], current: Placement[]
  ): Promise<void>,
  /** Rejected, the reason names the plot, and the map keeps `current`. */
  updateWithPlotPastEdgeIsRejectedAsBadRequest(
    caller: Actor, map: CreatedMap, layout: Placement[], outside: CreatedPlot, current: Placement[]
  ): Promise<void>,
  updateWithPlotOnAnotherMapIsRejectedAsConflict(caller: Actor, map: CreatedMap, plot: CreatedPlot, current: Placement[]): Promise<void>,
  /** Rejected, and no map is made under the name. */
  createWithPlotOnAnotherMapIsRejectedAsConflict(caller: Actor, input: NewMap, plot: CreatedPlot): Promise<void>,
  updateWithUnknownPlotIsRejectedAsBadRequest(caller: Actor, map: CreatedMap, current: Placement[]): Promise<void>,
  updateWithRepeatedPlotIsRejectedAsBadRequest(caller: Actor, map: CreatedMap, plot: CreatedPlot, current: Placement[]): Promise<void>,
  /** Rejected, the reason names the plot cut off, and the map keeps its size. */
  updateOfSizePastPlotIsRejectedAsBadRequest(
    caller: Actor, map: CreatedMap, lengthInInches: number, widthInInches: number, cutOff: CreatedPlot
  ): Promise<void>,
  /** Rejected, and nothing is made. */
  createOfTakenNameIsRejectedAsBadRequest(caller: Actor, map: CreatedMap): Promise<void>,
  /** Rejected, and the map keeps its name and `current`. */
  renameToTakenNameIsRejectedAsBadRequest(caller: Actor, map: CreatedMap, taken: CreatedMap, current: Placement[]): Promise<void>,
  saveOfInvalidMapIsRejectedAsBadRequest(caller: Actor, good: NewMap, problem: MapProblem): Promise<void>,
  getExcludesPlot(caller: Actor, map: CreatedMap, plot: CreatedPlot): Promise<void>,
  /**
   * The year's list of placements has each plot with its map, and once only. Only these plots are
   * checked, since the data is live. Their entries come in the list's order.
   */
  placementsListIncludes(caller: Actor, plantingYear: number, expected: Array<{ plot: CreatedPlot, map: CreatedMap }>): Promise<void>,
  placementsListExcludesPlot(caller: Actor, plantingYear: number, plot: CreatedPlot): Promise<void>,
  deleteRemovesMap(caller: Actor, map: CreatedMap): Promise<void>,
}

export function createMapsDriver(client: HttpClient, registry: ResourceRegistry): MapsDriver {
  const as = (caller: Actor): HttpClient => client.withToken(caller.token);

  const fieldsOf = (map: CreatedMap): Record<string, unknown> => ({
    mapId: map.mapId,
    plantingYear: map.plantingYear,
    name: map.name,
    description: map.description,
    lengthInInches: map.lengthInInches,
    widthInInches: map.widthInInches,
  });

  const plotsBody = (layout: Placement[]): object[] =>
    layout.map(placement => ({ plotId: placement.plot.plotId, x: placement.x, y: placement.y, rotated: placement.rotated, }));

  /**
   * What the service answers for each plot, in its order (by friendly name). Restated here rather
   * than imported: a rotated plot's length lies on y, so its extents swap.
   */
  const expectedPlots = (layout: Placement[]): Record<string, unknown>[] =>
    [ ...layout, ]
      .sort((a, b) => a.plot.friendlyName.localeCompare(b.plot.friendlyName))
      .map(({ plot, x, y, rotated, }) => ({
        plotId: plot.plotId,
        friendlyName: plot.friendlyName,
        plotType: plot.plotType,
        x,
        y,
        rotated,
        lengthOnMap: rotated ? plot.widthInInches : plot.lengthInInches,
        widthOnMap: rotated ? plot.lengthInInches : plot.widthInInches,
      }));

  function expectLayout(response: ApiResponse, layout: Placement[], what: string): void {
    expectBodyToHaveKeys(response, [ 'plots', ], what);
    expectEntriesToMatch((response.body as { plots: Record<string, unknown>[] }).plots, expectedPlots(layout), response, what);
  }

  async function expectUnchanged(caller: Actor, map: CreatedMap, current: Placement[], what: string): Promise<void> {
    const response = await as(caller).get(`/maps/${map.mapId}`);

    expectStatus(response, status.OK, `${what}: re-reading the map`);
    expectBodyToContain(response, fieldsOf(map), `${what}: re-reading the map`);
    expectLayout(response, current, `${what}: re-reading the map`);
  }

  /**
   * The list of placements' order, restated rather than imported: by map name, then by plot id.
   * The service sorts in MySQL's collation, which ignores case. Fixture names and plot ids are
   * lower case, so a plain comparison agrees with it for a spec's own entries.
   */
  const byListOrder = (a: { plot: CreatedPlot, map: CreatedMap }, b: { plot: CreatedPlot, map: CreatedMap }): number => {
    const compare = (x: string, y: string): number => Number(x > y) - Number(x < y);
    return compare(a.map.name, b.map.name) || compare(a.plot.plotId, b.plot.plotId);
  };

  /** Files a map for teardown if a request made one, before anything asserts on it. */
  function registerIfCreated(response: ApiResponse, label: string): void {
    if (response.status === status.CREATED) {
      registry.register({ kind: 'map', path: `/maps/${(response.body as { mapId: string }).mapId}`, label, });
    }
  }

  /** Each of `reasons` is a part of the message with no quote in it, since the raw body escapes quotes. */
  async function updateIsRejected(
    caller: Actor, map: CreatedMap, body: object, expected: number, reasons: string[], current: Placement[], what: string
  ): Promise<void> {
    const response = await as(caller).patch(`/maps/${map.mapId}`, body);

    for (const reason of reasons) {
      expectRejection(response, expected, reason, what);
    }
    await expectUnchanged(caller, map, current, what);
  }

  return {
    async createMap(caller: Actor, input: NewMap, layout: Placement[]): Promise<CreatedMap> {
      const what = `creating map "${input.name}"`;
      const response = await as(caller).post('/maps', { ...input, plots: plotsBody(layout), });

      registerIfCreated(response, input.name);
      expectStatus(response, status.CREATED, what);
      expectBodyToHaveKeys(response, [ 'mapId', ], what);

      const created: CreatedMap = { mapId: (response.body as { mapId: string }).mapId, ...input, };

      expectBodyToContain(response, fieldsOf(created), what);
      expectLayout(response, layout, what);

      return created;
    },

    async getReturnsMap(caller: Actor, map: CreatedMap, layout: Placement[]): Promise<void> {
      const what = `reading map "${map.name}"`;
      const response = await as(caller).get(`/maps/${map.mapId}`);

      expectStatus(response, status.OK, what);
      expectBodyToContain(response, fieldsOf(map), what);
      expectLayout(response, layout, what);
    },

    async createMapsAtOnce(caller: Actor, maps: Array<{ input: NewMap, layout: Placement[] }>): Promise<CreatedMap[]> {
      const what = `creating ${maps.length} maps at once`;
      const responses = await Promise.all(
        maps.map(({ input, layout, }) => as(caller).post('/maps', { ...input, plots: plotsBody(layout), }))
      );

      responses.forEach((response, i) => registerIfCreated(response, maps[i]!.input.name));
      expectEveryStatus(responses, status.CREATED, what);

      const created = responses.map((response, i): CreatedMap => {
        const mapWhat = `${what}: map "${maps[i]!.input.name}"`;

        expectBodyToHaveKeys(response, [ 'mapId', ], mapWhat);
        const map: CreatedMap = { mapId: (response.body as { mapId: string }).mapId, ...maps[i]!.input, };

        expectBodyToContain(response, fieldsOf(map), mapWhat);
        expectLayout(response, maps[i]!.layout, mapWhat);
        return map;
      });

      for (const [ i, map, ] of created.entries()) {
        await expectUnchanged(caller, map, maps[i]!.layout, `${what}: map "${map.name}"`);
      }
      return created;
    },

    async updatesAtOnceReplaceLayouts(caller: Actor, updates: Array<{ map: CreatedMap, layout: Placement[] }>): Promise<void> {
      const what = `placing plots on ${updates.length} maps at once`;
      const responses = await Promise.all(
        updates.map(({ map, layout, }) => as(caller).patch(`/maps/${map.mapId}`, { plots: plotsBody(layout), }))
      );

      expectEveryStatus(responses, status.OK, what);

      for (const [ i, { map, layout, }, ] of updates.entries()) {
        const mapWhat = `${what}: map "${map.name}"`;

        expectBodyToContain(responses[i]!, fieldsOf(map), mapWhat);
        expectLayout(responses[i]!, layout, mapWhat);
        await expectUnchanged(caller, map, layout, mapWhat);
      }
    },

    async getIsNotFoundFor(caller: Actor): Promise<void> {
      expectStatus(await as(caller).get('/maps/no-such-map'), status.NOT_FOUND, 'reading a map that does not exist');
      expectStatus(
        await as(caller).patch('/maps/no-such-map', { name: 'no-such-map', }),
        status.NOT_FOUND,
        'updating a map that does not exist'
      );
    },

    async listIncludesMapWithoutPlots(caller: Actor, map: CreatedMap): Promise<void> {
      const what = `finding map "${map.name}" in the list of ${map.plantingYear}`;
      const response = await as(caller).get(`/maps?plantingYear=${map.plantingYear}`);

      expectStatus(response, status.OK, what);

      const entry = expectListEntries(response, what).find(each => each.mapId === map.mapId);

      expectThat(entry !== undefined, 'the map listed', response, what);
      expectEntriesToMatch([ entry!, ], [ fieldsOf(map), ], response, what);
      expectThat(!Object.prototype.hasOwnProperty.call(entry, 'plots'), 'a list entry with no plots', response, what);
    },

    async listOfYearExcludesMap(caller: Actor, plantingYear: number, map: CreatedMap): Promise<void> {
      const what = `listing the maps of ${plantingYear} without map "${map.name}" of ${map.plantingYear}`;
      const response = await as(caller).get(`/maps?plantingYear=${plantingYear}`);

      expectStatus(response, status.OK, what);
      expectThat(
        !expectListEntries(response, what).some(entry => entry.mapId === map.mapId),
        'the map not listed', response, what
      );
    },

    async listOfYearIsEmpty(caller: Actor, plantingYear: number): Promise<void> {
      const what = `listing the maps of ${plantingYear}, which has none`;
      const response = await as(caller).get(`/maps?plantingYear=${plantingYear}`);

      expectStatus(response, status.OK, what);
      expectThat(expectListEntries(response, what).length === 0, 'no maps', response, what);
    },

    async copiesInYear(caller: Actor, plantingYear: number, sources: CreatedMap[]): Promise<CreatedMap[]> {
      const what = `finding the copies in ${plantingYear} of ${sources.map(map => `"${map.name}"`).join(', ')}`;
      const response = await as(caller).get(`/maps?plantingYear=${plantingYear}`);

      expectStatus(response, status.OK, what);

      const listed = expectListEntries(response, what);

      for (const entry of listed) {
        registry.register({ kind: 'map', path: `/maps/${String(entry.mapId)}`, label: String(entry.name), });
      }

      expectThat(listed.length === sources.length, `${sources.length} map(s) in the year`, response, what);

      return sources.map(source => {
        const entry = listed.find(each => each.name === source.name);

        expectThat(entry !== undefined, `a copy of "${source.name}"`, response, what);
        expectThat(entry!.mapId !== source.mapId, `a new id for the copy of "${source.name}"`, response, what);

        const copy: CreatedMap = { ...source, mapId: entry!.mapId as string, plantingYear, };

        expectEntriesToMatch([ entry!, ], [ fieldsOf(copy), ], response, what);
        return copy;
      });
    },

    async listWithoutYearIsRejectedAsBadRequest(caller: Actor): Promise<void> {
      for (const path of [ '/maps', '/maps/placements', ]) {
        expectRejection(await as(caller).get(path), status.BAD_REQUEST, 'plantingYear is required', `listing ${path} with no year`);
      }
    },

    async updateOfYearIsRejectedAsBadRequest(caller: Actor, map: CreatedMap): Promise<void> {
      const what = `moving map "${map.name}" from ${map.plantingYear} to ${map.plantingYear + 1}`;
      const response = await as(caller).patch(`/maps/${map.mapId}`, { plantingYear: map.plantingYear + 1, });

      expectRejection(response, status.BAD_REQUEST, 'plantingYear can', what);
      expectRejection(response, status.BAD_REQUEST, 'be changed', what);

      const reread = await as(caller).get(`/maps/${map.mapId}`);

      expectStatus(reread, status.OK, `${what}: re-reading the map`);
      expectBodyToContain(reread, fieldsOf(map), `${what}: re-reading the map`);
    },

    async updateReplacesLayout(caller: Actor, map: CreatedMap, layout: Placement[]): Promise<void> {
      const what = `placing ${layout.length} plot(s) on map "${map.name}"`;
      const response = await as(caller).patch(`/maps/${map.mapId}`, { plots: plotsBody(layout), });

      expectStatus(response, status.OK, what);
      expectBodyToContain(response, fieldsOf(map), what);
      expectLayout(response, layout, what);
    },

    async updateChangesSize(caller: Actor, map: CreatedMap, lengthInInches: number, widthInInches: number): Promise<CreatedMap> {
      const what = `resizing map "${map.name}" to ${lengthInInches} x ${widthInInches}`;
      const updated = { ...map, lengthInInches, widthInInches, };
      const response = await as(caller).patch(`/maps/${map.mapId}`, { lengthInInches, widthInInches, });

      expectStatus(response, status.OK, what);
      expectBodyToContain(response, fieldsOf(updated), what);

      return updated;
    },

    async updateChangesName(caller: Actor, map: CreatedMap, name: string): Promise<CreatedMap> {
      const what = `renaming map "${map.name}" to "${name}"`;
      const updated = { ...map, name, };
      const response = await as(caller).patch(`/maps/${map.mapId}`, { name, });

      expectStatus(response, status.OK, what);
      expectBodyToContain(response, fieldsOf(updated), what);

      return updated;
    },

    async updateClearsDescription(caller: Actor, map: CreatedMap): Promise<CreatedMap> {
      const what = `clearing the description of map "${map.name}"`;
      const updated = { ...map, description: null, };
      const response = await as(caller).patch(`/maps/${map.mapId}`, { description: null, });

      expectStatus(response, status.OK, what);
      expectBodyToContain(response, fieldsOf(updated), what);

      return updated;
    },

    async updateWithOverlapIsRejectedAsBadRequest(
      caller: Actor, map: CreatedMap, layout: Placement[], overlapping: [ CreatedPlot, CreatedPlot ], current: Placement[]
    ): Promise<void> {
      const [ a, b, ] = overlapping;

      await updateIsRejected(
        caller, map, { plots: plotsBody(layout), }, status.BAD_REQUEST,
        [ a.friendlyName, b.friendlyName, 'overlap', ], current,
        `placing "${a.friendlyName}" over "${b.friendlyName}" on map "${map.name}"`
      );
    },

    async updateWithPlotPastEdgeIsRejectedAsBadRequest(
      caller: Actor, map: CreatedMap, layout: Placement[], outside: CreatedPlot, current: Placement[]
    ): Promise<void> {
      await updateIsRejected(
        caller, map, { plots: plotsBody(layout), }, status.BAD_REQUEST,
        [ outside.friendlyName, 'does not fit on the map', ], current,
        `placing "${outside.friendlyName}" past the edge of map "${map.name}"`
      );
    },

    async updateWithPlotOnAnotherMapIsRejectedAsConflict(
      caller: Actor, map: CreatedMap, plot: CreatedPlot, current: Placement[]
    ): Promise<void> {
      await updateIsRejected(
        caller, map, { plots: [ { plotId: plot.plotId, x: 0, y: 0, }, ], }, status.CONFLICT,
        [ 'Already on another map', plot.friendlyName, ], current,
        `placing "${plot.friendlyName}", which is on another map, on map "${map.name}"`
      );
    },

    async createWithPlotOnAnotherMapIsRejectedAsConflict(caller: Actor, input: NewMap, plot: CreatedPlot): Promise<void> {
      const what = `creating map "${input.name}" with "${plot.friendlyName}", which is on another map`;
      const response = await as(caller).post('/maps', { ...input, plots: [ { plotId: plot.plotId, x: 0, y: 0, }, ], });

      registerIfCreated(response, input.name);
      expectRejection(response, status.CONFLICT, 'Already on another map', what);
      expectRejection(response, status.CONFLICT, plot.friendlyName, what);

      const list = await as(caller).get(`/maps?plantingYear=${input.plantingYear}`);

      expectStatus(list, status.OK, `${what}: listing the maps`);
      expectThat(
        !expectListEntries(list, what).some(entry => entry.name === input.name),
        'no map made under the name', list, `${what}: listing the maps`
      );
    },

    async updateWithUnknownPlotIsRejectedAsBadRequest(caller: Actor, map: CreatedMap, current: Placement[]): Promise<void> {
      await updateIsRejected(
        caller, map, { plots: [ { plotId: 'no-such-plot', x: 0, y: 0, }, ], }, status.BAD_REQUEST,
        [ 'No plot has the id no-such-plot', ], current,
        `placing a plot that does not exist on map "${map.name}"`
      );
    },

    async updateWithRepeatedPlotIsRejectedAsBadRequest(
      caller: Actor, map: CreatedMap, plot: CreatedPlot, current: Placement[]
    ): Promise<void> {
      const twice = [ { plotId: plot.plotId, x: 0, y: 0, }, { plotId: plot.plotId, x: 100, y: 0, }, ];

      await updateIsRejected(
        caller, map, { plots: twice, }, status.BAD_REQUEST,
        [ 'plots[1].plotId repeats plots[0].plotId', ], current,
        `placing "${plot.friendlyName}" twice on map "${map.name}"`
      );
    },

    async updateOfSizePastPlotIsRejectedAsBadRequest(
      caller: Actor, map: CreatedMap, lengthInInches: number, widthInInches: number, cutOff: CreatedPlot
    ): Promise<void> {
      const what = `shrinking map "${map.name}" to ${lengthInInches} x ${widthInInches}, past "${cutOff.friendlyName}"`;
      const response = await as(caller).patch(`/maps/${map.mapId}`, { lengthInInches, widthInInches, });

      expectRejection(response, status.BAD_REQUEST, 'does not fit on the map', what);
      expectRejection(response, status.BAD_REQUEST, cutOff.friendlyName, what);

      const reread = await as(caller).get(`/maps/${map.mapId}`);

      expectStatus(reread, status.OK, `${what}: re-reading the map`);
      expectBodyToContain(reread, fieldsOf(map), `${what}: re-reading the map`);
    },

    async createOfTakenNameIsRejectedAsBadRequest(caller: Actor, map: CreatedMap): Promise<void> {
      const what = `creating a second map named "${map.name}" in ${map.plantingYear}`;
      const response = await as(caller).post('/maps', {
        plantingYear: map.plantingYear,
        name: map.name,
        lengthInInches: 10,
        widthInInches: 10,
      });

      registerIfCreated(response, map.name);
      expectRejection(response, status.BAD_REQUEST, 'Map name already in use', what);
    },

    async renameToTakenNameIsRejectedAsBadRequest(
      caller: Actor, map: CreatedMap, taken: CreatedMap, current: Placement[]
    ): Promise<void> {
      await updateIsRejected(
        caller, map, { name: taken.name, }, status.BAD_REQUEST, [ 'Map name already in use', ], current,
        `renaming map "${map.name}" to "${taken.name}", which another map of ${map.plantingYear} has`
      );
    },

    async saveOfInvalidMapIsRejectedAsBadRequest(caller: Actor, good: NewMap, problem: MapProblem): Promise<void> {
      const { body, reason, } = invalidMaps[problem];
      const response = await as(caller).post('/maps', body(good));

      registerIfCreated(response, good.name);
      expectRejection(response, status.BAD_REQUEST, reason, `creating a map with ${problem}`);
    },

    async getExcludesPlot(caller: Actor, map: CreatedMap, plot: CreatedPlot): Promise<void> {
      const what = `reading map "${map.name}" without "${plot.friendlyName}"`;
      const response = await as(caller).get(`/maps/${map.mapId}`);

      expectStatus(response, status.OK, what);
      expectBodyToHaveKeys(response, [ 'plots', ], what);
      expectThat(
        !(response.body as { plots: Record<string, unknown>[] }).plots.some(entry => entry.plotId === plot.plotId),
        'the plot not on the map', response, what
      );
    },

    async placementsListIncludes(
      caller: Actor, plantingYear: number, expected: Array<{ plot: CreatedPlot, map: CreatedMap }>
    ): Promise<void> {
      const what = `listing the placements in ${plantingYear} of ${
        expected.map(({ plot, map, }) => `"${plot.friendlyName}" on "${map.name}"`).join(', ')}`;
      const response = await as(caller).get(`/maps/placements?plantingYear=${plantingYear}`);

      expectStatus(response, status.OK, what);

      const plotIds = new Set(expected.map(({ plot, }) => plot.plotId));
      const listed = expectListEntries(response, what).filter(entry => plotIds.has(entry.plotId as string));

      expectEntriesToMatch(
        listed,
        [ ...expected, ].sort(byListOrder).map(({ plot, map, }) => ({ plotId: plot.plotId, mapId: map.mapId, mapName: map.name, })),
        response,
        what
      );
    },

    async placementsListExcludesPlot(caller: Actor, plantingYear: number, plot: CreatedPlot): Promise<void> {
      const what = `listing the placements in ${plantingYear} without "${plot.friendlyName}"`;
      const response = await as(caller).get(`/maps/placements?plantingYear=${plantingYear}`);

      expectStatus(response, status.OK, what);
      expectThat(
        !expectListEntries(response, what).some(entry => entry.plotId === plot.plotId),
        'the plot not in the list', response, what
      );
    },

    async deleteRemovesMap(caller: Actor, map: CreatedMap): Promise<void> {
      const what = `deleting map "${map.name}"`;

      expectStatus(await as(caller).del(`/maps/${map.mapId}`), status.NO_CONTENT, what);
      expectStatus(await as(caller).get(`/maps/${map.mapId}`), status.NOT_FOUND, `${what}: re-reading it`);
    },
  };
}
