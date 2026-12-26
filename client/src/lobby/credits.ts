/** The sources we have to name (docs/tracks.md). */
import { h } from '../dom';

const TRACK_CREDITS = [
  'Track shapes, towns and coast: © OpenStreetMap contributors, Open Database License (openstreetmap.org/copyright), by way of Protomaps.',
  'Heights, by way of Mapterhorn: Spa, Service public de Wallonie (CC BY 4.0). Barcelona and Valencia, scne.es / CNIG (CC BY 4.0). Le Mans, IGN (Licence Ouverte 2.0). Land around Monza, Regione Lombardia (CC BY 4.0). Silverstone, © Environment Agency (Open Government Licence). Portimão, Direção-Geral do Território (CC BY 4.0). Nürburgring, © GeoBasis-DE / LVermGeoRP 2025 (dl-de/by-2-0). Hockenheim, LGL, www.lgl-bw.de (dl-de/by-2-0). Red Bull Ring, BEV (CC BY 4.0). Sachsenring, GeoSN (dl-de/by-2-0). Norisring, Bayerische Vermessungsverwaltung (CC BY 4.0). Montreal and Mosport, Natural Resources Canada (Open Government Licence - Canada). Fuji and Suzuka, Geospatial Information Authority of Japan (under GSI’s terms for its map data). Monaco, © Mapterhorn. Surfers Paradise, © Commonwealth of Australia (Geoscience Australia) (CC BY 4.0).',
  'Watkins Glen, Laguna Seca, Daytona, Indianapolis, Michigan, Milwaukee, Auto Club, Chicagoland, Kansas, Dover, Las Vegas, Bristol, Charlotte, Talladega, Pocono and Long Beach: U.S. Geological Survey (public domain).',
  'Homestead-Miami: Miami-Dade County, 2021 laser survey, by way of NOAA’s Digital Coast; heights by way of Mapterhorn, U.S. Geological Survey (public domain); aerial photo of 2025 from the USDA’s NAIP (public domain), by way of Microsoft Planetary Computer.',
  'Interlagos and the São Paulo street circuit: Prefeitura Municipal de São Paulo, 2017 laser survey, by way of the Registry of Open Data on AWS (listed there under GPL 3.0).',
  'Kyalami, Chang and Mount Panorama: Copernicus DEM, © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018, provided under COPERNICUS by the European Union and ESA.',
  'Road heights at Monza and at Barcelona’s turns 10 and 11, and on part of Suzuka’s back straight and in Monaco’s tunnel: TracingInsights-Archive/2025 (Apache 2.0).',
  'Mount Panorama, averaged with the above: NASA SRTM (public domain), by way of the Terrain Tiles on AWS.',
  'Santiago: a slope fitted to Copernicus DEM (credit as for Kyalami), NASA SRTM (public domain) and ALOS World 3D 30 m, © JAXA.',
  'Brno: © ČÚZK, laser surveys "DMR 5G" and "DMP 1G" (CC BY 4.0).',
  'Dijon-Prenois: IGN, LiDAR HD, BD ORTHO and BD TOPO (Licence Ouverte 2.0).',
  'Paris: IGN, LiDAR HD, BD ORTHO and BD TOPO (Licence Ouverte 2.0).',
  'Imola: Regione Emilia-Romagna, laser survey "DTM RER 2022" (CC BY 4.0).',
  'Rome: Regione Lazio, Carta Tecnica Regionale 1:5,000, 2002-03, and Database Geotopografico (CC BY 4.0).',
  'London: Environment Agency, LIDAR Composite (Open Government Licence v3.0).',
  'Montreal street circuit: Natural Resources Canada, HRDEM mosaic (Open Government Licence - Canada). Ville de Montréal, LiDAR aérien 2015 (CC BY 4.0).',
  'Seoul: Seoul Metropolitan Government, spot heights of the National Geographic Information Institute’s 1:5,000 map, 2023 (KOGL Type 1).',
  'Enna-Pergusa: Regione Siciliana, SITR, 2 m terrain model from the 2012-13 flight (CC BY 4.0), by way of Mapterhorn.',
  'Mugello: Regione Toscana, laser survey "Mugello - Sieve", 2006-07 (CC BY 4.0).',
];

export const credits = (): HTMLElement =>
  h('details', { className: 'credits' }, h('summary', {}, 'Credits'), ...TRACK_CREDITS.map((c) => h('p', {}, c)));
