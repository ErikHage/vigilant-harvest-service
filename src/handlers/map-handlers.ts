import { Request, Response } from 'express';

import mapsService from '../services/maps/maps-service';
import mapSerializers from '../serializers/maps';
import tryDecorator from '../middleware/try-decorator';
import httpStatus from '../util/http-status';
import { routeParam } from '../validation';

async function createMap(request: Request, response: Response): Promise<void> {
  const createRequest = mapSerializers.maps.fromCreateRequest(request);
  const map = await mapsService.createMap(createRequest);

  response
    .status(httpStatus.CREATED)
    .send(mapSerializers.maps.toResponseWithPlots(map));
}

async function listMaps(request: Request, response: Response): Promise<void> {
  const plantingYear = mapSerializers.maps.yearFromQuery(request);
  const maps = await mapsService.listMaps(plantingYear);

  response
    .status(httpStatus.OK)
    .send(maps.map(mapSerializers.maps.toResponse));
}

async function listPlacements(request: Request, response: Response): Promise<void> {
  const plantingYear = mapSerializers.maps.yearFromQuery(request);
  const placements = await mapsService.listPlacements(plantingYear);

  response
    .status(httpStatus.OK)
    .send(placements.map(mapSerializers.placements.toResponse));
}

async function getMapById(request: Request, response: Response): Promise<void> {
  const mapId = routeParam(request, 'mapId');
  const map = await mapsService.getMapById(mapId);

  response
    .status(httpStatus.OK)
    .send(mapSerializers.maps.toResponseWithPlots(map));
}

async function updateMap(request: Request, response: Response): Promise<void> {
  const updateRequest = mapSerializers.maps.fromUpdateRequest(request);
  const map = await mapsService.updateMap(updateRequest);

  response
    .status(httpStatus.OK)
    .send(mapSerializers.maps.toResponseWithPlots(map));
}

async function deleteMapById(request: Request, response: Response): Promise<void> {
  const mapId = routeParam(request, 'mapId');
  await mapsService.deleteMapById(mapId);

  response.sendStatus(httpStatus.NO_CONTENT);
}

export default {
  createMap: tryDecorator.decorate(createMap),
  listMaps: tryDecorator.decorate(listMaps),
  listPlacements: tryDecorator.decorate(listPlacements),
  getMapById: tryDecorator.decorate(getMapById),
  updateMap: tryDecorator.decorate(updateMap),
  deleteMapById: tryDecorator.decorate(deleteMapById),
}
