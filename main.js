// Initialize map
var map = L.map('map').setView([0.335, 32.5675], 7);

// Base maps
let baseMaps = {
  "OpenStreetMap": L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 20,
    attribution: '© OpenStreetMap contributors'
  }),
  "Google Satellite": L.tileLayer('https://{s}.google.com/vt/lyrs=s&x={x}&y={y}&z={z}', {
    maxZoom: 20,
    subdomains: ['mt0','mt1','mt2','mt3']
  }),
  "Google Terrain": L.tileLayer('https://{s}.google.com/vt/lyrs=p&x={x}&y={y}&z={z}', {
    maxZoom: 20,
    subdomains: ['mt0','mt1','mt2','mt3']
  })
};

// Add default base layer
baseMaps["OpenStreetMap"].addTo(map);

// Example marker
L.marker([0.335, 32.5675]).addTo(map)
  .bindPopup('Makerere University')
  .openPopup();

// GeoServer connection
const GEOSERVER = 'http://localhost:8080/geoserver';
const WORKSPACE = 'd_workspace';

// Uganda boundary (WFS)
const ugBoundaryUrl = `${GEOSERVER}/ows?service=WFS&version=1.0.0&request=GetFeature&typeName=${WORKSPACE}:uganda_admin_2023&outputFormat=application/json`;

let ugBoundary = L.geoJSON(null, {
  style: { color:"#333", weight:2, fillOpacity:0.1, fillColor:"#ccc" }
}).addTo(map);

fetch(ugBoundaryUrl)
  .then(res => res.json())
  .then(data => ugBoundary.addData(data))
  .catch(err => console.error("Boundary Load Error:", err));

// Historic points (WFS)
let historicFeatures = [];
const historicPointsUrl = `http://localhost:8080/geoserver/d_workspace/ows?service=WFS&version=1.0.0&request=GetFeature&typeName=d_workspace:historic_points&outputFormat=application/json`;

let historicPoints = L.geoJSON(null, {
  pointToLayer: (feature, latlng) => L.circleMarker(latlng, {
    radius:6, fillColor:"red", color:"black", weight:1, fillOpacity:0.8
  }),
  onEachFeature: (feature, layer) => {
    historicFeatures.push(layer);
    let siteName = feature.properties.Name || "Unknown Site";
    layer.bindPopup(`<b>${siteName}</b>`);
  }
}).addTo(map);

fetch(historicPointsUrl)
  .then(res => res.json())
  .then(data => historicPoints.addData(data))
  .catch(err => console.error("Historic Points Load Error:", err));

// Weather overlay (Tomorrow.io)
const apiKey = "YOUR_TOMORROW_IO_KEY";
var weatherLayer = L.tileLayer(`https://api.tomorrow.io/v4/map/tile/{z}/{x}/{y}/precipitationIntensity/now.png?apikey=${apiKey}`, {
  maxZoom: 12, opacity: 0.5
});

// Overlay maps
let overlayMaps = {
  "Districts": ugBoundary,
  "Tourism Sites": historicPoints,
  "Cloud Cover": weatherLayer
};

// Layer controls
L.control.layers(baseMaps, overlayMaps, { collapsed:false }).addTo(map);

// Geocoder
L.Control.geocoder().addTo(map);

// Locate control
let userLocation = null;
map.locate({ setView:true, maxZoom:16 });
map.on('locationfound', e => { userLocation = e.latlng; });

L.control.locate({
  position:'topleft', flyTo:true,
  strings:{ title:"Show my location" }
}).addTo(map);

// Highlight group
let highlightGroup = L.layerGroup().addTo(map);

// Nearest function
function findNearestHistoric(numResults=3) {
  if (!userLocation) { alert("User location not found yet."); return; }
  if (historicFeatures.length===0) { alert("Data not loaded yet."); return; }

  highlightGroup.clearLayers();
  let distances = historicFeatures.map(layer => {
    let dist = map.distance(userLocation, layer.getLatLng());
    let siteName = layer.feature.properties.Name || "Unknown Site";
    return { layer, name:siteName, distance:dist };
  });

  distances.sort((a,b)=>a.distance-b.distance);
  let nearestList = distances.slice(0,numResults);
  map.flyTo(nearestList[0].layer.getLatLng(), 15);

  nearestList.forEach(item => {
    let marker = L.circleMarker(item.layer.getLatLng(), {
      radius:10, color:"blue", weight:3, fillColor:"cyan", fillOpacity:0.7
    }).addTo(highlightGroup);
    marker.bindPopup(`<b>${item.name}</b><br>Distance: ${(item.distance/1000).toFixed(2)} km`);
    marker.openPopup();
  });

  let message = `Nearest ${numResults} Sites:\n\n`;
  nearestList.forEach((item,i)=>{ message += `${i+1}. ${item.name} — ${(item.distance/1000).toFixed(2)} km\n`; });
  alert(message);
}

// Button control
L.Control.FindNearest = L.Control.extend({
  onAdd: function(map) {
    let btn = L.DomUtil.create('button','find-nearest-btn');
    btn.innerHTML = "Find Nearest";
    btn.style.background = "white";
    btn.style.padding = "6px";
    btn.style.cursor = "pointer";
    L.DomEvent.on(btn,'click',()=>findNearestHistoric(5));
    return btn;
  },
  onRemove: function(map) {}
});
L.control.findNearest = opts => new L.Control.FindNearest(opts);
L.control.findNearest({ position:'topright' }).addTo(map);
