export function sheetControlPoints(reference) {
  if (!reference || !window.proj4) return [];
  const { epsg, bounds, width, height } = reference;
  if (!Array.isArray(bounds) || bounds.length !== 4 ||
      ![...bounds, width, height].every(Number.isFinite) || width <= 0 || height <= 0) return [];
  const [west, south, east, north] = bounds;
  if (east <= west || north <= south) return [];
  const zone = /^EPSG:326(\d{2})$/.exec(epsg);
  const projection = zone ? '+proj=utm +zone=' + Number(zone[1]) + ' +datum=WGS84 +units=m' : epsg;
  if (!zone && !['EPSG:3857','EPSG:4326'].includes(epsg)) return [];
  const corners = [[west,north,0,0],[east,north,width,0],[east,south,width,height],[west,south,0,height]];
  return corners.map(([eastings,northings,x,y]) => {
    const [lon,lat] = window.proj4(projection, 'EPSG:4326', [eastings,northings]);
    return { pixel: {x,y}, lat, lon };
  });
}

export function sheetMapCenter(points) {
  return ["lat","lon"].map(key => (points.reduce((total,point) => total + Number(point[key]),0) / points.length).toFixed(7)).join(",");
}

// World files list A,D,B,E,C,F. C,F locate the centre of the top-left pixel.
export function worldPoints(text,epsg,width,height) {
  const numbers = text.trim().split(/\s+/).map(Number);
  if(numbers.length!==6 || !numbers.every(Number.isFinite) || !/^EPSG:(4326|3857|32644|32645)$/.test(epsg))
    throw Error("Check the six world file values and coordinate system.");
  const [a,d,b,e,c,f]=numbers;
  const sx=Math.hypot(a,d), sy=Math.hypot(b,e);
  if(!(sx>0 && sy>0 && a*e-b*d<0) || Math.abs(a*b+d*e)>0.01*sx*sy)
    throw Error("This image is mirrored, skewed or has an invalid scale. Rectify it first.");
  const projection=epsg.startsWith("EPSG:326") ? "+proj=utm +zone="+epsg.slice(-2)+" +datum=WGS84 +units=m" : epsg;
  const points=[[0,0],[width,0],[width,height],[0,height]].map(([x,y])=>{
    const [lon,lat]=window.proj4(projection,"EPSG:4326",[c+a*(x-.5)+b*(y-.5),f+d*(x-.5)+e*(y-.5)]);
    if(!(Math.abs(lat)<90 && Math.abs(lon)<=180))throw Error("Coordinates outside Earth. Check the projection.");
    return {pixel:{x,y},lat,lon};
  });
  const [p,q,,r]=points;
  const mpp=(t,pixels)=>Math.hypot((t.lon-p.lon)*Math.cos(p.lat*Math.PI/180),t.lat-p.lat)/pixels;
  if(Math.abs(mpp(q,width)/mpp(r,height)-1)>.02)
    throw Error("Unequal ground scales. Reproject to square pixels before importing.");
  return points;
}

// Compare a checkpoint to the unchanged GPS fit before adding a control.
export function checkpointDistance(predicted, latText, lonText) {
  if(!String(latText).trim() || !String(lonText).trim())return null;
  const lat=Number(latText),lon=Number(lonText);
  if(!Number.isFinite(lat)||!Number.isFinite(lon)||Math.abs(lat)>90||Math.abs(lon)>180)return null;
  const rad=Math.PI/180;
  const a=Math.sin((lat-predicted.lat)*rad/2)**2+
    Math.cos(lat*rad)*Math.cos(predicted.lat*rad)*Math.sin((lon-predicted.lon)*rad/2)**2;
  return 12742017.6*Math.asin(Math.min(1,Math.sqrt(a)));
}

export function checkpointView(jsx,predicted,lat,lon,hi,clear) {
  const delta=checkpointDistance(predicted,lat,lon);
  return jsx.jsxs("div",{className:"gps-check",children:[
    jsx.jsx("strong",{children:hi?"ज़मीनी जाँच":"Ground check"}),
    jsx.jsx("small",{children:(hi?"नक्शा · ":"Map · ")+predicted.lat.toFixed(7)+", "+predicted.lon.toFixed(7)}),
    jsx.jsx("span",{role:"status",children:delta===null
      ? hi?"इस निशान के ज्ञात GPS निर्देशांक डालें।":"Enter the measured coordinates of this landmark."
      : (hi?"अंतर · ":"Offset · ")+(delta<1000?delta.toFixed(1)+" m":(delta/1000).toFixed(2)+" km")}),
    jsx.jsx("small",{children:hi?"बिंदु जोड़ने पर ही नक्शे का मिलान बदलेगा।":"Only Add point changes the fit."}),
    jsx.jsx("button",{type:"button",onClick:clear,children:hi?"बिना जोड़े समाप्त करें":"Finish without adding"})
  ]});
}
