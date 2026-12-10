/* ============================================================================
   STACKDEALS · SHELL  v3
   Shared chrome only. Announcement is opt-in per page. Panel lives on body.
   Mobile bottom bar adapted from giveaway.html.
   ========================================================================== */
(function () {
  'use strict';
  if (window.__sdShellLoaded) return;
  window.__sdShellLoaded = true;

  var ROUTES={home:'/',deals:'/deals/',bonus:'/offerwall/',giveaway:'/giveaway.html',
    rules:'/contest-rules.html',privacy:'/privacy.html',terms:'/terms.html',contact:'/contact.html'};
  var API='/api',SK='sd_session',RK='sd_ref',CK='sd_camp_cache',CT=300000,POLL=45000,BP=900;
  var LABEL={home:'',deals:'Finds',bonus:'Bonus Tasks',giveaway:'Giveaway',legal:''};
  var BELL='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>';
  var NT={offer_credit:{i:'⚡',c:'amber'},referral_offer:{i:'🎉',c:'green'},referral_verify:{i:'🤝',c:'green'},
    winner:{i:'🏆',c:'amber'},welcome:{i:'🎟️',c:'blue'},countdown:{i:'⏳',c:'rose'},
    streak_reminder:{i:'🔥',c:'amber'},reward_unlocked:{i:'🎁',c:'violet'},signin:{i:'👋',c:'blue'}};

  function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c];});}
  function num(n){var v=Number(n);return isFinite(v)?v:0;}
  function fmt(n){return num(n).toLocaleString();}
  function ago(ts){var s=Math.max(0,Math.floor(Date.now()/1000)-num(ts));if(s<60)return'now';if(s<3600)return Math.floor(s/60)+'m ago';if(s<86400)return Math.floor(s/3600)+'h ago';return Math.floor(s/86400)+'d ago';}
  function safeUrl(u){var s=String(u==null?'':u).trim();return /^https?:\/\//i.test(s)?s:(/^\/[^/]/.test(s)||s==='/'?s:'');}
  function isMobile(){return window.innerWidth<=BP;}
  function leftText(ts){var l=num(ts)-Math.floor(Date.now()/1000);if(l<=0)return'closed';var d=Math.floor(l/86400);if(d>=1)return d+'d left';var h=Math.floor(l/3600);return h>=1?h+'h left':Math.max(1,Math.floor(l/60))+'m left';}
  var store={get:function(k){try{return localStorage.getItem(k);}catch(e){return null;}},set:function(k,v){try{localStorage.setItem(k,v);}catch(e){}},del:function(k){try{localStorage.removeItem(k);}catch(e){}}};
  var mem={get:function(k){try{return sessionStorage.getItem(k);}catch(e){return null;}},set:function(k,v){try{sessionStorage.setItem(k,v);}catch(e){}}};

  async function api(p,o){
    var r;try{r=await fetch(API+p,o||{});}catch(e){return{ok:false,error:'Cannot reach the server.',_net:true};}
    var t='';try{t=await r.text();}catch(e){}
    try{var d=JSON.parse(t);if(d&&typeof d==='object')return d;return{ok:false,error:'Unexpected response ('+r.status+')'};}
    catch(e){return{ok:false,error:'Server error ('+r.status+')'};}
  }

  var S={surface:'home',session:null,me:null,unread:0,points:0,campaigns:[],primary:null,
    notifs:null,loadingMe:false,loadingN:false,lastMe:0,drawer:false,panel:false,sheet:false,
    sheetClose:null,lastFocus:null,baseTitle:document.title,timer:null,mounted:false,offline:false,
    loadedCamp:false,announced:false,barAuto:false};

  var bus={};
  function on(e,f){(bus[e]=bus[e]||[]).push(f);}
  function emit(e,d){(bus[e]||[]).forEach(function(f){try{f(d);}catch(x){}});}

  var CSS='.sd-offline{background:#fffbeb;border-bottom:1px solid #fde68a;color:#92400e;font-size:12px;font-weight:700;text-align:center;padding:7px 14px}';
  function injectCss(){if(document.getElementById('sd-shell-css'))return;var s=document.createElement('style');s.id='sd-shell-css';s.textContent=CSS;document.head.appendChild(s);}

  /* ---------------- toast ---------------- */
  var th=null;
  function toast(msg,kind,ms){
    if(!th){th=document.createElement('div');th.className='sd-toasts';th.setAttribute('aria-live','polite');document.body.appendChild(th);}
    var el=document.createElement('div');el.className='sd-toast'+(kind?' '+kind:'');el.textContent=String(msg);
    th.appendChild(el);requestAnimationFrame(function(){el.classList.add('in');});
    setTimeout(function(){el.classList.remove('in');setTimeout(function(){if(el.parentNode)el.parentNode.removeChild(el);},260);},Math.max(1700,num(ms)||3300));
    while(th.children.length>3)th.removeChild(th.firstChild);
  }

  /* ---------------- generic sheet ---------------- */
  var sh=null,sho=null;
  function buildSheet(){
    if(sh)return;
    sho=document.createElement('div');sho.className='sd-sheet-overlay';sho.addEventListener('click',closeSheet);document.body.appendChild(sho);
    sh=document.createElement('div');sh.className='sd-sheet';sh.setAttribute('role','dialog');sh.setAttribute('aria-modal','true');
    sh.innerHTML='<div class="sd-sheet-grip"></div><div class="sd-sheet-head"><h3 id="sd-sh-t">Details</h3><button class="sd-sheet-close" id="sd-sh-x" aria-label="Close">✕</button></div><div class="sd-sheet-body" id="sd-sh-b"></div>';
    document.body.appendChild(sh);
    document.getElementById('sd-sh-x').addEventListener('click',closeSheet);
    sh.addEventListener('keydown',function(e){
      if(e.key!=='Tab')return;
      var f=sh.querySelectorAll('a[href],button:not([disabled]),input:not([disabled]),select,textarea,[tabindex]:not([tabindex="-1"])');
      if(!f.length)return;var a=f[0],z=f[f.length-1];
      if(e.shiftKey&&document.activeElement===a){e.preventDefault();z.focus();}
      else if(!e.shiftKey&&document.activeElement===z){e.preventDefault();a.focus();}
    });
  }
  function openSheet(o){
    buildSheet();o=o||{};S.lastFocus=document.activeElement;
    document.getElementById('sd-sh-t').textContent=o.title||'Details';
    document.getElementById('sd-sh-b').innerHTML=o.html||'';
    S.sheetClose=typeof o.onClose==='function'?o.onClose:null;
    sho.classList.add('open');sh.classList.add('open');S.sheet=true;lock();
    if(typeof o.onMount==='function'){try{o.onMount(document.getElementById('sd-sh-b'));}catch(e){}}
    setTimeout(function(){var f=sh.querySelector('input,select,textarea,button:not(.sd-sheet-close),a[href]');if(f)f.focus();else document.getElementById('sd-sh-x').focus();},60);
  }
  function closeSheet(){
    if(!sh||!S.sheet)return;
    sh.classList.remove('open');sho.classList.remove('open');S.sheet=false;lock();
    if(S.lastFocus&&S.lastFocus.focus){try{S.lastFocus.focus();}catch(e){}}
    if(S.sheetClose){try{S.sheetClose();}catch(e){}S.sheetClose=null;}
  }
  function lock(){document.body.style.overflow=(S.drawer||S.sheet||(S.panel&&isMobile()))?'hidden':'';}

  /* ---------------- badge ---------------- */
  function badge(n){
    var v=Math.max(0,num(n));
    document.title=v>0?'('+v+') '+S.baseTitle:S.baseTitle;
    try{
      if(v>0&&navigator.setAppBadge)navigator.setAppBadge(v).catch(function(){});
      else if(navigator.clearAppBadge)navigator.clearAppBadge().catch(function(){});
    }catch(e){}
  }

  /* ---------------- session ---------------- */
  function readUrl(){
    try{
      var p=new URLSearchParams(location.search),s=p.get('session');
      if(s){store.set(SK,s);p.delete('session');var q=p.toString();history.replaceState({},document.title,location.pathname+(q?'?'+q:'')+location.hash);}
      var r=p.get('ref');if(r&&/^[a-zA-Z0-9_-]{3,20}$/.test(r))store.set(RK,r);
    }catch(e){}
    S.session=store.get(SK)||null;
  }
  async function refreshMe(force){
    if(!S.session||S.loadingMe)return;
    if(!force&&Date.now()-S.lastMe<4000)return;
    S.loadingMe=true;
    var res=await api('/me?session='+encodeURIComponent(S.session));
    S.loadingMe=false;S.lastMe=Date.now();
    if(res&&res._net){setOffline(true);return;}
    setOffline(false);
    if(!res||!res.ok||!res.me){clearSession();return;}
    var prev=S.points;
    S.me=res.me;S.unread=num(res.unread_notifications);
    S.points=res.campaign_points!=null?num(res.campaign_points):num(res.me.points);
    badge(S.unread);paintIdentity();paintBar();
    if(prev&&S.points>prev){
      toast('+'+fmt(S.points-prev)+' entries confirmed 🎉','gold');
      var p=document.getElementById('sd-pill');
      if(p){p.classList.add('bump');setTimeout(function(){p.classList.remove('bump');},640);}
      var b=document.getElementById('sd-bell');
      if(b){b.classList.add('ring');setTimeout(function(){b.classList.remove('ring');},760);}
    }
    emit('sd:me',{me:S.me,points:S.points,unread:S.unread});
  }
  function clearSession(){store.del(SK);S.session=null;S.me=null;S.unread=0;S.points=0;S.notifs=null;badge(0);closePanel();paintIdentity();paintBar();emit('sd:session',{signedIn:false});}
  function setSession(t){if(!t)return;store.set(SK,t);S.session=t;S.lastMe=0;refreshMe(true);emit('sd:session',{signedIn:true});}
  function setOffline(on){
    if(S.offline===on)return;S.offline=on;
    var b=document.getElementById('sd-offline');
    if(on){if(!b&&S.mounted){b=document.createElement('div');b.id='sd-offline';b.className='sd-offline';b.textContent='Offline — showing what we last loaded.';var h=document.getElementById('sd-shell');if(h)h.appendChild(b);}}
    else if(b)b.remove();
  }

  /* ---------------- campaigns ---------------- */
  async function loadCampaigns(){
    try{var raw=mem.get(CK);if(raw){var c=JSON.parse(raw);if(c&&c.t&&Date.now()-c.t<CT&&Array.isArray(c.list)){S.campaigns=c.list;S.primary=c.list[0]||null;S.loadedCamp=true;paintBeacon();paintDrawer();paintBar();return S.campaigns;}}}catch(e){}
    var res=await api('/campaigns');
    S.loadedCamp=true;
    if(res&&res.ok&&Array.isArray(res.campaigns)){
      S.campaigns=res.campaigns;S.primary=res.campaigns[0]||null;
      mem.set(CK,JSON.stringify({t:Date.now(),list:S.campaigns}));
    }
    paintBeacon();paintDrawer();paintBar();
    if(S.announced)paintAnn();
    emit('sd:campaigns',S.campaigns);
    return S.campaigns;
  }

  /* ---------------- announcement (opt-in) ---------------- */
  function announce(opts){
    S.announced=true;
    S.annOpts=opts||{};
    paintAnn();
  }
  function paintAnn(){
    var slot=document.getElementById('sd-ann-slot');if(!slot||!S.announced)return;
    var o=S.annOpts||{};
    var c=S.primary;
    var text=o.text||(c?('🎁 <strong>'+esc(c.title)+'</strong> — '+esc(c.prize_description||'free to enter')):'');
    if(!text){slot.innerHTML='';return;}
    var href=o.href||(c?ROUTES.giveaway+'?id='+encodeURIComponent(c.id):ROUTES.giveaway);
    var label=o.label||'Enter free →';
    slot.innerHTML='<div class="sd-ann"><span class="sd-ann-txt">'+text+'</span><a class="sd-ann-cta" href="'+esc(href)+'">'+esc(label)+'</a></div>';
  }

  /* ---------------- notification panel ---------------- */
  var pn=null,pns=null;
  function buildPanel(){
    if(pn)return;
    pns=document.createElement('div');pns.className='sd-panel-scrim';pns.addEventListener('click',closePanel);document.body.appendChild(pns);
    pn=document.createElement('div');pn.className='sd-panel';pn.id='sd-panel';
    pn.setAttribute('role','dialog');pn.setAttribute('aria-label','Notifications');
    pn.innerHTML='<div class="sd-panel-grip"></div><div class="sd-panel-head"><h3>Notifications</h3><button class="sd-panel-mark" id="sd-pmark">Mark all read</button><button class="sd-panel-x" id="sd-px" aria-label="Close">✕</button></div><div class="sd-panel-body" id="sd-pbody"></div><div class="sd-panel-foot"><a href="'+esc(ROUTES.giveaway)+'">View my entries →</a></div>';
    document.body.appendChild(pn);
    document.getElementById('sd-pmark').addEventListener('click',function(){markAll(false);});
    document.getElementById('sd-px').addEventListener('click',closePanel);
  }
  function placePanel(){
    if(!pn)return;
    if(isMobile()){pn.classList.add('sheet');pn.style.top='';pn.style.right='';pn.style.left='';return;}
    pn.classList.remove('sheet');
    var b=document.getElementById('sd-bell');
    if(!b){pn.style.top='72px';pn.style.right='24px';return;}
    var r=b.getBoundingClientRect();
    pn.style.top=Math.round(r.bottom+10)+'px';
    pn.style.right=Math.max(12,Math.round(window.innerWidth-r.right))+'px';
    pn.style.left='auto';
  }
  async function openPanel(){
    if(!S.session){
      openSheet({title:'Stay in the loop',html:
        '<p style="font-size:13.5px;color:var(--sd-body);margin-bottom:16px;line-height:1.6">Enter a giveaway to track your entries, get credit alerts and hear the moment you win.</p>'+
        '<a class="sd-btn warm full" href="'+esc(ROUTES.giveaway)+'">🎁 Enter free →</a>'+
        '<p style="font-size:11.5px;color:var(--sd-muted);text-align:center;margin-top:12px">No purchase necessary. 18+, US / UK / CA.</p>'});
      return;
    }
    buildPanel();placePanel();
    S.panel=true;pn.classList.add('open');
    if(isMobile()&&pns)pns.classList.add('open');
    var b=document.getElementById('sd-bell');if(b)b.classList.add('on');
    lock();
    var body=document.getElementById('sd-pbody');
    if(!S.notifs)body.innerHTML='<div class="sd-panel-empty"><div class="sd-spin"></div></div>';
    if(S.loadingN)return;
    S.loadingN=true;
    var res=await api('/notifications?session='+encodeURIComponent(S.session));
    S.loadingN=false;
    if(!S.panel)return;
    if(!res||!res.ok){body.innerHTML='<div class="sd-panel-empty"><span class="big">📡</span><h4>Could not load</h4><p>'+esc((res&&res.error)||'Check your connection.')+'</p></div>';return;}
    S.notifs=res.notifications||[];
    renderNotifs();
    if(S.unread>0)markAll(true);
  }
  function renderNotifs(){
    var body=document.getElementById('sd-pbody');if(!body)return;
    var list=S.notifs||[];
    if(!list.length){body.innerHTML='<div class="sd-panel-empty"><span class="big">🔔</span><h4>All quiet for now</h4><p>Check in daily or finish a bonus task and your updates will land here.</p></div>';return;}
    body.innerHTML=list.map(function(n){
      var m=NT[n.type]||{i:'🔔',c:'blue'},cn='';
      if(n.campaign_id){var hit=S.campaigns.filter(function(c){return c.id===n.campaign_id;})[0];cn='<span class="cid">'+esc(hit?hit.title:n.campaign_id)+'</span>';}
      return '<div class="sd-nrow'+(num(n.read)===0?' unread':'')+'"><div class="sd-nic '+m.c+'">'+m.i+'</div><div class="sd-ng"><p>'+esc(n.message)+'</p><div class="sd-nmeta"><time>'+ago(n.created_at)+'</time>'+cn+'</div></div></div>';
    }).join('');
  }
  async function markAll(silent){
    if(!S.session)return;
    await api('/notifications/read',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({session:S.session})});
    S.unread=0;badge(0);
    if(S.notifs)S.notifs=S.notifs.map(function(n){n.read=1;return n;});
    renderNotifs();paintIdentity();paintDrawer();emit('sd:notify',{unread:0});
    if(!silent)toast('All caught up','ok');
  }
  function closePanel(){
    if(!pn||!S.panel)return;
    pn.classList.remove('open');if(pns)pns.classList.remove('open');S.panel=false;
    var b=document.getElementById('sd-bell');if(b)b.classList.remove('on');
    lock();
  }
  function togglePanel(){if(S.panel)closePanel();else openPanel();}

  /* ---------------- header ---------------- */
  function detect(){
    var e=document.body.getAttribute('data-surface');
    if(e&&LABEL.hasOwnProperty(e))return e;
    var p=location.pathname.toLowerCase();
    if(/^\/deals(\/|$)/.test(p))return'deals';
    if(/^\/(bonus|offerwall)(\/|$)/.test(p))return'bonus';
    if(/giveaway/.test(p))return'giveaway';
    if(/(privacy|terms|contest-rules|contact)/.test(p))return'legal';
    return'home';
  }
  function links(){
    var o=[];
    if(S.surface!=='deals')o.push({h:ROUTES.deals,l:'Hot Deals'});
    if(S.surface!=='giveaway')o.push({h:ROUTES.giveaway,l:'Giveaways'});
    if(S.surface!=='bonus')o.push({h:ROUTES.bonus,l:'Bonus Tasks'});
    if(S.surface==='deals')o.push({h:'/deals/tips.html',l:'Deal Tips'});
    o.push({h:ROUTES.rules,l:'Rules'});
    return o.slice(0,4);
  }
  function renderShell(){
    var host=document.getElementById('sd-shell');if(!host)return;
    S.mounted=true;
    var suf=LABEL[S.surface]||'';
    host.innerHTML=
      '<div id="sd-ann-slot"></div>'+
      '<nav class="sd-nav"><div class="sd-nav-in">'+
        '<a href="'+esc(ROUTES.home)+'" class="sd-logo"><span class="sd-mark">S</span>'+
        '<span class="sd-word">Stack<b>Deals</b></span>'+(suf?'<span class="sd-surface">'+esc(suf)+'</span>':'')+'</a>'+
        '<div class="sd-nav-links">'+links().map(function(l){return '<a href="'+esc(l.h)+'"'+(l.h===location.pathname?' class="on"':'')+'>'+esc(l.l)+'</a>';}).join('')+'</div>'+
        '<div class="sd-nav-right">'+
          '<span class="sd-beacon loading" id="sd-beacon" title="Checking giveaways"><i></i><span id="sd-beacon-text">…</span></span>'+
          '<span id="sd-identity" style="display:flex;align-items:center;gap:8px"></span>'+
          '<button class="sd-burger" id="sd-burger" aria-label="Menu" aria-expanded="false"><b></b></button>'+
        '</div></div></nav>'+
      '<div class="sd-scrim" id="sd-scrim"></div>'+
      '<div class="sd-drawer" id="sd-drawer"><div class="sd-drawer-in" id="sd-drawer-in"></div></div>';
    document.getElementById('sd-burger').addEventListener('click',function(){setDrawer(!S.drawer);});
    document.getElementById('sd-scrim').addEventListener('click',function(){setDrawer(false);});
    paintIdentity();paintDrawer();paintBeacon();
  }
  function paintIdentity(){
    var slot=document.getElementById('sd-identity');if(!slot)return;
    if(S.session){
      slot.innerHTML=(S.me?'<a class="sd-pill" id="sd-pill" href="'+esc(ROUTES.giveaway)+'" title="Your entries">🎟️ <b>'+fmt(S.points)+'</b></a>':'')+
        '<button class="sd-bell" id="sd-bell" aria-label="Notifications">'+BELL+(S.unread>0?'<b>'+num(S.unread)+'</b>':'')+'</button>';
      document.getElementById('sd-bell').addEventListener('click',function(e){e.stopPropagation();togglePanel();});
    }else{
      slot.innerHTML='<a class="sd-pill" href="'+esc(ROUTES.giveaway)+'">🎁 Enter free</a>';
    }
  }
  function paintBeacon(){
    var el=document.getElementById('sd-beacon'),t=document.getElementById('sd-beacon-text');
    if(!el||!t)return;
    if(!S.loadedCamp){el.className='sd-beacon loading';t.textContent='…';el.title='Checking giveaways';return;}
    if(!S.campaigns.length){el.className='sd-beacon off';t.textContent='Soon';el.title='No giveaway open right now';return;}
    el.className='sd-beacon';
    t.textContent=S.campaigns.length>1?S.campaigns.length+' live':'Live';
    el.title=S.campaigns.length+' giveaway'+(S.campaigns.length===1?'':'s')+' accepting entries';
  }
  function paintDrawer(){
    var box=document.getElementById('sd-drawer-in');if(!box)return;
    var h='';
    h+='<a class="sd-dl" href="'+esc(ROUTES.deals)+'"><span class="ic">🔥</span><span class="g">Hot Deals<small>Verified Amazon finds</small></span><span class="arw">›</span></a>';
    h+='<a class="sd-dl" href="'+esc(ROUTES.giveaway)+'"><span class="ic">🎁</span><span class="g">Giveaways<small>Free to enter</small></span><span class="arw">›</span></a>';
    h+='<a class="sd-dl" href="'+esc(ROUTES.bonus)+'"><span class="ic">⚡</span><span class="g">Bonus Tasks<small>Stack more entries</small></span><span class="arw">›</span></a>';
    if(S.session)h+='<button class="sd-dl" id="sd-d-inbox"><span class="ic">🔔</span><span class="g">Notifications<small>'+(S.unread>0?S.unread+' unread':'All caught up')+'</small></span><span class="arw">›</span></button>';
    if(S.campaigns.length){
      h+='<div class="sd-dhead">Running now · separate balances</div>'+S.campaigns.map(function(c){
        var th=safeUrl(c.image_url);
        return '<a class="sd-dl" href="'+esc(ROUTES.giveaway+'?id='+encodeURIComponent(c.id))+'"><span class="thumb"'+(th?' style="background-image:url(\''+th.replace(/'/g,'%27')+'\')"':'')+'></span><span class="g">'+esc(c.title)+'<small>'+esc(leftText(c.ends_at))+'</small></span><span class="arw">›</span></a>';
      }).join('');
    }
    h+='<div class="sd-dhead">Help &amp; legal</div>'+
      '<a class="sd-dl" href="'+esc(ROUTES.rules)+'"><span class="ic">📜</span><span class="g">Official Rules<small>Terms of entry</small></span></a>'+
      '<a class="sd-dl" href="'+esc(ROUTES.privacy)+'"><span class="ic">🔒</span><span class="g">Privacy<small>Your data</small></span></a>'+
      '<a class="sd-dl" href="'+esc(ROUTES.contact)+'"><span class="ic">✉️</span><span class="g">Contact support<small>Reply in 24–48h</small></span></a>';
    if(S.session)h+='<button class="sd-link-btn" id="sd-d-out" style="margin-top:12px">Sign out</button>';
    box.innerHTML=h;
    var ib=document.getElementById('sd-d-inbox');
    if(ib)ib.addEventListener('click',function(){setDrawer(false);setTimeout(openPanel,200);});
    var ob=document.getElementById('sd-d-out');
    if(ob)ob.addEventListener('click',function(){setDrawer(false);clearSession();toast('Signed out.','ok');});
    box.querySelectorAll('a').forEach(function(a){a.addEventListener('click',function(){setDrawer(false);});});
  }
  function setDrawer(open){
    var d=document.getElementById('sd-drawer'),s=document.getElementById('sd-scrim'),b=document.getElementById('sd-burger');
    if(!d)return;
    S.drawer=!!open;
    d.classList.toggle('open',S.drawer);
    if(s)s.classList.toggle('open',S.drawer);
    if(b){b.classList.toggle('open',S.drawer);b.setAttribute('aria-expanded',String(S.drawer));}
    lock();
    if(S.drawer){closePanel();paintDrawer();}
  }

  /* ---------------- bottom bar ---------------- */
  var bar=null,barOpts=null,barHide=false;
  function setBar(o){
    barOpts=o||{};S.barAuto=false;
    if(!bar){bar=document.createElement('div');bar.className='sd-bar away';bar.innerHTML='<div class="sd-bar-info"><b id="sd-bar-t"></b><small id="sd-bar-s"></small></div><button class="sd-btn warm" id="sd-bar-b"></button>';document.body.appendChild(bar);}
    paintBar();
  }
  function paintBar(){
    if(S.surface==='giveaway')return;
    var o=barOpts;
    if(!o){
      if(!S.primary)return;
      o={title:S.primary.title,sub:leftText(S.primary.ends_at)+' · free entry',
         label:S.session?'My entries':'Enter free',
         href:ROUTES.giveaway+'?id='+encodeURIComponent(S.primary.id)};
    }
    if(!bar){bar=document.createElement('div');bar.className='sd-bar away';bar.innerHTML='<div class="sd-bar-info"><b id="sd-bar-t"></b><small id="sd-bar-s"></small></div><button class="sd-btn warm" id="sd-bar-b"></button>';document.body.appendChild(bar);}
    document.getElementById('sd-bar-t').textContent=o.title||'';
    document.getElementById('sd-bar-s').textContent=o.sub||'';
    var b=document.getElementById('sd-bar-b');
    b.textContent=o.label||'Open';b.disabled=!!o.disabled;
    b.onclick=function(){if(typeof o.onClick==='function')o.onClick();else if(o.href)location.href=o.href;};
    bar.classList.toggle('away',!!barHide);
  }
  function hideBar(){barHide=true;if(bar)bar.classList.add('away');}
  function showBar(){barHide=false;if(bar)bar.classList.remove('away');}
  function watchFooter(){
    var f=document.querySelector('footer,.sd-footer');
    if(!f||!window.IntersectionObserver)return;
    new IntersectionObserver(function(en){
      en.forEach(function(e){barHide=e.isIntersecting;if(bar)bar.classList.toggle('away',barHide);});
    },{threshold:0.05}).observe(f);
  }

  /* ---------------- loops ---------------- */
  function loops(){
    if(S.timer)clearInterval(S.timer);
    S.timer=setInterval(function(){
      if(document.visibilityState==='hidden')return;
      if(S.session)refreshMe(false);
      paintBar();
    },POLL);
    document.addEventListener('visibilitychange',function(){if(document.visibilityState==='visible'&&S.session)refreshMe(true);});
    window.addEventListener('focus',function(){if(S.session)refreshMe(false);});
    window.addEventListener('online',function(){setOffline(false);if(S.session)refreshMe(true);});
    window.addEventListener('offline',function(){setOffline(true);});
    document.addEventListener('click',function(e){
      if(!S.panel)return;
      if(pn&&pn.contains(e.target))return;
      var b=document.getElementById('sd-bell');if(b&&b.contains(e.target))return;
      closePanel();
    });
    document.addEventListener('keydown',function(e){
      if(e.key!=='Escape')return;
      if(S.sheet){closeSheet();return;}
      if(S.panel){closePanel();return;}
      if(S.drawer)setDrawer(false);
    });
    window.addEventListener('resize',function(){if(S.panel)placePanel();if(!isMobile()&&pns)pns.classList.remove('open');lock();});
    window.addEventListener('scroll',function(){if(S.panel&&!isMobile())placePanel();},{passive:true});
  }

  /* ---------------- boot ---------------- */
  function boot(){
    document.body.classList.add('sd');
    S.surface=detect();injectCss();readUrl();renderShell();loops();badge(0);
    if(S.session)refreshMe(true);
    setTimeout(function(){loadCampaigns().then(watchFooter);},250);
    emit('sd:ready',{surface:S.surface,signedIn:!!S.session});
  }

  window.SD={
    routes:ROUTES,surface:function(){return S.surface;},
    esc:esc,num:num,fmt:fmt,ago:ago,safeUrl:safeUrl,api:api,
    toast:toast,sheet:{open:openSheet,close:closeSheet},badge:badge,
    announce:announce,
    bar:{set:setBar,hide:hideBar,show:showBar},
    beacon:function(live,text){var e=document.getElementById('sd-beacon'),t=document.getElementById('sd-beacon-text');if(e)e.className='sd-beacon'+(live?'':' off');if(t&&text)t.textContent=text;},
    session:{get:function(){return S.session;},set:setSession,clear:clearSession,me:function(){return S.me;},points:function(){return S.points;},unread:function(){return S.unread;},refresh:function(){return refreshMe(true);}},
    campaigns:function(){return S.campaigns;},loadCampaigns:loadCampaigns,
    inbox:openPanel,closeInbox:closePanel,on:on,store:store
  };

  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot,{once:true});
  else boot();
})();
