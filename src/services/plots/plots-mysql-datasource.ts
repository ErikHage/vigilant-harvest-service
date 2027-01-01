import { ResultSetHeader } from '@feral-auth/persistence-tools/database';

import { QueryPayload } from '../../database/types';
import { insertInto, updateOf } from '../../database/row-writes';
import { Plot, PlotRow } from './types';

import queries from './queries';
import db, { RowNotFoundError, Transaction } from '../../database'
import rowMapper from './row-mapper';

/** A name another plot holds is a duplicate entry, never an overwrite. */
async function insertPlot(plot: Plot): Promise<Plot> {
  await db.execQuery(insertInto('plots', rowMapper.plots.insert.toRow(plot)));

  return await getPlotById(plot.plotId);
}

/**
 * An existing plot, by its id, on the transaction the caller opened, which the caller re-reads
 * after the commit. An id nothing holds is a 404, and writes nothing.
 */
async function updatePlot(executor: Transaction, plot: Plot): Promise<void> {
  const result = await executor.execQuery<ResultSetHeader>(
    updateOf('plots', { plot_id: plot.plotId, }, rowMapper.plots.update.toColumns(plot)));

  // mysql2 counts the rows matched, so a save that changes nothing still finds its plot
  if (result.affectedRows === 0) {
    throw new RowNotFoundError('Plot not found', { plotId: plot.plotId, });
  }
}

async function plotExists(plotId: string): Promise<boolean> {
  return await db.execCountQuery({ sql: queries.plots.countById, params: { plotId, }, }) > 0;
}

async function friendlyNameIsTaken(friendlyName: string): Promise<boolean> {
  return await db.execCountQuery({ sql: queries.plots.countByFriendlyName, params: { friendlyName, }, }) > 0;
}

async function getPlotById(plotId: string): Promise<Plot> {
  const query: QueryPayload = {
    sql: queries.plots.getById,
    params: { plotId, },
  };

  const results: PlotRow[] = await db.execQuery<PlotRow[]>(query);

  if (results.length < 1) {
    throw new RowNotFoundError('Plot not found', { plotId, })
  }

  return rowMapper.plots.fromRow(results[0]!);
}

async function getPlots(): Promise<Plot[]> {
  const query: QueryPayload = {
    sql: queries.plots.getAll,
  };

  const results: PlotRow[] = await db.execQuery<PlotRow[]>(query);

  return results.map(rowMapper.plots.fromRow);
}

async function countPlantingsByPlotId(plotId: string): Promise<number> {
  const query: QueryPayload = {
    sql: queries.plots.countPlantingsByPlotId,
    params: { plotId, },
  };

  return await db.execCountQuery(query);
}

async function deletePlotById(plotId: string): Promise<void> {
  const query: QueryPayload = {
    sql: queries.plots.deleteById,
    params: { plotId, },
  };

  await db.execQuery(query);
}

export default {
  insertPlot,
  updatePlot,
  plotExists,
  friendlyNameIsTaken,
  getPlotById,
  getPlots,
  countPlantingsByPlotId,
  deletePlotById,
}
