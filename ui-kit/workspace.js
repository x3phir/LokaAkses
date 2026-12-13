/* Docked map workspace: independent navigation/info collapse and compact tools. */
(() => {
  const $ = s => document.querySelector(s);
  const icons = {
    panel:'<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v16"/>',
    close:'<path d="m6 6 12 12M18 6 6 18"/>',
    focus:'<path d="M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5"/>',
    chevron:'<path d="m14 6-6 6 6 6"/>',
    legend:'<circle cx="6" cy="6" r="2"/><path d="M11 6h10M4 12h4m3 0h10M4 18h4m3 0h10"/>',
  };
  const icon = name => `<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name]}</svg>`;
  let map=null,ready=false,tab='villages',focusRestore=null;
  let settings={navCollapsed:true,infoOpen:innerWidth>1024};
  try{settings={...settings,...JSON.parse(localStorage.getItem('lokaakses-workspace-layout')||'{}')}}catch{}
  if(innerWidth<=768)settings.infoOpen=false;
  function persist(){try{localStorage.setItem('lokaakses-workspace-layout',JSON.stringify(settings))}catch{}}
  function resizeMap(){requestAnimationFrame(()=>map?.invalidateSize({pan:false,animate:false}))}
  function apply(){
    document.body.classList.toggle('nav-collapsed',settings.navCollapsed);
    document.body.classList.toggle('map-info-collapsed',!settings.infoOpen);
    const info=$('#mapInformation');if(info){info.toggleAttribute('inert',!settings.infoOpen);info.setAttribute('aria-hidden',String(!settings.infoOpen))}
    const toggle=$('#mapInfoToggle');if(toggle){toggle.setAttribute('aria-expanded',String(settings.infoOpen));toggle.classList.toggle('is-active',settings.infoOpen)}
    const collapse=$('#collapseNavigation');if(collapse){collapse.setAttribute('aria-expanded',String(!settings.navCollapsed));collapse.setAttribute('aria-label',settings.navCollapsed?'Perluas navigasi':'Lipat navigasi');collapse.title=collapse.getAttribute('aria-label')}
    persist();resizeMap();
  }
  function syncRail(){
    const rail=$('#appRail');if(!rail)return;
    if(!$('#collapseNavigation')){
      const header=document.createElement('div');header.className='rail-collapse-header';
      header.innerHTML=`<span>Workspace</span><button id="collapseNavigation" type="button" class="workspace-icon-button" aria-controls="appRail">${icon('panel')}</button>`;
      rail.prepend(header);$('#collapseNavigation').onclick=()=>{settings.navCollapsed=!settings.navCollapsed;focusRestore=null;$('#mapFocusToggle')?.setAttribute('aria-pressed','false');apply()};
    }
    rail.querySelectorAll('.rail-link').forEach(link=>{
      for(const node of [...link.childNodes])if(node.nodeType===Node.TEXT_NODE&&node.textContent.trim()){
        const label=document.createElement('span');label.className='rail-text';label.textContent=node.textContent.trim();node.replaceWith(label);
      }
      const text=link.querySelector('.rail-text')?.textContent||link.textContent.trim();link.title=text;link.setAttribute('aria-label',text);
    });
    apply();
  }
  function setInfo(open,{focus=false}={}){settings.infoOpen=open;focusRestore=null;$('#mapFocusToggle')?.setAttribute('aria-pressed','false');apply();if(focus)(open?$('#mapInfoClose'):$('#mapInfoToggle'))?.focus()}
  function selectTab(next){tab=next;document.querySelectorAll('[data-map-tab]').forEach(b=>{const active=b.dataset.mapTab===tab;b.classList.toggle('active',active);b.setAttribute('aria-pressed',String(active))});document.querySelectorAll('[data-map-panel]').forEach(el=>el.hidden=el.dataset.mapPanel!==tab)}
  function showVillage(){if(!ready)return;selectTab('villages');setInfo(true);$('#mapInformation').scrollTop=0}
  function init(mainMap){
    if(ready)return;map=mainMap;const wrap=$('.map-wrap'),info=$('.sidebar');if(!wrap||!info)return;ready=true;
    info.id='mapInformation';info.setAttribute('aria-label','Informasi peta');
    const villageList=$('#villageList').parentElement,detail=$('#detail'),overview=$('.overview'),sidebrand=$('.sidebrand'),foot=$('.side-foot');
    const analytics=[$('.right-float'),$('.routes-float'),$('.bottom-panel')].filter(Boolean);
    const mode=$('.mode-toggle'),source=$('.attribution-note'),legend=$('.legend-mini'),status=$('.status-chip');
    const toolbar=document.createElement('div');toolbar.className='map-workspace-toolbar';
    toolbar.innerHTML=`<div class="map-toolbar-leading"><button id="mapInfoToggle" type="button" class="map-tool-button" aria-controls="mapInformation">${icon('panel')}<span>Informasi</span></button><span class="map-workspace-title">Peta konektivitas</span></div><div class="map-toolbar-actions"><button id="mapLegendToggle" type="button" class="map-tool-button">${icon('legend')}<span>Legenda</span></button><button id="mapFocusToggle" type="button" class="map-tool-button" aria-pressed="false" title="Lipat kedua panel">${icon('focus')}<span>Fokus peta</span></button></div>`;
    toolbar.querySelector('.map-toolbar-actions').prepend(mode);wrap.prepend(toolbar);
    source.classList.add('map-source-strip');source.innerHTML='<div><b>MAGMA Indonesia, PVMBG</b><span>Waktu pembaruan sumber dan cache belum tersedia · Data operasional contoh</span></div><p>Aplikasi ini bukan kanal peringatan resmi PVMBG.</p>';toolbar.after(source);
    const footer=document.createElement('div');footer.className='map-workspace-footer';footer.innerHTML='<span>Bandung Raya · 53 desa contoh</span><span>Status konektivitas bukan status kebencanaan.</span>';wrap.append(footer);
    info.replaceChildren();
    const head=document.createElement('div');head.className='map-info-heading';head.innerHTML=`<div><h2>Informasi peta</h2><span>Bandung Raya · Data contoh</span></div><button id="mapInfoClose" type="button" class="workspace-icon-button" aria-label="Lipat informasi peta">${icon('close')}</button>`;
    const tabs=document.createElement('div');tabs.className='map-info-tabs';tabs.setAttribute('aria-label','Bagian informasi peta');tabs.innerHTML='<button type="button" data-map-tab="villages">Desa</button><button type="button" data-map-tab="overview">Ringkasan</button><button type="button" data-map-tab="legend">Legenda</button>';
    const content=document.createElement('div');content.className='map-info-content';
    const villages=document.createElement('section');villages.dataset.mapPanel='villages';villages.append(villageList,detail);
    const summary=document.createElement('section');summary.dataset.mapPanel='overview';summary.className='info-analysis';if(sidebrand)summary.append(sidebrand);summary.append(overview,...analytics);
    const key=document.createElement('section');key.dataset.mapPanel='legend';key.className='info-legend';key.innerHTML='<h3>Status konektivitas</h3>';key.append(legend);key.insertAdjacentHTML('beforeend','<div class="full-map-legend"><p><b>?</b> Tidak terhitung</p><p><b>×</b> Titik laporan terverifikasi, radius pemeriksaan 75 m</p><p><b>┄</b> Berpotensi terdampak · Perlu verifikasi</p><p><b>━</b> Rute jalan dari OSRM / OSM</p></div><p class="map-panel-hint">Status ditampilkan dengan simbol dan teks. Gunakan menu layer di kanan atas peta untuk mengganti peta dasar atau mengaktifkan relief dan kemiringan lereng.</p>');
    content.append(villages,summary,key);info.append(head,tabs,content);if(foot){foot.classList.add('map-info-foot');info.append(foot)}
    if(status)status.remove();
    tabs.addEventListener('click',e=>{const b=e.target.closest('[data-map-tab]');if(b)selectTab(b.dataset.mapTab)});
    tabs.addEventListener('keydown',e=>{if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key)||!e.target.matches('button'))return;const buttons=[...tabs.querySelectorAll('button')];let index=buttons.indexOf(e.target);index=e.key==='Home'?0:e.key==='End'?buttons.length-1:(index+(e.key==='ArrowLeft'?-1:1)+buttons.length)%buttons.length;e.preventDefault();buttons[index].click();buttons[index].focus()});
    $('#mapInfoToggle').onclick=()=>setInfo(!settings.infoOpen);
    $('#mapInfoClose').onclick=()=>setInfo(false,{focus:true});
    $('#mapLegendToggle').onclick=()=>{if(settings.infoOpen&&tab==='legend')setInfo(false);else{selectTab('legend');setInfo(true)}};
    $('#mapFocusToggle').onclick=()=>{if(focusRestore){settings={...focusRestore};focusRestore=null;$('#mapFocusToggle').setAttribute('aria-pressed','false')}else{focusRestore={...settings};settings.navCollapsed=true;settings.infoOpen=false;$('#mapFocusToggle').setAttribute('aria-pressed','true')}apply()};
    document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('#uiModal')&&info.contains(document.activeElement)){e.preventDefault();setInfo(false,{focus:true})}});
    let mobile=innerWidth<=768;window.addEventListener('resize',()=>{const next=innerWidth<=768;if(next!==mobile){mobile=next;if(mobile)setInfo(false)}resizeMap()});
    if(window.ResizeObserver)new ResizeObserver(resizeMap).observe($('#map'));
    selectTab('villages');syncRail();
  }
  window.WorkspaceLayout={init,syncRail,showVillage};
})();
