import fs from 'node:fs';
import assert from 'node:assert/strict';
import { JSDOM, VirtualConsole } from 'jsdom';

// Check the exported component DOM and existing interactions without fetching
// OSM tiles. Layout, CDN availability, and browser painting are not checked here.
const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const scripts = [...html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g)].map(m => m[1]).join('\n;\n');
const routes = ['/data-resmi','/tentang','/kerentanan','/masuk','/relawan/lapor','/relawan/laporan-saya','/relawan/rute','/koordinator/verifikasi','/koordinator/verifikasi/LP-1042','/koordinator/prioritas','/koordinator/sitrep','/koordinator/fasilitas','/koordinator/akun','/koordinator/audit'];
function leaflet(document) {
  const polylines=[];
  class Layer {
    addTo(map) { map?.layers?.add(this); return this; }
    bindTooltip() { return this; }
    openTooltip() { return this; }
    on() { return this; }
    setIcon() { return this; }
    getBounds() { return {}; }
    getLatLng() { return { lat: -6.9, lng: 107.6 }; }
    remove() { return this; }
  }
  class Marker extends Layer {}
  class Polyline extends Layer {}
  function control(){return {addTo(){this.container=this.onAdd?.();return this},getContainer(){return this.container}}}
  control.layers=()=>new Layer();
  return {
    _polylines:polylines,
    control, DomUtil:{create(tag,className){const el=document.createElement(tag);el.className=className;return el}},
    GridLayer:{extend:()=>class extends Layer{}},
    Marker, Polyline,
    map(el) { return {layers:new Set(),attributionControl:{addAttribution(){}},setView(){return this},invalidateSize(){},flyTo(){},panTo(){},getZoom(){return 11},zoomIn(){},zoomOut(){},on(){},getContainer(){return typeof el==='string'?document.getElementById(el):el},remove(){},removeLayer(l){this.layers.delete(l)},hasLayer(l){return this.layers.has(l)},eachLayer(fn){this.layers.forEach(fn)},fitBounds(){}}; },
    tileLayer:()=>new Layer(), marker:()=>new Marker(), polyline:(coords,options)=>{const line=new Polyline();line.coords=coords;line.options=options;polylines.push(line);return line}, circle:()=>new Layer(), layerGroup:()=>new Layer(), divIcon:()=>({}), latLng:(lat,lng)=>({lat,lng}),
  };
}
function create(role) {
  const errors=[];
  const virtualConsole=new VirtualConsole();
  virtualConsole.on('jsdomError',error=>errors.push(error));
  const dom = new JSDOM(html, { url:'http://localhost:8000/', runScripts:'outside-only', pretendToBeVisual:true, virtualConsole });
  const w=dom.window;
  w.addEventListener('error',e=>{errors.push(e.error||e.message);e.preventDefault()});
  w.structuredClone=structuredClone; w.L=leaflet(w.document);
  w.HTMLElement.prototype.scrollIntoView=function(){};
  if(role) w.sessionStorage.setItem('lokaakses-session',JSON.stringify({role,name:role==='admin'?'Arif Rahman':'Dian Pratama',email:role==='admin'?'koordinator@demo.id':'relawan@demo.id'}));
  w.eval(scripts);
  return { dom,w,d:w.document,errors,go(path){w.location.hash=path;w.dispatchEvent(new w.HashChangeEvent('hashchange'));assert.deepEqual(errors,[],role+' '+path+' has no runtime errors');} };
}
let count=0;
for(const role of [null,'responder','admin']) {
  const app=create(role);
  for(const path of routes) {
    app.go(path);count++;
    assert(app.d.querySelector('#workspacePage h1'),role+' '+path+' has a heading');
    assert(app.d.querySelector('#workspacePage [data-slot="button"]') || app.d.querySelector('#workspacePage [data-slot="card"]'),role+' '+path+' renders a kit component');
    if(role==='responder'&&path.startsWith('/koordinator/')) assert.equal(app.d.querySelector('#workspacePage h1').textContent,'Anda tidak memiliki akses');
  }
  if(role==='admin') {
    app.go('/koordinator/verifikasi/LP-1042');
    const edge=app.d.querySelector('#reviewEdge');
    assert(app.d.querySelector('#approveReport').disabled,'Approve requires a road selection');
    edge.value='Jl. Kolonel Masturi';edge.dispatchEvent(new app.w.Event('change'));
    assert(!app.d.querySelector('#approveReport').disabled);
    app.d.querySelector('#approveReport').click();
    assert(JSON.parse(app.w.localStorage.getItem('lokaakses-prototype-v2')).reports.find(r=>r.id==='LP-1042').status==='VERIFIED');
    app.go('/koordinator/fasilitas');
    app.d.querySelector('[data-action="addFacility"]').click();
    assert(app.d.querySelector('#uiModal [data-slot="input"]'),'Facility modal renders real kit inputs');
    app.d.querySelector('[data-action="closeModal"]').click();
    app.go('/koordinator/audit');
    app.d.querySelector('#auditAction').value='report.approve';
    app.d.querySelector('#auditAction').dispatchEvent(new app.w.Event('change'));
    assert(app.d.querySelector('#auditTable [data-slot="table"]'),'Filtered audit table uses kit markup');
  }
  assert.deepEqual(app.errors,[],'No uncaught errors during interactions');
  app.dom.window.close();
}
const app=create(null);
app.go('/');
const navWasCollapsed=app.d.body.classList.contains('nav-collapsed');
app.d.querySelector('#collapseNavigation').click();
assert.equal(app.d.body.classList.contains('nav-collapsed'),!navWasCollapsed,'Desktop rail toggles independently');
if(app.d.body.classList.contains('map-info-collapsed'))app.d.querySelector('#mapInfoToggle').click();
assert.equal(app.d.querySelector('#mapInfoToggle').getAttribute('aria-expanded'),'true');
const navBeforeFocus=app.d.body.classList.contains('nav-collapsed');
app.d.querySelector('#mapFocusToggle').click();
assert(app.d.body.classList.contains('nav-collapsed')&&app.d.body.classList.contains('map-info-collapsed'),'Focus map collapses both panels');
app.d.querySelector('#mapFocusToggle').click();
assert.equal(app.d.body.classList.contains('nav-collapsed'),navBeforeFocus,'Focus map restores previous navigation state');
assert(!app.d.body.classList.contains('map-info-collapsed'),'Focus map restores the information panel');
app.d.querySelector('#mapLegendToggle').click();
assert(!app.d.querySelector('[data-map-panel="legend"]').hidden,'Legend opens in the docked panel');
assert(app.d.querySelector('[data-map-panel="overview"]').hidden,'Analytics remain hidden until requested');
app.d.querySelector('#mapInfoClose').click();
assert(app.d.querySelector('#mapInformation').hasAttribute('inert'),'Collapsed information is removed from keyboard navigation');
assert.equal(app.d.activeElement.id,'mapInfoToggle');
app.d.querySelector('.village[data-place="Lembang"]').click();
assert(!app.d.body.classList.contains('map-info-collapsed'),'Selecting a village reveals its details');
assert(!app.d.querySelector('[data-map-panel="villages"]').hidden);
assert(app.d.querySelector('#mapInformation .bottom-panel'),'Charts are docked in the information panel');
assert(!app.d.querySelector('.map-wrap .bottom-panel')&&!app.d.querySelector('.map-wrap .right-float'),'Floating chart/report cards no longer occupy the map canvas');
assert(app.d.querySelector('.map-wrap .map-source-strip').textContent.includes('bukan kanal peringatan resmi'),'Required source attribution stays outside collapsible information');
assert(app.w.localStorage.getItem('lokaakses-workspace-layout'),'Panel preferences persist');
const tokens=JSON.parse(fs.readFileSync(new URL('./mingabridge-tokens.json',import.meta.url),'utf8'));
const rootStyle=app.w.getComputedStyle(app.d.documentElement);
for(const name of ['background','primary','primary-foreground','border','muted-foreground'])assert.equal(rootStyle.getPropertyValue('--'+name).trim(),tokens.shadcn.dark[name],'MingaBridge token '+name+' is embedded in the exported CSS');
Object.defineProperty(app.w,'innerWidth',{value:390,writable:true});
app.w.dispatchEvent(new app.w.Event('resize'));
app.d.querySelector('#mobileMenu').click();
assert(app.d.body.classList.contains('mobile-nav-open'),'Mobile drawer opens');
assert.equal(app.d.querySelector('#mobileMenu').getAttribute('aria-expanded'),'true');
assert(!app.d.querySelector('#appRail').hasAttribute('inert'));
app.d.dispatchEvent(new app.w.KeyboardEvent('keydown',{key:'Escape',bubbles:true}));
assert(!app.d.body.classList.contains('mobile-nav-open'),'Escape closes mobile drawer');
assert(app.d.querySelector('#appRail').hasAttribute('inert'),'Closed drawer is removed from the tab sequence');
assert.equal(app.d.activeElement.id,'mobileMenu','Drawer restores keyboard focus');
app.w.innerWidth=1280;app.w.dispatchEvent(new app.w.Event('resize'));
app.go('/masuk');
app.d.querySelector('[data-demo="responder"]').click();
app.d.querySelector('#loginForm').dispatchEvent(new app.w.Event('submit',{cancelable:true,bubbles:true}));
assert(JSON.parse(app.w.sessionStorage.getItem('lokaakses-session')).role==='responder');
app.go('/relawan/lapor');
app.d.querySelector('#latitude').value='-6.81';app.d.querySelector('#longitude').value='107.61';app.d.querySelector('#description').value='Jalan tertutup material, akses roda empat terputus.';
app.d.querySelector('#reportForm').dispatchEvent(new app.w.Event('submit',{cancelable:true,bubbles:true}));
await new Promise(resolve=>setTimeout(resolve,30));
assert.equal(JSON.parse(app.w.localStorage.getItem('lokaakses-prototype-v2')).reports.length,5,'Report flow still saves after kit conversion');
app.go('/relawan/laporan-saya');
assert(app.d.querySelector('[data-slot="badge"]'),'Report status uses kit Badge');
// Frozen service response fixture: verifies exact geometry propagation and
// server-provided distance rather than any preconfigured village distance.
app.go('/relawan/rute');
await new Promise(resolve=>setTimeout(resolve,30));
assert([...app.d.querySelectorAll('#routeForm [data-page-mode]')].every(b=>b.type==='button'),'Mode controls do not accidentally submit route forms');
assert.equal(app.w.L._polylines.length,0,'No fabricated route lines before a successful response');
const fixture={code:'Ok',waypoints:[{name:'Jalan A'},{name:'Jalan B'}],routes:[{distance:18432,duration:2200,geometry:{type:'LineString',coordinates:[[107.609,-6.917],[107.611,-6.905],[107.6175,-6.8116]]},legs:[{steps:[{name:'Jalan A',distance:150,maneuver:{type:'depart'}}]}]}]};
let requests=0;
app.w.fetch=async(url,options)=>{requests++;assert(url.startsWith('https://routing.openstreetmap.de/routed-car/route/v1/driving/107.609000,-6.917000;107.617500,-6.811600?'));assert(url.includes('geometries=geojson'));assert.equal(options.referrerPolicy,'strict-origin-when-cross-origin');return {ok:true,json:async()=>structuredClone(fixture)}};
app.d.querySelector('#routeForm').dispatchEvent(new app.w.Event('submit',{cancelable:true,bubbles:true}));
await new Promise(resolve=>setTimeout(resolve,100));
assert(app.d.querySelector('#routeResult').textContent.includes('18,4 km'),'Distance comes from OSRM response');
assert.deepEqual(Array.from(app.w.L._polylines.at(-1).coords,p=>Array.from(p)),fixture.routes[0].geometry.coordinates.map(([lng,lat])=>[lat,lng]),'Exact server road geometry is drawn');
await app.w.LokaMap.requestRoutes({lat:-6.917,lng:107.609},{lat:-6.8116,lng:107.6175});assert.equal(requests,1,'Repeated route queries reuse the in-memory cache');
assert.equal(app.w.LokaMap.conflicts(fixture.routes[0],[{status:'VERIFIED',lat:-6.905,lng:107.611}]).length,1,'Segment intersection detects a report');
assert.equal(app.w.LokaMap.conflicts(fixture.routes[0],[{status:'PENDING',lat:-6.905,lng:107.611}]).length,0,'Pending reports do not become closures');
assert.deepEqual(Array.from(app.w.LokaMap.terrainPixel(0,0,'slope')),[0,0,0,0],'Flat terrain is transparent');
assert.deepEqual(Array.from(app.w.LokaMap.terrainPixel(1,0,'slope')),[113,66,156,190],'45-degree terrain maps to the steep slope class');
assert.equal(app.w.LokaMap.metersPerPixel(12,0),app.w.LokaMap.metersPerPixel(11,0)/2);
app.w.fetch=async()=>({ok:false,json:async()=>({code:'NoSegment'})});
await assert.rejects(()=>app.w.LokaMap.requestRoutes({lat:-6.88,lng:107.6},{lat:-6.8116,lng:107.6175}),/radius 500 m/);
const abort=new app.w.AbortController();abort.abort();
await assert.rejects(()=>app.w.LokaMap.requestRoutes({lat:-6.89,lng:107.61},{lat:-6.8116,lng:107.6175},{signal:abort.signal}),error=>error.name==='AbortError');
assert.deepEqual(app.errors,[],'No uncaught errors during report submission');
app.dom.window.close();
console.log(`PASS: ${count} route/role renders; kit DOM; login, reports, verification, facilities, audit; routing geometry, API coordinates, cache, cancellation, NoSegment, report intersection, terrain math. Service and map fixtures used; no tile requests.`);
