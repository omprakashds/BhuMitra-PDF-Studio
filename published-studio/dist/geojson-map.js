const coordinateLimit = 500000;
const maximumFileSize = 20 * 1024 * 1024;

export async function renderGeoJsonMap(file) {
  if (file.size > maximumFileSize) throw new Error("Choose a GeoJSON file under 20 MB.");
  let data;
  try {
    data = JSON.parse(await file.text());
  } catch {
    throw new Error("This file could not be read as JSON.");
  }
  const features = data?.type === "FeatureCollection" ? data.features
    : data?.type === "Feature" ? [data] : [{ geometry: data }];
  if (!Array.isArray(features)) throw new Error("Choose a GeoJSON FeatureCollection or polygon.");

  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  let coordinates = 0;
  const shapes = [], anchors = [];
  for (const feature of features) {
    const { type, coordinates: geometry } = feature?.geometry ?? {};
    if (!Array.isArray(geometry) || (type !== "Polygon" && type !== "MultiPolygon")) continue;
    const polygons = type === "Polygon" ? [geometry] : geometry;
    const properties = feature.properties ?? {};
    const plot = properties.khesra ?? properties.KHESRA ?? properties.plot_no ?? properties.PLOT_NO;
    for (const polygon of polygons) {
      if (!Array.isArray(polygon) || !polygon.length) continue;
      for (const ring of polygon) {
        if (!Array.isArray(ring) || ring.length < 4) throw new Error("The GeoJSON contains an invalid polygon ring.");
        for (const point of ring) {
          if (!Array.isArray(point) || !Number.isFinite(point[0]) || !Number.isFinite(point[1])) {
            throw new Error("The GeoJSON contains invalid coordinates.");
          }
          if (++coordinates > coordinateLimit) throw new Error("Choose a smaller GeoJSON file.");
          minX = Math.min(minX, point[0]);
          minY = Math.min(minY, point[1]);
          maxX = Math.max(maxX, point[0]);
          maxY = Math.max(maxY, point[1]);
        }
      }
      shapes.push({ polygon, plot: typeof plot === "string" || typeof plot === "number" ? String(plot).slice(0, 32) : "" });
    }
  }
  const width = maxX - minX, height = maxY - minY;
  if (!shapes.length || !Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    throw new Error("No usable Polygon or MultiPolygon boundaries were found.");
  }

  // RFC 7946 uses longitude and latitude. Adjust the horizontal display scale
  // locally for latitude. Measurement still requires a known scale.
  const latitude = (maxY + minY) / 2;
  const longitudeLatitude = !data.crs && minX >= -180 && maxX <= 180 && minY >= -90 && maxY <= 90;
  const horizontal = longitudeLatitude ? Math.max(.01, Math.cos(latitude * Math.PI / 180)) : 1;
  const scale = 1920 / Math.max(width * horizontal, height);
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(width * horizontal * scale) + 40;
  canvas.height = Math.ceil(height * scale) + 40;
  const context = canvas.getContext("2d");
  context.fillStyle = "#fffdf5";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.strokeStyle = "#334e42";
  context.lineWidth = 1.5;
  context.font = "12px sans-serif";
  context.textAlign = "center";
  const x = value => 20 + (value - minX) * horizontal * scale;
  const y = value => 20 + (maxY - value) * scale;
  for (const { polygon, plot } of shapes) {
    context.beginPath();
    for (const ring of polygon) {
      context.moveTo(x(ring[0][0]), y(ring[0][1]));
      for (const point of ring.slice(1)) context.lineTo(x(point[0]), y(point[1]));
      context.closePath();
    }
    context.fillStyle = "#f8ebc8";
    context.fill("evenodd");
    context.stroke();
    if (plot) {
      const ring = polygon[0].slice(0, -1);
      const sum = ring.reduce(([sx, sy], point) => [sx + x(point[0]), sy + y(point[1])], [0, 0]);
      const at = sum.map(value => value / ring.length);
      if (context.isPointInPath(at[0], at[1], "evenodd")) {
        context.fillStyle = "#253c35";
        context.fillText(plot, ...at);
        anchors.push({text:plot,x:at[0],y:at[1],w:context.measureText(plot).width,h:12});
      }
    }
  }
  const blob = await new Promise(resolve => canvas.toBlob(resolve, "image/png"));
  if (!blob) throw new Error("The map image could not be created.");
  const imageFile = new File([blob], file.name.replace(/\.(?:geojson|json)$/i, "") + ".png", { type: "image/png" });
  if (longitudeLatitude) {
    imageFile.geoPoints = [[minX,maxY],[maxX,maxY],[maxX,minY],[minX,minY]].map(([lon,lat]) =>
      ({ pixel: {x:x(lon), y:y(lat)}, lat, lon }));
  }
  imageFile.plotAnchors = anchors;
  return imageFile;
}
