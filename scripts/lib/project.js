// Shared equirectangular projection used by both the world-map path generator
// and the seed-data node placement, so node coordinates always line up with
// the rendered coastlines. Cropped to -60..80 latitude to trim mostly-empty
// Antarctic ocean and give the populated northern/tropical belt more room.
const LON_MIN = -180;
const LON_MAX = 180;
const LAT_MIN = -60;
const LAT_MAX = 80;
const WIDTH = 1000;
const HEIGHT = 500;

function project(lon, lat) {
  const x = ((lon - LON_MIN) / (LON_MAX - LON_MIN)) * WIDTH;
  const y = ((LAT_MAX - lat) / (LAT_MAX - LAT_MIN)) * HEIGHT;
  return [Math.round(x * 100) / 100, Math.round(y * 100) / 100];
}

module.exports = { project, LON_MIN, LON_MAX, LAT_MIN, LAT_MAX, WIDTH, HEIGHT };
