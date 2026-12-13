/* Live OSM road routing + open topographic / elevation layers. */
(() => {
  'use strict';
  const ROUTER = 'https://routing.openstreetmap.de/routed-car/route/v1/driving/';
  const DEM = 'https://elevation-tiles-prod.s3.amazonaws.com/terrarium/';
  const OSM_ATTR = '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>';
  const TOPO_ATTR = 'Map: <a href="https://opentopomap.org/">OpenTopoMap</a> (<a href="https://creativecommons.org/licenses/by-sa/3.0/">CC-BY-SA</a>), OSM, SRTM';
  const DEM_ATTR = '<a href="https://registry.opendata.aws/terrain-tiles/">Terrain Tiles</a> · <a href="https://github.com/tilezen/joerd/blob/master/docs/attribution.md">DEM sources</a>';
  const ROUTE_ATTR = 'Rute: <a href="https://routing.openstreetmap.de/about.html">OSRM / FOSSGIS</a> · <a href="https://www.openstreetmap.org/fixthemap">Perbaiki peta</a>';
  const escape = value => String(value ?? '').replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
  const demCache = new Map();
  let routeQueue = Promise.resolve(), lastRequest = 0;
  const routeCache = new Map();
  const metersPerPixel = (zoom, latitude) => 156543.03392804097 * Math.cos(latitude * Math.PI / 180) / 2 ** zoom;
  function slopeColor(degrees) {
    if (degrees < 27) return [0, 0, 0, 0];
    if (degrees < 30) return [251, 217, 77, 130];
    if (degrees < 35) return [255, 151, 48, 150];
    if (degrees < 40) return [234, 72, 49, 165];
    if (degrees < 45) return [188, 45, 74, 180];
    return [113, 66, 156, 190];
  }
  // Central differences in meter units. Missing data remains transparent.
  function terrainPixel(eastGradient, southGradient, mode) {
    if (!Number.isFinite(eastGradient) || !Number.isFinite(southGradient)) return [0,0,0,0];
    const slope = Math.atan(Math.hypot(eastGradient, southGradient));
    if (mode === 'slope') return slopeColor(slope * 180 / Math.PI);
    // Surface normal (-dz/dx, -dz/dy, 1); NW light, 45° elevation.
    const light = (-eastGradient * -.5 - southGradient * -.5 + Math.SQRT1_2) /
      Math.sqrt(1 + eastGradient ** 2 + southGradient ** 2);
    const shade = Math.max(0, Math.min(255, Math.round(255 * Math.max(0, light))));
    return [shade, shade, shade, 210];
  }
  function loadDem(coords) {
    const key = `${coords.z}/${coords.x}/${coords.y}`;
    if (demCache.has(key)) return demCache.get(key);
    const promise = new Promise((resolve, reject) => {
      const image = new Image(); image.crossOrigin = 'anonymous';
      image.onload = () => {
        try {
          const canvas = document.createElement('canvas'); canvas.width = canvas.height = 256;
          canvas.getContext('2d', {willReadFrequently:true}).drawImage(image, 0, 0, 256, 256);
          const pixels = canvas.getContext('2d').getImageData(0, 0, 256, 256).data;
          const elevations = new Float32Array(256 * 256);
          for (let i = 0; i < elevations.length; i++) {
            const height = pixels[i*4] * 256 + pixels[i*4+1] + pixels[i*4+2] / 256 - 32768;
            elevations[i] = pixels[i*4+3] === 0 || height <= -32768 ? NaN : height;
          }
          resolve(elevations);
        } catch (error) { reject(error); }
      };
      image.onerror = () => reject(new Error('Tile elevasi belum tersedia.'));
      image.src = DEM + key + '.png';
    }).catch(error => { demCache.delete(key); throw error; });
    demCache.set(key, promise);
    if (demCache.size > 64) demCache.delete(demCache.keys().next().value);
    return promise;
  }
  function terrainLayer(mode) {
    const Grid = L.GridLayer.extend({
      createTile(coords, done) {
        const tile = document.createElement('canvas'); tile.width = tile.height = 256;
        loadDem(coords).then(elevations => {
          const ctx = tile.getContext('2d'), image = ctx.createImageData(256, 256);
          for (let y = 0; y < 256; y++) {
            const latitude = Math.atan(Math.sinh(Math.PI * (1 - 2 * (coords.y + (y + .5) / 256) / 2 ** coords.z))) * 180 / Math.PI;
            const resolution = metersPerPixel(coords.z, latitude);
            for (let x = 0; x < 256; x++) {
              const left = Math.max(0, x - 1), right = Math.min(255, x + 1), up = Math.max(0, y - 1), down = Math.min(255, y + 1);
              const east = (elevations[y*256+right] - elevations[y*256+left]) / ((right-left)*resolution);
              const south = (elevations[down*256+x] - elevations[up*256+x]) / ((down-up)*resolution);
              const pixel = terrainPixel(east, south, mode), i = (y*256+x)*4;
              image.data.set(pixel, i);
            }
          }
          ctx.putImageData(image, 0, 0); done(null, tile);
        }).catch(error => done(error, tile));
        return tile;
      },
    });
    return new Grid({tileSize:256, minZoom:2, maxNativeZoom:14, maxZoom:19, keepBuffer:1,
      updateWhenIdle:true, opacity:mode==='slope'?.8:.4, zIndex:mode==='slope'?250:240,
      className:mode==='slope'?'slope-angle-tiles':'hillshade-tiles', attribution:DEM_ATTR});
  }
  function installLayers(map) {
    if (!map || map._lokaLayers) return;
    const opts = {maxZoom:19, keepBuffer:1, updateWhenIdle:true};
    const topo = L.tileLayer('https://tile.opentopomap.org/{z}/{x}/{y}.png', {...opts,maxNativeZoom:17,attribution:TOPO_ATTR,className:'topographic-tiles'});
    const street = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {...opts,attribution:OSM_ATTR});
    const dark = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {...opts,attribution:OSM_ATTR,className:'osm-dark-tiles'});
    const shade = terrainLayer('hillshade'), slope = terrainLayer('slope');
    const bases = {'Topografi + kontur':topo,'Jalan OpenStreetMap':street,'Jalan gelap':dark};
    const overlays = {'Relief medan (hillshade)':shade,'Kemiringan lereng (DEM)':slope};
    let preferred = 'Jalan gelap';
    try { preferred = localStorage.getItem('lokaakses-basemap') || preferred; } catch {}
    const onlinePage = ['http:','https:'].includes(location.protocol);
    if (onlinePage) (bases[preferred] || topo).addTo(map);
    L.control.layers(bases, overlays, {position:'topright',collapsed:true}).addTo(map);
    const note = L.control({position:'bottomleft'});
    note.onAdd = () => { const box = L.DomUtil.create('div','terrain-legend'); box.innerHTML='<b>KEMIRINGAN LERENG · DEM</b><div><i style="background:#fbd94d"></i>27–30° <i style="background:#ff9730"></i>30–35° <i style="background:#ea4831"></i>35–40° <i style="background:#bc2d4a"></i>40–45° <i style="background:#71429c"></i>≥45°</div><small>Estimasi dari model elevasi, bukan penilaian stabilitas lereng.</small>';box.hidden=true;return box; };
    note.addTo(map);
    map.on('overlayadd',e=>{if(e.layer===slope)note.getContainer().hidden=false});
    map.on('overlayremove',e=>{if(e.layer===slope)note.getContainer().hidden=true});
    map.on('baselayerchange',e=>{try{localStorage.setItem('lokaakses-basemap',e.name)}catch{}});
    let errors = 0;
    topo.on('tileerror',()=>{errors++;if(errors===3)map.getContainer().dispatchEvent(new CustomEvent('map-layer-error',{bubbles:true,detail:'Layer topografi belum dapat dimuat. Pilih Jalan OpenStreetMap pada menu layer.'}))});
    shade.on('tileerror',()=>map.getContainer().dispatchEvent(new CustomEvent('map-layer-error',{bubbles:true,detail:'Data relief belum tersedia untuk sebagian area.'})));
    slope.on('tileerror',()=>map.getContainer().dispatchEvent(new CustomEvent('map-layer-error',{bubbles:true,detail:'Data kemiringan belum tersedia untuk sebagian area.'})));
    map._lokaLayers = {bases,overlays};
    if (!onlinePage) {
      const notice = document.createElement('div'); notice.className='map-http-notice';
      notice.textContent='Buka melalui localhost / HTTP agar peta dapat mengirim Referer yang valid.';
      map.getContainer().append(notice);
    }
  }
  function validCoordinate(p) { return p && Number.isFinite(p.lat) && Number.isFinite(p.lng) && Math.abs(p.lat)<=90 && Math.abs(p.lng)<=180; }
  function abortError() { return new DOMException('Permintaan dibatalkan.','AbortError'); }
  function wait(ms,signal) { return new Promise((resolve,reject)=>{if(signal?.aborted){reject(abortError());return}const timer=setTimeout(()=>{signal?.removeEventListener('abort',abort);resolve()},ms);function abort(){clearTimeout(timer);reject(abortError())}signal?.addEventListener('abort',abort,{once:true})}); }
  async function requestRoutes(from,to,{signal}={}) {
    if (!validCoordinate(from)||!validCoordinate(to)) throw new Error('Koordinat asal atau tujuan tidak valid.');
    if (!navigator.onLine) throw new Error('Sedang offline. Sambungkan internet untuk menghitung rute jalan.');
    const points = [from,to].map(p=>`${p.lng.toFixed(6)},${p.lat.toFixed(6)}`).join(';');
    const cached = routeCache.get(points);
    if (cached && Date.now()-cached.time < 5*60*1000) { if(signal?.aborted)throw abortError(); return cached.data; }
    const task = routeQueue.catch(()=>{}).then(async()=>{
      await wait(Math.max(0,1100-(Date.now()-lastRequest)),signal);
      if(signal?.aborted)throw abortError();
      const controller = new AbortController(), timer = setTimeout(()=>controller.abort(),20000);
      const abort=()=>controller.abort(); signal?.addEventListener('abort',abort,{once:true});
      lastRequest=Date.now();
      try {
        const params=new URLSearchParams({geometries:'geojson',overview:'full',alternatives:'true',steps:'true',generate_hints:'false',radiuses:'500;500'});
        const response=await fetch(ROUTER+points+'?'+params,{signal:controller.signal,referrerPolicy:'strict-origin-when-cross-origin'});
        const data=await response.json();
        if(data.code==='NoRoute')throw new Error('OSRM tidak menemukan rute jalan antara dua titik ini.');
        if(data.code==='NoSegment')throw new Error('Titik belum terhubung ke jalan dalam radius 500 m. Pindahkan titik lebih dekat ke jalan.');
        if(!response.ok||data.code!=='Ok')throw new Error('Layanan routing belum tersedia. Coba lagi sebentar.');
        const routes=(data.routes||[]).filter(r=>r.geometry?.type==='LineString'&&r.geometry.coordinates.length>1&&r.geometry.coordinates.every(p=>p.length>=2&&p.slice(0,2).every(Number.isFinite))&&Number.isFinite(r.distance)&&Number.isFinite(r.duration));
        if(!routes.length)throw new Error('Layanan tidak mengembalikan geometri jalan yang valid.');
        const result={routes,waypoints:data.waypoints||[],fetchedAt:new Date().toISOString()};
        routeCache.set(points,{time:Date.now(),data:result});if(routeCache.size>20)routeCache.delete(routeCache.keys().next().value);
        return result;
      } catch(error) {
        if(signal?.aborted)throw abortError();
        if(controller.signal.aborted)throw new Error('Layanan routing terlalu lama merespons. Coba lagi.');
        if(error instanceof TypeError)throw new Error('Rute gagal dimuat. Periksa koneksi atau coba kembali.');
        throw error;
      } finally {clearTimeout(timer);signal?.removeEventListener('abort',abort);}
    });
    routeQueue=task.catch(()=>{});return task;
  }
  function segmentDistance(point,a,b) {
    const k=Math.PI/180*6371008.8, cosine=Math.cos(point.lat*Math.PI/180);
    const ax=(a[0]-point.lng)*k*cosine, ay=(a[1]-point.lat)*k;
    const bx=(b[0]-point.lng)*k*cosine, by=(b[1]-point.lat)*k;
    const dx=bx-ax,dy=by-ay,den=dx*dx+dy*dy;
    const t=den?Math.max(0,Math.min(1,-(ax*dx+ay*dy)/den)):0;
    return Math.hypot(ax+t*dx,ay+t*dy);
  }
  function conflicts(route,reports,radius=75) {
    const points=route.geometry.coordinates;
    return reports.filter(r=>r.status==='VERIFIED'&&validCoordinate(r)&&points.some((p,i)=>i>0&&segmentDistance(r,points[i-1],p)<=radius));
  }
  const distance=value=>value>=1000?(value/1000).toLocaleString('id-ID',{maximumFractionDigits:1})+' km':Math.round(value)+' m';
  const duration=value=>{const m=Math.max(1,Math.round(value/60));return m>=60?`${Math.floor(m/60)} jam ${m%60} menit`:`${m} menit`};
  function drawRoute(map,route,{color='#60a5fa',weight=5,opacity=1}={}) {
    const latlngs=route.geometry.coordinates.map(([lng,lat])=>[lat,lng]);
    return L.polyline(latlngs,{color,weight,opacity,lineCap:'round',lineJoin:'round'}).addTo(map);
  }
  function attributeRoutes(map){map.attributionControl?.addAttribution(ROUTE_ATTR)}
  function clearPreview(map){map._roadPreviewController?.abort();if(map._roadPreviewLayer){map.removeLayer(map._roadPreviewLayer);map._roadPreviewLayer=null}}
  async function preview(map,from,to,name,targetId) {
    clearPreview(map);const controller=new AbortController();map._roadPreviewController=controller;
    const el=document.getElementById(targetId);if(!el)return;
    el.innerHTML='<span class="route-loading">◌ Menghitung geometri jalan OSM…</span>';
    try {
      const data=await requestRoutes(from,to,{signal:controller.signal});if(controller.signal.aborted||!el.isConnected)return;
      const r=data.routes[0];map._roadPreviewLayer=drawRoute(map,r);attributeRoutes(map);map.fitBounds(map._roadPreviewLayer.getBounds(),{padding:[35,35]});
      el.innerHTML=`<b>${escape(distance(r.distance))} · ±${escape(duration(r.duration))}</b><small>Posko Bandung → ${escape(name)}<br>Geometri OSRM / OSM. Kondisi penutupan jalan lokal belum dihitung.</small>`;
    } catch(error){if(error.name!=='AbortError'&&el.isConnected)el.textContent=error.message;}
  }
  window.LokaMap={installLayers,requestRoutes,drawRoute,conflicts,distance,duration,attributeRoutes,preview,clearPreview,escape,
    metersPerPixel,terrainPixel,slopeColor,segmentDistance};
})();
