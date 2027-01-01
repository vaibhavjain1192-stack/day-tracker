/* Morning Dashboard app. Linked from index.html; bump ?v= there when this changes. */
'use strict';
window.APP_VER='20270101';   // must match the ?v= in index.html (checked there)
const WORKER_URL='https://muddy-shadow-1aa7.vaibhavjain-1192.workers.dev';
const FETCH_TIMEOUT=45000;   // default; page loads pass shorter ones
var DIAG={};  // diagnostics collected during fetch

/* Apps Script returns an HTML page (sign-in / error) rather than
   JSON when the deployment is stale or needs re-authorising. That
   shows up as "Unexpected token '<'", which says nothing useful —
   so detect it and report something actionable instead. */
var LAST_SHEET_ERROR='';

/* Pull the readable message out of Google's HTML error page */
function htmlErrorText(html){
  var t=String(html||'').replace(/<(script|style)[\s\S]*?<\/\1>/gi,' ')
    .replace(/<[^>]+>/g,' ').replace(/&nbsp;/g,' ').replace(/&#39;/g,"'").replace(/&quot;/g,'"').replace(/&amp;/g,'&')
    .replace(/\s+/g,' ').trim();
  return t.slice(0,220);
}

async function sheetFetch(url,opts,timeoutMs){
  var ms=timeoutMs||FETCH_TIMEOUT;
  var ctrl=new AbortController();
  var tid=setTimeout(function(){ctrl.abort();},ms);
  LAST_SHEET_ERROR='';          // never report a previous request's error for this one
  try{
    var resp=await fetch(withKey(url),Object.assign({signal:ctrl.signal},opts||{}));
    clearTimeout(tid);
    if(!resp.ok) throw new Error('HTTP '+resp.status);

    var text=await resp.text();
    var head=text.slice(0,300).trim();

    if(head.charAt(0)==='<'){
      var said=htmlErrorText(text);
      LAST_SHEET_ERROR = /sign ?in|accounts\.google/i.test(head)
        ? 'Apps Script is asking for sign-in \u2014 open the script and re-authorise, then Deploy > New version.'
        : 'Apps Script returned an error page'+(said?': \u201c'+said+'\u201d':'')+'.';
      throw new Error(LAST_SHEET_ERROR);
    }

    try{
      var json=JSON.parse(text);
      if(json&&json.status==='locked'){
        LAST_SHEET_ERROR='This dashboard needs its key on this device.';
        onLocked(json.reason||'');
      }
      if(json&&json.status==='error'){
        LAST_SHEET_ERROR='Script error: '+(json.message||'unknown');
        console.warn('[sheetFetch] script reported:',url,json.message);
      }else{
        LAST_SHEET_ERROR='';
      }
      return json;
    }catch(pe){
      LAST_SHEET_ERROR='Unreadable response from Apps Script.';
      throw new Error(LAST_SHEET_ERROR);
    }
  }catch(e){
    clearTimeout(tid);
    if(e&&e.name==='AbortError') LAST_SHEET_ERROR='Timed out after '+Math.round(ms/1000)+'s \u2014 the Sheet was too slow to answer.';
    else if(!LAST_SHEET_ERROR) LAST_SHEET_ERROR=e.message||String(e);
    console.warn('[sheetFetch]',url,LAST_SHEET_ERROR);
    return null;
  }
}

/* POST to Sheet */
async function postToSheet(data){
  try{
    var b=new URLSearchParams(); b.append('payload',JSON.stringify(Object.assign({},data,{key:getDashKey()})));
    var d=await sheetFetch(WORKER_URL,{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:b.toString()});
    return !!(d&&d.status==='ok');
  }catch(e){return false;}
}

/* GET from Sheet */
async function fetchFromSheet(){
  var d=await sheetFetch(WORKER_URL+'?action=getToday&date='+isoToday());
  return (d&&d.status==='ok')?d:null;
}

var MANTRAS=[
  {text:"You don't have to be perfect. You just have to begin.",src:"-- James Clear"},
  {text:"The mind is the athlete. Everything else follows.",src:"-- David Goggins"},
  {text:"Between stimulus and response there is a space. In that space lies your power.",src:"-- Viktor Frankl"},
  {text:"Control what you can. Release what you cannot.",src:"-- Stoic principle"},
  {text:"Discipline is choosing what you want most over what you want right now.",src:"-- Abraham Lincoln"},
  {text:"Calm is a superpower.",src:"-- Ancient Stoic wisdom"},
  {text:"Today's actions are tomorrow's character.",src:"-- Ryan Holiday"},
  {text:"You are not your thoughts. You are the one who notices them.",src:"-- Mindfulness"},
  {text:"Amor fati -- love everything that happens.",src:"-- Marcus Aurelius"},
  {text:"The obstacle is the way.",src:"-- Marcus Aurelius"},
  {text:"Small disciplines repeated with consistency lead to great achievements.",src:"-- John Maxwell"},
  {text:"Energy flows where attention goes.",src:"-- Tony Robbins"},
  {text:"Hard choices, easy life. Easy choices, hard life.",src:"-- Jerzy Gregorek"},
  {text:"What you do today is what matters most.",src:"-- Jocko Willink"},
  {text:"The best investment you can make is in yourself.",src:"-- Warren Buffett"}
];
var PILLAR_COLORS=['#b0a0d6','#E07B7B','#C9A84C','#6BBF8E','#4ECDC4'];
var PILLARS=[
  {e:'&#129504;',n:'Mental strength',s:'Build a resilient, sharp, unshakeable mind',items:[{t:'Control only what is in your control',d:"Let go of outcomes. Focus entirely on your effort and attitude."},{t:'Embrace discomfort as growth',d:"Every hard moment is a deposit into your future self."},{t:'Reject negative self-talk immediately',d:"Name the thought, step back from it, replace with a neutral fact."},{t:'Focus on process, not results',d:"Show up fully. Results are a byproduct of consistent quality action."},{t:'Think long-term, act present',d:"What can I do right now that serves who I'm becoming in 5 years?"}]},
  {e:'&#10084;&#65039;',n:'Emotional control',s:'Stay regulated and intentional under pressure',items:[{t:'Pause before reacting',d:"Three deep breaths before responding to anything emotionally charged."},{t:"Name the emotion -- don't become it",d:'"I notice I feel frustrated" -- not "I am frustrated."'},{t:'Respond to what is, not what you fear',d:"Stay present. Catastrophising borrows suffering from the future."},{t:'Set the emotional tone first',d:"Your inner state radiates outward. People read energy before words."},{t:'Forgive quickly -- especially yourself',d:"Resentment drains mental RAM. Release it and reclaim the space."}]},
  {e:'&#127919;',n:'Focus & clarity',s:"Protect your attention -- it's your most finite resource",items:[{t:'One task at a time, always',d:"Every task switch costs cognitive energy. Guard your attention."},{t:'Remove friction before you start',d:"Set up your environment the night before. Eliminate morning resistance."},{t:'Kill distractions before they start',d:"Phone away, notifications off. Distraction begins with one ping."},{t:'Time-block your most important work first',d:"Protect 90 minutes before meetings or messages touch you."},{t:'Revisit your goals weekly',d:"What you track, you tend. An unseen goal is a forgotten goal."}]},
  {e:'&#9889;',n:'Body & energy',s:'Your physical state is the foundation everything rests on',items:[{t:'Move before you touch your phone',d:"Even 10 minutes of movement sets a different neurological baseline."},{t:'Hydrate immediately on waking',d:"Your brain is ~75% water. Water before coffee, every day."},{t:'Protect your sleep ruthlessly',d:"No screen 1 hour before bed. Sleep debt destroys emotional regulation."},{t:'Eat to fuel, not to fill',d:"Every meal is a choice about how sharp you'll be in 2 hours."},{t:'Breathe on purpose',d:"Box breathing -- 4 in, hold 4, out 4, hold 4 -- calms you in 2 minutes."}]},
  {e:'&#129306;',n:'Relationships',s:'The quality of your life is the quality of your connections',items:[{t:'Listen more than you speak',d:"Most conflict is a failure to feel heard. Give that gift first."},{t:'Assume positive intent by default',d:"Before attributing malice, consider circumstance."},{t:'Express appreciation specifically',d:"Tell someone one precise thing you value about them today."},{t:'Set boundaries with warmth',d:"Say no to the request and yes to the person."},{t:'Be fully present',d:"Phone away. Eyes up. Half-presence is obvious to them."}]}
];
var CHECKLIST=[
  {t:'Drank water on waking',tag:'body',k:'water'},
  {t:'Moved before checking phone',tag:'body',k:'move'},
  {t:"Set today's intentions",tag:'mind',k:'intentions'},
  {t:'Named my one priority',tag:'focus',k:'priority'},
  {t:'Set emotional intention',tag:'emotion',k:'emotion'},
  {t:'No reactive screen first 30 min',tag:'focus',k:'no_screen'},
  {t:'Said something kind or grateful',tag:'heart',k:'kind'},
  {t:'Took 3 deep breaths intentionally',tag:'body',k:'breathe'}
];
var EMAP={anger:'&#128548;',anxiety:'&#128560;',frustration:'&#128547;',hurt:'&#128148;',shame:'&#128532;',overwhelm:'&#127754;',fear:'&#128552;',jealousy:'&#128065;'};

var activePillar=null,checked={},situations=[],thoughts=[],posts=[];
var selEmotion='',selThCategory='',selThEmotion='',selPostSource='',selPostEmotion='';
var pastEmoFilter='all',thCatFilter='all',thEmoFilter='all',postSrcFilter='all',postEmoFilter='all';

var CAT_ICONS={mindset:'&#129504;',emotion:'&#10084;&#65039;',focus:'&#127919;',discipline:'&#9889;',relationships:'&#129306;',philosophy:'&#128214;',business:'&#128188;',life:'&#127807;'};
var TH_EMO_ICONS={inspired:'&#10024;',calm:'&#129528;',motivated:'&#128293;',grateful:'&#128591;',reflective:'&#129710;',challenged:'&#128170;'};
var POST_SRC_ICONS={linkedin:'&#128188;',instagram:'&#128248;',other:'&#127760;'};
var POST_SRC_LABELS={linkedin:'LinkedIn',instagram:'Instagram',other:'Other'};
var POST_EMO_ICONS={inspired:'&#10024;',motivated:'&#128293;',calm:'&#129528;',grateful:'&#128591;',reflective:'&#129710;',challenged:'&#128170;',joyful:'&#128516;'};

function isoToday(){var d=new Date();return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());}
function isoDate(d){return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());}
function pad(n){return String(n).padStart(2,'0');}
function parseISO(s){if(!s)return null;var p=s.split('-').map(Number);return new Date(p[0],p[1]-1,p[2]);}
function escH(s){return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');}
/* Any text as a safe argument inside onclick="…": a JSON string literal (handles line breaks, quotes, apostrophes), HTML-escaped */
function jsArg(s){return escH(JSON.stringify(String(s==null?'':s)));}
var _tt=null;
function showToast(msg,type){var el=document.getElementById('toast');el.textContent=msg;el.className='toast show'+(type?' '+type:'');clearTimeout(_tt);_tt=setTimeout(function(){el.classList.remove('show');},3200);}

function switchTab(tab){
  document.querySelectorAll('.pg').forEach(function(p){p.classList.remove('on');});
  document.querySelectorAll('.tab').forEach(function(b){b.classList.remove('on');});
  document.getElementById('pg-'+tab).classList.add('on');
  var tb=document.querySelector('.tab[onclick="switchTab(\''+tab+'\')"]'); if(tb) tb.classList.add('on');
  if(tab==='personal'){ renderMyThoughts(); renderAGoals(); renderMasterList(); }
  if(tab==='routine') renderMonthlyGoals();
  if(tab==='improve'){ renderImprove(); renderTodayHabits(); }
  if(tab==='routine'){_calNeedsScroll=true;renderMaster();renderRoutine();}
  if(tab==='situations'){renderStats();renderPast();}
  if(tab==='thoughts')renderThoughts();
  if(tab==='posts')renderPosts();
  if(tab==='motivation')renderMotivation();
  if(tab==='gratitude'){renderGratitude();updateGratStats();}
  if(tab==='kundali')renderKundali();
  if(tab==='guide')renderGuide();
  window.scrollTo({top:0,behavior:'smooth'});
}

function init(){
  try{
    var now=new Date(),h=now.getHours();
    document.getElementById('greeting').textContent=h<12?'Good morning':h<17?'Good afternoon':'Good evening';
    document.getElementById('time-now').textContent=now.toLocaleTimeString('en-IN',{hour:'2-digit',minute:'2-digit',hour12:true});
    document.getElementById('date-line').textContent=now.toLocaleDateString('en-IN',{weekday:'long',year:'numeric',month:'long',day:'numeric'});
    var day=Math.floor((now-new Date(now.getFullYear(),0,0))/86400000);
    document.getElementById('day-num').textContent=day;
    var m=MANTRAS[day%MANTRAS.length];
    document.getElementById('mantra-text').textContent='\u201C'+m.text+'\u201D';
    document.getElementById('mantra-source').textContent=m.src;
  }catch(e){console.error('Header:',e);}
  // Only load checklist state from localStorage (not synced to Sheet)
  try{
    var stored=getTodayStored();
    if(stored.checked)Object.assign(checked,stored.checked);
    renderChecklist();updateStreak();
    renderPillars();
    renderTodayHabits();
    renderMaster();
    renderRoutine();
    initSections();
  }catch(e){console.error('Local:',e);}

  // Wipe ALL Sheet-synced localStorage keys on every load
  // so stale data from a previous session can never appear
  var SHEET_KEYS=[
    'morning_situations','morning_thoughts','morning_posts',
    'morning_habits','morning_motivation','morning_gratitude','morning_kundali'
  ];
  SHEET_KEYS.forEach(function(k){ localStorage.removeItem(k); });

  // Clear all in-memory arrays — Sheet is always the source of truth
  situations=[]; thoughts=[]; posts=[]; habits=[]; motEntries=[]; gratEntries=[]; kunEntries=[];
  guide=[]; sitPlans=[]; sitLog={};
  habitMaster=[]; habitReasons=[]; routineItems=[]; routineLog={}; routineMiss={}; extraRoutines=[]; routineDay={}; selDate=isoToday();
  updateBadge(); updateThBadge(); updatePostBadge();

  // Show shimmer/loading state on morning intentions
  setIntentionsState('loading');
  renderFeed();
  drLoadSnap();
  renderSleep(); renderCheckin(); renderWeekly();

  /* Two-stage load. The core request carries only what Home and
     Routine render, so the page is usable in a fraction of the time;
     the archives that fill the other tabs arrive straight after,
     in the background. A timeout on either falls back to fetching
     collections one at a time. */
  (async function(){
    function applyCore(d){
      if(Array.isArray(d.habitMaster)) replaceHabitMasterFromSheet(d.habitMaster);
      if(Array.isArray(d.habitReasons))replaceHabitReasonsFromSheet(d.habitReasons);
      if(Array.isArray(d.dailyFocus))  replaceDailyFocusFromSheet(d.dailyFocus);
      if(Array.isArray(d.sitPlans))    replaceSitPlansFromSheet(d.sitPlans);
      if(Array.isArray(d.sitLog))      replaceSitLogFromSheet(d.sitLog);
      if(Array.isArray(d.routineItems))replaceRoutineItemsFromSheet(d.routineItems);
      if(Array.isArray(d.todayHabits)) replaceHabitsFromSheet(d.todayHabits);
      if(Array.isArray(d.routineLog))  replaceRoutineLogFromSheet(d.routineLog);
      if(Array.isArray(d.routineDay))  replaceRoutineDayFromSheet(d.routineDay);
      // An older Code.gs doesn't send dailyRules — say so instead of offering a save it would misroute
      if(Array.isArray(d.dailyRules))  replaceDailyRulesFromSheet(d.dailyRules); else markDailyRulesUnsupported();
      // Older Code.gs: no food data. Say so rather than offer saves it would misroute
      if(Array.isArray(d.foodHabits)&&Array.isArray(d.foodTrack)) replaceFoodFromSheet(d.foodHabits, d.foodLog||[], d.foodTrack); else markFoodUnsupported();
      if(Array.isArray(d.ruleChecks)&&Array.isArray(d.dayLog)) replaceCheckinFromSheet(d.ruleChecks, d.dayLog); else markCheckinUnsupported();
      if(Array.isArray(d.focus)&&Array.isArray(d.focusLog)) replaceFocusFromSheet(d.focus, d.focusLog); else markFocusUnsupported();
      if(Array.isArray(d.tyag)) replaceTyagFromSheet(d.tyag); else markTyagUnsupported();
      if(Array.isArray(d.masterList)) replaceMlFromSheet(d.masterList); else loadMlDirect();
      if(d.foodGrid&&Array.isArray(d.foodGrid.headers)) replaceFoodGridFromSheet(d.foodGrid); else loadFoodGridDirect();
      if(d.timeGrid&&Array.isArray(d.timeGrid.rows)) replaceTimeGridFromSheet(d.timeGrid); else loadTimeGridDirect();
      if(Array.isArray(d.principles)) replacePrinciplesFromSheet(d.principles); else loadPrinciplesDirect();
      if(d.improve&&Array.isArray(d.improve.habits)) replaceImproveFromSheet(d.improve); else loadImproveDirect();
      if(Array.isArray(d.myThoughts)) replaceMyThoughtsFromSheet(d.myThoughts); else loadMyThoughtsDirect();
      if(Array.isArray(d.thoughtFixes)) replaceThoughtFixesFromSheet(d.thoughtFixes); else loadThoughtFixesDirect();
      if(d.settings&&typeof d.settings==='object') replaceSettingsFromSheet(d.settings); else loadSettingsDirect();
      try{ renderGodGrat(); }catch(e){}
      if(d.monthlyGoals&&Array.isArray(d.monthlyGoals.cats)) replaceMonthlyGoalsFromSheet(d.monthlyGoals); else loadMonthlyGoalsDirect();
      dashKeySet = d.keySet===true ? true : d.keySet===false ? false : null;
      lastBackup = d.lastBackup||'';
      renderKeyWarning();
      if(!selDate) selDate=isoToday();
      activeRoutine=routineForDate(selDate);
      _calNeedsScroll=true;
      renderMaster(); renderRoutine(); renderDailyFocus(); renderPlanLibrary();
    }

    function applyArchives(d){
      if(Array.isArray(d.situations)) replaceSituationsFromSheet(d.situations);
      if(Array.isArray(d.thoughts))   replaceThoughtsFromSheet(d.thoughts);
      if(Array.isArray(d.posts))      replacePostsFromSheet(d.posts);
      if(Array.isArray(d.motivation)) replaceMotivationFromSheet(d.motivation);
      if(Array.isArray(d.gratitude))  replaceGratitudeFromSheet(d.gratitude);
      if(Array.isArray(d.kundali))    replaceKundaliFromSheet(d.kundali);
      if(Array.isArray(d.guide))      replaceGuideFromSheet(d.guide);
      feedReady=true; renderFeed();
      banner();
    }

    function banner(){
      showSyncBanner(true,'Sheet \u2713 '+situations.length+' sit \u00b7 '+thoughts.length+
        ' th \u00b7 '+posts.length+' posts \u00b7 '+motEntries.length+' mot \u00b7 '+
        gratEntries.length+' grat \u00b7 '+kunEntries.length+' kun   (tap for details)');
    }

    async function fallback(skipArchives){
      DIAG.everything='FELL BACK \u2014 fetched section by section';
      var jobs=[
        ['getAllSitPlans','sitPlans',replaceSitPlansFromSheet],
        ['getAllSitLog','sitLog',replaceSitLogFromSheet],
        ['getAllDailyFocus','dailyFocus',replaceDailyFocusFromSheet],
        ['getAllHabitMaster','habitMaster',replaceHabitMasterFromSheet],
        ['getAllRoutineItems','routineItems',replaceRoutineItemsFromSheet],
        ['getAllRoutineLogs','routineLog',replaceRoutineLogFromSheet],
        ['getAllRoutineDays','routineDay',replaceRoutineDayFromSheet],
        ['getAllTodayHabits','todayHabits',replaceHabitsFromSheet],
        ['getAllSituations','situations',replaceSituationsFromSheet],
        ['getAllThoughts','thoughts',replaceThoughtsFromSheet],
        ['getAllPosts','posts',replacePostsFromSheet],
        ['getAllMotivation','motivation',replaceMotivationFromSheet],
        ['getAllGratitude','gratitude',replaceGratitudeFromSheet],
        ['getAllKundali','kundali',replaceKundaliFromSheet],
        ['getAllGuide','guide',replaceGuideFromSheet],
        ['getAllHabitReasons','habitReasons',replaceHabitReasonsFromSheet],
        ['getAllDailyRules','dailyRules',replaceDailyRulesFromSheet],
        ['getAllFoodHabits','foodHabits',function(h){ _foodFb.habits=h; }],
        ['getAllFoodLog','foodLog',function(l){ _foodFb.log=l; }],
        ['getAllFoodTrack','foodTrack',function(t){ _foodFb.track=t; }],
        ['getAllRuleChecks','ruleChecks',function(c){ _ciFb.checks=c; }],
        ['getAllDayLog','dayLog',function(l){ _ciFb.log=l; }],
        ['getAllFocus','focus',function(f){ _fcFb.list=f; }],
        ['getAllFocusLog','focusLog',function(l){ _fcFb.log=l; }],
        ['getAllTyag','tyag',replaceTyagFromSheet],
        ['getAllMasterList','masterList',replaceMlFromSheet],
        ['getFoodGrid','foodGrid',replaceFoodGridFromSheet],
        ['getTimeGrid','timeGrid',replaceTimeGridFromSheet],
        ['getAllPrinciples','principles',replacePrinciplesFromSheet],
        ['getImprove','improve',replaceImproveFromSheet],
        ['getMyThoughts','myThoughts',replaceMyThoughtsFromSheet],
        ['getThoughtFixes','thoughtFixes',replaceThoughtFixesFromSheet],
        ['getMonthlyGoals','monthlyGoals',replaceMonthlyGoalsFromSheet]
      ];
      if(skipArchives){
        var arcKeys={situations:1,thoughts:1,posts:1,motivation:1,gratitude:1,kundali:1,guide:1};
        jobs=jobs.filter(function(j){ return !arcKeys[j[1]]; });
      }
      // Four at a time, each shown as soon as it arrives
      var got=0, next=0;
      async function worker(){
        while(next<jobs.length){
          var j=jobs[next++];
          var r=await sheetFetch(WORKER_URL+'?action='+j[0],null,20000);
          if(r&&r.status==='ok'&&(Array.isArray(r[j[1]])||((j[1]==='foodGrid'||j[1]==='timeGrid'||j[1]==='improve'||j[1]==='monthlyGoals')&&r[j[1]]))){ try{ j[2](r[j[1]]); got++; }catch(er){ console.error(er); } }
        }
      }
      await Promise.all([worker(),worker(),worker(),worker()]);
      if(!drLoaded) markDailyRulesFailed();
      if(_foodFb.habits && _foodFb.track) replaceFoodFromSheet(_foodFb.habits,_foodFb.log||[],_foodFb.track);
      if(!foodLoaded) markFoodFailed();
      if(_ciFb.checks && _ciFb.log) replaceCheckinFromSheet(_ciFb.checks,_ciFb.log);
      if(!ciLoaded) markCheckinFailed();
      if(_fcFb.list && _fcFb.log) replaceFocusFromSheet(_fcFb.list,_fcFb.log);
      if(!fcLoaded) markFocusFailed();
      if(!tyLoaded) markTyagFailed();
      if(!mlLoaded) markMlFailed();
      if(!fgLoaded) markFoodGridFailed();
      if(!tgLoaded) markTimeGridFailed();
      if(!prLoaded) markPrinciplesFailed();
      if(!impLoaded) markImproveFailed();
      if(!mtLoaded) markMyThoughtsFailed();
      if(!tfLoaded) markThoughtFixesFailed();
      if(!mgLoaded) markMonthlyGoalsFailed();
      // Only call the feed loaded if something for it actually arrived
      if(posts.length||motEntries.length||kunEntries.length||guide.length||gratEntries.length) feedReady=true;
      else feedFailed=true;
      renderFeed();
      if(!selDate) selDate=isoToday();
      activeRoutine=routineForDate(selDate);
      renderMaster(); renderRoutine(); renderDailyFocus(); renderPlanLibrary();
      if(got<jobs.length) showSyncBanner(false,'Loaded '+got+' of '+jobs.length+' sections \u2014 tap for details');
      else banner();
    }

    var t0=Date.now();
    try{
      /* Both requests go out together; whichever answers first is shown
         first. Archives no longer wait for the core to finish. */
      var arcApplied=false;
      var arcP=sheetFetch(WORKER_URL+'?action=getArchives',null,40000).then(function(arc){
        if(arc&&arc.status==='ok'){
          try{ applyArchives(arc); arcApplied=true; DIAG.archiveMs=(Date.now()-t0)+'ms'; }
          catch(er){ console.error('[archives apply]',er); }
        }else{ DIAG.archives=LAST_SHEET_ERROR||'failed'; }
        return arc;
      });
      var core=await sheetFetch(WORKER_URL+'?action=getCore&date='+isoToday(),null,30000);
      DIAG.everything = core ? core.status : ('NULL response \u2014 '+(LAST_SHEET_ERROR||'no detail'));
      if(core&&core.status==='locked'){ setIntentionsState('form'); return; }
      if(!core||core.status!=='ok'){
        setIntentionsState('form');
        await arcP;                      // don't refetch what the archives already brought
        await fallback(arcApplied);
        return;
      }

      applyCore(core);
      DIAG.coreMs = (Date.now()-t0)+'ms';
      if(core.morning&&(core.morning.priority||core.morning.emotional_intention)){
        showReadView(core.morning.priority||'',core.morning.emotional_intention||'');
      }else{ setIntentionsState('form'); }
      if(!arcApplied) showSyncBanner(true,'Loaded \u2713 fetching the rest\u2026');

      await arcP;
      if(!arcApplied){
        // Archives failed on their own: fetch just those sections, four at a time
        var arcJobs=[
          ['getAllSituations','situations',replaceSituationsFromSheet],
          ['getAllThoughts','thoughts',replaceThoughtsFromSheet],
          ['getAllPosts','posts',replacePostsFromSheet],
          ['getAllMotivation','motivation',replaceMotivationFromSheet],
          ['getAllGratitude','gratitude',replaceGratitudeFromSheet],
          ['getAllKundali','kundali',replaceKundaliFromSheet],
          ['getAllGuide','guide',replaceGuideFromSheet]
        ], aGot=0, aNext=0;
        async function aWorker(){
          while(aNext<arcJobs.length){
            var j=arcJobs[aNext++];
            var r=await sheetFetch(WORKER_URL+'?action='+j[0],null,20000);
            if(r&&r.status==='ok'&&Array.isArray(r[j[1]])){ try{ j[2](r[j[1]]); aGot++; }catch(er){ console.error(er); } }
          }
        }
        await Promise.all([aWorker(),aWorker(),aWorker(),aWorker()]);
        if(aGot){ feedReady=true; renderFeed(); }
        else { feedFailed=true; renderFeed(); }
        if(aGot<arcJobs.length) showSyncBanner(false,'Loaded '+aGot+' of '+arcJobs.length+' archive sections \u2014 tap for details');
        else banner();
      }
    }catch(err){
      console.error('[init fetch error]',err);
      DIAG.everything='EXCEPTION \u2014 '+(err.message||err);
      setIntentionsState('form');
      try{ await fallback(); }
      catch(e2){ showSyncBanner(false,'\u26a0 Could not reach Google Sheet \u2014 tap for details'); }
    }
  })();
}

function showSyncBanner(ok,msg){
  var el=document.getElementById('sync-banner');
  if(!el)return;
  el.style.display='block';
  el.textContent=msg;
  el.style.cursor='pointer';
  el.onclick=function(){ showDiagnostics(); };
  if(ok){
    el.style.background='rgba(107,191,142,0.08)';
    el.style.border='1px solid rgba(107,191,142,0.25)';
    el.style.color='var(--green)';
    // A successful load needs no permanent real estate; failures stay put
    clearTimeout(el._t);
    el._t=setTimeout(function(){ el.style.display='none'; },5000);
  }else{
    el.style.background='rgba(224,123,123,0.08)';
    el.style.border='1px solid rgba(224,123,123,0.3)';
    el.style.color='var(--rose)';
  }
}

function showDiagnostics(){
  var lines=[
    'Today (browser): '+isoToday(),
    '',
    'Bulk load: '+(DIAG.everything||'not run'),
    'Core fetch: '+(DIAG.coreMs||'–')+'   Archives: '+(DIAG.archiveMs||'–'),
    'Last error: '+(LAST_SHEET_ERROR||'none'),
    '',
    'Gratitude fetch: '+(DIAG.gratRaw||'not run'),
    'Today match: '+(DIAG.gratToday||'not checked'),
    'Dates in Sheet: '+(DIAG.gratDates||'none'),
    '',
    'Motivation fetch: '+(DIAG.motRaw||'not run'),
    '',
    'In memory: '+situations.length+' situations, '+thoughts.length+' thoughts, '+
      posts.length+' posts, '+motEntries.length+' motivation, '+gratEntries.length+' gratitude',
    '',
    'Routine log: '+(DIAG.logRows||'not loaded'),
    'Kundali fetch: '+(DIAG.kunRaw||'not run'),
    'Habits fetch: '+(DIAG.habRaw||'not run'),
    'Habits loaded: '+(DIAG.habLoaded||'none'),
    'Habit sheet sync: '+(DIAG.habSync||'not attempted yet')
  ];
  var html='<pre style="font-family:var(--fm);font-size:11px;color:var(--text-2);white-space:pre-wrap;line-height:1.7;margin:0">'+
    escH(lines.join('\n'))+'</pre>';
  openEditModal('Sheet diagnostics',html,{type:'diag'});
}

function setIntentionsState(s){
  // Intentions were removed from the home page; this is now a no-op.
  var w;
  w=document.getElementById('q-loading-wrap'); if(w) w.style.display=s==='loading'?'block':'none';
  w=document.getElementById('q-form-wrap');    if(w) w.style.display=s==='form'?'block':'none';
  w=document.getElementById('q-read-wrap');    if(w) w.style.display=s==='read'?'block':'none';
}
function showReadView(q1,q2){
  if(!document.getElementById('goal-q1')) return;
  document.getElementById('goal-q1').textContent=q1||'--';
  document.getElementById('goal-q2').textContent=q2||'--';

  document.getElementById('goals-date').textContent=new Date().toLocaleDateString('en-IN',{day:'numeric',month:'short'});
  var lbl=document.getElementById('goals-synced-lbl');lbl.textContent='Synced to Sheet \u2713';lbl.className='goals-synced ok';
  document.getElementById('q1').value=q1||'';document.getElementById('q2').value=q2||'';
  setIntentionsState('read');
}
function editIntentions(){
  if(!document.getElementById('q1')) return;
  document.getElementById('q1').value=document.getElementById('goal-q1').textContent.replace('--','');
  document.getElementById('q2').value=document.getElementById('goal-q2').textContent.replace('--','');
  setIntentionsState('form');document.getElementById('q1').focus();
}
function clearQuestions(){if(!document.getElementById('q1'))return;['q1','q2'].forEach(function(id){document.getElementById(id).value='';});document.getElementById('save-status').textContent='';}

async function saveToSheet(){
  if(!document.getElementById('q1')) return;
  var q1=document.getElementById('q1').value.trim(),q2=document.getElementById('q2').value.trim();
  if(!q1&&!q2){showToast('Fill in at least one intention first.','error');return;}
  setSt('Saving...',null);
  var now=new Date();
  var ok=await postToSheet({sheet:'Morning Reflections',
    date:now.toLocaleDateString('en-IN',{day:'2-digit',month:'short',year:'numeric'}),
    dateISO:isoDate(now),
    time:now.toLocaleTimeString('en-IN',{hour:'2-digit',minute:'2-digit',hour12:true}),
    priority:q1, emotional_intention:q2, gratitude:'',
    checklist_done:CHECKLIST.filter(function(i){return checked[i.k];}).map(function(i){return i.t;}).join(' | '),
    score:CHECKLIST.filter(function(i){return checked[i.k];}).length+'/'+CHECKLIST.length
  });
  saveTodayLocal({checked:checked});
  if(ok){setSt('Saved ✓',true);showToast('Intentions saved to Sheet ✓','success');showReadView(q1,q2);}
  else{setSt('Network error -- please retry.',false);showToast('Could not reach Sheet.','error');}
}
function setSt(msg,ok){var el=document.getElementById('save-status');el.textContent=msg;el.className='save-st'+(ok===true?' ok':ok===false?' err':'');}

function renderPillars(){
  var wrap=document.getElementById('pillars-wrap'); if(!wrap) return;
  wrap.innerHTML=PILLARS.map(function(p,i){
    var col=PILLAR_COLORS[i]||'var(--gold)';
    var open=activePillar===i;
    return '<div class="pil'+(open?' on':'')+'" style="--pc:'+col+'">'+
      '<div class="pil-hd" onclick="togglePillar('+i+')">'+
        '<span class="pil-e">'+p.e+'</span>'+
        '<div class="pil-txt"><div class="pil-n">'+p.n+'</div><div class="pil-s">'+p.s+'</div></div>'+
        '<span class="pil-cnt">'+p.items.length+'</span>'+
        '<span class="pil-arr">&#9662;</span>'+
      '</div>'+
      '<div class="pil-body">'+
        p.items.map(function(it,j){
          return '<div class="pil-item">'+
            '<div class="pil-num">'+(j+1)+'</div>'+
            '<div><div class="pil-t">'+it.t+'</div><div class="pil-d">'+it.d+'</div></div>'+
          '</div>';
        }).join('')+
      '</div>'+
    '</div>';
  }).join('');
}

function togglePillar(id){
  activePillar = (activePillar===id) ? null : id;
  renderPillars();
}


function renderChecklist(){
  var el=document.getElementById('cl-list');el.innerHTML='';
  CHECKLIST.forEach(function(item){var done=!!checked[item.k],div=document.createElement('div');div.className='cl-row'+(done?' done':'');div.onclick=function(){toggleCheck(item.k);};div.innerHTML='<div class="cl-box"><span class="cl-tick">\u2713</span></div><div class="cl-txt">'+item.t+'</div><span class="cl-tag">'+item.tag+'</span>';el.appendChild(div);});updateProg();
}
function toggleCheck(k){checked[k]=!checked[k];saveTodayLocal({checked:checked});renderChecklist();}
function updateProg(){
  var done=CHECKLIST.filter(function(i){return checked[i.k];}).length;
  var t=document.getElementById('prog-txt'); if(t) t.textContent=done+'/'+CHECKLIST.length;

  var f=document.getElementById('prog-fill');if(f) f.style.width=Math.round(done/CHECKLIST.length*100)+'%';
  if(window.updateSectionBadges) updateSectionBadges();
}

function toggleChecklist(){ toggleSection('checklist'); }   // kept for compatibility

function todayKey(){var d=new Date();return 'morning_'+d.getFullYear()+'_'+(d.getMonth()+1)+'_'+d.getDate();}
function getTodayStored(){try{var r=localStorage.getItem(todayKey());return r?JSON.parse(r):{};}catch(e){return{};}}
function saveTodayLocal(extra){var s=getTodayStored();Object.assign(s,{dateISO:isoToday()},extra||{});localStorage.setItem(todayKey(),JSON.stringify(s));updateStreak();}
function resetDay(){if(!confirm("Reset today's progress?"))return;CHECKLIST.forEach(function(i){checked[i.k]=false;});saveTodayLocal({checked:checked});clearQuestions();setIntentionsState('form');renderChecklist();showToast('Day reset. Fresh start.');}
function updateStreak(){var s=0,today=new Date();for(var i=0;i<365;i++){var d=new Date(today);d.setDate(today.getDate()-i);var raw=localStorage.getItem('morning_'+d.getFullYear()+'_'+(d.getMonth()+1)+'_'+d.getDate());if(!raw)break;try{var dd=JSON.parse(raw);if(CHECKLIST.filter(function(x){return dd.checked&&dd.checked[x.k];}).length>0)s++;else if(i>0)break;}catch(e){break;}}document.getElementById('streak-txt').textContent=s>1?'&#128293; '+s+'-day streak -- keep going.':s===1?'&#11088; First step today.':'Start your first practice today.';}

/* SITUATIONS */
function loadSituations(){try{var r=localStorage.getItem('morning_situations');if(r)situations=JSON.parse(r);}catch(e){situations=[];}}
function saveSits(){localStorage.setItem('morning_situations',JSON.stringify(situations));}
function setBadge(id,n){
  var el=document.getElementById(id); if(!el) return;
  el.textContent=n;
  el.classList.toggle('zero',!n);
}
function updateBadge(){ setBadge('sit-badge',situations.length); }
function selEmo(el){document.querySelectorAll('.ep').forEach(function(p){p.classList.remove('on');});selEmotion=(selEmotion===el.dataset.val)?'':el.dataset.val;if(selEmotion)el.classList.add('on');}
function setSyncTxt(state,msg){var el=document.getElementById('sit-sync');el.className='sync-txt '+state;el.textContent=msg;}
async function addSituation(){
  var title=document.getElementById('sit-title').value.trim();if(!title){showToast('Describe the situation first.','error');return;}
  var now=new Date();var sit={id:Date.now(),timestamp:Date.now(),dateISO:isoDate(now),date:now.toLocaleDateString('en-IN',{day:'2-digit',month:'short',year:'numeric'}),title:title,trigger:document.getElementById('sit-trigger').value.trim(),reaction:document.getElementById('sit-reaction').value.trim(),emotion:selEmotion,strategy:''};
  situations.unshift(sit);saveSits();updateBadge();
  document.getElementById('sit-title').value='';setTimeout(renderSitMatch,0);document.getElementById('sit-trigger').value='';document.getElementById('sit-reaction').value='';selEmotion='';document.querySelectorAll('.ep').forEach(function(p){p.classList.remove('on');});
  setSyncTxt('syncing','Syncing...');
  var ok=await postToSheet({sheet:'Situations',date:sit.date,dateISO:sit.dateISO,title:sit.title,trigger:sit.trigger,reaction:sit.reaction,emotion:sit.emotion,strategy:''});
  setSyncTxt(ok?'ok':'err',ok?'Synced to Sheet \u2713':'Saved locally (Sheet unreachable)');
  showToast(ok?'Situation logged \u2713':'Saved locally -- sync failed.',ok?'success':'error');
}
function sitCardHTML(s){
  var badge=s.emotion?'<span class="emo-badge">'+(EMAP[s.emotion]||'')+' '+s.emotion+'</span>':'';
  var sb=s.strategy?'<span class="strat-badge">\u2713 strategy</span>':'';
  return '<div class="sc" id="sc-'+s.id+'"><div class="sc-head" onclick="togSC('+s.id+')">' +
    ptTile((s.title||'')+' '+(s.emotion||''),s.trigger,{clearOnly:true})+
    '<div class="sc-meta"><div class="sc-title">'+escH(s.title)+'</div><div class="sc-sub">'+s.date+badge+sb+'</div></div>' +
    '<div class="sc-tog">\u25be</div></div><div class="sc-body">' +
    (s.trigger?'<div class="sb-sec"><div class="sb-lbl">Trigger</div><div class="sb-txt">'+escH(s.trigger)+'</div></div>':'')+
    (s.reaction?'<div class="sb-sec"><div class="sb-lbl">My response</div><div class="sb-txt">'+escH(s.reaction)+'</div></div>':'')+
    '<div class="sb-sec"><div class="sb-lbl">Better ways to handle this</div><textarea class="strat-area" id="str-'+s.id+'" rows="3" placeholder="Scripts, reframes, techniques for next time...">'+escH(s.strategy)+'</textarea>' +
    '<div class="sc-foot"><button class="del-btn" onclick="delSit('+s.id+')">&#128465; Delete</button>' +
    '<div style="display:flex;gap:6px"><button class="btn" style="font-size:11px;padding:5px 12px" onclick="editSituation('+s.id+')">\u270f Edit</button>' +
    '<button class="btn teal" style="font-size:11px;padding:5px 12px" onclick="saveSt('+s.id+')">Save strategy \u2713</button></div></div></div></div></div>';
}
function togSC(id){var c=document.getElementById('sc-'+id);if(c)c.classList.toggle('open');}
async function saveSt(id){var area=document.getElementById('str-'+id);if(!area)return;var sit=situations.find(function(s){return s.id===id;});if(!sit)return;sit.strategy=area.value.trim();saveSits();await postToSheet({sheet:'Situations',action:'update_strategy',dateISO:sit.dateISO,title:sit.title,strategy:sit.strategy});renderPast();setTimeout(function(){var c=document.getElementById('sc-'+id);if(c)c.classList.add('open');},30);showToast('Strategy saved \u2713','success');}
function delSit(id){if(!confirm('Delete this situation?'))return;situations=situations.filter(function(s){return s.id!==id;});saveSits();updateBadge();renderStats();renderPast();showToast('Deleted.','');}
async function fetchAllSituations(){
  var d=await sheetFetch(WORKER_URL+'?action=getAllSituations');
  if(d&&d.status==='ok'&&Array.isArray(d.situations)) replaceSituationsFromSheet(d.situations);
  else console.warn('[Situations] bad response:',d);
}
function replaceSituationsFromSheet(s){
  localStorage.removeItem('morning_situations');
  situations=s.map(function(x,i){return{id:Date.now()+i,timestamp:x.dateISO?new Date(x.dateISO).getTime():Date.now(),dateISO:x.dateISO||'',date:x.date||'',title:x.title||'',trigger:x.trigger||'',reaction:x.reaction||'',emotion:x.emotion||'',strategy:x.strategy||''};});situations.sort(function(a,b){return b.timestamp-a.timestamp;});updateBadge();if(document.getElementById('pg-situations').classList.contains('on')){renderStats();renderPast();}}

/* PAST SITUATIONS TAB */
function renderStats(){var total=situations.length,ws=situations.filter(function(s){return s.strategy;}).length;document.getElementById('st-total').textContent=total;document.getElementById('st-strat').textContent=ws;document.getElementById('st-pend').textContent=total-ws;var freq={};situations.forEach(function(s){if(s.emotion)freq[s.emotion]=(freq[s.emotion]||0)+1;});var top=Object.entries(freq).sort(function(a,b){return b[1]-a[1];})[0];document.getElementById('st-emo').textContent=top?(EMAP[top[0]]||'')+' '+top[0]:'--';}
function setRange(el,r){document.querySelectorAll('.dq').forEach(function(b){b.classList.remove('on');});el.classList.add('on');var now=new Date(),f=document.getElementById('date-from'),t=document.getElementById('date-to');t.value=isoDate(now);if(r==='all'){f.value='';t.value='';}else if(r==='today'){f.value=isoDate(now);}else if(r==='week'){var d=new Date(now);d.setDate(d.getDate()-6);f.value=isoDate(d);}else if(r==='month'){var d=new Date(now);d.setDate(d.getDate()-29);f.value=isoDate(d);}else if(r==='3m'){var d=new Date(now);d.setDate(d.getDate()-89);f.value=isoDate(d);}renderPast();}
function clearDateFilter(){document.getElementById('date-from').value='';document.getElementById('date-to').value='';document.querySelectorAll('.dq').forEach(function(b){b.classList.remove('on');});document.querySelector('.dq[data-r="all"]').classList.add('on');renderPast();}
function setEmoFilter(el){document.querySelectorAll('.ef').forEach(function(p){p.classList.remove('on');});el.classList.add('on');pastEmoFilter=el.dataset.f;renderPast();}
function renderPast(){
  var search=(document.getElementById('psearch').value||'').toLowerCase().trim(),sort=document.getElementById('psort').value;
  var fv=document.getElementById('date-from').value,tv=document.getElementById('date-to').value;
  var fd=fv?parseISO(fv):null,td=tv?parseISO(tv):null;if(td)td.setHours(23,59,59);
  var list=situations.slice();
  if(fd||td)list=list.filter(function(s){var d=s.dateISO?parseISO(s.dateISO):null;if(!d)return true;if(fd&&d<fd)return false;if(td&&d>td)return false;return true;});
  if(pastEmoFilter!=='all')list=list.filter(function(s){return s.emotion===pastEmoFilter;});
  if(search)list=list.filter(function(s){return(s.title+s.trigger+s.reaction+s.strategy).toLowerCase().includes(search);});
  if(sort==='oldest')list.sort(function(a,b){return a.timestamp-b.timestamp;});else if(sort==='newest')list.sort(function(a,b){return b.timestamp-a.timestamp;});else if(sort==='no-strat')list.sort(function(a,b){return(a.strategy?1:0)-(b.strategy?1:0);});else if(sort==='has-strat')list.sort(function(a,b){return(b.strategy?1:0)-(a.strategy?1:0);});
  document.getElementById('pmeta').textContent=list.length+' of '+situations.length+' situation'+(situations.length!==1?'s':'');
  var log=document.getElementById('past-log');
  if(!list.length){log.innerHTML='<div class="sit-empty">'+(situations.length===0?'Nothing logged yet.<br><br><button class="btn" onclick="switchTab(\'situations\')">Go to situations</button>':'No matches for the current filter.')+'</div>';return;}
  log.innerHTML=list.map(sitCardHTML).join('');
}
function exportCSV(){if(!situations.length){showToast('Nothing to export yet.','error');return;}var h=['Date','Situation','Trigger','Reaction','Emotion','Strategy'];var rows=situations.map(function(s){return[s.date,s.title,s.trigger||'',s.reaction||'',s.emotion||'',s.strategy||''].map(function(v){return'"'+String(v).replace(/"/g,'""')+'"';}).join(',');});var a=document.createElement('a');a.href='data:text/csv;charset=utf-8,'+encodeURIComponent([h.join(',')].concat(rows).join('\n'));a.download='situations-'+isoToday()+'.csv';a.click();showToast('CSV exported \u2713','success');}

/* THOUGHTS */
function loadThoughts(){try{var r=localStorage.getItem('morning_thoughts');if(r)thoughts=JSON.parse(r);}catch(e){thoughts=[];}}
function saveThoughts(){localStorage.setItem('morning_thoughts',JSON.stringify(thoughts));}
function updateThBadge(){ setBadge('th-badge',thoughts.length); }
function selThCat(el){document.querySelectorAll('#th-cat-pills .thp').forEach(function(p){p.classList.remove('on');});selThCategory=(selThCategory===el.dataset.val)?'':el.dataset.val;if(selThCategory)el.classList.add('on');}
function selThEmo(el){document.querySelectorAll('#th-emo-pills .thp').forEach(function(p){p.classList.remove('on');});selThEmotion=(selThEmotion===el.dataset.val)?'':el.dataset.val;if(selThEmotion)el.classList.add('on');}
function setThCatFilter(el){document.querySelectorAll('#th-cat-filter .ef').forEach(function(p){p.classList.remove('on');});el.classList.add('on');thCatFilter=el.dataset.c;renderThoughts();}
function setThEmoFilter(el){document.querySelectorAll('#th-emo-filter .ef').forEach(function(p){p.classList.remove('on');});el.classList.add('on');thEmoFilter=el.dataset.e;renderThoughts();}
async function addThought(){
  var heading=document.getElementById('th-heading').value.trim(),text=document.getElementById('th-text').value.trim();
  if(!heading&&!text){showToast('Add a heading or description first.','error');return;}
  var now=new Date(),thId=String(Date.now());
  var th={id:Date.now(),timestamp:Date.now(),sheetId:thId,dateISO:isoDate(now),date:now.toLocaleDateString('en-IN',{day:'2-digit',month:'short',year:'numeric'}),heading:heading,text:text,url:document.getElementById('th-url').value.trim(),category:selThCategory,emotion:selThEmotion};
  thoughts.unshift(th);saveThoughts();updateThBadge();
  document.getElementById('th-heading').value='';document.getElementById('th-text').value='';document.getElementById('th-url').value='';selThCategory='';selThEmotion='';
  document.querySelectorAll('#th-cat-pills .thp, #th-emo-pills .thp').forEach(function(p){p.classList.remove('on');});
  document.getElementById('th-sync').textContent='Syncing...';document.getElementById('th-sync').className='sync-txt syncing';
  var ok=await postToSheet({sheet:'Thoughts',sheetId:thId,date:th.date,dateISO:th.dateISO,heading:th.heading,text:th.text,url:th.url,category:th.category,emotion:th.emotion});
  document.getElementById('th-sync').textContent=ok?'Synced to Sheet \u2713':'Saved locally (Sheet unreachable)';
  document.getElementById('th-sync').className='sync-txt '+(ok?'ok':'err');
  showToast(ok?'Thought saved \u2713':'Saved locally -- sync failed.',ok?'success':'error');
  renderThoughts();
}
function renderBullets(text){if(!text)return '';var ls=text.split('\n'),html='',inList=false;ls.forEach(function(line){var tr=line.trim(),bullet=tr.length>0&&(tr[0]==='\u2022'||tr[0]==='-'||tr[0]==='*');if(bullet){if(!inList){html+='<ul class="th-bullets">';inList=true;}html+='<li>'+escH(tr.slice(1).trim())+'</li>';}else{if(inList){html+='</ul>';inList=false;}if(tr)html+='<p class="th-para">'+escH(tr)+'</p>';}});if(inList)html+='</ul>';return html;}
function thoughtCardHTML(t){
  var catBadge=t.category?'<span class="th-cat-badge">'+(CAT_ICONS[t.category]||'')+' '+t.category+'</span>':'';
  var emoBadge=t.emotion?'<span class="th-emo-badge">'+(TH_EMO_ICONS[t.emotion]||'')+' '+t.emotion+'</span>':'';
  var urlHtml=t.url?(t.url.startsWith('http')?'<a class="th-url" href="'+escH(t.url)+'" target="_blank" rel="noopener">&#128279; '+escH(t.url)+'</a>':'<span class="th-url" style="cursor:default;color:var(--text-2)">&#128218; '+escH(t.url)+'</span>'):'';
  var bodyHtml=renderBullets(t.text||'');
  var thTile=t.heading?ptTile(t.heading,t.text,{clearOnly:true,size:'md'}):'';
  return '<div class="th-card">'+(t.heading?(thTile?'<div class="pt-row mid">'+thTile+'<div class="th-card-heading pt-fill">'+escH(t.heading)+'</div></div>':'<div class="th-card-heading">'+escH(t.heading)+'</div>'):'')+(bodyHtml?'<div class="th-card-body">'+bodyHtml+'</div>':'')+'<div class="th-card-meta">'+catBadge+emoBadge+'<span class="th-date">'+t.date+'</span></div>'+(urlHtml?'<div style="margin-top:6px">'+urlHtml+'</div>':'')+'<div class="th-card-foot"><button class="del-btn" onclick="delThought('+t.id+')">&#128465; Delete</button><button class="btn" style="font-size:11px;padding:4px 12px" onclick="editThought('+t.id+')">\u270f Edit</button></div></div>';
}
function renderThoughts(){
  if(!document.getElementById('th-search')) return;          // Thoughts now live in My Learnings
  var search=(document.getElementById('th-search').value||'').toLowerCase().trim(),sort=document.getElementById('th-sort').value;
  var list=thoughts.slice();
  if(thCatFilter!=='all')list=list.filter(function(t){return t.category===thCatFilter;});
  if(thEmoFilter!=='all')list=list.filter(function(t){return t.emotion===thEmoFilter;});
  if(search)list=list.filter(function(t){return((t.heading||'')+t.text+(t.url||'')+t.category+t.emotion).toLowerCase().includes(search);});
  if(sort==='oldest')list.sort(function(a,b){return a.timestamp-b.timestamp;});else list.sort(function(a,b){return b.timestamp-a.timestamp;});
  document.getElementById('th-meta').textContent=list.length+' of '+thoughts.length+' thought'+(thoughts.length!==1?'s':'');
  var log=document.getElementById('th-log');
  if(!list.length){log.innerHTML='<div class="sit-empty"><div style="font-size:28px;margin-bottom:10px">&#128161;</div>'+(thoughts.length===0?'No thoughts yet.<br>Add the first insight that moved you.':'No matches for the current filter.')+'</div>';return;}
  log.innerHTML=list.map(thoughtCardHTML).join('');
}
function delThought(id){if(!confirm('Delete this thought?'))return;thoughts=thoughts.filter(function(t){return t.id!==id;});saveThoughts();updateThBadge();renderThoughts();showToast('Deleted.','');}
function exportThoughtsCSV(){if(!thoughts.length){showToast('Nothing to export.','error');return;}var h=['Date','Heading','Description','URL','Category','Emotion'];var rows=thoughts.map(function(t){return[t.date,t.heading||'',t.text||'',t.url||'',t.category||'',t.emotion||''].map(function(v){return'"'+String(v).replace(/"/g,'""')+'"';}).join(',');});var a=document.createElement('a');a.href='data:text/csv;charset=utf-8,'+encodeURIComponent([h.join(',')].concat(rows).join('\n'));a.download='thoughts-'+isoToday()+'.csv';a.click();showToast('CSV exported \u2713','success');}
async function fetchAllThoughts(){
  var d=await sheetFetch(WORKER_URL+'?action=getAllThoughts');
  if(d&&d.status==='ok'&&Array.isArray(d.thoughts)) replaceThoughtsFromSheet(d.thoughts);
  else console.warn('[Thoughts] bad response:',d);
}
function replaceThoughtsFromSheet(s){
  localStorage.removeItem('morning_thoughts');
  var fromSheet=s.map(function(x,i){return{id:x.sheetId?parseInt(x.sheetId,10):Date.now()+i,timestamp:x.dateISO?new Date(x.dateISO).getTime():Date.now(),dateISO:x.dateISO||'',date:x.date||'',heading:x.heading||'',text:x.text||'',url:x.url||'',category:x.category||'',emotion:x.emotion||'',sheetId:x.sheetId||''};});var sheetIds={};s.forEach(function(x){if(x.sheetId)sheetIds[x.sheetId]=true;});var pending=thoughts.filter(function(t){return t.sheetId&&!sheetIds[t.sheetId];});thoughts=fromSheet.concat(pending);thoughts.sort(function(a,b){return b.timestamp-a.timestamp;});updateThBadge();var thPg=document.getElementById('pg-thoughts');if(thPg&&thPg.classList.contains('on'))renderThoughts();}

/* ═══════════════════════════════════════════════════
   POSTS — Sheet-sourced, with Pinned / All views

   Emotion is free-form: the dropdown offers every emotion ever
   used on a post, plus a handful of starters, plus "add new".
   A new emotion becomes available to every post the moment it
   is saved on one — no separate list to maintain.
═══════════════════════════════════════════════════ */
var postView='pinned';                 // 'all' | 'pinned'
var POST_EMO_STARTERS=['inspired','motivated','calm','grateful','reflective','challenged','joyful'];

function loadPosts(){ posts=[]; }    // Sheet is the source of truth
function savePosts(){}               // nothing cached locally
function updatePostBadge(){ setBadge('post-badge',posts.length); }

/* Every emotion in use across posts, starters first-seen, then the rest A–Z */
function postEmotions(){
  var seen={}, out=[];
  POST_EMO_STARTERS.forEach(function(e){ seen[e.toLowerCase()]=1; out.push(e); });
  var extra=[];
  posts.forEach(function(p){
    var e=(p.emotion||'').trim(); if(!e) return;
    if(!seen[e.toLowerCase()]){ seen[e.toLowerCase()]=1; extra.push(e); }
  });
  extra.sort(function(a,b){ return a.localeCompare(b); });
  return out.concat(extra);
}

function emoLabel(e){
  if(!e) return '';
  var ic=POST_EMO_ICONS[e.toLowerCase()]||'';
  return (ic?ic+' ':'')+e.charAt(0).toUpperCase()+e.slice(1);
}

/* <option>s for an emotion <select>, with the current value selected */
function emoOptionsHTML(cur, placeholder){
  var list=postEmotions();
  if(cur && list.map(function(x){return x.toLowerCase();}).indexOf(cur.toLowerCase())===-1) list=[cur].concat(list);
  return '<option value="">'+escH(placeholder||'No emotion')+'</option>'+
    list.map(function(e){
      var on = cur && e.toLowerCase()===cur.toLowerCase();
      return '<option value="'+escH(e)+'"'+(on?' selected':'')+'>'+emoLabel(e)+'</option>';
    }).join('')+
    '<option value="__new">+ Add a new emotion\u2026</option>';
}

/* Resolves the "__new" choice to a real value, or '' if cancelled */
function resolveEmoPick(sel){
  if(sel.value!=='__new') return sel.value;
  var e=prompt('New emotion:');
  if(!e||!e.trim()) return null;       // cancelled
  return e.trim();
}

function refreshNewPostEmo(){
  var sel=document.getElementById('post-emo-new'); if(!sel) return;
  var cur=sel.value&&sel.value!=='__new'?sel.value:'';
  sel.innerHTML=emoOptionsHTML(cur,'Choose an emotion');
}

function newPostEmoPick(sel){
  var v=resolveEmoPick(sel);
  if(v===null){ refreshNewPostEmo(); return; }
  sel.innerHTML=emoOptionsHTML(v,'Choose an emotion');
}

function selPostSrc(src){selPostSource=(selPostSource===src)?'':src;['li','ig','ot'].forEach(function(s){var el=document.getElementById('src-'+s);if(el)el.className='src-pill';});if(selPostSource){var el=document.getElementById('src-'+selPostSource.substring(0,2));if(el)el.className='src-pill on-'+selPostSource.substring(0,2);}}
function setPostSrcFilter(el){document.querySelectorAll('.post-src-filter-bar .pef').forEach(function(p){p.classList.remove('on');});el.classList.add('on');postSrcFilter=el.dataset.ps;renderPosts();}
function setPostEmoFilter(el){document.querySelectorAll('#post-emo-filter .pef').forEach(function(p){p.classList.remove('on');});el.classList.add('on');postEmoFilter=el.dataset.pe;renderPosts();}

function setPostView(v){
  postView=v;
  document.getElementById('pst-tab-pinned').classList.toggle('on',v==='pinned');
  document.getElementById('pst-tab-all').classList.toggle('on',v==='all');
  renderPosts();
}

/* The emotion filter is built from emotions actually in use */
function renderPostEmoFilter(){
  var el=document.getElementById('post-emo-filter'); if(!el) return;
  var used={};
  posts.forEach(function(p){ if(p.emotion) used[p.emotion.toLowerCase()]=p.emotion; });
  var keys=Object.keys(used).sort();
  if(postEmoFilter!=='all' && !used[postEmoFilter.toLowerCase()]) postEmoFilter='all';
  el.innerHTML='<button class="pef'+(postEmoFilter==='all'?' on':'')+'" data-pe="all" onclick="setPostEmoFilter(this)">All emotions</button>'+
    keys.map(function(k){
      var e=used[k];
      return '<button class="pef'+(postEmoFilter.toLowerCase()===k?' on':'')+'" data-pe="'+escH(e)+'" onclick="setPostEmoFilter(this)">'+emoLabel(e)+'</button>';
    }).join('');
  el.style.display = keys.length ? '' : 'none';
}

async function addPost(){
  var heading=document.getElementById('post-heading').value.trim(),desc=document.getElementById('post-desc').value.trim();
  if(!heading&&!desc){showToast('Add a heading or description first.','error');return;}
  var emoSel=document.getElementById('post-emo-new');
  var emotion=(emoSel&&emoSel.value&&emoSel.value!=='__new')?emoSel.value:'';
  var pinned=document.getElementById('post-pin-new').checked;
  var now=new Date(),pid=String(Date.now());
  var post={id:Date.now(),timestamp:Date.now(),sheetId:pid,dateISO:isoDate(now),
    date:now.toLocaleDateString('en-IN',{day:'2-digit',month:'short',year:'numeric'}),
    heading:heading,desc:desc,source:selPostSource,url:document.getElementById('post-url').value.trim(),
    emotion:emotion,pinned:pinned,images:document.getElementById('post-imgs').value.trim()};
  posts.unshift(post);updatePostBadge();

  document.getElementById('post-heading').value='';document.getElementById('post-desc').value='';
  document.getElementById('post-url').value='';document.getElementById('post-imgs').value='';document.getElementById('post-pin-new').checked=false;
  renderUploadThumbs('post-imgs','up-thumbs-new');
  var upp=document.getElementById('up-prog-new'); if(upp){upp.textContent='';upp.className='up-prog';}
  selPostSource='';
  ['li','ig','ot'].forEach(function(s){var el=document.getElementById('src-'+s);if(el)el.className='src-pill';});
  refreshNewPostEmo(); if(emoSel) emoSel.value='';
  renderPosts();

  var syncEl=document.getElementById('post-sync');syncEl.textContent='Syncing...';syncEl.className='sync-txt syncing';
  var ok=await postToSheet({sheet:'Posts',sheetId:pid,date:post.date,dateISO:post.dateISO,heading:post.heading,
    desc:post.desc,source:post.source,url:post.url,emotion:post.emotion,pinned:pinned?'yes':'no',images:post.images});
  syncEl.textContent=ok?'Synced to Sheet \u2713':'Sheet sync failed';syncEl.className='sync-txt '+(ok?'ok':'err');
  showToast(ok?'Post saved \u2713':'Sync failed \u2014 post not saved to Sheet.',ok?'success':'error');
}

/* Stored one image per line as "fullUrl|thumbUrl". Rows saved
   before thumbs existed are plain URLs, so the thumb falls back
   to the full URL. Only http(s) links are accepted. */
function parseImgs(s){
  return String(s||'').split(/\n/).map(function(line){
    var parts=line.split('|').map(function(x){ return x.trim(); });
    var url=parts[0]||'', thumb=parts[1]||parts[0]||'';
    if(!/^https?:\/\//i.test(url)) return null;
    return {url:url, thumb:/^https?:\/\//i.test(thumb)?thumb:url};
  }).filter(Boolean);
}

document.addEventListener('keydown',function(e){ if(e.key==='Escape'){ var lb=document.getElementById('lightbox'); if(lb&&lb.classList.contains('on')) lb.classList.remove('on'); } });
function openLightbox(url){
  var lb=document.getElementById('lightbox');
  document.getElementById('lightbox-img').src=url;
  lb.classList.add('on');
}

function postCardHTML(p){
  var sc=p.source==='linkedin'?'li':p.source==='instagram'?'ig':'ot';
  var srcBadge=p.source?'<span class="post-src-badge post-src-'+sc+'">'+(POST_SRC_ICONS[p.source]||'')+' '+(POST_SRC_LABELS[p.source]||p.source)+'</span>':'';
  var bodyHtml=renderBullets(p.desc||'');
  var urlHtml=p.url?'<a class="post-url" href="'+escH(p.url)+'" target="_blank" rel="noopener">&#128279; '+escH(p.url)+'</a>':'';
  return '<div class="post-card'+(p.pinned?' pinned':'')+'">'+
    '<div class="pst-card-top">'+
      (p.heading?'<div class="pt-row mid" style="flex:1;min-width:0">'+ptTile(p.heading,p.desc,{clearOnly:true,size:'md'})+'<div class="post-card-heading pt-fill">'+escH(p.heading)+'</div></div>':'<div></div>')+
      '<button class="pst-pin'+(p.pinned?' on':'')+'" onclick="togglePostPin('+p.id+')" title="'+(p.pinned?'Unpin':'Pin')+'">&#128204;</button>'+
    '</div>'+
    (function(){
      var th=(typeof pinThoughtsFor==='function')?pinThoughtsFor(p):[];
      if(!th.length) return '';
      return '<div class="pst-thoughts">'+th.map(function(x){
        return '<div class="pst-th"><span class="pst-th-l">\ud83d\udcad '+(x.c?escH(pinCatName(x.c).replace(/^\S+\s/,''))+' #'+x.n:'In My thoughts #'+x.n)+'</span><span class="pst-th-t">'+escH(x.t)+'</span></div>'; }).join('')+'</div>';
    })()+
    (bodyHtml?'<div style="margin-bottom:.5rem">'+bodyHtml+'</div>':'')+
    (function(){
      var imgs=parseImgs(p.images);
      if(!imgs.length) return '';
      return '<div class="pst-imgs">'+imgs.map(function(im){
        return '<img class="pst-img" src="'+escH(im.thumb)+'" alt="" loading="lazy" '+
               'onclick="openLightbox('+jsArg(im.url)+')" '+
               'onerror="this.style.display=\'none\'">';
      }).join('')+'</div>';
    })()+
    '<div class="post-card-meta">'+srcBadge+'<span class="post-date">'+p.date+'</span></div>'+
    (urlHtml?urlHtml:'')+
    '<div class="pst-emo-row"><span class="pst-emo-lbl">Emotion</span>'+
      '<select class="pst-emo-sel" onchange="setPostEmotion('+p.id+',this)">'+emoOptionsHTML(p.emotion,'No emotion')+'</select>'+
    '</div>'+
    '<div class="post-card-foot"><button class="del-btn" onclick="delPost('+p.id+')">&#128465; Delete</button>'+
      '<button class="btn" style="font-size:11px;padding:4px 12px" onclick="editPost('+p.id+')">\u270f Edit</button></div>'+
  '</div>';
}

function renderPosts(){
  var searchEl=document.getElementById('post-search'); if(!searchEl) return;
  var search=(searchEl.value||'').toLowerCase().trim(),sort=document.getElementById('post-sort').value;
  var pinnedCount=posts.filter(function(p){return p.pinned;}).length;
  var cp=document.getElementById('pst-ct-pinned'); if(cp) cp.textContent=pinnedCount;
  var ca=document.getElementById('pst-ct-all');    if(ca) ca.textContent=posts.length;

  renderPostEmoFilter();
  refreshNewPostEmo();
  wireDropZone('up-zone-new','post-imgs','up-prog-new','up-thumbs-new');

  var list=posts.slice();
  if(postView==='pinned') list=list.filter(function(p){return p.pinned;});
  if(postSrcFilter!=='all')list=list.filter(function(p){return p.source===postSrcFilter;});
  if(postEmoFilter!=='all')list=list.filter(function(p){return (p.emotion||'').toLowerCase()===postEmoFilter.toLowerCase();});
  if(search)list=list.filter(function(p){return((p.heading||'')+(p.desc||'')+(p.url||'')+(p.source||'')+(p.emotion||'')).toLowerCase().includes(search);});
  if(sort==='oldest')list.sort(function(a,b){return a.timestamp-b.timestamp;});else list.sort(function(a,b){return b.timestamp-a.timestamp;});

  var base = postView==='pinned' ? pinnedCount : posts.length;
  document.getElementById('post-meta').textContent=list.length+' of '+base+(postView==='pinned'?' pinned':'')+' post'+(base!==1?'s':'');
  var log=document.getElementById('post-log');
  if(!list.length){
    var msg = postView==='pinned'
      ? (pinnedCount===0 ? 'Nothing pinned yet.<br>Tap &#128204; on any post in All posts to pin it here.' : 'No pinned posts match this filter.')
      : (posts.length===0 ? 'No posts saved yet.<br>Save the first post that inspired you.' : 'No matches for the current filter.');
    log.innerHTML='<div class="sit-empty"><div style="font-size:28px;margin-bottom:10px">&#128204;</div>'+msg+'</div>';
    return;
  }
  log.innerHTML=list.map(postCardHTML).join('');
}

async function togglePostPin(id){
  var p=posts.find(function(x){return x.id===id;}); if(!p) return;
  p.pinned=!p.pinned;
  renderPosts();
  var ok=await postToSheet({sheet:'Posts',action:'pin_post',sheetId:p.sheetId||'',pinned:p.pinned?'yes':'no'});
  showToast(ok?(p.pinned?'Pinned \u2713':'Unpinned'):'Sync failed \u2014 pin not saved.',ok?'success':'error');
}

async function setPostEmotion(id,sel){
  var p=posts.find(function(x){return x.id===id;}); if(!p) return;
  var v=resolveEmoPick(sel);
  if(v===null){ renderPosts(); return; }     // cancelled "add new"
  p.emotion=v;
  renderPosts();
  var ok=await postToSheet({sheet:'Posts',action:'set_post_emotion',sheetId:p.sheetId||'',emotion:v});
  if(!ok) showToast('Sync failed \u2014 emotion not saved.','error');
}

/* Deleting now removes the row from the Sheet too. Previously this
   only removed it locally, so deleted posts reappeared on reload. */
async function delPost(id){
  var p=posts.find(function(x){return x.id===id;}); if(!p) return;
  if(!confirm('Delete this post?')) return;
  posts=posts.filter(function(x){return x.id!==id;});
  updatePostBadge(); renderPosts();
  var ok=await postToSheet({sheet:'Posts',action:'delete_post',sheetId:p.sheetId||''});
  showToast(ok?'Deleted.':'Sync failed \u2014 post may return on reload.',ok?'':'error');
}

function exportPostsCSV(){if(!posts.length){showToast('Nothing to export.','error');return;}var h=['Date','Heading','Description','Source','URL','Emotion','Pinned'];var rows=posts.map(function(p){return[p.date,p.heading||'',p.desc||'',p.source||'',p.url||'',p.emotion||'',p.pinned?'yes':'no'].map(function(v){return'"'+String(v).replace(/"/g,'""')+'"';}).join(',');});var a=document.createElement('a');a.href='data:text/csv;charset=utf-8,'+encodeURIComponent([h.join(',')].concat(rows).join('\n'));a.download='posts-'+isoToday()+'.csv';a.click();showToast('CSV exported \u2713','success');}

async function fetchAllPosts(){
  var d=await sheetFetch(WORKER_URL+'?action=getAllPosts');
  if(d&&d.status==='ok'&&Array.isArray(d.posts)) replacePostsFromSheet(d.posts);
  else console.warn('[Posts] bad response:',d);
}

function replacePostsFromSheet(s){
  setTimeout(function(){ try{ renderPostOfDay(); if(pinEditing) pinReadDraft(); renderPins(); pinUpgrade(); }catch(e){} },0);
  localStorage.removeItem('morning_posts');
  posts=s.map(function(x,i){
    return {id:x.sheetId?parseInt(x.sheetId,10):Date.now()+i,
      timestamp:x.dateISO?new Date(x.dateISO).getTime():Date.now(),
      dateISO:x.dateISO||'',date:x.date||'',heading:x.heading||'',desc:x.desc||'',
      source:x.source||'',url:x.url||'',emotion:x.emotion||'',sheetId:x.sheetId||'',
      pinned:String(x.pinned||'').toLowerCase()==='yes',images:x.images||''};
  });
  posts.sort(function(a,b){return b.timestamp-a.timestamp;});
  updatePostBadge();
  renderPosts();
}

/* EDIT MODAL */
var _editCtx=null;
function openEditModal(title,bodyHTML,ctx){_editCtx=ctx;document.getElementById('modal-title').textContent=title;document.getElementById('modal-body').innerHTML=bodyHTML;document.getElementById('edit-modal').style.display='block';document.body.style.overflow='hidden';}
function closeEditModal(){document.getElementById('edit-modal').style.display='none';document.body.style.overflow='';_editCtx=null;}
document.getElementById('edit-modal').addEventListener('click',function(e){if(e.target===this)closeEditModal();});

function editSituation(id){
  var sit=situations.find(function(s){return s.id===id;});if(!sit)return;
  var emoOptions=['anger','anxiety','frustration','hurt','shame','overwhelm','fear','jealousy'];
  var emoEmojis={anger:'&#128548;',anxiety:'&#128560;',frustration:'&#128547;',hurt:'&#128148;',shame:'&#128532;',overwhelm:'&#127754;',fear:'&#128552;',jealousy:'&#128065;'};
  var emoPills=emoOptions.map(function(e){return '<button class="ep'+(sit.emotion===e?' on':'')+'" data-val="'+e+'" onclick="this.parentNode.querySelectorAll(\'.ep\').forEach(function(x){x.classList.remove(\'on\')});this.classList.add(\'on\')">'+emoEmojis[e]+' '+e+'</button>';}).join('');
  var html='<div style="margin-bottom:10px"><label class="sfl">What happened?</label><textarea class="sin" id="edit-sit-title" rows="2">'+escH(sit.title)+'</textarea></div>'+
    '<div class="sit-flds" style="margin-bottom:10px"><div><label class="sfl">What triggered me?</label><textarea class="sin" id="edit-sit-trigger" rows="3">'+escH(sit.trigger||'')+'</textarea></div><div><label class="sfl">How did I respond?</label><textarea class="sin" id="edit-sit-reaction" rows="3">'+escH(sit.reaction||'')+'</textarea></div></div>'+
    '<label class="sfl">Dominant emotion</label><div class="epills" id="edit-emo-pills" style="margin-bottom:10px">'+emoPills+'</div>'+
    '<label class="sfl">Strategy / better response</label><textarea class="sin" id="edit-sit-strategy" rows="3" placeholder="What will you do differently next time...">'+escH(sit.strategy||'')+'</textarea>';
  openEditModal('Edit situation',html,{type:'situation',id:id});
}

function editThought(id){
  var th=thoughts.find(function(t){return t.id===id;});if(!th)return;
  var catOptions=['mindset','emotion','focus','discipline','relationships','philosophy','business','life'];
  var catIcons={mindset:'&#129504;',emotion:'&#10084;&#65039;',focus:'&#127919;',discipline:'&#9889;',relationships:'&#129306;',philosophy:'&#128214;',business:'&#128188;',life:'&#127807;'};
  var emoOptions=['inspired','calm','motivated','grateful','reflective','challenged'];
  var emoIcons={inspired:'&#10024;',calm:'&#129528;',motivated:'&#128293;',grateful:'&#128591;',reflective:'&#129710;',challenged:'&#128170;'};
  var catPills=catOptions.map(function(c){return '<button class="thp'+(th.category===c?' on':'')+'" data-val="'+c+'" onclick="this.parentNode.querySelectorAll(\'.thp\').forEach(function(x){x.classList.remove(\'on\')});this.classList.add(\'on\')">'+(catIcons[c]||'')+' '+c+'</button>';}).join('');
  var emoPills=emoOptions.map(function(e){return '<button class="thp'+(th.emotion===e?' on':'')+'" data-val="'+e+'" onclick="this.parentNode.querySelectorAll(\'.thp\').forEach(function(x){x.classList.remove(\'on\')});this.classList.add(\'on\')">'+(emoIcons[e]||'')+' '+e+'</button>';}).join('');
  var html='<div style="margin-bottom:10px"><label class="sfl">Heading</label><input class="sin" id="edit-th-heading" type="text" value="'+escH(th.heading||'')+'"></div>'+
    '<div style="margin-bottom:10px"><label class="sfl">Description (&#8226; or - for bullets)</label><textarea class="sin" id="edit-th-text" rows="6">'+escH(th.text||'')+'</textarea></div>'+
    '<div style="margin-bottom:10px"><label class="sfl">Source or URL</label><input class="sin" id="edit-th-url" type="text" value="'+escH(th.url||'')+'"></div>'+
    '<label class="sfl">Category</label><div class="th-cat-pills" id="edit-cat-pills" style="margin-bottom:10px">'+catPills+'</div>'+
    '<label class="sfl">Emotion</label><div class="th-emo-pills" id="edit-emo-pills">'+emoPills+'</div>';
  openEditModal('Edit thought',html,{type:'thought',id:id});
}

function editPost(id){
  var p=posts.find(function(x){return x.id===id;});if(!p)return;
  var srcOpts=[['linkedin','&#128188; LinkedIn'],['instagram','&#128248; Instagram'],['other','&#127760; Other']];
  var srcPills=srcOpts.map(function(s){var a=p.source===s[0];return '<button class="src-pill'+(a?' on-'+s[0].substring(0,2):'')+'" data-src="'+s[0]+'" onclick="this.parentNode.querySelectorAll(\'.src-pill\').forEach(function(b){b.className=\'src-pill\'});this.className=\'src-pill on-\'+this.dataset.src.substring(0,2)">'+s[1]+'</button>';}).join('');
  var html='<div style="margin-bottom:10px"><label class="sfl">Heading</label><input class="sin" id="edit-post-heading" type="text" value="'+escH(p.heading||'')+'"></div>'+
    '<div style="margin-bottom:10px"><label class="sfl">Description</label><textarea class="sin" id="edit-post-desc" rows="5">'+escH(p.desc||'')+'</textarea></div>'+
    '<div style="margin-bottom:10px"><label class="sfl">Source</label><div class="src-pills" id="edit-src-pills">'+srcPills+'</div></div>'+
    '<div style="margin-bottom:10px"><label class="sfl">URL</label><input class="sin" id="edit-post-url" type="text" value="'+escH(p.url||'')+'"></div>'+
    '<div style="margin-bottom:10px"><label class="sfl">Emotion</label><select class="sin pst-emo-sel" id="edit-post-emo" onchange="editPostEmoPick(this)">'+emoOptionsHTML(p.emotion,'No emotion')+'</select></div>'+
    '<div style="margin-bottom:10px"><label class="sfl">Screenshots</label>'+
    '<div class="up-zone" id="up-zone-edit" onclick="document.getElementById(\'up-file-edit\').click()">'+
      '<div class="up-zone-t">&#128247; Tap to add images, or drag them here</div>'+
      '<div class="up-zone-s">Ctrl+V works too</div></div>'+
    '<input type="file" id="up-file-edit" accept="image/*" multiple style="display:none" '+
      'onchange="handleUpload(this.files,\'edit-post-imgs\',\'up-prog-edit\',\'up-thumbs-edit\')">'+
    '<div class="up-prog" id="up-prog-edit"></div><div class="up-bar" id="up-bar-edit"><div class="up-bar-fill" id="up-bar-fill-edit"></div></div>'+
    '<div class="up-thumbs" id="up-thumbs-edit"></div>'+
    '<textarea class="sin" id="edit-post-imgs" rows="2" style="display:none">'+escH(p.images||'')+'</textarea>'+
    '</div>'+
    '<label class="pst-pin-chk"><input type="checkbox" id="edit-post-pin"'+(p.pinned?' checked':'')+'> &#128204; Pinned</label>';
  openEditModal('Edit post',html,{type:'post',id:id});
  wireDropZone('up-zone-edit','edit-post-imgs','up-prog-edit','up-thumbs-edit');
  renderUploadThumbs('edit-post-imgs','up-thumbs-edit');
}

function editPostEmoPick(sel){
  var v=resolveEmoPick(sel);
  if(v===null){ sel.value=''; return; }
  sel.innerHTML=emoOptionsHTML(v,'No emotion');
}

async function saveEditModal(){
  if(!_editCtx)return;
  if(_editCtx.type==='diag'){closeEditModal();return;}

  if(_editCtx.type==='habit'){
    var btnH=document.getElementById('modal-save-btn');
    var oldText=_editCtx.oldText;
    var newText=(document.getElementById('edit-habit-text').value||'').trim();
    if(!newText){ showToast('Habit cannot be empty.','error'); return; }
    if(newText===oldText){ closeEditModal(); return; }
    if(habitList.some(function(t){return t.toLowerCase()===newText.toLowerCase() && t!==oldText;})){
      showToast('You already follow a habit with that wording.','error'); return;
    }
    btnH.textContent='Saving...'; btnH.disabled=true;

    // Update in-memory state first so the UI responds immediately
    habitList=habitList.map(function(t){return t===oldText?newText:t;});
    hfRelink(oldText,newText);
    Object.keys(habitDone).forEach(function(d){
      habitDone[d]=habitDone[d].map(function(t){return t===oldText?newText:t;});
    });
    habitArchive=habitArchive.map(function(t){return t===oldText?newText:t;});
    renderTodayHabits();
    renderMaster();
    renderRoutine();
    initSections();

    // Rewrite the label across every row in the Sheet
    var okR=await postToSheet({sheet:'TodayHabits',action:'rename_habit',oldText:oldText,newText:newText});
    // Then write today's row so the current tick state is right
    if(okR) await saveTodayHabits();
    // Pull it all back so what you see is exactly what the Sheet holds
    if(okR) await fetchAllTodayHabits();

    btnH.textContent='Save changes \u2197'; btnH.disabled=false;
    closeEditModal();
    showToast(okR?'Habit updated \u2713':'Updated locally \u2014 Sheet sync failed.',okR?'success':'error');
    return;
  }
  var btn=document.getElementById('modal-save-btn');btn.textContent='Saving...';btn.disabled=true;
  if(_editCtx.type==='situation'){
    var sit=situations.find(function(s){return s.id===_editCtx.id;});if(!sit){closeEditModal();return;}
    sit.title=document.getElementById('edit-sit-title').value.trim();sit.trigger=document.getElementById('edit-sit-trigger').value.trim();sit.reaction=document.getElementById('edit-sit-reaction').value.trim();sit.strategy=document.getElementById('edit-sit-strategy').value.trim();
    var selEmoEl=document.querySelector('#edit-emo-pills .ep.on');sit.emotion=selEmoEl?selEmoEl.dataset.val:sit.emotion;saveSits();
    var ok=await postToSheet({sheet:'Situations',action:'edit_situation',dateISO:sit.dateISO,title:sit.title,trigger:sit.trigger,reaction:sit.reaction,emotion:sit.emotion,strategy:sit.strategy});
    closeEditModal();renderStats();renderPast();showToast(ok?'Situation updated \u2713':'Updated locally -- Sheet sync pending.',ok?'success':'');
  }else if(_editCtx.type==='thought'){
    var th=thoughts.find(function(t){return t.id===_editCtx.id;});if(!th){closeEditModal();return;}
    th.heading=document.getElementById('edit-th-heading').value.trim();th.text=document.getElementById('edit-th-text').value.trim();th.url=document.getElementById('edit-th-url').value.trim();
    var selCatEl=document.querySelector('#edit-cat-pills .thp.on'),selEmoEl2=document.querySelector('#edit-emo-pills .thp.on');th.category=selCatEl?selCatEl.dataset.val:th.category;th.emotion=selEmoEl2?selEmoEl2.dataset.val:th.emotion;saveThoughts();
    var ok2=await postToSheet({sheet:'Thoughts',action:'edit_thought',sheetId:th.sheetId||'',dateISO:th.dateISO,heading:th.heading,text:th.text,url:th.url,category:th.category,emotion:th.emotion});
    closeEditModal();renderThoughts();showToast(ok2?'Thought updated \u2713':'Updated locally -- Sheet sync pending.',ok2?'success':'');
  }else if(_editCtx.type==='post'){
    var p=posts.find(function(x){return x.id===_editCtx.id;});if(!p){closeEditModal();return;}
    p.heading=document.getElementById('edit-post-heading').value.trim();
    p.desc=document.getElementById('edit-post-desc').value.trim();
    p.url=document.getElementById('edit-post-url').value.trim();
    var selSrcEl=document.querySelector('#edit-src-pills .src-pill[class*="on-"]');
    p.source=selSrcEl?selSrcEl.dataset.src:p.source;
    var es=document.getElementById('edit-post-emo');
    p.emotion=(es&&es.value!=='__new')?es.value:p.emotion;
    p.images=document.getElementById('edit-post-imgs').value.trim();
    var wasPinned=p.pinned;
    p.pinned=document.getElementById('edit-post-pin').checked;
    renderPosts();
    var ok3=await postToSheet({sheet:'Posts',action:'edit_post',sheetId:p.sheetId||'',dateISO:p.dateISO,
      heading:p.heading,desc:p.desc,source:p.source,url:p.url,emotion:p.emotion,images:p.images});
    // edit_post leaves column J alone, so pin state is written separately
    if(ok3 && wasPinned!==p.pinned){
      ok3=await postToSheet({sheet:'Posts',action:'pin_post',sheetId:p.sheetId||'',pinned:p.pinned?'yes':'no'});
    }
    closeEditModal();
    showToast(ok3?'Post updated \u2713':'Sync failed \u2014 changes not saved.',ok3?'success':'error');
  }else if(_editCtx.type==='habit'){
    var h=habits.find(function(x){return x.id===_editCtx.id;});if(!h){closeEditModal();return;}
    var selEmoEl=document.querySelector('#edit-hab-emo-pills .ep.on');
    h.emotion=selEmoEl?selEmoEl.dataset.val:h.emotion;
    h.text=document.getElementById('edit-hab-text').value.trim();
    saveHabits();
    var ok4=await postToSheet({sheet:'Habits',action:'edit_habit',sheetId:h.sheetId||'',dateISO:h.dateISO,emotion:h.emotion,text:h.text});
    closeEditModal();renderHabits();showToast(ok4?'Habit updated ✓':'Updated locally -- Sheet sync pending.',ok4?'success':'');
  }else if(_editCtx.type==='motivation'){
    var e=motEntries.find(function(x){return x.id===_editCtx.id;}); if(!e){closeEditModal();return;}
    var selCatEl=document.querySelector('#edit-mot-cat-pills .mcp.on');
    if(selCatEl) e.category=selCatEl.dataset.val;
    e.text=document.getElementById('edit-mot-text').value.trim();
    var exE=document.getElementById('edit-mot-example'); if(exE) e.example=exE.value.trim();
    saveMotivation();
    var okm=await postToSheet({sheet:'Motivation',action:'edit_motivation',
      sheetId:e.sheetId||'',category:e.category,text:e.text,pinned:e.pinned?'yes':'no',example:e.example||''});
    closeEditModal(); renderMotivation();
    showToast(okm?'Entry updated ✓':'Updated locally — Sheet sync pending.',okm?'success':'');
  }else if(_editCtx.type==='master'){
    var mh=masterById(_editCtx.id); if(!mh){closeEditModal();return;}
    var nt=document.getElementById('edit-m-time').value.trim();
    var nh=document.getElementById('edit-m-habit').value.trim();
    if(!nh){showToast('Habit cannot be empty.','error');btn.textContent='Save changes \u2197';btn.disabled=false;return;}
    mh.time=nt; mh.habit=nh;
    renderMaster(); renderRoutine();
    var okm2=await postToSheet({sheet:'HabitMaster',action:'edit_master',sheetId:mh.sheetId,time:nt,habit:nh});
    closeEditModal();
    showToast(okm2?'Habit updated \u2713':'Updated locally \u2014 sync failed.',okm2?'success':'error');
  }else if(_editCtx.type==='guide'){
    var gg=guide.find(function(x){return x.sheetId===_editCtx.id;}); if(!gg){closeEditModal();return;}
    gg.category=document.getElementById('eg-cat').value.trim()||'Other';
    var pv=document.getElementById('eg-planet').value.trim();
    gg.planet=(pv==='\u2014')?'':pv;
    gg.situation=document.getElementById('eg-sit').value.trim();
    gg.action=document.getElementById('eg-act').value.trim();
    gg.why=document.getElementById('eg-why').value.trim();
    gg.astro=document.getElementById('eg-astro').value.trim();
    renderGuide();
    var okg=await postToSheet({sheet:'Guide',action:'edit_guide',sheetId:gg.sheetId,
      category:gg.category,planet:gg.planet,situation:gg.situation,
      action_text:gg.action,why:gg.why,astro:gg.astro});
    closeEditModal();
    showToast(okg?'Updated \u2713':'Sync failed.',okg?'success':'error');
  }else if(_editCtx.type==='sitplan'){
    var sp=planById(_editCtx.id); if(!sp){closeEditModal();return;}
    var ns=document.getElementById('edit-spl-sit').value.trim();
    var na=stepsValue('edit-spl').join('\n');
    if(!ns||!na){showToast('Add the situation and at least one step.','error');btn.textContent='Save changes \u2197';btn.disabled=false;return;}
    sp.situation=ns; sp.approach=na;
    renderPlanLibrary(); renderSitRows();
    var oksp=await postToSheet({sheet:'SituationPlans',action:'edit_plan',sheetId:sp.sheetId,situation:ns,approach:na});
    closeEditModal();
    showToast(oksp?'Plan updated \u2713':'Sync failed.',oksp?'success':'error');
  }else if(_editCtx.type==='routine'){
    var ri=routineItems.find(function(x){return x.sheetId===_editCtx.id;}); if(!ri){closeEditModal();return;}
    ri.time=document.getElementById('edit-rt-time').value.trim();
    ri.habit=document.getElementById('edit-rt-habit').value.trim();
    ri.intention='';   // retired from the UI
    renderRoutine();
    var okrt=await postToSheet({sheet:'Routines',action:'edit_routine_item',sheetId:ri.sheetId,
      time:ri.time,intention:ri.intention,habit:ri.habit});
    if(okrt) await fetchAllRoutines();
    closeEditModal(); renderRoutine();
    showToast(okrt?'Item updated \u2713':'Updated locally \u2014 sync failed.',okrt?'success':'error');
  }else if(_editCtx.type==='kundali'){
    var ke=kunEntries.find(function(x){return x.id===_editCtx.id;}); if(!ke){closeEditModal();return;}
    var selCat=document.querySelector('#edit-kun-cat-pills .kcp.on');
    var newLearning=document.getElementById('edit-kun-learning').value.trim();
    if(!newLearning){showToast('The learning cannot be empty.','error');btn.textContent='Save changes \u2197';btn.disabled=false;return;}
    if(selCat) ke.category=selCat.dataset.val;
    ke.learning=newLearning;
    ke.logic=document.getElementById('edit-kun-logic').value.trim();
    renderKundali();
    var okk=await postToSheet({sheet:'Kundali',action:'edit_kundali',sheetId:ke.sheetId||'',
      category:ke.category,learning:ke.learning,logic:ke.logic});
    if(okk) await fetchAllKundali();   // pull the updated row back from the Sheet
    closeEditModal(); renderKundali();
    showToast(okk?'Learning updated \u2713':'Updated locally \u2014 Sheet sync failed.',okk?'success':'error');
  }else if(_editCtx.type==='gratitude'){
    var e=gratEntries.find(function(x){return x.id===_editCtx.id;}); if(!e){closeEditModal();return;}
    var g1=document.getElementById('edit-grat-1').value.trim();
    var g2=document.getElementById('edit-grat-2').value.trim();
    var g3=document.getElementById('edit-grat-3').value.trim();
    e.items=[g1,g2,g3].filter(function(x){return x.length>0;});
    var selEmoEl=document.querySelector('#edit-grat-emo-pills .pep.on');
    e.emotion=selEmoEl?selEmoEl.dataset.val:e.emotion;
    saveGratitude();
    var ok=await postToSheet({sheet:'Gratitude',action:'edit_gratitude',sheetId:e.sheetId||'',
      dateISO:e.dateISO,item1:e.items[0]||'',item2:e.items[1]||'',item3:e.items[2]||'',emotion:e.emotion});
    closeEditModal(); updateGratStats(); renderGratitude();
    showToast(ok?'Entry updated ✓':'Updated locally — Sheet sync pending.',ok?'success':'');
  }
  btn.textContent='Save changes ↗';btn.disabled=false;
}

/* HABITS */
var habits=[], selHabEmotion='', habEmoFilter='all';
var HAB_EMO_ICONS={anger:'&#128548;',anxiety:'&#128560;',frustration:'&#128547;',hurt:'&#128148;',shame:'&#128532;',overwhelm:'&#127754;',fear:'&#128552;',jealousy:'&#128065;',sadness:'&#128546;',stress:'&#128165;'};

function loadHabits(){try{var r=localStorage.getItem('morning_habits');if(r)habits=JSON.parse(r);}catch(e){habits=[];}}
function saveHabits(){localStorage.setItem('morning_habits',JSON.stringify(habits));}
function updateHabBadge(){var el=document.getElementById('hab-badge');if(el)el.textContent=habits.length;}

function selHabEmo(el){document.querySelectorAll('#hab-emo-pills .ep').forEach(function(p){p.classList.remove('on');});selHabEmotion=(selHabEmotion===el.dataset.val)?'':el.dataset.val;if(selHabEmotion)el.classList.add('on');}
function setHabEmoFilter(el){document.querySelectorAll('#hab-emo-filter .ef').forEach(function(p){p.classList.remove('on');});el.classList.add('on');habEmoFilter=el.dataset.he;renderHabits();}

async function addHabit(){
  var text=document.getElementById('hab-text').value.trim();
  if(!text){showToast('Describe the habit first.','error');return;}
  if(!selHabEmotion){showToast('Select an emotion first.','error');return;}
  var now=new Date(),hid=String(Date.now());
  var h={id:Date.now(),timestamp:Date.now(),sheetId:hid,dateISO:isoDate(now),date:now.toLocaleDateString('en-IN',{day:'2-digit',month:'short',year:'numeric'}),emotion:selHabEmotion,text:text};
  habits.unshift(h);saveHabits();updateHabBadge();
  document.getElementById('hab-text').value='';selHabEmotion='';
  document.querySelectorAll('#hab-emo-pills .ep').forEach(function(p){p.classList.remove('on');});
  var syncEl=document.getElementById('hab-sync');syncEl.textContent='Syncing...';syncEl.className='sync-txt syncing';
  var ok=await postToSheet({sheet:'Habits',sheetId:hid,date:h.date,dateISO:h.dateISO,emotion:h.emotion,text:h.text});
  syncEl.textContent=ok?'Synced to Sheet ✓':'Saved locally (Sheet unreachable)';syncEl.className='sync-txt '+(ok?'ok':'err');
  showToast(ok?'Habit added ✓':'Saved locally -- sync failed.',ok?'success':'error');
  renderHabits();
}

function habCardHTML(h){
  var emoBadge=h.emotion?'<span class="emo-badge" style="background:rgba(201,168,76,0.11);border-color:rgba(201,168,76,0.28);color:var(--gold)">'+(HAB_EMO_ICONS[h.emotion]||'')+' '+h.emotion+'</span>':'';
  // Convert || separators (old format) to newlines so they render as paragraphs
  var normalised=(h.text||'').replace(/\s*\|\|\s*/g,'\n');
  var bodyHtml=renderBullets(normalised);
  return '<div class="post-card" id="hab-'+h.id+'">'+
    '<div class="post-card-meta">'+emoBadge+'<span class="post-date">'+h.date+'</span></div>'+
    '<div class="th-card-body" style="margin-bottom:.6rem">'+bodyHtml+'</div>'+
    '<div class="post-card-foot"><button class="del-btn" onclick="delHabit('+h.id+')">&#128465; Delete</button>'+
    '<button class="btn" style="font-size:11px;padding:4px 12px" onclick="editHabit('+h.id+')">&#9998; Edit</button></div>'+
  '</div>';
}

function renderHabits(){
  var search=(document.getElementById('hab-search').value||'').toLowerCase().trim();
  var list=habits.slice();
  if(habEmoFilter!=='all')list=list.filter(function(h){return h.emotion===habEmoFilter;});
  if(search)list=list.filter(function(h){return(h.text+h.emotion).toLowerCase().includes(search);});
  list.sort(function(a,b){return b.timestamp-a.timestamp;});
  document.getElementById('hab-meta').textContent=list.length+' of '+habits.length+' habit'+(habits.length!==1?'s':'');
  var log=document.getElementById('hab-log');
  if(!list.length){log.innerHTML='<div class="sit-empty"><div style="font-size:28px;margin-bottom:10px">&#127775;</div>'+(habits.length===0?'No habits yet.<br>Add your first practical technique for managing an emotion.':'No matches for the current filter.')+'</div>';return;}
  log.innerHTML=list.map(habCardHTML).join('');
}

function delHabit(id){if(!confirm('Delete this habit?'))return;habits=habits.filter(function(h){return h.id!==id;});saveHabits();updateHabBadge();renderHabits();showToast('Deleted.','');}

function editHabit(id){
  var h=habits.find(function(x){return x.id===id;});if(!h)return;
  var emoOpts=['anger','anxiety','frustration','hurt','shame','overwhelm','fear','jealousy','sadness','stress'];
  var emoPills=emoOpts.map(function(e){return '<button class="ep'+(h.emotion===e?' on':'')+'" data-val="'+e+'" onclick="this.parentNode.querySelectorAll(\'.ep\').forEach(function(x){x.classList.remove(\'on\')});this.classList.add(\'on\')">'+(HAB_EMO_ICONS[e]||'')+' '+e+'</button>';}).join('');
  var html='<div style="margin-bottom:10px"><label class="sfl">Emotion</label><div class="epills" id="edit-hab-emo-pills">'+emoPills+'</div></div>'+
    '<div><label class="sfl">The habit / practical action <span style="color:var(--text-3);font-weight:400">(&#8226; or - for bullets)</span></label>'+
    '<textarea class="sin" id="edit-hab-text" rows="8">'+escH(h.text)+'</textarea>'+
    '<div style="font-size:10px;color:var(--text-3);margin-top:4px">Start each line with <code style="background:rgba(255,255,255,0.07);padding:1px 5px;border-radius:3px;color:var(--text-2)">&#8226;</code> or <code style="background:rgba(255,255,255,0.07);padding:1px 5px;border-radius:3px;color:var(--text-2)">-</code> to create bullet points</div></div>';
  openEditModal('Edit habit',html,{type:'habit',id:id});
}

function exportHabitsCSV(){
  if(!habits.length){showToast('Nothing to export.','error');return;}
  var h=['Date','Emotion','Habit'];
  var rows=habits.map(function(x){return[x.date,x.emotion||'',x.text||''].map(function(v){return'"'+String(v).replace(/"/g,'""')+'"';}).join(',');});
  var a=document.createElement('a');
  a.href='data:text/csv;charset=utf-8,'+encodeURIComponent([h.join(',')].concat(rows).join('\n'));
  a.download='habits-'+isoToday()+'.csv';a.click();showToast('CSV exported ✓','success');
}

/* MOTIVATION */
var motEntries = [];
var motView='pinned';   // 'all' | 'pinned' — Pinned opens first
var selMotCategory = '';
var motCatFilter = 'all';

var MOT_CAT_COLORS = {habit:'#C9A84C', practice:'#4ECDC4', principle:'#6BBF8E', mantra:'#E07B7B', reminder:'#9A97A0', thought:'#B39DDB'};
var MOT_CAT_ICONS  = {habit:'&#127775;', practice:'&#129490;', principle:'&#128214;', mantra:'&#128591;', reminder:'&#128276;', thought:'&#128161;'};

function loadMotivation(){try{var r=localStorage.getItem('morning_motivation');if(r)motEntries=JSON.parse(r);}catch(e){motEntries=[];}}
function saveMotivation(){localStorage.setItem('morning_motivation',JSON.stringify(motEntries));}

function selMotCat(el){
  document.querySelectorAll('.mot-cat-pills .mcp').forEach(function(p){
    p.classList.remove('on'); p.style.background=''; p.style.borderColor=''; p.style.color='';
  });
  selMotCategory=(selMotCategory===el.dataset.val)?'':el.dataset.val;
  if(selMotCategory){
    el.classList.add('on');
    var col=MOT_CAT_COLORS[selMotCategory]||'var(--gold)';
    el.style.background=col+'22'; el.style.borderColor=col+'88'; el.style.color=col;
  }
}

function setMotView(v){
  motView=v;
  document.getElementById('mot-tab-pinned').classList.toggle('on',v==='pinned');
  document.getElementById('mot-tab-all').classList.toggle('on',v==='all');
  renderMotivation();
}

function setMotCatFilter(el){
  document.querySelectorAll('#mot-cat-filter .mf').forEach(function(p){p.classList.remove('on');});
  el.classList.add('on'); motCatFilter=el.dataset.mc; renderMotivation();
}

async function addMotEntry(){
  var text=document.getElementById('mot-text').value.trim();
  if(!text){showToast('Write your habit, practice or principle first.','error');return;}
  if(!selMotCategory){showToast('Pick a category first.','error');return;}
  var now=new Date(), mid=String(Date.now());
  var e={id:Date.now(),timestamp:Date.now(),sheetId:mid,
    dateISO:isoDate(now),date:now.toLocaleDateString('en-IN',{day:'2-digit',month:'short',year:'numeric'}),
    category:selMotCategory,text:text,pinned:false,
    example:(document.getElementById('mot-example')||{value:''}).value.trim()};
  motEntries.unshift(e); saveMotivation();
  document.getElementById('mot-text').value=''; selMotCategory='';
  var exEl=document.getElementById('mot-example'); if(exEl) exEl.value='';
  document.querySelectorAll('.mot-cat-pills .mcp').forEach(function(p){p.classList.remove('on');p.style.background='';p.style.borderColor='';p.style.color='';});
  var syncEl=document.getElementById('mot-sync');
  syncEl.textContent='Syncing…'; syncEl.className='sync-txt syncing';
  var ok=await postToSheet({sheet:'Motivation',sheetId:mid,date:e.date,dateISO:e.dateISO,category:e.category,text:e.text,pinned:'no',example:e.example});
  syncEl.textContent=ok?'Synced to Sheet ✓':'Saved locally (Sheet unreachable)';
  syncEl.className='sync-txt '+(ok?'ok':'err');
  showToast(ok?'Added to morning read ✓':'Saved locally — sync failed.',ok?'success':'error');
  renderMotivation();
}

async function togglePin(id){
  var e=motEntries.find(function(x){return x.id===id;}); if(!e)return;
  e.pinned=!e.pinned; saveMotivation(); renderMotivation();
  await postToSheet({sheet:'Motivation',action:'edit_motivation',
    sheetId:e.sheetId||'',category:e.category,text:e.text,pinned:e.pinned?'yes':'no'});
}

/* Merged thoughts start with their heading: show that line bold */
function motTextHTML(e){
  var t=String(e.text||'');
  if(e.category!=='thought'||t.indexOf('\n')<0) return escH(t);
  var i=t.indexOf('\n'); return '<b class="mot-head">'+escH(t.slice(0,i))+'</b>'+escH(t.slice(i));
}
function motCardHTML(e){
  var col=MOT_CAT_COLORS[e.category]||'#9A97A0';
  var icon=MOT_CAT_ICONS[e.category]||'';
  var catLabel=e.category?e.category.charAt(0).toUpperCase()+e.category.slice(1):'';
  return '<div class="mot-card'+(e.pinned?' pinned':'')+'">'+
    '<div class="mot-card-cat"><div class="mot-cat-dot" style="background:'+col+'"></div>'+
    '<span style="color:'+col+'">'+icon+' '+catLabel+'</span>'+
    (e.pinned?'<span style="margin-left:auto;font-size:10px;color:var(--gold)">&#128204; pinned</span>':'')+'</div>'+
    '<div class="pt-row">'+ptTile(e.text,'',{clearOnly:true,size:'md'})+'<div class="mot-card-text pt-fill">'+motTextHTML(e)+'</div></div>'+
    (e.example?'<div class="mot-example"><span class="mot-ex-l">&#128221; From my life</span>'+escH(e.example)+'</div>':'')+
    '<div class="mot-card-foot">'+
      '<button class="del-btn" onclick="delMotEntry('+e.id+')">&#128465; Delete</button>'+
      '<div style="display:flex;gap:6px">'+
        '<button class="mot-pin-btn'+(e.pinned?' pinned':'')+'" onclick="togglePin('+e.id+')">'+(e.pinned?'&#128204; Unpin':'&#128204; Pin for top')+'</button>'+
        '<button class="btn" style="font-size:11px;padding:4px 12px" onclick="editMotEntry('+e.id+')">✏ Edit</button>'+
      '</div>'+
    '</div>'+
  '</div>';
}

function renderMotivation(){
  var search=(document.getElementById('mot-search').value||'').toLowerCase().trim();
  var pinnedCount=motEntries.filter(function(e){return e.pinned;}).length;
  var cp=document.getElementById('mot-ct-pinned'); if(cp) cp.textContent=pinnedCount;
  var ca=document.getElementById('mot-ct-all');    if(ca) ca.textContent=motEntries.length;

  var list=motEntries.slice();
  if(motView==='pinned') list=list.filter(function(e){return e.pinned;});
  if(motCatFilter!=='all') list=list.filter(function(e){return e.category===motCatFilter;});
  if(search) list=list.filter(function(e){return(e.text+' '+e.category+' '+(e.example||'')).toLowerCase().includes(search);});
  // Pinned always float to top
  list.sort(function(a,b){
    if(a.pinned&&!b.pinned)return -1; if(!a.pinned&&b.pinned)return 1;
    return b.timestamp-a.timestamp;
  });
  var motBase = motView==='pinned' ? pinnedCount : motEntries.length;
  document.getElementById('mot-meta').textContent=list.length+' of '+motBase+(motView==='pinned'?' pinned':'')+' entr'+(motBase!==1?'ies':'y');
  var log=document.getElementById('mot-log');
  if(!list.length){
    log.innerHTML='<div class="sit-empty" style="grid-column:1/-1"><div style="font-size:28px;margin-bottom:10px">&#128293;</div>'+
      (motView==='pinned'
        ? (pinnedCount===0?'Nothing pinned yet.<br>Tap &#128204; on any entry to pin it here.':'No pinned entries match this filter.')
        : (motEntries.length===0?'Nothing here yet.<br>Add the first habit or principle you want to read every morning.':'No matches for the current filter.'))+'</div>';
    return;
  }
  log.innerHTML=list.map(motCardHTML).join('');
}

async function delMotEntry(id){
  if(!confirm('Delete this entry?'))return;
  var e=motEntries.find(function(x){return x.id===id;});
  motEntries=motEntries.filter(function(x){return x.id!==id;}); saveMotivation(); renderMotivation();
  if(e&&e.sheetId) await postToSheet({sheet:'Motivation',action:'delete_motivation',sheetId:e.sheetId||''});
  showToast('Deleted.','');
}

function pickMotCat(el){
  document.querySelectorAll('#edit-mot-cat-pills .mcp').forEach(function(b){b.classList.remove('on');b.style.background='';b.style.borderColor='';b.style.color='';});
  el.classList.add('on');
  var col=MOT_CAT_COLORS[el.dataset.val]||'#9A97A0';
  el.style.background=col+'22'; el.style.borderColor=col+'88'; el.style.color=col;
}

function editMotEntry(id){
  var e=motEntries.find(function(x){return x.id===id;}); if(!e)return;
  var catOpts=['habit','practice','principle','mantra','reminder','thought'];
  var catPills=catOpts.map(function(c){
    var col=MOT_CAT_COLORS[c]||'#9A97A0';
    var icon=MOT_CAT_ICONS[c]||'';
    var active=e.category===c;
    var st=active?('background:'+col+'22;border-color:'+col+'88;color:'+col):'';
    return '<button class="mcp'+(active?' on':'')+'" data-val="'+c+'" style="'+st+'" onclick="pickMotCat(this)">'+icon+' '+c+'</button>';
  }).join('');
  var html='<div style="margin-bottom:10px"><label class="sfl">Category</label>'+
    '<div class="mot-cat-pills" id="edit-mot-cat-pills">'+catPills+'</div></div>'+
    '<div><label class="sfl">Habit / practice / principle</label>'+
    '<textarea class="sin" id="edit-mot-text" rows="6">'+escH(e.text)+'</textarea></div>'+
    '<div style="margin-top:10px"><label class="sfl">Real-life example <span style="color:var(--text-3);font-weight:400">(optional)</span></label>'+
    '<textarea class="sin" id="edit-mot-example" rows="3" placeholder="When did this actually happen to you?">'+escH(e.example||'')+'</textarea></div>';
  openEditModal('Edit entry',html,{type:'motivation',id:id});
}

async function fetchAllMotivation(){
  var d=await sheetFetch(WORKER_URL+'?action=getAllMotivation');
  DIAG.motRaw = d ? (d.status+' / '+(Array.isArray(d.motivation)?d.motivation.length+' rows':'no array')) : 'NULL response';
  if(d&&d.status==='ok'&&Array.isArray(d.motivation)) replaceMotivationFromSheet(d.motivation);
  else console.warn('[Motivation] bad response:',d);
}

function replaceMotivationFromSheet(s){
  localStorage.removeItem('morning_motivation');
  var fromSheet=s.map(function(x,i){
    return{id:x.sheetId?parseInt(x.sheetId,10):Date.now()+i,
      timestamp:x.dateISO?new Date(x.dateISO).getTime():Date.now(),
      dateISO:x.dateISO||'',date:x.date||'',
      sheetId:x.sheetId||'',category:x.category||'',
      text:x.text||'',example:x.example||'',pinned:x.pinned==='yes'};
  });
  var sheetIds={};s.forEach(function(x){if(x.sheetId)sheetIds[x.sheetId]=true;});
  var pending=motEntries.filter(function(e){return e.sheetId&&!sheetIds[e.sheetId];});
  motEntries=fromSheet.concat(pending);
  motEntries.sort(function(a,b){if(a.pinned&&!b.pinned)return -1;if(!a.pinned&&b.pinned)return 1;return b.timestamp-a.timestamp;});
  if(document.getElementById('pg-motivation').classList.contains('on'))renderMotivation();
}

function exportMotCSV(){
  if(!motEntries.length){showToast('Nothing to export.','error');return;}
  var h=['Category','Pinned','Entry'];
  var rows=motEntries.map(function(e){return[e.category||'',e.pinned?'yes':'no',e.text||''].map(function(v){return'"'+String(v).replace(/"/g,'""')+'"';}).join(',');});
  var a=document.createElement('a');
  a.href='data:text/csv;charset=utf-8,'+encodeURIComponent([h.join(',')].concat(rows).join('\n'));
  a.download='small-learnings.csv'; a.click(); showToast('CSV exported ✓','success');
}

/* GRATITUDE */
var gratEntries = [];
var selGratEmotion = '';

function loadGratitude(){ try{var r=localStorage.getItem('morning_gratitude');if(r)gratEntries=JSON.parse(r);}catch(e){gratEntries=[];} }
function saveGratitude(){ localStorage.setItem('morning_gratitude',JSON.stringify(gratEntries)); }
function updateGratBadge(){ var el=document.getElementById('grat-badge'); if(el) el.textContent=gratEntries.length; }

function selGratEmo(el){
  document.querySelectorAll('#grat-emo-pills .pep').forEach(function(p){p.classList.remove('on');});
  selGratEmotion=(selGratEmotion===el.dataset.val)?'':el.dataset.val;
  if(selGratEmotion) el.classList.add('on');
}

async function addGratitude(){
  var g1=document.getElementById('grat-1').value.trim();
  var g2=document.getElementById('grat-2').value.trim();
  var g3=document.getElementById('grat-3').value.trim();
  if(!g1&&!g2&&!g3){showToast('Write at least one thing you are grateful for.','error');return;}
  var now=new Date(), gid=String(Date.now());
  var entry={
    id:Date.now(), timestamp:Date.now(), sheetId:gid,
    dateISO:isoDate(now),
    date:now.toLocaleDateString('en-IN',{day:'2-digit',month:'short',year:'numeric'}),
    items:[g1,g2,g3].filter(function(x){return x.length>0;}),
    emotion:selGratEmotion
  };
  // Remove any existing entry for today (one per day)
  gratEntries=gratEntries.filter(function(e){return e.dateISO!==entry.dateISO;});
  gratEntries.unshift(entry); saveGratitude();
  // Clear form
  ['grat-1','grat-2','grat-3'].forEach(function(id){document.getElementById(id).value='';});
  selGratEmotion='';
  document.querySelectorAll('#grat-emo-pills .pep').forEach(function(p){p.classList.remove('on');});
  var syncEl=document.getElementById('grat-sync');
  syncEl.textContent='Syncing…'; syncEl.className='sync-txt syncing';
  var ok=await postToSheet({
    sheet:'Gratitude', sheetId:gid,
    date:entry.date, dateISO:entry.dateISO,
    item1:entry.items[0]||'', item2:entry.items[1]||'', item3:entry.items[2]||'',
    emotion:entry.emotion
  });
  syncEl.textContent=ok?'Synced to Sheet ✓':'Saved locally (Sheet unreachable)';
  syncEl.className='sync-txt '+(ok?'ok':'err');
  showToast(ok?'Gratitude saved ✓':'Saved locally — sync failed.',ok?'success':'error');
  updateGratStats(); renderGratitude();
}

var GRAT_EMO_ICONS={grateful:'&#128591;',hopeful:'&#127775;',peaceful:'&#129490;',joyful:'&#128516;',content:'&#129392;',motivated:'&#128293;',calm:'&#129528;'};

function gratCardHTML(e){
  var emoBadge=e.emotion?'<span class="th-emo-badge">'+(GRAT_EMO_ICONS[e.emotion]||'')+' '+e.emotion+'</span>':'';
  var items=e.items.map(function(it){return '<li>'+(ptTile(it,'',{clearOnly:true,size:'sm'})||'<span class="grat-bullet">&#128591;</span>')+'<span>'+escH(it)+'</span></li>';}).join('');
  return '<div class="grat-card">'+
    '<div class="grat-card-date"><div class="grat-streak-dot"></div>'+e.date+emoBadge+'</div>'+
    '<ul class="grat-items">'+items+'</ul>'+
    '<div class="grat-card-foot">'+
      '<button class="del-btn" onclick="delGratEntry('+e.id+')">&#128465; Delete</button>'+
      '<button class="btn" style="font-size:11px;padding:4px 12px" onclick="editGratEntry('+e.id+')">✏ Edit</button>'+
    '</div>'+
  '</div>';
}

function renderGratitude(){
  try{ renderGodGrat(); }catch(e){}
  var search=(document.getElementById('grat-search').value||'').toLowerCase().trim();
  var sort=document.getElementById('grat-sort').value;
  var list=gratEntries.slice();
  if(search) list=list.filter(function(e){return (e.items.join(' ')+e.emotion).toLowerCase().includes(search);});
  if(sort==='oldest') list.sort(function(a,b){return a.timestamp-b.timestamp;});
  else list.sort(function(a,b){return b.timestamp-a.timestamp;});
  document.getElementById('grat-meta').textContent=list.length+' of '+gratEntries.length+' entr'+(gratEntries.length!==1?'ies':'y');
  var log=document.getElementById('grat-log');
  if(!list.length){
    log.innerHTML='<div class="sit-empty"><div style="font-size:28px;margin-bottom:10px">&#128591;</div>'+
      (gratEntries.length===0?'Nothing yet.<br>Add your first three things to be grateful for today.':'No matches.')+'</div>';
    return;
  }
  log.innerHTML=list.map(gratCardHTML).join('');
}

function updateGratStats(){
  var total=gratEntries.length;
  document.getElementById('grat-total-num').textContent=total;
  // Streak
  var streak=0; var today=new Date();
  for(var i=0;i<365;i++){
    var d=new Date(today); d.setDate(today.getDate()-i);
    var iso=isoDate(d);
    var found=gratEntries.find(function(e){return e.dateISO===iso;});
    if(found) streak++;
    else if(i>0) break;
  }
  document.getElementById('grat-streak-num').textContent=streak;
  var todayIso=isoToday();
  var todayEntry=gratEntries.find(function(e){return e.dateISO===todayIso;});
  document.getElementById('grat-today-status').textContent=todayEntry?'✓ Done':'—';
  document.getElementById('grat-today-status').style.color=todayEntry?'var(--green)':'var(--text-3)';
}

function delGratEntry(id){
  if(!confirm('Delete this gratitude entry?'))return;
  var e=gratEntries.find(function(x){return x.id===id;});
  gratEntries=gratEntries.filter(function(x){return x.id!==id;}); saveGratitude();
  if(e&&e.sheetId) postToSheet({sheet:'Gratitude',action:'delete_gratitude',sheetId:e.sheetId||''});
  updateGratStats(); renderGratitude(); showToast('Deleted.','');
}

function editGratEntry(id){
  var e=gratEntries.find(function(x){return x.id===id;}); if(!e)return;
  var emoPills=['grateful','hopeful','peaceful','joyful','content','motivated','calm'].map(function(em){
    return '<button class="pep'+(e.emotion===em?' on':'')+'" data-val="'+em+'" onclick="this.parentNode.querySelectorAll(\'.pep\').forEach(function(x){x.classList.remove(\'on\')});this.classList.add(\'on\')">'+(GRAT_EMO_ICONS[em]||'')+' '+em+'</button>';
  }).join('');
  var html=
    '<div class="grat-input-row" style="margin-bottom:6px"><div class="grat-num">1</div><textarea class="sin" id="edit-grat-1" rows="2">'+escH(e.items[0]||'')+'</textarea></div>'+
    '<div class="grat-input-row" style="margin-bottom:6px"><div class="grat-num">2</div><textarea class="sin" id="edit-grat-2" rows="2">'+escH(e.items[1]||'')+'</textarea></div>'+
    '<div class="grat-input-row" style="margin-bottom:10px"><div class="grat-num">3</div><textarea class="sin" id="edit-grat-3" rows="2">'+escH(e.items[2]||'')+'</textarea></div>'+
    '<label class="sfl">Feeling</label><div class="pemo-pills" id="edit-grat-emo-pills">'+emoPills+'</div>';
  openEditModal('Edit gratitude entry',html,{type:'gratitude',id:id});
}

function exportGratCSV(){
  if(!gratEntries.length){showToast('Nothing to export.','error');return;}
  var h=['Date','Grateful for 1','Grateful for 2','Grateful for 3','Emotion'];
  var rows=gratEntries.map(function(e){
    return[e.date,e.items[0]||'',e.items[1]||'',e.items[2]||'',e.emotion||'']
      .map(function(v){return '"'+String(v).replace(/"/g,'""')+'"';}).join(',');
  });
  var a=document.createElement('a');
  a.href='data:text/csv;charset=utf-8,'+encodeURIComponent([h.join(',')].concat(rows).join('\n'));
  a.download='gratitude-'+isoToday()+'.csv'; a.click();
  showToast('CSV exported ✓','success');
}

async function fetchAllGratitude(){
  var d=await sheetFetch(WORKER_URL+'?action=getAllGratitude');
  DIAG.gratRaw = d ? (d.status+' / '+(Array.isArray(d.gratitude)?d.gratitude.length+' rows':'no array')) : 'NULL response';
  if(d&&d.status==='ok'&&Array.isArray(d.gratitude)) replaceGratitudeFromSheet(d.gratitude);
  else console.warn('[Gratitude] bad response:',d);
}

function replaceGratitudeFromSheet(s){
  localStorage.removeItem('morning_gratitude');
  var fromSheet=s.map(function(x,i){
    return{
      id:x.sheetId?parseInt(x.sheetId,10):Date.now()+i,
      timestamp:x.dateISO?new Date(x.dateISO).getTime():Date.now(),
      dateISO:x.dateISO||'', date:x.date||'',
      sheetId:x.sheetId||'', emotion:x.emotion||'',
      items:[x.item1||'',x.item2||'',x.item3||''].filter(function(v){return v.length>0;})
    };
  });
  var sheetIds={};s.forEach(function(x){if(x.sheetId)sheetIds[x.sheetId]=true;});
  var pending=gratEntries.filter(function(e){return e.sheetId&&!sheetIds[e.sheetId];});
  gratEntries=fromSheet.concat(pending);
  gratEntries.sort(function(a,b){return b.timestamp-a.timestamp;});
  updateGratStats(); updateGratBadge();
  fillMorningGratitude();
  if(document.getElementById('pg-gratitude').classList.contains('on')) renderGratitude();
}

/* MORNING GRATITUDE LINK */
/* Pre-fill morning gratitude inputs with today's entry from Sheet */
function normISO(d){
  if(!d) return '';
  var s=String(d).trim();
  // Already YYYY-MM-DD
  if(/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  // Try parsing anything else (ISO timestamp, locale string, Date object)
  var dt=new Date(s);
  if(isNaN(dt.getTime())) return s;
  return dt.getFullYear()+'-'+String(dt.getMonth()+1).padStart(2,'0')+'-'+String(dt.getDate()).padStart(2,'0');
}

function fillMorningGratitude(){
  var todayIso=isoToday();
  var todayEntry=gratEntries.find(function(e){return normISO(e.dateISO)===todayIso;});
  DIAG.gratToday = todayEntry ? 'FOUND' : 'none for '+todayIso;
  DIAG.gratDates = gratEntries.map(function(e){return normISO(e.dateISO);}).join(', ');
  var i1=document.getElementById('morning-grat-1');
  var i2=document.getElementById('morning-grat-2');
  var i3=document.getElementById('morning-grat-3');
  if(!i1) return;   // section no longer on the home page
  var syncEl=document.getElementById('morning-grat-sync');
  if(!i1||!i2||!i3) return;
  if(todayEntry){
    i1.value=(todayEntry.items&&todayEntry.items[0])||'';
    i2.value=(todayEntry.items&&todayEntry.items[1])||'';
    i3.value=(todayEntry.items&&todayEntry.items[2])||'';
    if(syncEl){syncEl.textContent='Loaded from Sheet \u2713';syncEl.className='sync-txt ok';}
  }else{
    i1.value=''; i2.value=''; i3.value='';
    if(syncEl){syncEl.textContent='No entry saved for today yet';syncEl.className='sync-txt';}
  }
}

async function saveMorningGratitude(){
  var _mg=document.getElementById('morning-grat-1'); if(!_mg) return;
  var g1=_mg.value.trim();
  var g2=document.getElementById('morning-grat-2').value.trim();
  var g3=document.getElementById('morning-grat-3').value.trim();
  if(!g1&&!g2&&!g3){showToast('Write at least one thing you are grateful for.','error');return;}
  var now=new Date(), gid=String(Date.now());
  var entry={id:Date.now(),timestamp:Date.now(),sheetId:gid,
    dateISO:isoDate(now),date:now.toLocaleDateString('en-IN',{day:'2-digit',month:'short',year:'numeric'}),
    items:[g1,g2,g3].filter(function(x){return x.length>0;}),
    emotion:'grateful'};
  // Remove any existing entry for today
  gratEntries=gratEntries.filter(function(e){return e.dateISO!==entry.dateISO;});
  gratEntries.unshift(entry); saveGratitude(); updateGratStats();
  // Sync to Sheet
  var syncEl=document.getElementById('morning-grat-sync');
  syncEl.textContent='Syncing…'; syncEl.className='sync-txt syncing';
  var ok=await postToSheet({sheet:'Gratitude',sheetId:gid,date:entry.date,dateISO:entry.dateISO,
    item1:entry.items[0]||'',item2:entry.items[1]||'',item3:entry.items[2]||'',emotion:'grateful'});
  syncEl.textContent=ok?'Saved to Gratitude tab ✓':'Saved locally (Sheet unreachable)';
  syncEl.className='sync-txt '+(ok?'ok':'err');
  showToast(ok?'Gratitude saved ✓':'Saved locally.', ok?'success':'error');
  // Keep values visible so you can see what was saved
}

/* ═══════════════════════════════════════════════════
   DAILY HABITS — Sheet is the source of truth

   TodayHabits sheet holds one row per day:
     Date | Date ISO | Habits | Saved At
   where Habits is "[✓] text | [ ] text | ..."

   On every load we rebuild from those rows:
     habitList    — habits in the most recent row
     habitDone    — {dateISO: [text, ...]} ticked per day
     habitArchive — seen in older rows, dropped since

   Habits are keyed by TEXT so state survives the
   round-trip through the Sheet with no local IDs.
═══════════════════════════════════════════════════ */
var habitList=[];      // [text, ...] currently followed
var habitDone={};      // {dateISO: [text, ...]}
var habitArchive=[];   // [text, ...] previously followed

/* "[✓] Wait 30s | [ ] Read" → [{text, done}] */
function parseHabitCell(cell){
  if(!cell) return [];
  return String(cell).split('|').map(function(part){
    var s=part.trim(); if(!s) return null;
    var done=/^\[\s*[\u2713xX]\s*\]/.test(s);
    return { text:s.replace(/^\[[^\]]*\]\s*/,'').trim(), done:done };
  }).filter(function(x){ return x && x.text; });
}

async function fetchAllTodayHabits(){
  var d=await sheetFetch(WORKER_URL+'?action=getAllTodayHabits');
  DIAG.habRaw = d ? (d.status+' / '+(Array.isArray(d.todayHabits)?d.todayHabits.length+' rows':'no array')) : 'NULL response';
  if(d&&d.status==='ok'&&Array.isArray(d.todayHabits)) replaceHabitsFromSheet(d.todayHabits);
  else console.warn('[TodayHabits] bad response:',d);
}

function replaceHabitsFromSheet(rows){
  localStorage.removeItem('habit_list');
  localStorage.removeItem('habit_done');
  localStorage.removeItem('habit_archive');
  habitList=[]; habitDone={}; habitArchive=[];
  if(!rows.length){ renderTodayHabits(); return; }

  rows.sort(function(a,b){ return (a.dateISO||'').localeCompare(b.dateISO||''); });

  var seenEver=[];
  rows.forEach(function(r){
    var parsed=parseHabitCell(r.habits);
    habitDone[r.dateISO]=parsed.filter(function(h){return h.done;}).map(function(h){return h.text;});
    parsed.forEach(function(h){ if(seenEver.indexOf(h.text)===-1) seenEver.push(h.text); });
  });

  var latest=rows[rows.length-1];
  habitList=parseHabitCell(latest.habits).map(function(h){return h.text;});
  habitArchive=seenEver.filter(function(t){ return habitList.indexOf(t)===-1; }).slice(0,12);

  DIAG.habLoaded=habitList.length+' active, '+habitArchive.length+' archived, '+Object.keys(habitDone).length+' days';
  renderTodayHabits();
}

function saveTodayHabits(){
  var now=new Date(), today=isoToday();
  var doneToday=habitDone[today]||[];
  var text=habitList.map(function(t){
    return (doneToday.indexOf(t)>-1?'[\u2713] ':'[ ] ')+t;
  }).join(' | ');
  var syncEl=document.getElementById('hab-day-sync');
  if(syncEl){ syncEl.textContent='Syncing\u2026'; syncEl.className='sync-txt syncing'; }
  return postToSheet({
    sheet:'TodayHabits',
    date:now.toLocaleDateString('en-IN',{day:'2-digit',month:'short',year:'numeric'}),
    dateISO:today,
    habits:text
  }).then(function(ok){
    DIAG.habSync = ok ? 'OK \u2014 written to TodayHabits' : 'FAILED \u2014 script rejected or unreachable';
    if(syncEl){
      syncEl.textContent=ok?'Saved to Sheet \u2713':'Sheet sync failed';
      syncEl.className='sync-txt '+(ok?'ok':'err');
    }
    return ok;
  });
}

function habitStreak(text){
  var streak=0, d=new Date();
  for(var i=0;i<365;i++){
    var iso=isoDate(d);
    if((habitDone[iso]||[]).indexOf(text)>-1) streak++;
    else if(i>0) break;
    d.setDate(d.getDate()-1);
  }
  return streak;
}

function renderTodayHabits(){
  var el=document.getElementById('today-habits-list');
  if(!el) return;
  var doneToday=habitDone[isoToday()]||[];

  if(!habitList.length){
    el.innerHTML='<div style="font-size:12px;color:var(--text-3);padding:6px 0">'+
      'No habits yet \u2014 add one below. It stays on your list every day until you remove it.</div>';
    renderHabitArchive(); return;
  }

  el.innerHTML=habitList.map(function(t,idx){
    var done=doneToday.indexOf(t)>-1;
    var s=habitStreak(t);
    var streakHtml = s>1 ? '<span class="hab-streak">\ud83d\udd25 '+s+'d</span>'
      : (s===1 ? '<span class="hab-streak" style="color:var(--green);border-color:rgba(107,191,142,0.3);background:rgba(107,191,142,0.08)">day 1</span>' : '');
    var esc=jsArg(t);
    return '<div class="th-habit-item" data-habit="'+escH(t)+'" data-idx="'+idx+'">'+
      '<span class="th-habit-grip" onpointerdown="startHabitDrag(event,'+idx+')" title="Drag to reorder">\u2630</span>'+
      '<div class="th-habit-cb'+(done?' done':'')+'" onclick="toggleTodayHabit('+esc+')"><span class="th-habit-tick">\u2713</span></div>'+
      ptTile(t,'',{clearOnly:true,size:'sm'})+
      '<span class="th-habit-text" onclick="toggleTodayHabit('+esc+')">'+escH(t)+'</span>'+
      '<span class="th-habit-acts">'+streakHtml+
      '<button type="button" class="th-habit-log" onclick="impOpenLog('+jsArg(hfId(t))+')" title="Log a time this came up">+ Log</button>'+
      '<button class="th-habit-edit" onclick="editTodayHabit('+esc+')" title="Edit wording">\u270e</button>'+
      '<button class="th-habit-del" onclick="removeTodayHabit('+esc+')" title="Stop following">\u00d7</button></span>'+
      hfPanelHTML(t)+
    '</div>';
  }).join('');
  renderHabitArchive();
  if(window.updateSectionBadges) updateSectionBadges();
}

function renderHabitArchive(){
  var box=document.getElementById('habit-archive-box');
  if(!box) return;
  if(!habitArchive.length){ box.style.display='none'; return; }
  box.style.display='block';
  box.innerHTML='<div style="font-size:10px;font-family:var(--fm);color:var(--text-3);letter-spacing:0.1em;text-transform:uppercase;margin:10px 0 6px">Previously followed</div>'+
    '<div style="display:flex;flex-wrap:wrap;gap:5px">'+
    habitArchive.map(function(t){
      var esc=jsArg(t);
      return '<button class="hab-chip" onclick="restoreHabit('+esc+')">+ '+escH(t)+'</button>';
    }).join('')+'</div>';
}

function editTodayHabit(text){
  var streak=habitStreak(text);
  var note = streak>0
    ? '<div style="font-size:11px;color:var(--text-3);margin-top:8px;line-height:1.6">Your '+streak+
      '-day streak is preserved \u2014 the wording is updated everywhere in the Sheet, including past days.</div>'
    : '<div style="font-size:11px;color:var(--text-3);margin-top:8px;line-height:1.6">The wording is updated everywhere in the Sheet, including past days.</div>';
  var html='<label class="sfl">Habit wording</label>'+
    '<textarea class="sin" id="edit-habit-text" rows="3">'+escH(text)+'</textarea>'+note;
  openEditModal('Edit habit',html,{type:'habit',oldText:text});
}

/* ── Drag-to-reorder for the habit list ───────────────────
   Pointer Events cover mouse and touch with one path.
   The list order is the order written to the Sheet, so
   committing a reorder is just a re-save.
──────────────────────────────────────────────────────── */
var _hDrag=null;

function startHabitDrag(ev,idx){
  ev.preventDefault();
  var row=ev.target.closest('.th-habit-item');
  if(!row) return;
  _hDrag={from:idx,to:idx,row:row,moved:false};
  row.classList.add('dragging');
  try{ ev.target.setPointerCapture(ev.pointerId); }catch(e){}
  document.addEventListener('pointermove',onHabitDragMove);
  document.addEventListener('pointerup',endHabitDrag);
  document.addEventListener('pointercancel',endHabitDrag);
}

function onHabitDragMove(ev){
  if(!_hDrag) return;
  var list=document.getElementById('today-habits-list');
  if(!list) return;
  var rows=Array.prototype.slice.call(list.querySelectorAll('.th-habit-item'));

  rows.forEach(function(r){ r.classList.remove('drag-over','drag-over-below'); });

  var target=null, below=false;
  for(var i=0;i<rows.length;i++){
    var b=rows[i].getBoundingClientRect();
    if(ev.clientY>=b.top && ev.clientY<=b.bottom){
      target=i; below=ev.clientY > b.top + b.height/2; break;
    }
    if(i===rows.length-1 && ev.clientY>b.bottom){ target=i; below=true; }
    if(i===0 && ev.clientY<b.top){ target=0; below=false; }
  }
  if(target===null) return;

  var dest=below?target+1:target;
  if(dest>_hDrag.from) dest--;
  dest=Math.max(0,Math.min(habitList.length-1,dest));
  _hDrag.to=dest;
  _hDrag.moved=true;

  if(rows[target] && target!==_hDrag.from){
    rows[target].classList.add(below?'drag-over-below':'drag-over');
  }
}

function endHabitDrag(){
  document.removeEventListener('pointermove',onHabitDragMove);
  document.removeEventListener('pointerup',endHabitDrag);
  document.removeEventListener('pointercancel',endHabitDrag);
  if(!_hDrag){ return; }
  var d=_hDrag; _hDrag=null;

  var list=document.getElementById('today-habits-list');
  if(list) list.querySelectorAll('.th-habit-item').forEach(function(r){
    r.classList.remove('dragging','drag-over','drag-over-below');
  });

  if(!d.moved || d.to===d.from){ renderTodayHabits(); return; }

  var moved=habitList.splice(d.from,1)[0];
  habitList.splice(d.to,0,moved);
  renderTodayHabits();
  saveTodayHabits();
  showToast('Order updated \u2713','success');
}

function addTodayHabit(){
  var inp=document.getElementById('today-habit-input');
  var text=(inp.value||'').trim(); if(!text) return;
  if(habitList.some(function(t){return t.toLowerCase()===text.toLowerCase();})){
    showToast('That habit is already on your list.','error'); inp.value=''; return;
  }
  var archived=habitArchive.filter(function(t){return t.toLowerCase()===text.toLowerCase();})[0];
  if(archived){ restoreHabit(archived); inp.value=''; return; }
  if(fcNudge(text)){ inp.value=''; return; }
  habitList.push(text);
  saveTodayHabits(); renderTodayHabits();
  inp.value=''; inp.focus();
}

function toggleTodayHabit(text){
  var today=isoToday();
  if(!habitDone[today]) habitDone[today]=[];
  var i=habitDone[today].indexOf(text);
  if(i>-1) habitDone[today].splice(i,1); else habitDone[today].push(text);
  saveTodayHabits(); renderTodayHabits();
}

function removeTodayHabit(text){
  if(!confirm('Stop following "'+text+'"?\n\nIt moves to "Previously followed" so you can re-add it anytime.')) return;
  habitList=habitList.filter(function(t){return t!==text;});
  if(habitArchive.indexOf(text)===-1) habitArchive.unshift(text);
  if(habitArchive.length>12) habitArchive=habitArchive.slice(0,12);
  saveTodayHabits(); renderTodayHabits();
  showToast('Moved to previously followed.','');
}

function restoreHabit(text){
  habitArchive=habitArchive.filter(function(t){return t!==text;});
  if(habitList.indexOf(text)===-1) habitList.push(text);
  saveTodayHabits(); renderTodayHabits();
  showToast('Following again \u2713','success');
}

function clearTodayHabits(){
  if(!habitList.length) return;
  if(!confirm("Untick all habits for today?\n\nYour habit list stays \u2014 this only clears today's ticks.")) return;
  habitDone[isoToday()]=[];
  saveTodayHabits(); renderTodayHabits();
}

/* MORNING GRATITUDE LINK */
/* Pre-fill morning gratitude inputs with today's entry from Sheet */
/* ═══════════════════════════════════════════════════
   KUNDALI LEARNINGS — Sheet is the source of truth
   Keyed by sheetId so edits always find the right row.
═══════════════════════════════════════════════════ */
var kunEntries=[];
var selKunCategory='';
var kunCatFilter='all';
var kunView='pinned';  // 'all' | 'pinned' — Pinned opens first

var KUN_CAT_COLORS={health:'#6BBF8E',career:'#C9A84C',finances:'#4ECDC4',relationships:'#E07B7B',
  family:'#d98cb3',property:'#8b9dc3',education:'#b0a0d6',spiritual:'#e0c068',timing:'#9A97A0',general:'#7fb3d5'};
var KUN_CAT_ICONS={health:'&#127807;',career:'&#128188;',finances:'&#128176;',relationships:'&#128149;',
  family:'&#128106;',property:'&#127968;',education:'&#128218;',spiritual:'&#128329;',timing:'&#8987;',general:'&#10024;'};

function selKunCat(el){
  document.querySelectorAll('.kun-cat-pills .kcp').forEach(function(p){
    p.classList.remove('on'); p.style.background=''; p.style.borderColor=''; p.style.color='';
  });
  selKunCategory=(selKunCategory===el.dataset.val)?'':el.dataset.val;
  if(selKunCategory){
    el.classList.add('on');
    var c=KUN_CAT_COLORS[selKunCategory]||'#C9A84C';
    el.style.background=c+'22'; el.style.borderColor=c+'88'; el.style.color=c;
  }
}

function setKunView(v){
  kunView=v;
  document.getElementById('kun-tab-pinned').classList.toggle('on',v==='pinned');
  document.getElementById('kun-tab-all').classList.toggle('on',v==='all');
  renderKundali();
}

async function toggleKunPin(id){
  var e=kunEntries.find(function(x){return x.id===id;}); if(!e) return;
  e.pinned=!e.pinned;
  renderKundali();
  var ok=await postToSheet({sheet:'Kundali',action:'pin_kundali',sheetId:e.sheetId||'',pinned:e.pinned?'yes':'no'});
  showToast(ok?(e.pinned?'Pinned \u2713':'Unpinned'):'Sync failed \u2014 pin not saved.',ok?'success':'error');
}

function setKunCatFilter(el){
  document.querySelectorAll('#kun-cat-filter .ef').forEach(function(p){p.classList.remove('on');});
  el.classList.add('on'); kunCatFilter=el.dataset.kc; renderKundali();
}

async function addKundali(){
  var learning=document.getElementById('kun-learning').value.trim();
  var logic=document.getElementById('kun-logic').value.trim();
  if(!learning){showToast('Write the learning first.','error');return;}
  if(!selKunCategory){showToast('Pick a category first.','error');return;}
  var now=new Date(), kid=String(Date.now());
  var e={id:Date.now(),timestamp:Date.now(),sheetId:kid,
    dateISO:isoDate(now),date:now.toLocaleDateString('en-IN',{day:'2-digit',month:'short',year:'numeric'}),
    category:selKunCategory,learning:learning,logic:logic,pinned:false};
  kunEntries.unshift(e);

  document.getElementById('kun-learning').value='';
  document.getElementById('kun-logic').value='';
  selKunCategory='';
  document.querySelectorAll('.kun-cat-pills .kcp').forEach(function(p){p.classList.remove('on');p.style.background='';p.style.borderColor='';p.style.color='';});

  var syncEl=document.getElementById('kun-sync');
  syncEl.textContent='Syncing\u2026'; syncEl.className='sync-txt syncing';
  var ok=await postToSheet({sheet:'Kundali',sheetId:kid,date:e.date,dateISO:e.dateISO,
    category:e.category,learning:e.learning,logic:e.logic});
  syncEl.textContent=ok?'Saved to Sheet \u2713':'Saved locally (Sheet unreachable)';
  syncEl.className='sync-txt '+(ok?'ok':'err');
  showToast(ok?'Learning saved \u2713':'Saved locally \u2014 sync failed.',ok?'success':'error');
  if(ok) await fetchAllKundali();   // pull back so UI matches the Sheet exactly
  renderKundali();
}

function kunCardHTML(e){
  var col=KUN_CAT_COLORS[e.category]||'#9A97A0';
  var icon=KUN_CAT_ICONS[e.category]||'';
  var label=e.category?e.category.charAt(0).toUpperCase()+e.category.slice(1):'';
  return '<div class="kun-card'+(e.pinned?' pinned':'')+'">'+
    '<div class="kun-card-head">'+
      '<span class="kun-cat" style="background:'+col+'1f;border:1px solid '+col+'55;color:'+col+'">'+icon+' '+label+'</span>'+
      '<span class="kun-date">'+e.date+'</span>'+
      '<button class="pst-pin'+(e.pinned?' on':'')+'" onclick="toggleKunPin('+e.id+')" title="'+(e.pinned?'Unpin':'Pin')+'">&#128204;</button>'+
    '</div>'+
    '<div class="pt-row">'+ptTile(e.learning,e.logic,{clearOnly:true,size:'md'})+'<div class="kun-learning pt-fill">'+escH(e.learning)+'</div></div>'+
    (e.logic?'<div class="kun-logic-lbl">Logic</div><div class="kun-logic">'+escH(e.logic)+'</div>':'')+
    '<div class="kun-card-foot">'+
      '<button class="del-btn" onclick="delKundali('+e.id+')">&#128465; Delete</button>'+
      '<button class="btn" style="font-size:11px;padding:4px 12px" onclick="editKundali('+e.id+')">\u270e Edit</button>'+
    '</div>'+
  '</div>';
}

function renderKundali(){
  var searchEl=document.getElementById('kun-search');
  if(!searchEl) return;
  var search=(searchEl.value||'').toLowerCase().trim();
  var sort=document.getElementById('kun-sort').value;
  var kunPinned=kunEntries.filter(function(e){return e.pinned;}).length;
  var kcp=document.getElementById('kun-ct-pinned'); if(kcp) kcp.textContent=kunPinned;
  var kca=document.getElementById('kun-ct-all');    if(kca) kca.textContent=kunEntries.length;

  var list=kunEntries.slice();
  if(kunView==='pinned') list=list.filter(function(e){return e.pinned;});
  if(kunCatFilter!=='all') list=list.filter(function(e){return e.category===kunCatFilter;});
  if(search) list=list.filter(function(e){
    return ((e.learning||'')+(e.logic||'')+(e.category||'')).toLowerCase().includes(search);
  });
  if(sort==='oldest') list.sort(function(a,b){return a.timestamp-b.timestamp;});
  else if(sort==='category') list.sort(function(a,b){return (a.category||'').localeCompare(b.category||'');});
  else list.sort(function(a,b){return b.timestamp-a.timestamp;});

  var kunBase = kunView==='pinned' ? kunPinned : kunEntries.length;
  document.getElementById('kun-meta').textContent=list.length+' of '+kunBase+(kunView==='pinned'?' pinned':'')+' learning'+(kunBase!==1?'s':'');
  var log=document.getElementById('kun-log');
  if(!list.length){
    log.innerHTML='<div class="sit-empty"><div style="font-size:28px;margin-bottom:10px">&#128337;</div>'+
      (kunView==='pinned'
        ? (kunPinned===0?'Nothing pinned yet.<br>Tap &#128204; on any learning to pin it here.':'No pinned learnings match this filter.')
        : (kunEntries.length===0?'Nothing recorded yet.<br>Add your first Kundali learning below.':'No matches for this filter.'))+'</div>';
    return;
  }
  log.innerHTML=list.map(kunCardHTML).join('');
}

async function delKundali(id){
  if(!confirm('Delete this learning?'))return;
  var e=kunEntries.find(function(x){return x.id===id;});
  kunEntries=kunEntries.filter(function(x){return x.id!==id;});
  renderKundali();
  if(e&&e.sheetId){
    var ok=await postToSheet({sheet:'Kundali',action:'delete_kundali',sheetId:e.sheetId});
    if(ok) await fetchAllKundali();
    renderKundali();
  }
  showToast('Deleted.','');
}

function editKundali(id){
  var e=kunEntries.find(function(x){return x.id===id;}); if(!e)return;
  var cats=['health','career','finances','relationships','family','property','education','spiritual','timing','general'];
  var pills=cats.map(function(c){
    var col=KUN_CAT_COLORS[c]||'#9A97A0';
    var active=e.category===c;
    var st=active?('background:'+col+'22;border-color:'+col+'88;color:'+col):'';
    return '<button class="kcp'+(active?' on':'')+'" data-val="'+c+'" style="'+st+'" onclick="pickKunCat(this)">'+(KUN_CAT_ICONS[c]||'')+' '+c+'</button>';
  }).join('');
  var html='<div style="margin-bottom:10px"><label class="sfl">Category</label>'+
    '<div class="kun-cat-pills" id="edit-kun-cat-pills">'+pills+'</div></div>'+
    '<div style="margin-bottom:10px"><label class="sfl">The learning</label>'+
    '<textarea class="sin" id="edit-kun-learning" rows="4">'+escH(e.learning||'')+'</textarea></div>'+
    '<div><label class="sfl">The logic behind it</label>'+
    '<textarea class="sin" id="edit-kun-logic" rows="5">'+escH(e.logic||'')+'</textarea></div>';
  openEditModal('Edit learning',html,{type:'kundali',id:id});
}

function pickKunCat(el){
  document.querySelectorAll('#edit-kun-cat-pills .kcp').forEach(function(b){
    b.classList.remove('on'); b.style.background=''; b.style.borderColor=''; b.style.color='';
  });
  el.classList.add('on');
  var c=KUN_CAT_COLORS[el.dataset.val]||'#C9A84C';
  el.style.background=c+'22'; el.style.borderColor=c+'88'; el.style.color=c;
}

function exportKunCSV(){
  if(!kunEntries.length){showToast('Nothing to export.','error');return;}
  var h=['Date','Category','Learning','Logic'];
  var rows=kunEntries.map(function(e){
    return [e.date,e.category||'',e.learning||'',e.logic||'']
      .map(function(v){return '"'+String(v).replace(/"/g,'""')+'"';}).join(',');
  });
  var a=document.createElement('a');
  a.href='data:text/csv;charset=utf-8,'+encodeURIComponent([h.join(',')].concat(rows).join('\n'));
  a.download='kundali-'+isoToday()+'.csv'; a.click();
  showToast('CSV exported \u2713','success');
}

async function fetchAllKundali(){
  var d=await sheetFetch(WORKER_URL+'?action=getAllKundali');
  DIAG.kunRaw = d ? (d.status+' / '+(Array.isArray(d.kundali)?d.kundali.length+' rows':'no array')) : 'NULL response';
  if(d&&d.status==='ok'&&Array.isArray(d.kundali)) replaceKundaliFromSheet(d.kundali);
  else console.warn('[Kundali] bad response:',d);
}

function replaceKundaliFromSheet(s){
  localStorage.removeItem('morning_kundali');
  kunEntries=s.map(function(x,i){
    return {
      id:       x.sheetId?parseInt(x.sheetId,10):Date.now()+i,
      timestamp:x.dateISO?new Date(x.dateISO).getTime():Date.now(),
      dateISO:  x.dateISO  || '',
      date:     x.date     || '',
      sheetId:  x.sheetId  || '',
      category: x.category || '',
      learning: x.learning || '',
      logic:    x.logic    || '',
      pinned:   String(x.pinned||'').toLowerCase()==='yes',
    };
  });
  kunEntries.sort(function(a,b){return b.timestamp-a.timestamp;});
  renderKundali();
}

/* ═══════════════════════════════════════════════════
   IMAGE UPLOAD — ImgBB, same setup as Inner Compass

   Base64 + FormData is what that page uses and it works, so
   this mirrors it rather than inventing a second approach.
   Each upload stores "fullUrl|thumbUrl" so cards can render
   the light thumbnail and the lightbox the full image.
═══════════════════════════════════════════════════ */
var IMGBB_KEY='eb426f1db804774ed1a4a3926acf2a2d';

/* Upload one file, resolve to {url, thumb} */
function uploadToImgbb(file){
  return new Promise(function(resolve,reject){
    var reader=new FileReader();
    reader.onerror=function(){ reject(new Error('Could not read the file')); };
    reader.onload=function(ev){
      var base64=String(ev.target.result).split(',')[1];
      var fd=new FormData();
      fd.append('key',IMGBB_KEY);
      fd.append('image',base64);
      fetch('https://api.imgbb.com/1/upload',{method:'POST',body:fd})
        .then(function(r){ return r.json(); })
        .then(function(d){
          if(d&&d.success&&d.data&&d.data.url){
            resolve({url:d.data.url, thumb:(d.data.thumb&&d.data.thumb.url)||d.data.url});
          }else{
            reject(new Error((d&&d.error&&(d.error.message||d.error))||'Upload rejected'));
          }
        })
        .catch(reject);
    };
    reader.readAsDataURL(file);
  });
}

/* Upload a batch, appending each result to the hidden field */
async function handleUpload(files,taId,progId,thumbId){
  if(!files||!files.length) return;
  var ta=document.getElementById(taId);
  var prog=document.getElementById(progId);
  var list=Array.prototype.slice.call(files).filter(function(f){ return /^image\//.test(f.type); });
  if(!list.length){ if(prog){prog.textContent='Those files are not images.';prog.className='up-prog err';} return; }

  var sfx=progId.replace('up-prog-','');
  var bar=document.getElementById('up-bar-'+sfx), fill=document.getElementById('up-bar-fill-'+sfx);
  if(bar) bar.classList.add('on');

  var done=0, failed=0, lastErr='';
  for(var i=0;i<list.length;i++){
    if(prog){ prog.textContent='Uploading '+(i+1)+' of '+list.length+'\u2026'; prog.className='up-prog'; }
    if(fill) fill.style.width=Math.round(i/list.length*100)+'%';
    try{
      var r=await uploadToImgbb(list[i]);
      ta.value=(ta.value.trim()?ta.value.trim()+'\n':'')+r.url+'|'+r.thumb;
      done++;
      renderUploadThumbs(taId,thumbId);
    }catch(err){
      failed++; lastErr=err.message||String(err);
      console.warn('[imgbb]',lastErr);
    }
  }
  if(fill) fill.style.width='100%';
  if(prog){
    prog.textContent = failed ? done+' uploaded, '+failed+' failed \u2014 '+lastErr
                              : done+' image'+(done!==1?'s':'')+' uploaded \u2713';
    prog.className='up-prog '+(failed?'err':'ok');
  }
  setTimeout(function(){ if(bar) bar.classList.remove('on'); if(fill) fill.style.width='0'; },1800);
}

/* Thumbnails of what's attached, each removable */
function renderUploadThumbs(taId,thumbId){
  var ta=document.getElementById(taId), box=document.getElementById(thumbId);
  if(!ta||!box) return;
  var imgs=parseImgs(ta.value);
  box.innerHTML=imgs.map(function(im,i){
    return '<div class="up-thumb"><img src="'+escH(im.thumb)+'" alt="" onerror="this.style.opacity=.25">'+
      '<button class="up-thumb-x" onclick="removeUploadImg(\''+taId+'\',\''+thumbId+'\','+i+')" title="Remove">\u00d7</button></div>';
  }).join('');
}

function removeUploadImg(taId,thumbId,idx){
  var ta=document.getElementById(taId); if(!ta) return;
  var lines=String(ta.value||'').split(/\n/).map(function(x){return x.trim();}).filter(Boolean);
  lines.splice(idx,1);
  ta.value=lines.join('\n');
  renderUploadThumbs(taId,thumbId);
}

function wireDropZone(zoneId,taId,progId,thumbId){
  var z=document.getElementById(zoneId); if(!z||z._wired) return;
  z._wired=true;
  ['dragenter','dragover'].forEach(function(ev){
    z.addEventListener(ev,function(e){ e.preventDefault(); z.classList.add('drag'); });
  });
  ['dragleave','drop'].forEach(function(ev){
    z.addEventListener(ev,function(e){ e.preventDefault(); z.classList.remove('drag'); });
  });
  z.addEventListener('drop',function(e){
    if(e.dataTransfer&&e.dataTransfer.files) handleUpload(e.dataTransfer.files,taId,progId,thumbId);
  });
}

/* Paste a screenshot straight in */
document.addEventListener('paste',function(e){
  if(!e.clipboardData||!e.clipboardData.files||!e.clipboardData.files.length) return;
  var modalOpen=document.getElementById('edit-modal').style.display==='block';
  if(modalOpen && document.getElementById('edit-post-imgs')){
    handleUpload(e.clipboardData.files,'edit-post-imgs','up-prog-edit','up-thumbs-edit');
  }else if(document.getElementById('pg-posts').classList.contains('on')){
    handleUpload(e.clipboardData.files,'post-imgs','up-prog-new','up-thumbs-new');
  }
});

/* ── One habit + one video ───────────────────────────────
   Both CARRY FORWARD: whatever you last set stays on screen
   every day until you change it. Each field carries forward
   independently, so changing the video doesn't disturb the
   habit. Changing either stamps today's row, and that becomes
   the value carried into the days after.
──────────────────────────────────────────────────────── */
var dailyFocus={};          // {dateISO: {focus, videoUrl, videoNote}}
var _dfTimer=null, _dfLast='';
var _dvTimer=null, _dvLast='';

/* Most recent non-empty value for a field, at or before a date */
function carriedValue(field,iso){
  var keys=Object.keys(dailyFocus).filter(function(k){ return k<=iso; }).sort();
  for(var i=keys.length-1;i>=0;i--){
    var v=(dailyFocus[keys[i]]||{})[field];
    if(v&&String(v).trim()) return {value:String(v).trim(), since:keys[i]};
  }
  return {value:'', since:''};
}

function carryNote(since,iso){
  if(!since||since===iso) return '';
  var p=since.split('-'), d=new Date(+p[0],+p[1]-1,+p[2]);
  var days=Math.round((new Date(iso)-d)/86400000);
  return 'Set '+d.toLocaleDateString('en-IN',{day:'numeric',month:'short'})+
         ' \u00b7 carried '+days+' day'+(days!==1?'s':'');
}

function autoGrowFocus(el){
  if(!el) return;
  el.style.height='auto';
  el.style.height=(el.scrollHeight)+'px';
}

/* YouTube thumbnail, where we can derive one */
function ytThumb(url){
  var m=String(url||'').match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|embed\/|shorts\/))([A-Za-z0-9_-]{11})/);
  return m?'https://img.youtube.com/vi/'+m[1]+'/mqdefault.jpg':'';
}

/* ═══════════════════════════════════════════════════
   SITUATION PLANS — "when X, I will do Y"

   sitPlans : library of plans, active or retired. Retiring keeps
              a plan's outcome history rather than discarding it.
   sitLog   : {dateISO: {planId: {c:1, f:1}}}
              c = the situation came up   f = I followed the plan

   The home page shows the first 5 ACTIVE plans in order. Marking
   outcomes turns a reminder into feedback: follow-through rate is
   what tells you whether an approach is wrong or merely hard.
═══════════════════════════════════════════════════ */
var sitPlans=[];
var sitLog={};
var planView='active';
var HOME_PLAN_SLOTS=5;

function activePlans(){
  return sitPlans.filter(function(p){ return p.status==='active'; })
                 .sort(function(a,b){ return a.order-b.order; });
}
function homePlans(){ return activePlans(); }
function planById(id){ return sitPlans.find(function(p){ return p.sheetId===id; }); }

function marksFor(iso){ return sitLog[iso]||{}; }
function markOf(iso,id){ return (sitLog[iso]&&sitLog[iso][id])||{}; }

/* Follow-through over a window: of the days it came up, how many
   did you follow the plan? Days it never came up are not failures,
   so they are excluded from the denominator. */
function planStats(id,windowDays){
  var came=0, did=0, today=isoToday();
  var span=windowDays||400;
  for(var i=0;i<span;i++){
    var d=new Date(); d.setDate(d.getDate()-i);
    var iso=isoDate(d);
    if(iso>today) continue;
    var m=markOf(iso,id);
    if(m.c){ came++; if(m.f) did++; }
  }
  return {came:came, did:did, pct: came?Math.round(did/came*100):null};
}

/* ── Home rows ─────────────────────────────────────────── */
function renderSitRows(){
  var box=document.getElementById('sit-rows'); if(!box) return;
  var plans=homePlans();
  var iso=isoToday();

  if(!plans.length){
    box.innerHTML='<div class="sp-empty">No plans yet. Add one in <strong>Add &amp; edit plans</strong> below.</div>';
    var sy0=document.getElementById('sit-sync'); if(sy0) sy0.textContent='';
    var cy0=document.getElementById('sit-carry'); if(cy0) cy0.textContent='';
    return;
  }

  box.innerHTML=plans.map(function(p,i){
    var m=markOf(iso,p.sheetId);
    var st=planStats(p.sheetId,14);
    var rate = st.pct===null ? '' : '<span class="sp-rate">'+st.did+'/'+st.came+' followed \u00b7 14d</span>';
    return '<div class="sp-item">'+ptTile(p.situation,p.approach)+'<div class="sp-body">'+
      '<div class="sp-when">'+escH(p.situation)+'</div>'+
      stepsHTML(p,'sp-then')+
      '<div class="sp-marks">'+
        '<button class="sp-mk came'+(m.c?' on':'')+'" onclick="markPlan(\''+p.sheetId+'\',\'c\')">'+
          (m.c?'\u2713 Came up':'Came up?')+'</button>'+
        (m.c
          ? '<button class="sp-mk did'+(m.f===1?' on':'')+'" onclick="markPlan(\''+p.sheetId+'\',\'f1\')">\u2713 Followed</button>'+
            '<button class="sp-mk miss'+(m.f===0?' on':'')+'" onclick="markPlan(\''+p.sheetId+'\',\'f0\')">\u2715 Didn\'t</button>'
          : '')+
        rate+
      '</div>'+
    '</div></div>';
  }).join('');

  setBadge('plan-badge',plans.length);
  var marked=plans.filter(function(p){ return markOf(iso,p.sheetId).c!==undefined; }).length;
  var sy=document.getElementById('sit-sync');
  if(sy){ sy.textContent=marked?marked+' of '+plans.length+' marked':''; sy.className='focus-sync'+(marked===plans.length?' ok':''); }
  var cy=document.getElementById('sit-carry');
  if(cy) cy.textContent=plans.length+' active plan'+(plans.length!==1?'s':'');
}

/* Came up toggles; followed/didn't set the outcome */
function markPlan(id,what){
  var iso=isoToday();
  if(!sitLog[iso]) sitLog[iso]={};
  var cur=sitLog[iso][id]||{};

  if(what==='c'){
    if(cur.c){ delete sitLog[iso][id]; }      // tap again to clear
    else { sitLog[iso][id]={c:1}; }
  }else if(what==='f1'){
    sitLog[iso][id]={c:1,f:(cur.f===1?undefined:1)};
    if(sitLog[iso][id].f===undefined) sitLog[iso][id]={c:1};
  }else if(what==='f0'){
    sitLog[iso][id]={c:1,f:(cur.f===0?undefined:0)};
    if(sitLog[iso][id].f===undefined) sitLog[iso][id]={c:1};
  }
  renderSitRows(); renderPlanLibrary();
  saveSitLog();
}

var _slTimer=null;
function saveSitLog(){
  clearTimeout(_slTimer);
  _slTimer=setTimeout(async function(){
    var iso=isoToday(), now=new Date();
    var ok=await postToSheet({sheet:'SituationLog',
      date:now.toLocaleDateString('en-IN',{day:'2-digit',month:'short',year:'numeric'}),
      dateISO:iso, data:JSON.stringify(sitLog[iso]||{})});
    var sy=document.getElementById('sit-sync');
    if(sy&&!ok){ sy.textContent='Not saved'; sy.className='focus-sync err'; }
  },500);
}

/* ── Library ───────────────────────────────────────────── */
/* Open the library, expand it if collapsed, and scroll to it */
function openPlanLibrary(){
  if(!document.getElementById('pg-morning').classList.contains('on')) switchTab('morning');
  toggleMrPlans(true);
  localStorage.setItem('sec_sitlib','1');
  applySection('sitlib');
  renderPlanLibrary();
  setTimeout(function(){
    var hd=document.getElementById('hd-sitlib');
    if(hd) hd.scrollIntoView({behavior:'smooth',block:'start'});
  },60);
}

/* Starter plans drawn from the habits already on this dashboard.
   Each long paragraph was split into its own trigger, because one
   plan per situation is what makes the outcome marks meaningful —
   a single "pause before reacting" entry cannot tell you whether
   it is calls, mail or conversations you actually struggle with. */
var STARTER_PLANS=[
  {s:"A call comes in and the name itself makes me angry", a:"Don't pick up. Let it ring, call back after 5 minutes."},
  {s:"I read a mail and feel anger rising", a:"Don't reply now. Draft it if needed, send only after 5 minutes."},
  {s:"Anger rises in the middle of a conversation", a:"Stay silent. Move away for 5 minutes before saying anything."},
  {s:"I notice I'm angry or in a bad mood", a:"Change surroundings for 5 minutes \u2014 deep breaths, a song, distance from the person."},
  {s:"Before explaining something important to someone", a:"Practise saying it out loud for 5 minutes first."},
  {s:"Someone complains to me about another person", a:"Don't react instantly. Ask whether this actually needs me to intervene."},
  {s:"I catch myself replaying something I did badly", a:"Note it once, then move on. Be as kind to myself as I would be to someone else."},
  {s:"I feel the urge to assert dominance in a discussion", a:"Stay calm. Ask whether the situation really calls for that response."},
  {s:"Someone adds me to a mail trail", a:"Decide deliberately \u2014 mine to do, delegate, or leave. Don't absorb it by default."},
  {s:"An argument turns heated", a:"Stop talking. Go quiet and alone, put attention on something else \u2014 winning isn't the point."}
];

async function importStarterPlans(){
  var existing=sitPlans.map(function(p){ return p.situation.toLowerCase().trim(); });
  var fresh=STARTER_PLANS.filter(function(p){ return existing.indexOf(p.s.toLowerCase().trim())===-1; });
  if(!fresh.length){ showToast('Those plans are already in your library.',''); return; }
  if(!confirm('Add '+fresh.length+' plan'+(fresh.length!==1?'s':'')+' from your habit list?\n\nThe first five will show on your home page; the rest stay in the library until you promote them.')) return;

  var base=activePlans().length;
  var btn=document.getElementById('spl-sync');
  if(btn){ btn.textContent='Adding\u2026'; btn.className='sync-txt syncing'; }

  var added=0;
  for(var i=0;i<fresh.length;i++){
    var id='p'+(Date.now()+i);
    var order=base+i;
    sitPlans.push({sheetId:id,situation:fresh[i].s,approach:fresh[i].a,status:'active',order:order});
    renderPlanLibrary();
    var ok=await postToSheet({sheet:'SituationPlans',sheetId:id,
      situation:fresh[i].s,approach:fresh[i].a,status:'active',order:order});
    if(ok) added++;
    if(btn) btn.textContent='Adding '+(i+1)+' of '+fresh.length+'\u2026';
  }
  renderPlanLibrary(); renderSitRows();
  if(btn){ btn.textContent=added===fresh.length?'Added '+added+' \u2713':'Added '+added+' of '+fresh.length;
           btn.className='sync-txt '+(added===fresh.length?'ok':'err'); }
  showToast(added+' plan'+(added!==1?'s':'')+' added \u2713','success');
}

function setPlanView(v){
  planView=v;
  document.getElementById('spl-tab-active').classList.toggle('on',v==='active');
  document.getElementById('spl-tab-retired').classList.toggle('on',v==='retired');
  renderPlanLibrary();
}

function renderPlanLibrary(){
  var box=document.getElementById('spl-list'); if(!box) return;
  var act=sitPlans.filter(function(p){return p.status==='active';}).length;
  var ret=sitPlans.filter(function(p){return p.status==='retired';}).length;
  var ca=document.getElementById('spl-ct-active');  if(ca) ca.textContent=act;
  var bsl=document.getElementById('badge-sitlib'); if(bsl) bsl.textContent=act||'';
  var cr=document.getElementById('spl-ct-retired'); if(cr) cr.textContent=ret;

  var imp=document.getElementById('spl-import');
  if(imp) imp.style.display = sitPlans.length ? 'none' : 'block';

  var list=sitPlans.filter(function(p){ return p.status===planView; })
                   .sort(function(a,b){ return a.order-b.order; });

  if(!list.length){
    box.innerHTML='<div class="sp-empty">'+(planView==='active'
      ? 'No active plans. Add one below.'
      : 'Nothing retired. Retire a plan when it stops needing attention \u2014 its history is kept.')+'</div>';
    return;
  }

  var homeIds=homePlans().map(function(p){return p.sheetId;});
  box.innerHTML=list.map(function(p,idx){
    var s14=planStats(p.sheetId,14), sAll=planStats(p.sheetId);
    var stat = sAll.came
      ? 'Came up <b>'+sAll.came+'</b>\u00d7 \u00b7 followed <b>'+(sAll.pct)+'%</b>'+
        (s14.came?' \u00b7 last 14d <b>'+(s14.pct===null?'\u2013':s14.pct+'%')+'</b>':'')
      : 'Not yet marked on any day';
    var onHome = '';
    return '<div class="spl-row" data-idx="'+idx+'">'+
      (planView==='active'
        ? '<span class="spl-grip" onpointerdown="startPlanDrag(event,'+idx+')" title="Drag to reorder">\u2630</span>'
        : '<span></span>')+
      '<div class="spl-body pt-row">'+ptTile(p.situation,p.approach)+'<div class="pt-fill">'+
        '<div class="spl-when">'+escH(p.situation)+onHome+'</div>'+
        stepsHTML(p,'spl-then')+
        '<div class="spl-stat">'+stat+'</div>'+
      '</div></div>'+
      '<div class="spl-acts">'+
        '<button class="rt-mini" onclick="editSitPlan(\''+p.sheetId+'\')" title="Edit">\u270e</button>'+
        '<button class="rt-mini" onclick="togglePlanStatus(\''+p.sheetId+'\')" title="'+
          (planView==='active'?'Retire':'Reactivate')+'">'+(planView==='active'?'\u23f8':'\u21ba')+'</button>'+
        '<button class="rt-mini del" onclick="deleteSitPlan(\''+p.sheetId+'\')" title="Delete">\u00d7</button>'+
      '</div>'+
    '</div>';
  }).join('');
}

/* ═══════════════════════════════════════════════════
   PLAN STEPS — each plan's response is a list of points (up to
   PLAN_MAX_STEPS), stored one per line in the Approach cell.
   Older single-paragraph plans are split into sentences for display.
═══════════════════════════════════════════════════ */
var PLAN_MAX_STEPS=5;
var _stepDraft={};           // editor prefix -> [step text]
function planSteps(p){
  var a=String((p&&p.approach)||'').trim(); if(!a) return [];
  var lines=a.split(/\r?\n/).map(function(l){ return l.replace(/^\s*(?:[-•*]|\d+[.)])\s*/,'').trim(); }).filter(Boolean);
  if(lines.length>1) return lines;
  var parts=a.split(/(?<=[.!?])\s+(?=[A-Z0-9"“])/).map(function(x){ return x.trim(); }).filter(Boolean);
  return (parts.length>1&&parts.length<=PLAN_MAX_STEPS)?parts:[a];
}
function stepsHTML(p,cls){
  var st=planSteps(p); if(!st.length) return '';
  if(st.length===1) return '<div class="'+cls+'">'+escH(st[0])+'</div>';
  return '<ol class="'+cls+' sp-steps">'+st.map(function(x){ return '<li>'+escH(x)+'</li>'; }).join('')+'</ol>';
}
function stepsRead(prefix){
  var box=document.getElementById(prefix+'-steps'); if(!box) return _stepDraft[prefix]||[];
  _stepDraft[prefix]=[].map.call(box.querySelectorAll('.st-in'),function(i){ return i.value; });
  return _stepDraft[prefix];
}
function renderStepsEditor(prefix,steps,focusIdx){
  var box=document.getElementById(prefix+'-steps'); if(!box) return;
  if(steps) _stepDraft[prefix]=steps.slice();
  var list=_stepDraft[prefix]; if(!list||!list.length) list=_stepDraft[prefix]=[''];
  box.innerHTML=list.map(function(v,i){
    return '<div class="st-row"><span class="st-n">'+(i+1)+'.</span>'+
      '<input class="sin st-in" id="'+prefix+'-st-'+i+'" type="text" value="'+escH(v)+'" placeholder="'+(i===0?'e.g. Stay silent':'Next step')+'" '+
        'onkeydown="stepKey(event,\''+prefix+'\','+i+')">'+
      (list.length>1?'<button type="button" class="rt-mini del" aria-label="Remove step '+(i+1)+'" onclick="removeStep(\''+prefix+'\','+i+')">×</button>':'')+'</div>';
  }).join('')+
  (list.length<PLAN_MAX_STEPS
    ?'<button type="button" class="btn st-add" onclick="addStep(\''+prefix+'\')">+ Add a step</button>'
    :'<div class="st-max">That’s the maximum of '+PLAN_MAX_STEPS+' steps. Fewer steps are easier to remember in the moment.</div>');
  if(focusIdx!=null){ var f=document.getElementById(prefix+'-st-'+focusIdx); if(f) f.focus(); }
}
function addStep(prefix){
  var l=stepsRead(prefix); if(l.length>=PLAN_MAX_STEPS) return;
  l.push(''); renderStepsEditor(prefix,null,l.length-1);
}
function removeStep(prefix,i){ var l=stepsRead(prefix); l.splice(i,1); renderStepsEditor(prefix,null,Math.max(0,i-1)); }
function stepKey(e,prefix,i){
  if(e.key!=='Enter') return; e.preventDefault();
  var l=stepsRead(prefix);
  if(i===l.length-1&&l.length<PLAN_MAX_STEPS&&l[i].trim()) addStep(prefix);
  else { var n=document.getElementById(prefix+'-st-'+(i+1)); if(n) n.focus(); }
}
function stepsValue(prefix){
  return stepsRead(prefix).map(function(x){ return x.trim(); }).filter(Boolean).slice(0,PLAN_MAX_STEPS);
}

/* A trigger you cannot observe from outside rarely fires. This is a
   nudge, not a gate — vague triggers are still allowed. */
var VAGUE=['feel','feeling','am sad','am angry','get angry','upset','anxious','stressed','bored','tempted','remember','think about'];
function checkTrigger(el){
  var tip=document.getElementById('spl-tip'); if(!tip) return;
  var t=(el.value||'').toLowerCase().trim();
  var vague = t.length>3 && VAGUE.some(function(w){ return t.indexOf(w)>-1; });
  tip.className='spl-tip'+(vague?' warn':'');
  tip.innerHTML = vague
    ? '&#9888; That trigger is a <strong>feeling</strong>, which you may not notice in the moment. If you can, anchor it to something observable \u2014 a time, a place, or an action that goes with it.'
    : 'A trigger works best when you could <strong>see it from outside</strong> &#8212; a time, a place, or an action. &ldquo;When I feel rushed&rdquo; rarely fires; &ldquo;when I sit down at my desk&rdquo; does.';
}

async function addSitPlan(){
  var s=document.getElementById('spl-sit').value.trim();
  var st=stepsValue('spl'), a=st.join('\n');
  if(!s||!st.length){ showToast('Add the situation and at least one step.','error'); return; }
  var id='p'+Date.now();
  var order=activePlans().length;
  sitPlans.push({sheetId:id,situation:s,approach:a,status:'active',order:order});
  document.getElementById('spl-sit').value='';
  renderStepsEditor('spl',['']);
  checkTrigger({value:''});
  renderPlanLibrary(); renderSitRows();
  var sy=document.getElementById('spl-sync'); if(sy){sy.textContent='Syncing\u2026';sy.className='sync-txt syncing';}
  var ok=await postToSheet({sheet:'SituationPlans',sheetId:id,situation:s,approach:a,status:'active',order:order});
  if(sy){ sy.textContent=ok?'Saved to Sheet \u2713':'Sheet sync failed'; sy.className='sync-txt '+(ok?'ok':'err'); }
  showToast('Plan added \u2713','success');
}

function editSitPlan(id){
  var p=planById(id); if(!p) return;
  var html='<div style="margin-bottom:10px"><label class="sfl">When this happens</label>'+
    '<textarea class="sin" id="edit-spl-sit" rows="2">'+escH(p.situation)+'</textarea></div>'+
    '<div><label class="sfl">My steps <span style="color:var(--text-3);font-weight:400">(up to '+PLAN_MAX_STEPS+')</span></label>'+
    '<div id="edit-spl-steps"></div></div>'+
    '<div style="font-size:11px;color:var(--text-3);margin-top:8px;line-height:1.6">Outcome history stays attached to this plan.</div>';
  openEditModal('Edit plan',html,{type:'sitplan',id:id});
  renderStepsEditor('edit-spl',planSteps(p).slice(0,PLAN_MAX_STEPS));
}

async function togglePlanStatus(id){
  var p=planById(id); if(!p) return;
  var next = p.status==='active' ? 'retired' : 'active';
  if(next==='retired' && !confirm('Retire "'+p.situation+'"?\n\nIt leaves your home page but its history is kept, and you can bring it back.')) return;
  p.status=next;
  if(next==='active') p.order=activePlans().length;
  renderPlanLibrary(); renderSitRows();
  var ok=await postToSheet({sheet:'SituationPlans',action:'set_status',sheetId:id,status:next});
  showToast(ok?(next==='retired'?'Retired.':'Active again \u2713'):'Sync failed.',ok?'':'error');
}

async function deleteSitPlan(id){
  var p=planById(id); if(!p) return;
  if(!confirm('Delete "'+p.situation+'" permanently?\n\nRetiring is usually better \u2014 it keeps the history.')) return;
  sitPlans=sitPlans.filter(function(x){ return x.sheetId!==id; });
  renderPlanLibrary(); renderSitRows();
  await postToSheet({sheet:'SituationPlans',action:'delete_plan',sheetId:id});
  showToast('Deleted.','');
}

/* Drag to reorder — the first five actives are what show on home */
var _plDrag=null;
function startPlanDrag(ev,idx){
  ev.preventDefault();
  var row=ev.target.closest('.spl-row'); if(!row) return;
  _plDrag={from:idx,to:idx,moved:false};
  row.classList.add('dragging');
  try{ ev.target.setPointerCapture(ev.pointerId); }catch(e){}
  document.addEventListener('pointermove',onPlanDragMove);
  document.addEventListener('pointerup',endPlanDrag);
  document.addEventListener('pointercancel',endPlanDrag);
}
function onPlanDragMove(ev){
  if(!_plDrag) return;
  var box=document.getElementById('spl-list'); if(!box) return;
  var rows=Array.prototype.slice.call(box.querySelectorAll('.spl-row'));
  rows.forEach(function(r){ r.classList.remove('drag-over'); });
  for(var i=0;i<rows.length;i++){
    var b=rows[i].getBoundingClientRect();
    if(ev.clientY>=b.top&&ev.clientY<=b.bottom){
      _plDrag.to=i; _plDrag.moved=true;
      if(i!==_plDrag.from) rows[i].classList.add('drag-over');
      break;
    }
  }
}
function endPlanDrag(){
  document.removeEventListener('pointermove',onPlanDragMove);
  document.removeEventListener('pointerup',endPlanDrag);
  document.removeEventListener('pointercancel',endPlanDrag);
  if(!_plDrag) return;
  var d=_plDrag; _plDrag=null;
  var box=document.getElementById('spl-list');
  if(box) box.querySelectorAll('.spl-row').forEach(function(r){ r.classList.remove('dragging','drag-over'); });
  if(!d.moved||d.to===d.from){ renderPlanLibrary(); return; }
  var list=activePlans();
  var moved=list.splice(d.from,1)[0];
  list.splice(d.to,0,moved);
  list.forEach(function(p,i){ var ref=planById(p.sheetId); if(ref) ref.order=i; });
  renderPlanLibrary(); renderSitRows();
  postToSheet({sheet:'SituationPlans',action:'reorder',
    order:list.map(function(p){return p.sheetId;}).join(',')})
    .then(function(ok){ if(ok) showToast('Order updated \u2713','success'); });
}

/* ── Sheet loaders ─────────────────────────────────────── */
function replaceSitPlansFromSheet(rows){
  sitPlans=rows.map(function(r){
    return {sheetId:r.sheetId||'',situation:r.situation||'',approach:r.approach||'',
      status:r.status==='retired'?'retired':'active',
      order:(r.order===null||r.order===undefined)?9999:Number(r.order)};
  });
  renderPlanLibrary(); renderSitRows(); applyMrPlans();
}

function replaceSitLogFromSheet(rows){
  sitLog={};
  rows.forEach(function(r){
    if(!r.dateISO) return;
    try{ sitLog[r.dateISO]=JSON.parse(r.data||'{}'); }catch(e){ sitLog[r.dateISO]={}; }
  });
  renderSitRows(); renderPlanLibrary();
}

function carriedRecord(iso){
  return {
    focus:      carriedValue('focus',iso).value,
    videoUrl:   carriedValue('videoUrl',iso).value,
    videoNote:  carriedValue('videoNote',iso).value,
    situations: carriedValue('situations',iso).value
  };
}

function renderDailyFocus(){
  renderSitRows();

  var vcur=carriedValue('videoUrl',isoToday());
  var ncur=carriedValue('videoNote',isoToday());
  var u=document.getElementById('vid-url'), n=document.getElementById('vid-note');
  if(u && document.activeElement!==u) u.value=vcur.value||'';
  if(n && document.activeElement!==n){ n.value=ncur.value||''; autoGrowFocus(n); }
  _dvLast=(vcur.value||'')+'\u0000'+(ncur.value||'');
  var vs=document.getElementById('vid-sync');
  if(vs){ vs.textContent=vcur.value?'Saved \u2713':''; vs.className='focus-sync'+(vcur.value?' ok':''); }
  var vc=document.getElementById('vid-carry');
  if(vc) vc.textContent=vcur.value?carryNote(vcur.since,isoToday()):'';
  renderVideoPreview(vcur.value||'');
}

/* YouTube exposes a thumbnail by video id; other hosts do not, so
   they get a plain tile plus the watch link. */
function renderVideoPreview(url){
  var box=document.getElementById('vid-preview'); if(!box) return;
  if(!/^https?:\/\//i.test(url)){ box.innerHTML=''; return; }
  var t=ytThumb(url);
  var thumb = t
    ? '<img class="vid-thumb" src="'+escH(t)+'" alt="" onerror="this.style.opacity=.3">'
    : '<div class="vid-thumb-ph">\ud83c\udfac</div>';
  box.innerHTML='<div class="vid-prev">'+thumb+
    '<div><a class="vid-watch" href="'+escH(url)+'" target="_blank" rel="noopener">Watch \u2197</a></div></div>';
}

function saveDailyVideo(){
  var u=document.getElementById('vid-url'), n=document.getElementById('vid-note');
  if(!u||!n) return;
  var key=u.value.trim()+'\u241F'+n.value.trim();
  if(key===_dvLast) return;
  _dvLast=key;
  renderVideoPreview(u.value.trim());
  if(feedReady) renderFeed();
  var s=document.getElementById('vid-sync');
  if(s){ s.textContent='Saving\u2026'; s.className='focus-sync'; }
  clearTimeout(_dvTimer);
  _dvTimer=setTimeout(async function(){
    var ok=await pushDailyFocus();
    if(s){
      s.textContent=ok?'Saved \u2713':'Not saved';
      s.className='focus-sync '+(ok?'ok':'err');
      if(!ok&&LAST_SHEET_ERROR){ s.title=LAST_SHEET_ERROR; showToast(LAST_SHEET_ERROR,'error'); }
    }
    var vc=document.getElementById('vid-carry'); if(vc) vc.textContent='';
  },500);
}

function replaceDailyFocusFromSheet(rows){
  dailyFocus={};
  rows.forEach(function(r){
    if(!r.dateISO) return;
    dailyFocus[r.dateISO]={focus:r.focus||'',videoUrl:r.videoUrl||'',videoNote:r.videoNote||'',situations:r.situations||''};
  });
  renderDailyFocus();
}

/* ═══════════════════════════════════════════════════
   MY FEED FOR TODAY

   One pick per list, fixed for the whole day and new each morning.
   Each item is scored by hash(date | list | id) and the lowest score
   wins, so adding a new entry only changes today's pick if the new
   entry happens to win — the feed doesn't reshuffle mid-day.
═══════════════════════════════════════════════════ */
var feedReady=false, feedFailed=false;

function feedHash(str){
  var h=2166136261;
  for(var i=0;i<str.length;i++){ h^=str.charCodeAt(i); h=Math.imul(h,16777619); }
  return h>>>0;
}
function feedPick(list,key,idOf){
  if(!list||!list.length) return null;
  var day=isoToday(), best=null, bestH=Infinity;
  list.forEach(function(x,i){
    var h=feedHash(day+'|'+key+'|'+(idOf(x)||('i'+i)));
    if(h<bestH){ bestH=h; best=x; }
  });
  return best;
}
/* Every item of a list in today's order. Index 0 is exactly feedPick's
   choice, so the card opens on today's pick and › walks on from there. */
var feedPos={post:0,learn:0,kun:0,guide:0,grat:0};   // in memory only: a refresh starts over
var feedBrowsed=false;
function feedOrder(list,key,idOf){
  var day=isoToday();
  return list.map(function(x,i){ return {x:x,h:feedHash(day+'|'+key+'|'+(idOf(x)||('i'+i)))}; })
    .sort(function(a,b){ return a.h-b.h; }).map(function(o){ return o.x; });
}
function feedAt(list,key,idOf){
  if(!list||!list.length) return {item:null,i:0,n:0};
  var ord=feedOrder(list,key,idOf), n=ord.length, i=((feedPos[key]%n)+n)%n;
  return {item:ord[i],i:i,n:n,key:key};
}
var FEED_CARD_OF={post:'feed-post',learn:'feed-learning',kun:'feed-kundali',guide:'feed-guide',grat:'feed-gratitude'};
/* ‹ and › step through the list and wrap at both ends */
function feedStep(key,dir){
  if(!feedReady) return;
  feedPos[key]=(feedPos[key]||0)+dir;
  feedBrowsed=Object.keys(feedPos).some(function(k){ return feedPos[k]!==0; });
  renderFeed();
  var b=document.querySelector('#'+FEED_CARD_OF[key]+' .feed-'+(dir<0?'prev':'next')); if(b) b.focus();
}
function feedNext(key){ feedStep(key,1); }
function feedPrev(key){ feedStep(key,-1); }
/* Back to today's picks on every card */
function feedReset(){
  Object.keys(feedPos).forEach(function(k){ feedPos[k]=0; });
  feedBrowsed=false;
  renderFeed();
  var t=document.getElementById('feed-title'); if(t) t.focus();   // the reset button hides itself now
}

function feedDate(iso){
  if(!/^\d{4}-\d{2}-\d{2}/.test(iso||'')) return '';
  var d=new Date(iso.slice(0,10)+'T00:00:00');
  return d.toLocaleDateString('en-IN',{day:'numeric',month:'short',year:d.getFullYear()!==new Date().getFullYear()?'numeric':undefined});
}
var FEED_RD_KEY={'feed-post':'post','feed-learning':'learn','feed-kundali':'kun','feed-guide':'guide','feed-gratitude':'grat'};
function feedCard(id,label,inner,openLabel,openJs,meta,nav){
  var el=document.getElementById(id); if(!el) return;
  var navHtml = (nav&&nav.n>1)
    ? '<span class="feed-nav">'+
      '<button type="button" class="feed-step feed-prev" onclick="feedPrev(\''+nav.key+'\')" aria-label="Previous ('+(nav.i===0?'go to the last':'item '+nav.i+' of '+nav.n)+')" title="Previous">\u2039</button>'+
      '<span class="feed-pos">'+(nav.i+1)+' / '+nav.n+'</span>'+
      '<button type="button" class="feed-step feed-next" onclick="feedNext(\''+nav.key+'\')" aria-label="Next ('+(nav.i+1===nav.n?'back to the first':'item '+(nav.i+2)+' of '+nav.n)+')" title="Next">\u203a</button></span>'
    : '';
  var rk=FEED_RD_KEY[id];
  if(rk) el.setAttribute('data-rd',rk);
  el.innerHTML='<div class="feed-lbl"><span>'+label+'</span><span class="feed-lbl-r">'+navHtml+(rk?rdAgainBtn(rk)+rdBtn(rk):'')+'</span></div>'+
    '<div class="feed-body">'+inner+
    '<div class="feed-meta"><span>'+(meta||'')+'</span>'+
    (openJs?'<button type="button" class="feed-open" onclick="'+openJs+'">'+openLabel+' \u203a</button>':'')+'</div>'+
    (rk?rdFootBtn(rk):'')+'</div>';
  if(rk) rdPaint();
}
function feedEmpty(id,label,msg){
  var el=document.getElementById(id); if(!el) return;
  el.innerHTML='<div class="feed-lbl"><span>'+label+'</span></div><div class="feed-empty">'+msg+'</div>';
}
/* Motivation entries are stored as "Title  Body" (two spaces) */
function feedSplitTitle(t){
  t=String(t||'').trim();
  var m=t.match(/^(.{3,90}?)\s{2,}([\s\S]+)$/);
  return m ? {h:m[1].trim(), b:m[2].trim()} : {h:'', b:t};
}

function renderFeed(){
  var L={post:'\ud83c\udfac From your saved posts', learn:'\ud83c\udf31 My learning', kun:'\u2728 From your Kundali',
         guide:'\ud83e\udded From your Guide', grat:'\ud83d\ude4f From your Gratitude'};
  var FEED_IDS=['feed-post','feed-learning','feed-kundali','feed-guide','feed-gratitude'];
  if(!feedReady){
    // Today's picks from earlier today paint instantly; they're the same picks anyway
    try{
      var sn=JSON.parse(localStorage.getItem('snap_feed')||'null');
      if(sn&&sn.date===isoToday()&&sn.html){
        FEED_IDS.forEach(function(id){ var el=document.getElementById(id); if(el&&sn.html[id]) el.innerHTML=sn.html[id]; });
        return;
      }
    }catch(e){}
    var msg=feedFailed?'Couldn\u2019t load. Reload the page to try again.':'Loading\u2026';
    feedEmpty('feed-post',L.post,msg); feedEmpty('feed-learning',L.learn,msg);
    feedEmpty('feed-kundali',L.kun,msg); feedEmpty('feed-guide',L.guide,msg); feedEmpty('feed-gratitude',L.grat,msg);
    return;
  }

  // Video 2 — a saved post with a link, never the same as video 1
  var mine=(document.getElementById('vid-url')||{}).value||'';
  var vids=posts.filter(function(p){ return String(p.heading||p.desc||p.url||'').trim(); });   // every saved post, link or not
  var pa=feedAt(vids,'post',function(x){ return x.sheetId||x.url; }), p=pa.item;
  if(!p) feedEmpty('feed-post',L.post,'No saved posts yet. Save one in Posts and it\u2019ll show up here.');
  else{
    var yt=ytThumb(p.url), img=(p.images||'').split('|')[0];
    var thumb = yt ? '<img class="vid-thumb" src="'+escH(yt)+'" alt="" onerror="this.style.opacity=.3">'
              : (/^https?:\/\//i.test(img) ? '<img class="feed-thumb-img" src="'+escH(img)+'" alt="" onerror="this.style.opacity=.3">'
              : '<div class="vid-thumb-ph">'+(/^https?:\/\//i.test(p.url||'')?'\ud83c\udfac':'\ud83d\udccc')+'</div>');
    feedCard('feed-post',L.post,
      '<div class="vid-prev">'+thumb+'<div style="min-width:0">'+
        '<div class="feed-h">'+escH(p.heading||'Saved post')+'</div>'+
        (/^https?:\/\//i.test(p.url||'')?'<a class="vid-watch" href="'+escH(p.url)+'" target="_blank" rel="noopener">Watch \u2197</a>':'')+'</div></div>'+
      (p.desc?'<div class="feed-t">'+escH(p.desc)+'</div>':''),
      'All posts',"switchTab('posts')",
      p.dateISO?'Saved '+feedDate(p.dateISO):'', pa);
  }

  // Small learning
  var learns=motEntries.filter(function(m){ return String(m.text||'').trim(); });
  var ma=feedAt(learns,'learn',function(x){ return x.sheetId||x.text; }), m=ma.item;
  if(!m) feedEmpty('feed-learning',L.learn,'Nothing in My Learnings yet.');
  else{
    var st=feedSplitTitle(m.text);
    feedCard('feed-learning',L.learn,
      (st.h?'<div class="feed-h">'+escH(st.h)+'</div>':'')+'<div class="feed-t">'+escH(st.b)+'</div>'+
      (m.example?'<div class="mot-example"><span class="mot-ex-l">&#128221; From my life</span>'+escH(m.example)+'</div>':''),
      'All learnings',"switchTab('motivation')",
      [m.category?m.category.charAt(0).toUpperCase()+m.category.slice(1):'', m.pinned?'Pinned':''].filter(Boolean).join(' \u00b7 '), ma);
  }

  // Kundali
  var kuns=kunEntries.filter(function(k){ return String(k.learning||'').trim(); });
  var ka=feedAt(kuns,'kun',function(x){ return x.sheetId||x.learning; }), k=ka.item;
  if(!k) feedEmpty('feed-kundali',L.kun,'No Kundali learnings saved yet.');
  else feedCard('feed-kundali',L.kun,
      '<div class="feed-h">'+escH(k.learning)+'</div>'+(k.logic?'<div class="feed-t">'+escH(k.logic)+'</div>':''),
      'All Kundali',"switchTab('kundali')",
      k.category?k.category.charAt(0).toUpperCase()+k.category.slice(1):'', ka);

  // Guide
  var ga=feedAt(guide,'guide',function(x){ return x.sheetId; }), g=ga.item;
  if(!g) feedEmpty('feed-guide',L.guide,'Your Guide is empty.');
  else feedCard('feed-guide',L.guide,
      '<div class="feed-h">'+escH(g.situation)+'</div>'+
      '<div class="feed-do"><b>Do</b>'+escH(g.action)+'</div>',
      'Open in Guide',"switchTab('guide');showGdItem('"+escH(g.sheetId).replace(/'/g,'')+"')",
      [escH(g.category||''), escH(g.planet||'')].filter(Boolean).join(' \u00b7 '), ga);

  // Gratitude — one past day, with everything you wrote that day
  var grats=gratEntries.filter(function(e){ return e.items&&e.items.length; });
  var ea=feedAt(grats,'grat',function(x){ return x.sheetId||x.dateISO; }), e=ea.item;
  if(!e) feedEmpty('feed-gratitude',L.grat,'No gratitude entries yet.');
  else feedCard('feed-gratitude',L.grat,
      (e.dateISO?'<div class="feed-t" style="margin-bottom:3px">On '+feedDate(e.dateISO)+' you were grateful for</div>':'')+
      '<ul class="feed-list">'+e.items.map(function(t){ return '<li>'+escH(t)+'</li>'; }).join('')+'</ul>',
      'All gratitude',"switchTab('gratitude')",'', ea);

  var rb=document.getElementById('feed-reset'); if(rb) rb.hidden=!feedBrowsed;
  if(feedBrowsed) return;   // the instant-load copy is always today's original picks
  if(!(posts.length||motEntries.length||kunEntries.length||guide.length||gratEntries.length)) return;   // never save empty cards
  try{
    var html={}; FEED_IDS.forEach(function(id){ var el=document.getElementById(id); if(el) html[id]=el.innerHTML; });
    localStorage.setItem('snap_feed',JSON.stringify({date:isoToday(),html:html}));
  }catch(e){}
}

/* ═══════════════════════════════════════════════════
   FOOD HABITS — a separate list on the Routine tab. Each habit gets a
   Yes or No per day; a No can carry the reason (the food item), picked
   from that habit's own past reasons or added new.
   Follows the routine calendar's selected date, so past days can be
   filled in. Habits are archived, never deleted, so history stays.
   Sheets: FoodHabits (the list), FoodTracker (one row per habit per day).
   FoodLog (older: done IDs per day) is still read, as Yes.
═══════════════════════════════════════════════════ */
var foodHabits=[];            // [{sheetId, habit, order, addedOn, archivedOn}]
var foodMarks={};             // dateISO -> { habitId: {s:'yes'|'no', r:'reason'} }
var foodLoaded=false, foodUnsupported=false, foodFailed=false;
var foodNewReasonFor='';      // habit id whose "add a new reason" box is open
var FOOD_STARTERS=['No outside food','No fried food','No packed food','No sweet food','Eat at least 1 fruit daily'];
var _foodFb={};               // pieces collected by the fallback loader

function replaceFoodFromSheet(habits,log,track){
  foodLoaded=true; foodUnsupported=false; foodFailed=false;
  if(Array.isArray(habits)){
    foodHabits=habits.map(function(h){
      return {sheetId:h.sheetId,habit:h.habit||'',order:h.order==null?9999:Number(h.order),addedOn:h.addedOn||'',archivedOn:h.archivedOn||''};
    }).filter(function(h){ return h.sheetId; });
  }
  if(Array.isArray(log)||Array.isArray(track)){
    var m={};
    (log||[]).forEach(function(r){            // older ticks count as Yes
      if(!r.dateISO) return; m[r.dateISO]=m[r.dateISO]||{};
      (r.done||[]).forEach(function(id){ m[r.dateISO][id]={s:'yes',r:''}; });
    });
    (track||[]).forEach(function(r){          // the tracker wins over older ticks
      if(!r.dateISO||!r.habitId) return; m[r.dateISO]=m[r.dateISO]||{};
      m[r.dateISO][r.habitId]={s:r.status,r:r.reason||''};
    });
    // a mark still being saved wins over what the Sheet last had
    Object.keys(foodPending).forEach(function(k){
      var p=k.split('|'); m[p[0]]=m[p[0]]||{};
      if(foodPending[k].s) m[p[0]][p[1]]={s:foodPending[k].s,r:foodPending[k].r}; else delete m[p[0]][p[1]];
    });
    foodMarks=m;
  }
  renderFood();
}
function markFoodUnsupported(){ if(foodLoaded) return; foodUnsupported=true; renderFood(); }
function markFoodFailed(){ if(foodLoaded||foodUnsupported) return; foodFailed=true; renderFood(); }

function foodDay(){ return selDate||isoToday(); }
/* A habit applies to a day from the day it was added until the day it was archived */
function foodActiveOn(h,d){ return (!h.addedOn||h.addedOn<=d) && (!h.archivedOn||d<h.archivedOn); }
function foodListOn(d){ return foodHabits.filter(function(h){ return foodActiveOn(h,d); }); }
function foodMark(id,d){ return (foodMarks[d]||{})[id]||null; }
function foodKept(id,d){ var m=foodMark(id,d); return !!(m&&m.s==='yes'); }
function foodShift(d,n){ var x=new Date(d+'T12:00:00'); x.setDate(x.getDate()+n); return x.getFullYear()+'-'+String(x.getMonth()+1).padStart(2,'0')+'-'+String(x.getDate()).padStart(2,'0'); }

/* Days in a row marked Yes, up to the selected day. An unmarked *today*
   doesn't break the streak yet: the day isn't over. */
function foodStreak(h,d){
  var n=0, cur=d;
  if(!foodMark(h.sheetId,cur) && cur===isoToday()) cur=foodShift(cur,-1);
  while(foodActiveOn(h,cur) && foodKept(h.sheetId,cur)){ n++; cur=foodShift(cur,-1); if(n>3650) break; }
  return n;
}
/* This habit's own past reasons, most used first, then most recent */
function foodReasons(id){
  var by={};
  Object.keys(foodMarks).forEach(function(d){
    var m=foodMarks[d][id]; if(!m||m.s!=='no'||!m.r) return;
    var k=m.r.toLowerCase();
    if(!by[k]) by[k]={r:m.r,n:0,last:''};
    by[k].n++; if(d>by[k].last){ by[k].last=d; by[k].r=m.r; }
  });
  return Object.keys(by).map(function(k){ return by[k]; })
    .sort(function(a,b){ return b.n-a.n || (b.last>a.last?1:b.last<a.last?-1:0); });
}

/* Saving: one write per habit-day in flight; a newer state waits and
   replaces any older queued one, so marks can't arrive out of order. */
var foodPending={}, foodInFlight={};
async function foodSave(d,id){
  var key=d+'|'+id;
  if(foodInFlight[key]) return;
  foodInFlight[key]=true;
  var sy=document.getElementById('fd-sync');
  var h=foodHabits.find(function(x){ return x.sheetId===id; });
  while(key in foodPending){
    var st=foodPending[key]; delete foodPending[key];
    if(sy){ sy.textContent='Saving\u2026'; sy.className='sync-txt syncing'; }
    var ok=await postToSheet({sheet:'FoodTracker',dateISO:d,habitId:id,habit:h?h.habit:'',status:st.s,reason:st.r});
    if(sy){ sy.textContent=ok?'Saved to Sheet \u2713':'Couldn\u2019t save. Tap again to retry.'; sy.className='sync-txt '+(ok?'ok':'err'); }
    if(!ok && !(key in foodPending)) showToast(LAST_SHEET_ERROR||'Couldn\u2019t save your food habits.','error');
  }
  delete foodInFlight[key];
}
function foodSet(id,s,r){
  var d=foodDay();
  foodMarks[d]=foodMarks[d]||{};
  if(s) foodMarks[d][id]={s:s,r:r||''}; else delete foodMarks[d][id];
  foodPending[d+'|'+id]={s:s||'',r:r||''};
  foodSave(d,id);
}

/* Tapping the answer that's already chosen clears it */
function setFoodAnswer(id,ans){
  if(!foodLoaded||foodUnsupported) return;
  var cur=foodMark(id,foodDay());
  if(cur&&cur.s===ans){ foodSet(id,''); foodNewReasonFor=''; renderFood(); return; }
  foodSet(id,ans,ans==='no'&&cur&&cur.s==='no'?cur.r:'');
  // A first No for a habit with no past reasons goes straight to typing one
  foodNewReasonFor=(ans==='no'&&!foodReasons(id).length)?id:'';
  renderFood();
  var f=foodNewReasonFor ? document.getElementById('fd-nr-'+id) : (ans==='no' ? document.getElementById('fd-rs-'+id) : document.querySelector('.fd-y[data-id="'+id+'"]'));
  if(f) f.focus();
}
function pickFoodReason(id,val){
  if(val==='__new'){ foodNewReasonFor=id; renderFood(); var i=document.getElementById('fd-nr-'+id); if(i) i.focus(); return; }
  foodSet(id,'no',val); renderFood();
}
function saveNewFoodReason(id){
  var i=document.getElementById('fd-nr-'+id), t=(i&&i.value||'').trim();
  if(!t){ showToast('Type what you had, or pick a past reason.','error'); if(i) i.focus(); return; }
  // reuse the existing spelling if this reason was used before
  var same=foodReasons(id).find(function(x){ return x.r.toLowerCase()===t.toLowerCase(); });
  foodNewReasonFor=''; foodSet(id,'no',same?same.r:t); renderFood();
  var s=document.getElementById('fd-rs-'+id); if(s) s.focus();
}
function cancelNewFoodReason(id){
  foodNewReasonFor=''; renderFood();
  var s=document.getElementById('fd-rs-'+id); if(s) s.focus();
}

async function addFood(text){
  if(!foodLoaded||foodUnsupported) return false;
  var inp=document.getElementById('fd-new');
  var name=String(text!=null?text:(inp&&inp.value)||'').trim();
  if(!name){ showToast('Type a food habit first.','error'); return false; }
  var dup=foodHabits.some(function(h){ return !h.archivedOn && h.habit.toLowerCase()===name.toLowerCase(); });
  if(dup){ showToast('\u201c'+name+'\u201d is already on your list.','error'); return false; }
  if(text==null && fcNudge(name)){ if(inp) inp.value=''; return false; }
  var d=foodDay(), today=isoToday();
  var h={sheetId:'fh'+Date.now()+Math.floor(Math.random()*1000),habit:name,order:foodHabits.length,addedOn:d<today?d:today,archivedOn:''};
  foodHabits.push(h);
  if(text==null && inp) inp.value='';
  renderFood();
  var ok=await postToSheet({sheet:'FoodHabits',sheetId:h.sheetId,habit:h.habit,order:h.order,addedOn:h.addedOn});
  if(!ok){
    foodHabits=foodHabits.filter(function(x){ return x!==h; }); renderFood();
    showToast('Couldn\u2019t add \u201c'+name+'\u201d. Check your connection and try again.','error');
  }
  return ok;
}
async function addFoodStarters(){
  var have=foodHabits.filter(function(h){ return !h.archivedOn; }).map(function(h){ return h.habit.toLowerCase(); });
  var todo=FOOD_STARTERS.filter(function(s){ return have.indexOf(s.toLowerCase())===-1; });
  for(var i=0;i<todo.length;i++){ await addFood(todo[i]); }
}
async function renameFood(id){
  var h=foodHabits.find(function(x){ return x.sheetId===id; }); if(!h) return;
  var n=prompt('Rename this food habit:',h.habit);
  if(n==null) return; n=n.trim(); if(!n||n===h.habit) return;
  var old=h.habit; h.habit=n; renderFood();
  var ok=await postToSheet({sheet:'FoodHabits',action:'edit_food',sheetId:id,habit:n});
  if(!ok){ h.habit=old; renderFood(); showToast('Couldn\u2019t rename. Try again.','error'); }
}
async function archiveFood(id){
  var h=foodHabits.find(function(x){ return x.sheetId===id; }); if(!h) return;
  if(!confirm('Stop tracking \u201c'+h.habit+'\u201d from today? Its history is kept, and you can bring it back any time.')) return;
  var on=isoToday(); h.archivedOn=on; renderFood();
  var ok=await postToSheet({sheet:'FoodHabits',action:'archive_food',sheetId:id,archivedOn:on});
  if(!ok){ h.archivedOn=''; renderFood(); showToast('Couldn\u2019t stop tracking it. Try again.','error'); }
}
async function restoreFood(id){
  var h=foodHabits.find(function(x){ return x.sheetId===id; }); if(!h) return;
  var was=h.archivedOn; h.archivedOn=''; renderFood();
  var ok=await postToSheet({sheet:'FoodHabits',action:'restore_food',sheetId:id});
  if(!ok){ h.archivedOn=was; renderFood(); showToast('Couldn\u2019t bring it back. Try again.','error'); }
}

function foodRowHTML(h,d,today){
  var id=h.sheetId, m=foodMark(id,d), s=m?m.s:'', st=foodStreak(h,d), reasons=foodReasons(id), dots='';
  for(var k=6;k>=0;k--){
    var dd=foodShift(d,-k), mk=foodMark(id,dd), cls='fd-dot', what='not marked';
    if(!foodActiveOn(h,dd)){ cls+=' na'; what='not tracked yet'; }
    else if(mk&&mk.s==='yes'){ cls+=' yes'; what='Yes'; }
    else if(mk&&mk.s==='no'){ cls+=' no'; what='No'+(mk.r?' ('+mk.r+')':''); }
    else if(dd===today) cls+=' open';
    var lbl=new Date(dd+'T12:00:00').toLocaleDateString('en-IN',{weekday:'short',day:'numeric'});
    dots+='<span class="'+cls+'" title="'+escH(lbl+': '+what)+'"></span>';
  }
  var meta=[st?st+'-day streak':'No streak yet'];
  if(reasons.length) meta.push('Most often: '+escH(reasons[0].r)+(reasons[0].n>1?' ('+reasons[0].n+'\u00d7)':''));

  var why='';
  if(s==='no'){
    if(foodNewReasonFor===id){
      why='<div class="fd-why"><label class="fd-why-l" for="fd-nr-'+id+'">What did you have?</label>'+
        '<div class="fd-why-new"><input class="sin" id="fd-nr-'+id+'" type="text" placeholder="e.g. Samosa at office" '+
          'onkeydown="if(event.key===\'Enter\'){saveNewFoodReason(\''+id+'\');event.preventDefault();}else if(event.key===\'Escape\'){cancelNewFoodReason(\''+id+'\');}">'+
        '<button type="button" class="btn gold" onclick="saveNewFoodReason(\''+id+'\')">Save</button>'+
        (reasons.length?'<button type="button" class="btn" onclick="cancelNewFoodReason(\''+id+'\')">Cancel</button>':'')+
        '</div></div>';
    }else{
      var opts='<option value=""'+(m.r?'':' selected')+' disabled>Pick a reason\u2026</option>'+
        reasons.map(function(x){ return '<option value="'+escH(x.r)+'"'+(m.r&&x.r.toLowerCase()===m.r.toLowerCase()?' selected':'')+'>'+escH(x.r)+(x.n>1?' ('+x.n+'\u00d7)':'')+'</option>'; }).join('')+
        '<option value="__new">+ Add a new reason\u2026</option>';
      why='<div class="fd-why"><label class="fd-why-l" for="fd-rs-'+id+'">What did you have?</label>'+
        '<select class="fd-sel'+(m.r?'':' empty')+'" id="fd-rs-'+id+'" onchange="pickFoodReason(\''+id+'\',this.value)">'+opts+'</select></div>';
    }
  }
  return '<li class="fd-row'+(s?' '+s:'')+'">'+
    '<div class="fd-main">'+
      '<div class="fd-txt"><span class="fd-name">'+escH(h.habit)+'</span><span class="fd-meta">'+meta.join(' \u00b7 ')+'</span></div>'+
      '<span class="fd-dots" aria-label="Last 7 days">'+dots+'</span>'+
      '<div class="fd-yn" role="group" aria-label="Did you follow \u201c'+escH(h.habit)+'\u201d?">'+
        '<button type="button" class="fd-y" data-id="'+id+'" aria-pressed="'+(s==='yes')+'" onclick="setFoodAnswer(\''+id+'\',\'yes\')">Yes</button>'+
        '<button type="button" class="fd-n" data-id="'+id+'" aria-pressed="'+(s==='no')+'" onclick="setFoodAnswer(\''+id+'\',\'no\')">No</button>'+
      '</div>'+
      '<span class="fd-acts">'+
        '<button type="button" class="rt-mini" title="Rename" aria-label="Rename '+escH(h.habit)+'" onclick="renameFood(\''+id+'\')">\u270e</button>'+
        '<button type="button" class="rt-mini del" title="Stop tracking" aria-label="Stop tracking '+escH(h.habit)+'" onclick="archiveFood(\''+id+'\')">\u00d7</button>'+
      '</span>'+
    '</div>'+why+
  '</li>';
}

function renderFood(){
  var box=document.getElementById('fd-body'); if(!box) return;
  var d=foodDay(), today=isoToday();
  var dayLbl=document.getElementById('fd-day');
  if(dayLbl){
    var dt=new Date(d+'T12:00:00');
    dayLbl.textContent=(d===today?'Today, ':'')+dt.toLocaleDateString('en-IN',{weekday:'short',day:'numeric',month:'short'});
  }
  var prog=document.getElementById('fd-prog'), badge=document.getElementById('badge-food');

  if(foodUnsupported){
    box.innerHTML='<div class="fd-note">Food habits need the updated <b>Code.gs</b>. Deploy it in Apps Script (Manage deployments \u2192 New version), then reload.</div>';
    if(prog) prog.textContent=''; if(badge) badge.textContent=''; return;
  }
  if(!foodLoaded){
    box.innerHTML='<div class="fd-note">'+(foodFailed?'Couldn\u2019t load your food habits. Reload the page to try again.':'Loading your food habits\u2026')+'</div>';
    if(prog) prog.textContent=''; return;
  }

  var list=foodListOn(d);
  var yes=list.filter(function(h){ return foodKept(h.sheetId,d); }).length;
  var no=list.filter(function(h){ var m=foodMark(h.sheetId,d); return m&&m.s==='no'; }).length;
  var open=list.length-yes-no;
  if(prog) prog.innerHTML=list.length?'<b class="y">'+yes+' Yes</b> \u00b7 <b class="n">'+no+' No</b>'+(open?' \u00b7 '+open+' to mark':''):'';
  if(badge) badge.textContent=list.length?yes+'/'+list.length:'';

  var rows;
  if(!list.length){
    rows='<div class="fd-note">'+(foodHabits.some(function(h){ return !h.archivedOn; })
      ? 'None of your food habits had started on this day.'
      : 'Track what you eat with a few simple daily rules. Mark each one Yes or No every day, and note what you had when it\u2019s a No.')+'</div>';
  }else{
    rows='<ul class="fd-list">'+list.map(function(h){ return foodRowHTML(h,d,today); }).join('')+'</ul>';
  }

  // Quick add: your starter habits that aren't on the list yet
  var have=foodHabits.filter(function(h){ return !h.archivedOn; }).map(function(h){ return h.habit.toLowerCase(); });
  var missing=FOOD_STARTERS.filter(function(s){ return have.indexOf(s.toLowerCase())===-1; });
  var quick=missing.length?'<div class="fd-quick"><span class="fd-quick-l">Quick add</span>'+
    missing.map(function(s){ return '<button type="button" class="fd-chip" onclick="addFood('+jsArg(s)+')">+ '+escH(s)+'</button>'; }).join('')+
    (missing.length>1?'<button type="button" class="fd-chip all" onclick="addFoodStarters()">Add all '+missing.length+'</button>':'')+'</div>':'';

  var archived=foodHabits.filter(function(h){ return h.archivedOn; });
  var arch=archived.length?'<details class="fd-arch"><summary>Stopped tracking ('+archived.length+')</summary>'+
    archived.map(function(h){ return '<div class="fd-arch-row"><span>'+escH(h.habit)+' <small>since '+feedDate(h.archivedOn)+'</small></span>'+
      '<button type="button" class="btn" onclick="restoreFood(\''+h.sheetId+'\')">Track again</button></div>'; }).join('')+'</details>':'';

  box.innerHTML=rows+
    '<div class="fd-add"><input class="sin" id="fd-new" type="text" placeholder="Add a food habit, e.g. No sugar in tea" '+
      'onkeydown="if(event.key===\'Enter\'){addFood();event.preventDefault();}">'+
      '<button class="btn gold" type="button" onclick="addFood()" style="white-space:nowrap">+ Add</button></div>'+
    quick+arch;
  if(typeof renderGlance==='function') renderGlance();   // keep the Morning "Food" tile in step
  renderFoodSummary();
}

/* ═══════════════════════════════════════════════════
   FOOD SUMMARY — any date range, from the food data already loaded.
   Per-habit Yes / No / not marked, what you ate when you missed,
   a day-by-day grid (ranges up to 62 days), every No by date, CSV.
   Range choice is kept in memory only.
═══════════════════════════════════════════════════ */
var fsRange={preset:'30',from:'',to:''};
var fsShowAllNos=false;

function fsEarliest(){
  var e=isoToday();
  foodHabits.forEach(function(h){ if(h.addedOn&&h.addedOn<e) e=h.addedOn; });
  Object.keys(foodMarks).forEach(function(d){ if(d<e&&Object.keys(foodMarks[d]).length) e=d; });
  return e;
}
function fsBounds(){
  var t=isoToday(), p=fsRange.preset;
  if(p==='7')   return [foodShift(t,-6),t];
  if(p==='30')  return [foodShift(t,-29),t];
  if(p==='month') return [t.slice(0,8)+'01',t];
  if(p==='lastmonth'){
    var d=new Date(t.slice(0,8)+'01T12:00:00'); d.setDate(0);
    var end=d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
    return [end.slice(0,8)+'01',end];
  }
  if(p==='all') return [fsEarliest(),t];
  var f=fsRange.from||foodShift(t,-29), to=fsRange.to||t;
  return f<=to?[f,to]:[to,f];
}
function setFsPreset(p){ fsRange.preset=p; fsShowAllNos=false; renderFoodSummary(); }
function setFsCustom(){
  var f=document.getElementById('fs-from'), t=document.getElementById('fs-to');
  fsRange.preset='custom'; fsRange.from=f?f.value:''; fsRange.to=t?t.value:''; fsShowAllNos=false;
  renderFoodSummary();
}
function fsDays(from,to){ var out=[], d=from, n=0; while(d<=to&&n<3700){ out.push(d); d=foodShift(d,1); n++; } return out; }
function fsFmt(d,opts){ return new Date(d+'T12:00:00').toLocaleDateString('en-IN',opts||{day:'numeric',month:'short'}); }

function fsCompute(){
  var b=fsBounds(), days=fsDays(b[0],b[1]);
  var habits=foodHabits.filter(function(h){ return days.some(function(d){ return foodActiveOn(h,d); }); });
  var per=habits.map(function(h){
    var y=0,n=0,o=0,active=0,reasons={};
    days.forEach(function(d){
      if(!foodActiveOn(h,d)) return; active++;
      var m=foodMark(h.sheetId,d);
      if(m&&m.s==='yes') y++;
      else if(m&&m.s==='no'){ n++; var k=(m.r||'').toLowerCase()||'(no reason given)'; reasons[k]=reasons[k]||{r:m.r||'(no reason given)',n:0}; reasons[k].n++; }
      else o++;
    });
    var top=Object.keys(reasons).map(function(k){ return reasons[k]; }).sort(function(a,b){ return b.n-a.n; });
    return {h:h,y:y,n:n,o:o,active:active,pct:(y+n)?Math.round(y/(y+n)*100):null,top:top};
  });
  var all={}, nos=[];
  days.forEach(function(d){
    habits.forEach(function(h){
      if(!foodActiveOn(h,d)) return;
      var m=foodMark(h.sheetId,d); if(!m||m.s!=='no') return;
      nos.push({d:d,h:h,r:m.r||''});
      if(!m.r) return;
      var k=m.r.toLowerCase(); all[k]=all[k]||{r:m.r,n:0,habits:{}}; all[k].n++; all[k].habits[h.habit]=1;
    });
  });
  var eaten=Object.keys(all).map(function(k){ return all[k]; }).sort(function(a,b){ return b.n-a.n || a.r.localeCompare(b.r); });
  var Y=per.reduce(function(s,x){ return s+x.y; },0), N=per.reduce(function(s,x){ return s+x.n; },0), O=per.reduce(function(s,x){ return s+x.o; },0);
  var fullDays=days.filter(function(d){
    var act=habits.filter(function(h){ return foodActiveOn(h,d); });
    return act.length && act.every(function(h){ return foodKept(h.sheetId,d); });
  }).length;
  return {from:b[0],to:b[1],days:days,habits:habits,per:per,eaten:eaten,nos:nos.reverse(),Y:Y,N:N,O:O,fullDays:fullDays};
}

function renderFoodSummary(){
  var box=document.getElementById('fs-body'); if(!box) return;
  if(!foodLoaded){ box.innerHTML='<div class="fd-note">'+(foodUnsupported?'Needs the updated Code.gs (see Food habits above).':'Loading\u2026')+'</div>'; return; }
  if(!foodHabits.length){ box.innerHTML='<div class="fd-note">Add food habits above, and your summary will build up here day by day.</div>'; return; }

  var c=fsCompute(), p=fsRange.preset;
  var fsb=document.getElementById('badge-foodsum');
  if(fsb){ var mk=c.Y+c.N; fsb.textContent=mk?Math.round(c.Y/mk*100)+'%':''; }
  var chips=[['7','Last 7 days'],['30','Last 30 days'],['month','This month'],['lastmonth','Last month'],['all','All time']].map(function(x){
    return '<button type="button" class="fs-chip'+(p===x[0]?' on':'')+'" aria-pressed="'+(p===x[0])+'" onclick="setFsPreset(\''+x[0]+'\')">'+x[1]+'</button>';
  }).join('');
  var head='<div class="fs-range">'+chips+
    '<span class="fs-custom'+(p==='custom'?' on':'')+'"><input type="date" id="fs-from" value="'+c.from+'" max="'+isoToday()+'" onchange="setFsCustom()" aria-label="From">'+
    '<span>to</span><input type="date" id="fs-to" value="'+c.to+'" max="'+isoToday()+'" onchange="setFsCustom()" aria-label="To"></span></div>'+
    '<div class="fs-period">'+fsFmt(c.from,{day:'numeric',month:'short',year:'numeric'})+' \u2013 '+fsFmt(c.to,{day:'numeric',month:'short',year:'numeric'})+' \u00b7 '+c.days.length+' day'+(c.days.length!==1?'s':'')+'</div>';

  if(!c.habits.length){ box.innerHTML=head+'<div class="fd-note">No food habits were being tracked in this period.</div>'; return; }

  var marked=c.Y+c.N, rate=marked?Math.round(c.Y/marked*100):null;
  var stats='<div class="fs-stats">'+
    '<div class="fs-stat"><div class="fs-n'+(rate!=null&&rate>=80?' good':'')+'">'+(rate==null?'\u2013':rate+'%')+'</div><div class="fs-l">Followed</div></div>'+
    '<div class="fs-stat"><div class="fs-n y">'+c.Y+'</div><div class="fs-l">Yes</div></div>'+
    '<div class="fs-stat"><div class="fs-n n">'+c.N+'</div><div class="fs-l">No</div></div>'+
    '<div class="fs-stat"><div class="fs-n">'+c.fullDays+'</div><div class="fs-l">Perfect days</div></div>'+
  '</div>'+(c.O?'<div class="fs-hint">'+c.O+' habit-day'+(c.O!==1?'s':'')+' not marked in this period. These aren\u2019t counted in the %.</div>':'');

  var per='<h3 class="fs-h">By habit</h3><div class="fs-habits">'+c.per.map(function(x){
    var tot=x.y+x.n+x.o||1;
    return '<div class="fs-hab">'+
      '<div class="fs-hab-top"><span class="fs-hab-name">'+escH(x.h.habit)+(x.h.archivedOn&&x.h.archivedOn<=c.to?' <small>(stopped)</small>':'')+'</span>'+
        '<span class="fs-hab-pct">'+(x.pct==null?'Not marked yet':x.pct+'% followed')+'</span></div>'+
      '<div class="fs-bar" aria-hidden="true"><span class="y" style="width:'+(x.y/tot*100)+'%"></span><span class="n" style="width:'+(x.n/tot*100)+'%"></span></div>'+
      '<div class="fs-hab-meta">'+x.y+' Yes \u00b7 '+x.n+' No'+(x.o?' \u00b7 '+x.o+' not marked':'')+
        (x.top.length?' \u00b7 Missed with: '+x.top.slice(0,3).map(function(t){ return escH(t.r)+(t.n>1?' ('+t.n+'\u00d7)':''); }).join(', '):'')+'</div>'+
    '</div>';
  }).join('')+'</div>';

  var eaten='<h3 class="fs-h">What you ate when you missed</h3>'+(c.eaten.length
    ? '<ul class="fs-eaten">'+c.eaten.map(function(e){
        var hs=Object.keys(e.habits);
        return '<li><span class="fs-e-n">'+e.n+'\u00d7</span><span class="fs-e-r">'+escH(e.r)+'</span><span class="fs-e-h">'+escH(hs.join(', '))+'</span></li>';
      }).join('')+'</ul>'
    : '<div class="fd-note">'+(c.N?'No reasons were noted for the No days.':'Nothing missed in this period.')+'</div>');

  var grid='';
  if(c.days.length<=62){
    grid='<h3 class="fs-h">Day by day</h3><div class="fs-grid-wrap"><table class="fs-grid"><thead><tr><th></th>'+
      c.days.map(function(d,i){ var dt=new Date(d+'T12:00:00'); return '<th title="'+fsFmt(d,{weekday:'short',day:'numeric',month:'short'})+'">'+(i===0||dt.getDate()===1||c.days.length<=14||dt.getDay()===1?dt.getDate():'')+'</th>'; }).join('')+
      '</tr></thead><tbody>'+c.habits.map(function(h){
        return '<tr><th scope="row">'+escH(h.habit)+'</th>'+c.days.map(function(d){
          var cls='', t=fsFmt(d,{weekday:'short',day:'numeric',month:'short'})+': ';
          if(!foodActiveOn(h,d)){ cls='na'; t+='not tracked'; }
          else{ var m=foodMark(h.sheetId,d); if(m&&m.s==='yes'){ cls='y'; t+='Yes'; } else if(m&&m.s==='no'){ cls='n'; t+='No'+(m.r?' \u2013 '+m.r:''); } else t+='not marked'; }
          return '<td class="'+cls+'" title="'+escH(t)+'"></td>';
        }).join('')+'</tr>';
      }).join('')+'</tbody></table></div>'+
      '<div class="fs-legend"><span class="y"></span>Yes <span class="n"></span>No <span></span>Not marked</div>';
  }

  var nosList='<h3 class="fs-h">Every No, by date</h3>';
  if(!c.nos.length) nosList+='<div class="fd-note">None in this period.</div>';
  else{
    var show=fsShowAllNos?c.nos:c.nos.slice(0,15), lastD='';
    nosList+='<ul class="fs-nos">'+show.map(function(x){
      var dl=x.d!==lastD?'<span class="fs-nos-d">'+fsFmt(x.d,{weekday:'short',day:'numeric',month:'short'})+'</span>':'<span class="fs-nos-d"></span>';
      lastD=x.d;
      return '<li>'+dl+'<span class="fs-nos-h">'+escH(x.h.habit)+'</span><span class="fs-nos-r">'+(x.r?escH(x.r):'<i>no reason noted</i>')+'</span></li>';
    }).join('')+'</ul>'+
    (c.nos.length>15&&!fsShowAllNos?'<button type="button" class="btn" onclick="fsShowAllNos=true;renderFoodSummary()">Show all '+c.nos.length+'</button>':'');
  }

  box.innerHTML=head+stats+per+eaten+grid+nosList+
    '<div class="fs-foot"><button type="button" class="btn" onclick="exportFoodCSV()">Export this period as CSV</button></div>';
}

function exportFoodCSV(){
  var c=fsCompute(), rows=[];
  c.days.forEach(function(d){
    c.habits.forEach(function(h){
      if(!foodActiveOn(h,d)) return;
      var m=foodMark(h.sheetId,d);
      rows.push([d,h.habit,m?(m.s==='yes'?'Yes':'No'):'Not marked',m&&m.s==='no'?m.r:'']);
    });
  });
  if(!rows.length){ showToast('Nothing to export in this period.','error'); return; }
  var csv=[['Date','Habit','Followed','Reason'].join(',')].concat(rows.map(function(r){
    return r.map(function(v){ return '"'+String(v||'').replace(/"/g,'""')+'"'; }).join(',');
  })).join('\n');
  var a=document.createElement('a');
  a.href='data:text/csv;charset=utf-8,'+encodeURIComponent(csv);
  a.download='food-'+c.from+'-to-'+c.to+'.csv'; a.click();
  showToast('CSV exported \u2713','success');
}

var _ciFb={};
/* ═══════════════════════════════════════════════════
   ACCESS KEY + SETTINGS
   The key lives only on this device (localStorage 'dash_key') and is
   sent with every request. Code.gs refuses requests without it once a
   DASH_KEY Script Property is set.
═══════════════════════════════════════════════════ */
var dashKeySet=null;          // from the Sheet: is a key configured there?
var lastBackup='';
var _keyPromptShown=false;
var lastLockReason='';        // 'missing' (no key reached Apps Script) | 'mismatch' | ''
function getDashKey(){ try{ return localStorage.getItem('dash_key')||''; }catch(e){ return ''; } }
function withKey(url){
  if(url.indexOf(WORKER_URL)!==0) return url;
  var k=getDashKey(); if(!k) return url;
  return url+(url.indexOf('?')>-1?'&':'?')+'key='+encodeURIComponent(k);
}
function onLocked(reason){
  if(reason) lastLockReason=reason;
  if(_keyPromptShown) return; _keyPromptShown=true;
  openSettings('locked');
}
var KEY_MSG={
  missing:'The key isn\u2019t reaching your Sheet. Your Cloudflare Worker is passing the request on without it, so Apps Script never sees the key. See \u201cFix the Worker\u201d below.',
  mismatch:'Your Sheet received this key, but it doesn\u2019t match the DASH_KEY in Apps Script. Check the spelling and capital letters (spaces and quotes don\u2019t matter).'
};
function keyMsg(text,kind){
  var m=document.getElementById('set-key-msg'); if(!m) return;
  m.textContent=text||''; m.className='set-key-msg '+(kind||'');
  var w=document.getElementById('set-worker'); if(w) w.open = lastLockReason==='missing';
}
/* Check the key with the Sheet before saving, so a wrong key can't send you round a reload loop */
async function saveDashKey(){
  var i=document.getElementById('set-key'), v=(i&&i.value||'').trim();
  if(!v){ keyMsg('Type the key first.','err'); if(i) i.focus(); return; }
  var btn=document.getElementById('set-key-save'); if(btn){ btn.disabled=true; btn.textContent='Checking\u2026'; }
  keyMsg('Checking the key with your Sheet\u2026','');
  var res=null;
  try{
    var ctrl=new AbortController(), t=setTimeout(function(){ ctrl.abort(); },20000);
    var r=await fetch(WORKER_URL+'?action=getAllDayLog&key='+encodeURIComponent(v),{signal:ctrl.signal});
    clearTimeout(t); res=JSON.parse(await r.text());
  }catch(e){ res=null; }
  if(btn){ btn.disabled=false; btn.textContent='Save'; }
  if(res&&res.status==='ok'){
    try{ localStorage.setItem('dash_key',v); }catch(e){}
    keyMsg('Key accepted \u2713 Loading your data\u2026','ok');
    setTimeout(function(){ location.reload(); },600);
    return;
  }
  if(res&&res.status==='locked'){
    lastLockReason=res.reason||'mismatch';
    keyMsg(KEY_MSG[lastLockReason]||KEY_MSG.mismatch,'err');
    if(i){ i.focus(); i.select(); }
    return;
  }
  // Couldn't reach the Sheet at all: keep the key, it's checked again on load
  try{ localStorage.setItem('dash_key',v); }catch(e){}
  keyMsg('Couldn\u2019t reach your Sheet to check the key. It\u2019s saved on this device; reload when you\u2019re back online.','err');
}
function forgetDashKey(){
  if(!confirm('Remove the key from this device? You\u2019ll need to enter it again to see your data here.')) return;
  try{ localStorage.removeItem('dash_key'); }catch(e){}
  location.reload();
}
function renderKeyWarning(){
  var el=document.getElementById('key-warn'); if(!el) return;
  var dismissed=false; try{ dismissed=sessionStorage.getItem('key_warn_off')==='1'; }catch(e){}
  el.hidden=!(dashKeySet===false && !dismissed);
}
function dismissKeyWarning(){ try{ sessionStorage.setItem('key_warn_off','1'); }catch(e){} renderKeyWarning(); }

var REM_DEFAULTS={morning:'07:30',checkin:'21:00',sleep:'22:30'};
function remTimes(){ try{ return Object.assign({},REM_DEFAULTS,JSON.parse(localStorage.getItem('rem_times')||'{}')); }catch(e){ return Object.assign({},REM_DEFAULTS); } }

function openSettings(mode){
  var locked=mode==='locked', r=remTimes();
  var keyBlock=
    '<section class="set-sec"><h3>&#128274; Access key</h3>'+
    (locked?'<p class="set-alert">Your dashboard is protected. Enter its key to see your data on this device.</p>':
      dashKeySet===true?'<p class="set-ok">Protected \u2713 Only devices with the key can read or change your data.</p>':
      dashKeySet===false?'<p class="set-alert">Not protected yet. Anyone who finds the page\u2019s address can read your data.</p>':'')+
    '<label class="sfl" for="set-key">Key on this device</label>'+
    '<div class="set-row"><input class="sin" id="set-key" type="password" autocomplete="off" value="'+escH(getDashKey())+'" placeholder="Your dashboard key" onkeydown="if(event.key===\'Enter\'){saveDashKey();}">'+
    '<button class="btn gold" type="button" id="set-key-save" onclick="saveDashKey()">Save</button>'+
    (getDashKey()?'<button class="btn" type="button" onclick="forgetDashKey()">Forget</button>':'')+'</div>'+
    '<details class="set-how"'+(dashKeySet===false?' open':'')+'><summary>How to turn protection on</summary><ol>'+
      '<li>In Apps Script, open <b>Project Settings</b> (\u2699 on the left) \u2192 <b>Script Properties</b> \u2192 <b>Add script property</b>.</li>'+
      '<li>Property: <code>DASH_KEY</code>. Value: a phrase only you know, e.g. three random words.</li>'+
      '<li>Save. No redeploy needed. Then enter the same phrase above, on each device you use.</li>'+
    '</ol></details>'+
    '<div class="set-key-msg'+(locked&&lastLockReason?' err':'')+'" id="set-key-msg" role="status">'+(locked&&getDashKey()&&KEY_MSG[lastLockReason]?KEY_MSG[lastLockReason]:'')+'</div>'+
    '<details class="set-how" id="set-worker"'+(lastLockReason==='missing'?' open':'')+'><summary>Fix the Worker (if the key isn\u2019t reaching your Sheet)</summary>'+
      '<p class="set-p">Your Worker must pass the whole address and body on to Apps Script. In Cloudflare: Workers &amp; Pages \u2192 your Worker \u2192 Edit code. Make sure the line that calls Apps Script uses the full query string, like this:</p>'+
      '<pre class="set-code">const url = new URL(request.url);\nconst target = SCRIPT_URL + url.search;   // keeps action, date AND key\nconst init = request.method === \'POST\'\n  ? { method: \'POST\', body: await request.text(),\n      headers: { \'Content-Type\': request.headers.get(\'Content-Type\') || \'application/x-www-form-urlencoded\' } }\n  : { method: \'GET\' };\nconst res = await fetch(target, { ...init, redirect: \'follow\' });</pre>'+
      '<p class="set-p">If you\u2019d rather, paste your Worker\u2019s code into the chat and I\u2019ll fix it for you.</p>'+
    '</details></section>';
  if(locked){ document.getElementById('set-body').innerHTML=keyBlock; }
  else document.getElementById('set-body').innerHTML=keyBlock+
    '<section class="set-sec"><h3>&#128276; Reminders</h3>'+
    '<p class="set-p">A web page can\u2019t remind you on its own, so this adds three daily reminders to your Google Calendar, which notifies your phone.</p>'+
    '<div class="set-rem">'+
      '<label><span>Open the dashboard</span><input type="time" id="rem-morning" value="'+r.morning+'"></label>'+
      '<label><span>Evening check-in</span><input type="time" id="rem-checkin" value="'+r.checkin+'"></label>'+
      '<label><span>Phone away, sleep by 11</span><input type="time" id="rem-sleep" value="'+r.sleep+'"></label>'+
    '</div>'+
    '<button class="btn gold" type="button" onclick="downloadReminders()">Download calendar file</button>'+
    '<details class="set-how"><summary>How to add it to Google Calendar</summary><ol>'+
      '<li>On a computer, open <b>calendar.google.com</b> \u2192 \u2699 Settings \u2192 <b>Import &amp; export</b>.</li>'+
      '<li>Choose the downloaded <code>morning-dashboard-reminders.ics</code> and click <b>Import</b>.</li>'+
      '<li>The reminders repeat daily and appear on your phone. To change a time, delete the old events and import again.</li>'+
    '</ol></details></section>'+
    '<section class="set-sec"><h3>&#128241; Install on your phone</h3>'+
    (_installEvt?'<button class="btn gold" type="button" onclick="installApp()">Install the dashboard</button>':'')+
    '<p class="set-p">Opens full-screen from your home screen like an app, and still opens if you\u2019re offline (showing your last data).</p>'+
    '<ul class="set-list"><li><b>Android (Chrome):</b> \u22ee menu \u2192 <b>Install app</b> or <b>Add to Home screen</b>.</li>'+
    '<li><b>iPhone (Safari):</b> Share \u2192 <b>Add to Home Screen</b>.</li></ul></section>'+
    '<section class="set-sec"><h3>&#128190; Backups</h3>'+
    (lastBackup?'<p class="set-ok">Last backup: '+escH(feedDate(lastBackup)||lastBackup)+'. A copy is saved on the 1st of each month (last 12 kept).</p>':
      '<p class="set-p">Not set up yet. In Apps Script, pick <code>setupMonthlyBackup</code> in the function list at the top, click <b>Run</b>, and allow access. It saves a copy of your Sheet now and on the 1st of every month into a Drive folder, keeping the last 12.</p>')+
    '</section>';
  document.getElementById('set-modal').hidden=false;
  document.body.style.overflow='hidden';
  setTimeout(function(){ var k=document.getElementById('set-key'); if(k&&(locked||!getDashKey())) k.focus(); },50);
}
function closeSettings(){ document.getElementById('set-modal').hidden=true; document.body.style.overflow=''; }

/* Reminders as a calendar file: daily repeating events with an alert at the time */
function downloadReminders(){
  var t={morning:document.getElementById('rem-morning').value||REM_DEFAULTS.morning,
         checkin:document.getElementById('rem-checkin').value||REM_DEFAULTS.checkin,
         sleep:document.getElementById('rem-sleep').value||REM_DEFAULTS.sleep};
  try{ localStorage.setItem('rem_times',JSON.stringify(t)); }catch(e){}
  var url=location.href.split('#')[0].split('?')[0];
  var start=foodShift(isoToday(),1).replace(/-/g,'');
  var now=new Date().toISOString().replace(/[-:]/g,'').replace(/\.\d+/,'');
  function ev(id,time,title,desc){
    var hm=time.replace(':','')+'00';
    return ['BEGIN:VEVENT','UID:md-'+id+'@morning-dashboard','DTSTAMP:'+now,'DTSTART:'+start+'T'+hm,'DURATION:PT10M',
      'RRULE:FREQ=DAILY','SUMMARY:'+title,'DESCRIPTION:'+desc+'\\n'+url,'URL:'+url,
      'BEGIN:VALARM','ACTION:DISPLAY','TRIGGER:PT0M','DESCRIPTION:'+title,'END:VALARM','END:VEVENT'].join('\r\n');
  }
  var ics=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Morning Dashboard//EN','CALSCALE:GREGORIAN',
    ev('morning',t.morning,'\u2600\ufe0f Open your Morning Dashboard','Read your rules and today\u2019s feed.'),
    ev('checkin',t.checkin,'\ud83c\udf19 Evening check-in','Mark how your rules went today. Two minutes.'),
    ev('sleep',t.sleep,'\ud83d\udcf5 Phone away, sleep by 11','Tomorrow\u2019s 6:30 depends on tonight.'),
    'END:VCALENDAR'].join('\r\n');
  var a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob([ics],{type:'text/calendar'}));
  a.download='morning-dashboard-reminders.ics'; document.body.appendChild(a); a.click();
  setTimeout(function(){ URL.revokeObjectURL(a.href); a.remove(); },500);
  showToast('Calendar file downloaded. Import it into Google Calendar.','success');
}

/* Install as an app */
var _installEvt=null;
window.addEventListener('beforeinstallprompt',function(e){ e.preventDefault(); _installEvt=e; });
async function installApp(){
  if(!_installEvt) return;
  _installEvt.prompt();
  try{ await _installEvt.userChoice; }catch(e){}
  _installEvt=null; closeSettings();
}
/* Always run the newest version. On open, and whenever the tab comes back into view
   after 5+ minutes, fetch index.html past every cache; if it names a newer version
   than the one running, reload. (One reload per version, so it can't loop.) */
var _verCheckedAt=0;
function checkForNewVersion(){
  if(location.protocol!=='https:'&&location.protocol!=='http:') return;
  _verCheckedAt=Date.now();
  fetch('index.html?_='+Date.now(),{cache:'no-store'}).then(function(r){ return r.ok?r.text():''; }).then(function(t){
    var m=t.match(/app\.js\?v=([0-9a-z]+)/); if(!m||m[1]===window.APP_VER) return;
    try{ if(sessionStorage.getItem('ver_reload')===m[1]) return; sessionStorage.setItem('ver_reload',m[1]); }catch(e){ return; }
    Promise.all(['index.html','app.js?v='+m[1],'styles.css?v='+m[1]].map(function(u){ return fetch(u,{cache:'reload'}).catch(function(){}); }))
      .then(function(){ location.reload(); });
  }).catch(function(){});
}
window.addEventListener('load',function(){ setTimeout(checkForNewVersion,1500); });
window.addEventListener('load',function(){ try{ renderStepsEditor('spl'); applyMrPlans(); }catch(e){} });
document.addEventListener('visibilitychange',function(){
  if(document.visibilityState==='visible'&&Date.now()-_verCheckedAt>5*60*1000) checkForNewVersion();
});
window.addEventListener('pageshow',function(e){ if(e.persisted) checkForNewVersion(); });   // restored from the back/forward cache

if('serviceWorker' in navigator && location.protocol==='https:'){
  window.addEventListener('load',function(){ navigator.serviceWorker.register('sw.js',{updateViaCache:'none'}).then(function(r){ r.update(); }).catch(function(e){ console.warn('[sw]',e); }); });
}

/* ═══════════════════════════════════════════════════
   HABIT FOCUS — Building (one at a time) · Keeping · Waiting list.
   A habit graduates from Building to Keeping only when, over the last
   30 days, it was done on ≥ 90% of days with never two misses in a row
   (an unmarked day counts as a miss; today isn't judged until it's over).
   Sheets: HabitFocus (the lists) and HabitFocusLog (Yes/No per day).
═══════════════════════════════════════════════════ */
var focusList=[];            // [{sheetId, habit, list, order, startedOn, graduatedOn}]
var focusLog={};             // date -> {habitId: 'yes'|'no'}
var fcLoaded=false, fcUnsupported=false, fcFailed=false;
var fcSetup=null;            // triage rows while setting up: [{key, habit, list}]
var FC_WINDOW=30, FC_TARGET=0.9;
var FC_SUGGEST='Phone away at 10:30 PM, in bed by 11';
var _fcFb={};

function replaceFocusFromSheet(list,log){
  fcLoaded=true; fcUnsupported=false; fcFailed=false;
  if(Array.isArray(list)) focusList=list.map(function(f){
    return {sheetId:f.sheetId,habit:f.habit||'',list:f.list||'waiting',order:f.order==null?9999:Number(f.order),startedOn:f.startedOn||'',graduatedOn:f.graduatedOn||''};
  });
  if(Array.isArray(log)){
    var m={}; log.forEach(function(r){ (m[r.dateISO]=m[r.dateISO]||{})[r.habitId]=r.status; });
    Object.keys(_sqPending).forEach(function(k){            // unsaved marks win
      var p=_sqPending[k].p; if(p.sheet!=='HabitFocusLog') return;
      m[p.dateISO]=m[p.dateISO]||{}; if(p.status) m[p.dateISO][p.habitId]=p.status; else delete m[p.dateISO][p.habitId];
    });
    focusLog=m;
  }
  renderFocus();
}
function markFocusUnsupported(){ if(fcLoaded) return; fcUnsupported=true; renderFocus(); }
function markFocusFailed(){ if(fcLoaded||fcUnsupported) return; fcFailed=true; renderFocus(); }

function fcBuilding(){ return focusList.find(function(f){ return f.list==='building'; })||null; }
function fcOf(list){ return focusList.filter(function(f){ return f.list===list; }).sort(function(a,b){ return a.order-b.order; }); }
function fcMark(id,d){ return (focusLog[d]||{})[id]||''; }
function fcNewId(){ return 'hf'+Date.now()+Math.floor(Math.random()*1000); }
function fcDaysBetween(a,b){ return Math.round((new Date(b+'T12:00:00')-new Date(a+'T12:00:00'))/864e5); }

/* Progress of the habit being built */
function fcStats(f){
  var today=isoToday(), start=f.startedOn||today;
  var dayN=fcDaysBetween(start,today)+1;
  // Judge complete days only: today counts once it's marked
  var end=fcMark(f.sheetId,today)?today:foodShift(today,-1);
  var days=[]; for(var d=end; d>=start && days.length<FC_WINDOW; d=foodShift(d,-1)) days.unshift(d);
  var done=days.filter(function(d){ return fcMark(f.sheetId,d)==='yes'; }).length;
  var run=0, worst=0;
  days.forEach(function(d){ if(fcMark(f.sheetId,d)==='yes') run=0; else { run++; if(run>worst) worst=run; } });
  var streak=0; for(var s=end; s>=start; s=foodShift(s,-1)){ if(fcMark(f.sheetId,s)==='yes') streak++; else break; }
  var full=days.length>=FC_WINDOW, pctOk=days.length?done/days.length>=FC_TARGET:false;
  var y=foodShift(today,-1);
  var missedYesterday = y>=start && fcMark(f.sheetId,y)!=='yes' && fcMark(f.sheetId,today)!=='yes';
  return {dayN:dayN,days:days,done:done,judged:days.length,worst:worst,streak:streak,
    full:full,pctOk:pctOk,noDouble:worst<2,ready:full&&pctOk&&worst<2,missedYesterday:missedYesterday,
    toGo:Math.max(0,FC_WINDOW-days.length)};
}

/* ── Writes ── */
async function fcUpdate(f,changes,undo){
  Object.assign(f,changes); renderFocus();
  var ok=await postToSheet(Object.assign({sheet:'HabitFocus',action:'update',sheetId:f.sheetId},changes));
  if(!ok){ Object.assign(f,undo); renderFocus(); showToast(LAST_SHEET_ERROR||'Couldn’t save. Try again.','error'); }
  return ok;
}
/* Mark any habit for today; tapping the chosen answer again clears it */
function setFocusMark(id,ans,focusSel,day){
  var f=focusList.find(function(x){ return x.sheetId===id; }); if(!f||!fcLoaded) return;
  var d=day||isoToday();
  if(d>isoToday()) return;
  var st=fcStartOf(f); if(st&&d<st){ showToast('That day is before tracking started for this habit.','error'); return; }
  var cur=fcMark(id,d), next=cur===ans?'':ans;
  focusLog[d]=focusLog[d]||{};
  if(next) focusLog[d][id]=next; else delete focusLog[d][id];
  queueSave('fc|'+d+'|'+id,{sheet:'HabitFocusLog',dateISO:d,habitId:id,habit:f.habit,status:next});
  renderFocus();
  var b=focusSel&&document.querySelector(focusSel); if(b) b.focus();
}
function setFocusAnswer(ans){
  var f=fcBuilding(); if(!f) return;
  setFocusMark(f.sheetId,ans,'#fc-card .fc-'+ans);
}
/* Morning chips: one tap = done today, tap again = clear */
function tickKeeping(id){ setFocusMark(id,'yes','.fc-chip[data-id="'+id+'"]'); }

/* When tracking counts from. Building: the day it started. Keeping: the later of
   graduation and the last "start fresh" (both stored, so nothing extra in the Sheet). */
function fcStartOf(x){
  if(x.list==='building') return x.startedOn||'';
  var a=x.graduatedOn||'', b=x.startedOn||''; return a>b?a:b;
}

/* Section day picker: Done / Not done buttons there apply to this day */
var fcDay='';
function fcDayMin(){
  var t=isoToday(), m=foodShift(t,-90);
  var starts=focusList.filter(function(x){ return x.list!=='waiting'; }).map(fcStartOf);
  if(starts.length&&starts.every(Boolean)){ var e=starts.sort()[0]; if(e>m) m=e; }
  return m;
}
function fcSelDay(){
  var t=isoToday(), d=fcDay||t;
  if(d>t) d=t; var mn=fcDayMin(); if(d<mn) d=mn;
  return d;
}
function setFcDay(d){ fcDay=(d===isoToday())?'':d; renderFocusSection(); var n=document.getElementById('fc-daylbl'); if(n) n.focus(); }
function shiftFcDay(n){ var d=foodShift(fcSelDay(),n); if(d>isoToday()||d<fcDayMin()) return; setFcDay(d); }
function markOnDay(id,ans){
  setFocusMark(id,ans,'.fc-sec-yn .fc-'+(ans==='yes'?'yes':'no')+'[data-id="'+id+'"]',fcSelDay());
}

/* Start fresh: tracking counts from today. Earlier marks stay in the Sheet but no longer count. */
async function resetFocus(id){
  var x=focusList.find(function(f){ return f.sheetId===id; }); if(!x) return;
  if(!confirm('Start tracking \u201c'+x.habit+'\u201d fresh from today?\n\nEarlier days stay in your Sheet but no longer count toward its progress or streak.')) return;
  var ok=await fcUpdate(x,{startedOn:isoToday()},{startedOn:x.startedOn});
  if(ok){ fcDay=''; renderFocus(); showToast('Tracking for \u201c'+x.habit+'\u201d starts from today \u2713','success'); }
}
async function resetAllFocus(){
  var list=focusList.filter(function(f){ return f.list==='building'||f.list==='keeping'; });
  if(!list.length) return;
  if(!confirm('Start tracking all '+list.length+' Building and Keeping habits fresh from today?\n\nEarlier days stay in your Sheet but no longer count toward progress or streaks.')) return;
  var t=isoToday(), undo=list.map(function(f){ return f.startedOn; });
  list.forEach(function(f){ f.startedOn=t; }); fcDay=''; renderFocus();
  var res=await Promise.all(list.map(function(f){ return postToSheet({sheet:'HabitFocus',action:'update',sheetId:f.sheetId,startedOn:t}); }));
  var bad=0; res.forEach(function(ok,i){ if(!ok){ list[i].startedOn=undo[i]; bad++; } });
  renderFocus();
  if(bad) showToast(bad+' habit'+(bad!==1?'s':'')+' couldn\u2019t be reset. Try again.','error');
  else showToast('All your habits start fresh from today \u2713','success');
}

/* A kept habit's last 7 complete days (today counts once marked).
   It only warns once you've started tracking it, so untracked habits stay quiet. */
function fcKeepStats(x){
  var today=isoToday(), end=fcMark(x.sheetId,today)?today:foodShift(today,-1), days=[];
  var from=fcStartOf(x);
  for(var d=end; days.length<7; d=foodShift(d,-1)){ if(from&&d<from) break; days.unshift(d); }
  var done=days.filter(function(d){ return fcMark(x.sheetId,d)==='yes'; }).length;
  var tracked=Object.keys(focusLog).some(function(d){ return (!from||d>=from)&&focusLog[d][x.sheetId]; });
  return {days:days,done:done,slipping:tracked&&days.length>=5&&done/days.length<0.6};
}
async function addToWaiting(text){
  var inp=document.getElementById('fc-new');
  var name=String(text!=null?text:(inp&&inp.value)||'').trim();
  if(!name){ showToast('Type a habit first.','error'); return false; }
  if(focusList.some(function(f){ return f.habit.toLowerCase()===name.toLowerCase(); })){ showToast('“'+name+'” is already in your focus lists.','error'); return false; }
  var f={sheetId:fcNewId(),habit:name,list:'waiting',order:Math.max(0,...focusList.map(function(x){ return x.order+1; })),startedOn:'',graduatedOn:''};
  focusList.push(f); if(text==null&&inp) inp.value=''; renderFocus();
  var ok=await postToSheet({sheet:'HabitFocus',sheetId:f.sheetId,habit:f.habit,list:'waiting',order:f.order});
  if(!ok){ focusList=focusList.filter(function(x){ return x!==f; }); renderFocus(); showToast('Couldn’t add it. Try again.','error'); }
  else showToast('Added to your waiting list ✓','success');
  return ok;
}
async function startBuilding(id){
  if(fcBuilding()){ showToast('Graduate or set aside the habit you’re building first.','error'); return; }
  var f=focusList.find(function(x){ return x.sheetId===id; }); if(!f) return;
  await fcUpdate(f,{list:'building',startedOn:isoToday(),graduatedOn:''},{list:f.list,startedOn:f.startedOn,graduatedOn:f.graduatedOn});
}
async function graduateFocus(){
  var f=fcBuilding(); if(!f) return;
  var st=fcStats(f); if(!st.ready) return;
  if(!confirm('Does “'+f.habit+'” feel automatic now, so skipping it would feel strange?\n\nOK moves it to Keeping and frees you to start the next habit.')) return;
  var ok=await fcUpdate(f,{list:'keeping',graduatedOn:isoToday()},{list:'building',graduatedOn:''});
  if(ok) showToast('🎓 Graduated after '+st.dayN+' days. Pick your next habit when you’re ready.','success');
}
async function setAsideFocus(){
  var f=fcBuilding(); if(!f) return;
  if(!confirm('Set “'+f.habit+'” aside and put it back at the top of your waiting list?\n\nIf it’s too hard right now, consider making it smaller instead (rename it).')) return;
  var top=Math.min(0,...fcOf('waiting').map(function(x){ return x.order; }))-1;
  await fcUpdate(f,{list:'waiting',order:top,startedOn:''},{list:'building',order:f.order,startedOn:f.startedOn});
}
async function renameFocus(id){
  var f=focusList.find(function(x){ return x.sheetId===id; }); if(!f) return;
  var n=prompt('Rename (making a habit smaller often helps it stick):',f.habit); if(n==null) return; n=n.trim(); if(!n||n===f.habit) return;
  await fcUpdate(f,{habit:n},{habit:f.habit});
}
async function slippedBack(id){
  var f=focusList.find(function(x){ return x.sheetId===id; }); if(!f) return;
  if(!confirm('Has “'+f.habit+'” slipped? It moves to the top of your waiting list so you can rebuild it next.')) return;
  var top=Math.min(0,...fcOf('waiting').map(function(x){ return x.order; }))-1;
  await fcUpdate(f,{list:'waiting',order:top,graduatedOn:''},{list:'keeping',order:f.order,graduatedOn:f.graduatedOn});
}
async function moveWaiting(id,dir){
  var w=fcOf('waiting'), i=w.findIndex(function(x){ return x.sheetId===id; }), j=i+dir;
  if(i<0||j<0||j>=w.length) return;
  var a=w[i], b=w[j], ao=a.order, bo=b.order===ao?ao+dir:b.order;
  a.order=bo; b.order=ao; renderFocus();
  var r=await Promise.all([postToSheet({sheet:'HabitFocus',action:'update',sheetId:a.sheetId,order:a.order}),
                           postToSheet({sheet:'HabitFocus',action:'update',sheetId:b.sheetId,order:b.order})]);
  if(!r[0]||!r[1]) showToast('Couldn’t save the new order. Try again.','error');
  var btn=document.querySelector('.fc-w[data-id="'+id+'"] .fc-mv'+(dir<0?'u':'d')); if(btn&&!btn.disabled) btn.focus();
}
async function removeFocus(id){
  var f=focusList.find(function(x){ return x.sheetId===id; }); if(!f) return;
  if(!confirm('Remove “'+f.habit+'” from your focus lists? Its daily history stays in the Sheet.')) return;
  focusList=focusList.filter(function(x){ return x!==f; }); renderFocus();
  var ok=await postToSheet({sheet:'HabitFocus',action:'delete',sheetId:id});
  if(!ok){ focusList.push(f); renderFocus(); showToast('Couldn’t remove it. Try again.','error'); }
}

/* ── One-time setup: sort your current habits into the three lists ── */
function fcCandidates(){
  var seen={}, out=[];
  function add(h,src){ h=String(h||'').trim(); if(!h) return; var k=h.toLowerCase(); if(seen[k]) return; seen[k]=1; out.push({habit:h,src:src}); }
  add(FC_SUGGEST,'Suggested first habit');
  (typeof habitList!=='undefined'?habitList:[]).forEach(function(h){ add(h,'Habits I’m following'); });
  (typeof habitMaster!=='undefined'?habitMaster:[]).forEach(function(h){ add(h.habit,'Routine'); });
  (typeof foodHabits!=='undefined'?foodHabits:[]).filter(function(h){ return !h.archivedOn; }).forEach(function(h){ add(h.habit,'Food'); });
  return out;
}
function startFocusSetup(){
  fcSetup=fcCandidates().map(function(c,i){ return {key:'c'+i,habit:c.habit,src:c.src,list:i===0?'building':'waiting'}; });
  renderFocus();
  var sec=document.getElementById('sec-focus'); if(sec&&sec.classList.contains('closed')) toggleSection('focus');
  var h=document.getElementById('hd-focus'); if(h) h.scrollIntoView({behavior:'smooth',block:'start'});
}
function setupPick(key,list){
  if(list==='building') fcSetup.forEach(function(r){ if(r.list==='building') r.list='waiting'; });
  var r=fcSetup.find(function(x){ return x.key===key; }); if(r) r.list=list;
  renderFocus();
  var b=document.querySelector('.fc-su[data-k="'+key+'"] .fc-opt[data-l="'+list+'"]'); if(b) b.focus();
}
function setupAdd(){
  var i=document.getElementById('fc-su-new'), v=(i&&i.value||'').trim(); if(!v) return;
  if(fcSetup.some(function(r){ return r.habit.toLowerCase()===v.toLowerCase(); })){ showToast('Already in the list.','error'); return; }
  fcSetup.push({key:'n'+Date.now(),habit:v,src:'Added now',list:'waiting'}); renderFocus();
  var n=document.getElementById('fc-su-new'); if(n) n.focus();
}
function setupRemove(key){ fcSetup=fcSetup.filter(function(r){ return r.key!==key; }); renderFocus(); }
async function saveFocusSetup(){
  var b=document.getElementById('fc-su-save'); if(b){ b.disabled=true; b.textContent='Saving…'; }
  var today=isoToday();
  var items=fcSetup.map(function(r,i){ return {sheetId:fcNewId()+i,habit:r.habit,list:r.list,order:i,startedOn:r.list==='building'?today:''}; });
  var ok=await postToSheet({sheet:'HabitFocus',action:'bulk_add',items:JSON.stringify(items)});
  if(!ok){ if(b){ b.disabled=false; b.textContent='Save my focus'; } showToast(LAST_SHEET_ERROR||'Couldn’t save. Try again.','error'); return; }
  focusList=items.map(function(it){ return {sheetId:it.sheetId,habit:it.habit,list:it.list,order:it.order,startedOn:it.startedOn,graduatedOn:''}; });
  fcSetup=null; renderFocus();
  showToast('Your focus is set ✓','success');
}

/* A gentle stop when adding a new habit elsewhere while one is being built */
function fcNudge(name){
  var f=fcBuilding(); if(!f||!fcLoaded||fcUnsupported) return false;
  if(focusList.some(function(x){ return x.habit.toLowerCase()===String(name).toLowerCase(); })) return false;
  if(!confirm('You’re building “'+f.habit+'” right now.\n\nOK: put “'+name+'” on your waiting list instead.\nCancel: add it now anyway.')) return false;
  addToWaiting(name); return true;
}

/* ── Rendering ── */
function fcYN(f){
  var m=fcMark(f.sheetId,isoToday());
  return '<div class="fc-yn" role="group" aria-label="Did you do it today?">'+
    '<button type="button" class="fc-yes" aria-pressed="'+(m==='yes')+'" onclick="setFocusAnswer(\'yes\')">Done today</button>'+
    '<button type="button" class="fc-no" aria-pressed="'+(m==='no')+'" onclick="setFocusAnswer(\'no\')">Not today</button></div>';
}
function fcProgress(st){
  var pct=st.judged?Math.round(st.done/st.judged*100):0;
  var items=[
    [st.full, st.full?'30 days in':'Day '+st.judged+' of 30 judged'+(st.toGo?' ('+st.toGo+' to go)':'')],
    [st.pctOk, (st.judged?pct+'%':'–')+' done (need 90%)'],
    [st.noDouble, st.noDouble?'Never missed twice':'Missed '+st.worst+' days in a row']
  ];
  return '<div class="fc-bar" aria-hidden="true"><span style="width:'+Math.min(100,st.judged/FC_WINDOW*100)+'%"></span></div>'+
    '<ul class="fc-crit">'+items.map(function(x){ return '<li class="'+(x[0]?'ok':'')+'">'+(x[0]?'✓':'○')+' '+x[1]+'</li>'; }).join('')+'</ul>';
}
function renderFocus(){ renderFocusCard(); renderFocusSection(); }
function fcWaitOpen(){ try{ return localStorage.getItem('fc_wait_open')==='1'; }catch(e){ return false; } }
function toggleWaiting(){
  try{ localStorage.setItem('fc_wait_open',fcWaitOpen()?'0':'1'); }catch(e){}
  renderFocusSection();
  var b=document.querySelector('.fc-wtog'); if(b) b.focus();
}

function renderFocusCard(){
  var el=document.getElementById('fc-card'); if(!el) return;
  if(fcUnsupported||!fcLoaded){ el.hidden=true; return; }
  el.hidden=false;
  var f=fcBuilding(), next=fcOf('waiting')[0];
  if(!focusList.length){
    el.innerHTML='<div class="fc-l">🎯 Focus on one habit at a time</div>'+
      '<div class="fc-sub">Too many habits at once is overwhelming. Pick one to build, keep the ones you already do, and queue the rest.</div>'+
      '<button type="button" class="btn gold" onclick="switchTab(\'routine\');startFocusSetup()">Set up my focus</button>';
    return;
  }
  if(!f){
    el.innerHTML='<div class="fc-l">🎯 Ready for your next habit</div>'+
      (next?'<div class="fc-h">'+escH(next.habit)+'</div><div class="fc-sub">First on your waiting list.</div>'+
        '<button type="button" class="btn gold" onclick="startBuilding(\''+next.sheetId+'\')">Start building it today</button>'
        :'<div class="fc-sub">Your waiting list is empty. Add a habit on the Routine tab.</div>')+fcKeepChips();
    return;
  }
  var st=fcStats(f), m=fcMark(f.sheetId,isoToday());
  el.innerHTML='<div class="fc-top"><span class="fc-l">🎯 Building now · day '+st.dayN+'</span>'+
      (st.streak?'<span class="fc-streak">🔥 '+st.streak+'-day streak</span>':'')+'</div>'+
    '<div class="fc-h">'+escH(f.habit)+'</div>'+
    (st.missedYesterday&&!m?'<div class="fc-warn">You missed yesterday. Never miss twice: today is the one that counts.</div>':'')+
    fcYN(f)+fcProgress(st)+
    (st.ready?'<button type="button" class="btn gold fc-grad" onclick="graduateFocus()">🎓 Ready to graduate</button>':'')+
    (next?'<div class="fc-next">Next up: '+escH(next.habit)+'</div>':'')+fcKeepChips();
}
function fcKeepChips(){
  var k=fcOf('keeping'); if(!k.length) return '';
  var t=isoToday(), n=k.filter(function(x){ return fcMark(x.sheetId,t)==='yes'; }).length;
  return '<div class="fc-keep"><div class="fc-keep-l">\u2705 Keeping <span>'+n+' of '+k.length+' today</span></div>'+
    '<div class="fc-chips">'+k.map(function(x){
      var on=fcMark(x.sheetId,t)==='yes', slip=fcKeepStats(x).slipping;
      return '<button type="button" class="fc-chip'+(on?' on':'')+(slip?' slip':'')+'" data-id="'+x.sheetId+'" aria-pressed="'+on+'" '+
        'title="'+(slip?'Slipping: done on few of the last 7 days':'Tap when done today')+'" onclick="tickKeeping(\''+x.sheetId+'\')">'+
        '<span class="fc-chip-b" aria-hidden="true">'+(on?'\u2713':'')+'</span>'+escH(x.habit)+'</button>';
    }).join('')+'</div></div>';
}

function renderFocusSection(){
  var box=document.getElementById('fc-body'); if(!box) return;
  var badge=document.getElementById('badge-focus');
  if(fcUnsupported){ box.innerHTML='<div class="fd-note">Habit focus needs the updated <b>Code.gs</b>. Deploy it (Manage deployments → New version), then reload.</div>'; return; }
  if(!fcLoaded){ box.innerHTML='<div class="fd-note">'+(fcFailed?'Couldn’t load. Reload the page to try again.':'Loading…')+'</div>'; return; }
  var f=fcBuilding();
  if(badge) badge.textContent=f?'Day '+fcStats(f).dayN:'';

  if(fcSetup){
    var nb=fcSetup.filter(function(r){ return r.list==='building'; }).length;
    box.innerHTML='<div class="fc-intro">Sort what you’re working on. <b>Keeping</b>: you already do it almost daily without thinking. '+
      '<b>Building</b>: the one habit to focus on now. <b>Waiting</b>: everything else, for later.</div>'+
      '<ul class="fc-list">'+fcSetup.map(function(r){
        return '<li class="fc-su" data-k="'+r.key+'"><span class="fc-su-t">'+ptTile(r.habit,'',{size:'sm'})+'<span><span class="fc-name">'+escH(r.habit)+'</span><small>'+escH(r.src)+'</small></span></span>'+
          '<span class="fc-opts" role="radiogroup" aria-label="List for '+escH(r.habit)+'">'+[['keeping','Keeping'],['building','Building'],['waiting','Waiting']].map(function(o){
            return '<button type="button" role="radio" class="fc-opt '+o[0]+'" data-l="'+o[0]+'" aria-checked="'+(r.list===o[0])+'" onclick="setupPick(\''+r.key+'\',\''+o[0]+'\')">'+o[1]+'</button>';
          }).join('')+'</span>'+
          '<button type="button" class="rt-mini del" aria-label="Leave out '+escH(r.habit)+'" title="Leave out" onclick="setupRemove(\''+r.key+'\')">×</button></li>';
      }).join('')+'</ul>'+
      '<div class="fd-add"><input class="sin" id="fc-su-new" type="text" placeholder="Another habit you want to build someday" onkeydown="if(event.key===\'Enter\'){setupAdd();event.preventDefault();}">'+
        '<button class="btn" type="button" onclick="setupAdd()">+ Add</button></div>'+
      (nb?'':'<div class="fc-hint">Pick one habit as <b>Building</b> to start.</div>')+
      '<div class="fc-foot"><button class="btn" type="button" onclick="fcSetup=null;renderFocus()">Cancel</button>'+
        '<button class="btn gold" id="fc-su-save" type="button" onclick="saveFocusSetup()"'+(fcSetup.length?'':' disabled')+'>Save my focus</button></div>';
    return;
  }

  if(!focusList.length){
    box.innerHTML='<div class="fc-intro">Build one habit at a time. Each one graduates when it’s automatic: done on 90% of the last 30 days, never missed twice in a row. Then the next one starts.</div>'+
      '<button class="btn gold" type="button" onclick="startFocusSetup()">Sort my current habits</button>';
    return;
  }

  var sel=fcSelDay(), tday=isoToday(), isToday=sel===tday;
  var k=fcOf('keeping');
  // Strip of days a habit can be marked for; each square opens that day
  function strip(x,count,label){
    var st=fcStartOf(x), out='';
    for(var i=count-1;i>=0;i--){
      var d=foodShift(tday,-i); if(st&&d<st) continue;
      var mk=fcMark(x.sheetId,d), cls='fc-dot';
      if(mk==='yes') cls+=' y'; else if(mk==='no') cls+=' n'; else if(d===tday) cls+=' open';
      if(d===sel) cls+=' sel';
      out+='<button type="button" class="'+cls+'" aria-label="'+escH(feedDate(d)+': '+(mk==='yes'?'done':mk==='no'?'not done':'not marked')+'. Mark this day')+'"'+
        ' aria-pressed="'+(d===sel)+'" onclick="setFcDay(\''+d+'\')"></button>';
    }
    return '<div class="fc-dots'+(label?'':' fc-kdots')+'" role="group" aria-label="'+(label||'Last 7 days')+'">'+out+'</div>';
  }
  // Done / Not done for the picked day
  function yn(x){
    var st=fcStartOf(x), before=st&&sel<st, m=fcMark(x.sheetId,sel);
    if(before) return '<span class="fc-before">Not tracked yet on '+feedDate(sel)+'</span>';
    return '<span class="fc-yn fc-sec-yn'+(x.list==='keeping'?' fc-yn-sm':'')+'" role="group" aria-label="'+escH(x.habit)+' on '+feedDate(sel)+'">'+
      '<button type="button" class="fc-yes" data-id="'+x.sheetId+'" aria-pressed="'+(m==='yes')+'" onclick="markOnDay(\''+x.sheetId+'\',\'yes\')">'+(isToday?'Done today':'Done')+'</button>'+
      '<button type="button" class="fc-no" data-id="'+x.sheetId+'" aria-pressed="'+(m==='no')+'" onclick="markOnDay(\''+x.sheetId+'\',\'no\')">'+(isToday?'Not today':'Not done')+'</button></span>';
  }

  var html='';
  if(f||k.length){
    var dl=new Date(sel+'T12:00:00').toLocaleDateString('en-IN',{weekday:'short',day:'numeric',month:'short'});
    html+='<div class="fc-daynav'+(isToday?'':' past')+'"><span class="fc-dn-l">Marking</span>'+
      '<button type="button" class="feed-step" aria-label="Previous day" onclick="shiftFcDay(-1)"'+(sel<=fcDayMin()?' disabled':'')+'>‹</button>'+
      '<b id="fc-daylbl" tabindex="-1">'+(isToday?'Today, ':'')+dl+'</b>'+
      '<button type="button" class="feed-step" aria-label="Next day" onclick="shiftFcDay(1)"'+(isToday?' disabled':'')+'>›</button>'+
      (isToday?'':'<button type="button" class="btn fc-today" onclick="setFcDay(\''+tday+'\')">Back to today</button>')+
      '<button type="button" class="btn fc-resetall" onclick="resetAllFocus()" title="Building and Keeping habits start counting from today">↺ Start all fresh from today</button></div>'+
      (isToday?'':'<div class="fc-hint" style="margin:0 0 10px">Changing an earlier day. Tap a square in a habit’s strip to jump to that day.</div>');
  }
  html+='<h3 class="fs-h" style="margin-top:0">🎯 Building</h3>';
  if(f){
    var st=fcStats(f);
    html+='<div class="fc-build"><div class="fc-h">'+escH(f.habit)+'</div>'+
      '<div class="fc-sub">Tracking since '+feedDate(f.startedOn)+' · day '+st.dayN+(st.streak?' · 🔥 '+st.streak+'-day streak':'')+'</div>'+
      yn(f)+strip(f,FC_WINDOW,'Days since you started (up to 30). Tap one to mark it')+fcProgress(st)+
      '<div class="fc-acts">'+(st.ready?'<button type="button" class="btn gold" onclick="graduateFocus()">🎓 Graduate to Keeping</button>':
        '<button type="button" class="btn" disabled title="Unlocks when all three are ticked">🎓 Graduate</button>')+
        '<button type="button" class="btn" onclick="renameFocus(\''+f.sheetId+'\')">✎ Make it smaller</button>'+
        '<button type="button" class="btn" onclick="resetFocus(\''+f.sheetId+'\')">↺ Restart from today</button>'+
        '<button type="button" class="btn" onclick="setAsideFocus()">Set aside</button></div>'+
      '<div class="fc-hint">Most habits take about 2 months to feel automatic (the median in research is 66 days), so don’t worry if it takes longer than 30.</div></div>';
  }else html+='<div class="fd-note">Nothing in progress. Start the first habit on your waiting list below.</div>';

  html+='<h3 class="fs-h">✅ Keeping <small class="fc-count">'+k.length+'</small></h3>'+
    (k.length?'<ul class="fc-list">'+k.map(function(x){
      var ks=fcKeepStats(x), from=fcStartOf(x);
      return '<li class="fc-k'+(ks.slipping?' slip':'')+'">'+ptTile(x.habit,'',{size:'sm'})+
        '<span class="fc-name">'+escH(x.habit)+
          '<small class="fc-kmeta">'+(ks.days.length?ks.done+' of last '+ks.days.length+' days':'Tracking starts today')+
          (from?' · since '+feedDate(from):'')+'</small>'+
          (ks.slipping?'<small class="fc-kwarn">Slipping. Tap “Slipping?” to rebuild it next.</small>':'')+'</span>'+
        strip(x,7,'')+yn(x)+
        '<span class="fc-row-acts"><button type="button" class="rt-mini" aria-label="Restart tracking from today" title="Restart from today" onclick="resetFocus(\''+x.sheetId+'\')">↺</button>'+
        '<button type="button" class="btn fc-slip" onclick="slippedBack(\''+x.sheetId+'\')">Slipping?</button>'+
        '<button type="button" class="rt-mini del" aria-label="Remove" onclick="removeFocus(\''+x.sheetId+'\')">×</button></span></li>';
    }).join('')+'</ul>':'<div class="fd-note">Habits you’ve built land here. Keep ticking them so you notice if one starts to slip.</div>');

  var w=fcOf('waiting');
  // Collapsed by default (remembered per device); open while nothing is being built, so you can start the next one
  var wOpen=!f||fcWaitOpen();
  html+='<h3 class="fs-h fc-wh"><button type="button" class="fc-wtog" aria-expanded="'+wOpen+'" aria-controls="fc-wbody"'+(f?' onclick="toggleWaiting()"':' disabled')+'>'+
      '<span>⏳ Waiting list <small class="fc-count">'+w.length+'</small></span>'+
      (!wOpen&&w.length?'<span class="fc-wnext">Next up: '+escH(w[0].habit)+'</span>':'')+
      (f?'<span class="fc-wcaret" aria-hidden="true">'+(wOpen?'▴':'▾')+'</span>':'')+
    '</button></h3>'+
    '<div id="fc-wbody"'+(wOpen?'':' hidden')+'>'+
    (w.length?'<ul class="fc-list">'+w.map(function(x,i){
      return '<li class="fc-w" data-id="'+x.sheetId+'">'+ptTile(x.habit,'',{size:'sm'})+'<span class="fc-name">'+escH(x.habit)+'</span>'+
        '<span class="fc-row-acts">'+
          (!f&&i===0?'<button type="button" class="btn gold" onclick="startBuilding(\''+x.sheetId+'\')">Start building</button>':'')+
          '<button type="button" class="rt-mini fc-mvu" aria-label="Move up" onclick="moveWaiting(\''+x.sheetId+'\',-1)"'+(i===0?' disabled':'')+'>↑</button>'+
          '<button type="button" class="rt-mini fc-mvd" aria-label="Move down" onclick="moveWaiting(\''+x.sheetId+'\',1)"'+(i===w.length-1?' disabled':'')+'>↓</button>'+
          '<button type="button" class="rt-mini" aria-label="Rename" onclick="renameFocus(\''+x.sheetId+'\')">✎</button>'+
          '<button type="button" class="rt-mini del" aria-label="Remove" onclick="removeFocus(\''+x.sheetId+'\')">×</button></span></li>';
    }).join('')+'</ul>':'<div class="fd-note">Empty. New habit ideas go here, not straight onto your tracker.</div>')+
    '<div class="fd-add"><input class="sin" id="fc-new" type="text" placeholder="A habit for later, e.g. Read 10 pages" onkeydown="if(event.key===\'Enter\'){addToWaiting();event.preventDefault();}">'+
      '<button class="btn" type="button" onclick="addToWaiting()">+ Add to waiting list</button></div></div>';

  box.innerHTML=html;
}

/* ═══════════════════════════════════════════════════
   TYAG — things given up for a period (Routine tab).
   Status is worked out from the dates, never stored by hand:
   Broken (has a broken-on date) · Yet to start (no start, or it's
   in the future) · Completed (end date passed) · WIP (otherwise).
   Sheet: Tyag (its Status column is a matching live formula).
═══════════════════════════════════════════════════ */
var tyagList=[];             // [{sheetId, tyag, startDate, duration, unit, endDate, brokenOn}]
var tyLoaded=false, tyUnsupported=false, tyFailed=false;
var tyFilter='all', tyEditId='', tyBreakId='', tyAdding=false;
var TY_UNITS=[['days','days'],['months','months'],['years','years'],['lifelong','lifelong']];
var TY_STATUS={wip:['WIP','#C9A84C'],todo:['Yet to start','#7fb3d5'],done:['Completed','#6BBF8E'],broken:['Broken','#E07B7B']};

function replaceTyagFromSheet(rows){
  tyLoaded=true; tyUnsupported=false; tyFailed=false;
  tyagList=(rows||[]).map(function(r){ return {sheetId:r.sheetId,tyag:r.tyag||'',startDate:r.startDate||'',
    duration:Number(r.duration)||0,unit:r.unit||'days',endDate:r.endDate||'',brokenOn:r.brokenOn||'',days:tyDaysParse(r.days)}; });
  renderTyag();
}
function markTyagUnsupported(){ if(tyLoaded) return; tyUnsupported=true; renderTyag(); }
function markTyagFailed(){ if(tyLoaded||tyUnsupported) return; tyFailed=true; renderTyag(); }

/* End date, inclusive: 30 days from 1 Oct ends 30 Oct; 1 month from 1 Oct ends 31 Oct */
function tyEnd(start,n,unit){
  if(!start||unit==='lifelong'||!(n>0)) return '';
  if(unit==='days') return foodShift(start,n-1);
  var p=start.split('-').map(Number), months=unit==='years'?n*12:n;
  var y=p[0], m=p[1]-1+months, last=new Date(y,m+1,0).getDate();
  if(p[2]>last){ var e=new Date(y,m,last); return e.getFullYear()+'-'+String(e.getMonth()+1).padStart(2,'0')+'-'+String(e.getDate()).padStart(2,'0'); }   // 31 Jan + 1 month ends 28 Feb
  var d=new Date(y,m,p[2]);
  var iso=d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
  return foodShift(iso,-1);
}
function tyStatus(t){
  var today=isoToday();
  if(t.brokenOn) return 'broken';
  if(!t.startDate||t.startDate>today) return 'todo';
  if(t.endDate&&t.endDate<today) return 'done';
  return 'wip';
}
function tyDurLabel(t){
  if(t.unit==='lifelong') return 'Lifelong';
  if(!(t.duration>0)) return '';
  var u=t.unit.replace(/s$/,''); return t.duration+' '+u+(t.duration!==1?'s':'');
}
function tySpan(a,b){ return fcDaysBetween(a,b)+1; }   // inclusive day count
/* Weekdays a tyag applies on (0=Sun … 6=Sat). Empty = every day. Stored in the sheet as "Mon,Thu". */
var TY_DOW=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'], TY_DOW_ORDER=[1,2,3,4,5,6,0];
function tyDaysParse(s){ var want={}; String(s||'').split(/[,\s]+/).forEach(function(x){ var i=TY_DOW.map(function(d){ return d.toLowerCase(); }).indexOf(x.slice(0,3).toLowerCase()); if(i>-1) want[i]=1; });
  var out=TY_DOW_ORDER.filter(function(i){ return want[i]; }); return out.length===7?[]:out; }
function tyDaysStr(a){ return (a||[]).length&&a.length<7?TY_DOW_ORDER.filter(function(i){ return a.indexOf(i)>-1; }).map(function(i){ return TY_DOW[i]; }).join(','):''; }
function tyDaysLabel(t){ return (t.days||[]).length?tyDaysStr(t.days).replace(/,/g,', ')+' only':''; }
function tyIsDay(t,iso){ return !(t.days||[]).length||t.days.indexOf(mrDow(iso))>-1; }
/* Inclusive count of tyag days between a and b (only the chosen weekdays, when set) */
function tyCount(t,a,b){
  if(!a||!b||b<a) return 0;
  if(!(t.days||[]).length) return tySpan(a,b);
  var n=0, d=a, guard=0; while(d<=b&&guard++<40000){ if(tyIsDay(t,d)) n++; d=foodShift(d,1); } return n;
}

/* ── Writes ── */
async function tySave(t,changes,undo){
  Object.assign(t,changes); renderTyag();
  var send=Object.assign({},changes); if(send.days!==undefined) send.days=tyDaysStr(send.days);
  var ok=await postToSheet(Object.assign({sheet:'Tyag',action:'update',sheetId:t.sheetId},send));
  if(!ok){ Object.assign(t,undo); renderTyag(); showToast(LAST_SHEET_ERROR||'Couldn\u2019t save. Try again.','error'); }
  return ok;
}
function tyReadForm(prefix){
  var g=function(id){ var e=document.getElementById(prefix+id); return e?e.value.trim():''; };
  var unit=g('unit')||'days', dur=unit==='lifelong'?0:parseInt(g('dur'),10);
  var days=[]; for(var i=0;i<7;i++){ var c=document.getElementById(prefix+'dw'+i); if(c&&c.checked) days.push(i); }
  return {tyag:g('name'),startDate:g('start'),duration:dur,unit:unit,brokenOn:g('broke'),days:days.length===7?[]:days};
}
function tyCheck(v,isEdit){
  if(!v.tyag) return 'Write what you\u2019re giving up.';
  if(v.unit!=='lifelong'&&!(v.duration>0)) return 'Set how long, or choose lifelong.';
  if(v.brokenOn){
    if(!v.startDate) return 'Add the start date before a broken-on date.';
    if(v.brokenOn<v.startDate) return 'The broken-on date can\u2019t be before the start date.';
    if(v.brokenOn>isoToday()) return 'The broken-on date can\u2019t be in the future.';
  }
  return '';
}
async function addTyag(prefill){
  if(!tyLoaded||tyUnsupported) return;
  var v=prefill||tyReadForm('ty-new-'), err=tyCheck(v);
  if(err){ showToast(err,'error'); return; }
  if(tyagList.some(function(t){ return t.tyag.toLowerCase()===v.tyag.toLowerCase() && (tyStatus(t)==='wip'||tyStatus(t)==='todo'); })){
    showToast('\u201c'+v.tyag+'\u201d is already on your list.','error'); return;
  }
  var t={sheetId:'ty'+Date.now()+Math.floor(Math.random()*1000),tyag:v.tyag,startDate:v.startDate,duration:v.duration,unit:v.unit,
    endDate:tyEnd(v.startDate,v.duration,v.unit),brokenOn:'',days:(v.days||[]).slice()};
  tyagList.push(t); tyAdding=false; renderTyag();
  var ok=await postToSheet({sheet:'Tyag',sheetId:t.sheetId,tyag:t.tyag,startDate:t.startDate,duration:t.duration,unit:t.unit,endDate:t.endDate,days:tyDaysStr(t.days)});
  if(!ok){ tyagList=tyagList.filter(function(x){ return x!==t; }); renderTyag(); showToast('Couldn\u2019t add it. Try again.','error'); return; }
  showToast(t.startDate&&t.startDate<=isoToday()?'Tyag started \u2713':'Added to your tyag list \u2713','success');
}
function quickTyag(name){
  var s=document.getElementById('ty-new-name'); tyAdding=true; renderTyag();
  var n=document.getElementById('ty-new-name'); if(n){ n.value=name; document.getElementById('ty-new-dur').focus(); }
}
/* Today's routine: tyags set for particular weekdays that apply on the chosen day (every-day tyags are left out).
   A day counts as kept unless it was marked broken; "Broke it" records that day as the break (Undo clears it). */
function rtTyagFor(d){
  return (tyagList||[]).filter(function(t){
    if(!(t.days||[]).length||!t.startDate||t.startDate>d) return false;
    if(t.unit!=='lifelong'&&t.endDate&&t.endDate<d) return false;
    if(t.brokenOn&&t.brokenOn<d) return false;
    return tyIsDay(t,d);
  });
}
function renderRoutineTyag(){
  var box=document.getElementById('rt-tyag'); if(!box) return;
  var d=selDate||isoToday(), today=isoToday(), list=rtTyagFor(d);
  if(!list.length){ box.innerHTML=''; box.hidden=true; return; }
  box.hidden=false;
  box.innerHTML='<div class="rt-ty-h">\ud83d\ude4f '+(d===today?'Tyag today':'Tyag on '+escH(fmtDayLabel(d)))+'</div>'+list.map(function(t){
    var n=tyCount(t,t.startDate,d), tot=t.unit==='lifelong'?0:tyCount(t,t.startDate,t.endDate);
    var broke=t.brokenOn===d, future=d>today;
    var sub=escH(tyDaysLabel(t))+' \u00b7 tyag day '+n+(tot?' of '+tot:'');
    var act=broke?'<span class="rt-ty-st no">Broke it</span><button type="button" class="rt-ty-b" onclick="rtTyagUndo(\''+t.sheetId+'\')">Undo</button>'
      :future?'<span class="rt-ty-st up">Coming up</span>'
      :'<span class="rt-ty-st yes">\u2713 Kept</span><button type="button" class="rt-ty-b brk" onclick="rtTyagBreak(\''+t.sheetId+'\')" aria-label="I broke '+escH(t.tyag)+' on this day">Broke it</button>';
    return '<div class="rt-row rt-ty'+(broke?' missed':'')+'"><span class="rt-grip" aria-hidden="true"></span><div class="rt-time">\ud83d\ude4f</div>'+
      '<div class="rt-hab"><b>'+escH(t.tyag)+'</b><span class="rt-ty-sub">'+sub+'</span></div><div class="rt-acts rt-ty-acts">'+act+'</div></div>';
  }).join('');
}
async function rtTyagBreak(id){
  var t=tyagList.find(function(x){ return x.sheetId===id; }); if(!t) return;
  var d=selDate||isoToday();
  if(!confirm('Mark "'+t.tyag+'" as broken on '+fmtDayLabel(d)+'?')) return;
  var ok=await tySave(t,{brokenOn:d},{brokenOn:''});
  if(ok){ var kd=tyCount(t,t.startDate,d)-1; showToast('Noted. Kept for '+kd+' tyag day'+(kd!==1?'s':'')+' before it broke.',''); }
}
async function rtTyagUndo(id){
  var t=tyagList.find(function(x){ return x.sheetId===id; }); if(!t) return;
  var ok=await tySave(t,{brokenOn:''},{brokenOn:t.brokenOn});
  if(ok) showToast('Undone \u2713','success');
}
async function startTyagToday(id){
  var t=tyagList.find(function(x){ return x.sheetId===id; }); if(!t) return;
  var s=isoToday();
  await tySave(t,{startDate:s,endDate:tyEnd(s,t.duration,t.unit)},{startDate:t.startDate,endDate:t.endDate});
}
async function saveTyagBreak(id){
  var t=tyagList.find(function(x){ return x.sheetId===id; }); if(!t) return;
  var d=(document.getElementById('ty-brk-'+id)||{}).value||'';
  var err=tyCheck({tyag:t.tyag,startDate:t.startDate,duration:t.duration||1,unit:t.unit,brokenOn:d});
  if(!d) err='Pick the day it broke.';
  if(err){ showToast(err,'error'); return; }
  tyBreakId='';
  var ok=await tySave(t,{brokenOn:d},{brokenOn:''});
  var kd=tyCount(t,t.startDate,d);
  if(ok) showToast('Noted. Kept for '+kd+' '+((t.days||[]).length?'tyag ':'')+'day'+(kd!==1?'s':'')+' before it broke.','');
}
async function saveTyagEdit(id){
  var t=tyagList.find(function(x){ return x.sheetId===id; }); if(!t) return;
  var v=tyReadForm('ty-ed-'), err=tyCheck(v,true);
  if(err){ showToast(err,'error'); return; }
  var ch={tyag:v.tyag,startDate:v.startDate,duration:v.duration,unit:v.unit,endDate:tyEnd(v.startDate,v.duration,v.unit),brokenOn:v.brokenOn,days:v.days};
  var undo={}; Object.keys(ch).forEach(function(k){ undo[k]=t[k]; });
  tyEditId='';
  await tySave(t,ch,undo);
}
async function retryTyag(id){
  var t=tyagList.find(function(x){ return x.sheetId===id; }); if(!t) return;
  if(!confirm('Start \u201c'+t.tyag+'\u201d again from today ('+(tyDurLabel(t)||'same duration')+')?\n\nThis attempt stays in your list as a record.')) return;
  await addTyag({tyag:t.tyag,startDate:isoToday(),duration:t.duration,unit:t.unit,brokenOn:'',days:(t.days||[]).slice()});
}
async function deleteTyag(id){
  var t=tyagList.find(function(x){ return x.sheetId===id; }); if(!t) return;
  if(!confirm('Delete \u201c'+t.tyag+'\u201d from your tyag list?')) return;
  tyagList=tyagList.filter(function(x){ return x!==t; }); renderTyag();
  var ok=await postToSheet({sheet:'Tyag',action:'delete',sheetId:id});
  if(!ok){ tyagList.push(t); renderTyag(); showToast('Couldn\u2019t delete it. Try again.','error'); }
}
function setTyFilter(f){ tyFilter=f; renderTyag(); var b=document.querySelector('.ty-chip[data-f="'+f+'"]'); if(b) b.focus(); }
function openTyBreak(id){ tyBreakId=id; tyEditId=''; renderTyag(); var i=document.getElementById('ty-brk-'+id); if(i) i.focus(); }
function openTyEdit(id){ tyEditId=id; tyBreakId=''; renderTyag(); var i=document.getElementById('ty-ed-name'); if(i) i.focus(); }
function tyUnitChange(prefix){
  var u=document.getElementById(prefix+'unit'), d=document.getElementById(prefix+'dur');
  if(u&&d){ d.disabled=u.value==='lifelong'; if(d.disabled) d.value=''; }
}

/* ── Rendering ── */
function tyFormHTML(prefix,v,showBroke){
  var today=isoToday(), lifelong=v.unit==='lifelong';
  return '<div class="ty-form">'+
    '<label class="ty-f ty-f-name"><span>Tyag</span><input class="sin" id="'+prefix+'name" type="text" value="'+escH(v.tyag||'')+'" placeholder="e.g. No outside food"></label>'+
    '<label class="ty-f"><span>Start date</span><input class="sin" id="'+prefix+'start" type="date" value="'+escH(v.startDate||'')+'"></label>'+
    '<label class="ty-f ty-f-dur"><span>Duration</span><span class="ty-dur">'+
      '<input class="sin" id="'+prefix+'dur" type="number" min="1" inputmode="numeric" value="'+(lifelong?'':(v.duration||''))+'"'+(lifelong?' disabled':'')+' placeholder="30">'+
      '<select class="sin" id="'+prefix+'unit" onchange="tyUnitChange(\''+prefix+'\')">'+TY_UNITS.map(function(u){
        return '<option value="'+u[0]+'"'+((v.unit||'days')===u[0]?' selected':'')+'>'+u[1]+'</option>'; }).join('')+'</select></span></label>'+
    '<fieldset class="ty-f ty-f-days"><legend>Which days? <small>(none ticked = every day)</small></legend><div class="ty-dows">'+
      TY_DOW_ORDER.map(function(i){ var on=(v.days||[]).indexOf(i)>-1;
        return '<label class="ty-dow"><input type="checkbox" id="'+prefix+'dw'+i+'"'+(on?' checked':'')+'><span>'+TY_DOW[i]+'</span></label>'; }).join('')+'</div></fieldset>'+
    (showBroke?'<label class="ty-f"><span>Broken on <small>(leave empty if not)</small></span><input class="sin" id="'+prefix+'broke" type="date" max="'+today+'" value="'+escH(v.brokenOn||'')+'"></label>':'')+
  '</div>';
}
/* Repeat attempts of the same tyag (same name) show as one row: the current or latest
   attempt, with the earlier attempts and their broken dates one tap away. */
var tyHistOpen={};
function tyKey(t){ return String(t.tyag||'').trim().toLowerCase(); }
function tyGroups(){
  var by={}, out=[];
  tyagList.forEach(function(t){ var k=tyKey(t); (by[k]=by[k]||[]).push(t); });
  Object.keys(by).forEach(function(k){
    var all=by[k].slice().sort(function(a,b){ return (b.startDate||'9999').localeCompare(a.startDate||'9999'); });
    var live=all.filter(function(t){ var s=tyStatus(t); return s==='wip'||s==='todo'; });
    var head=live[0]||all[0];
    head._attempts=all; out.push(head);
  });
  return out;
}
function tyToggleHist(k){ tyHistOpen[k]=!tyHistOpen[k]; renderTyag(); }
function tyHistHTML(t){
  var all=t._attempts||[t]; if(all.length<2) return '';
  var nb=all.filter(function(x){ return x.brokenOn; }).length, k=tyKey(t), open=!!tyHistOpen[k];
  var lbl=nb?'Broken '+nb+' time'+(nb!==1?'s':'')+' \u00b7 '+all.length+' attempts':all.length+' attempts';
  var list=open?'<ol class="ty-hist">'+all.map(function(x,i){
    var s=tyStatus(x), d;
    if(s==='broken'){ var kept=tyCount(x,x.startDate,x.brokenOn); d='<span class="ty-hb">Broken '+feedDate(x.brokenOn)+'</span> \u00b7 kept '+kept+' day'+(kept!==1?'s':''); }
    else if(s==='wip') d='<span class="ty-hw">Going now</span> \u00b7 day '+tyCount(x,x.startDate,isoToday());
    else if(s==='done') d='<span class="ty-hd">Completed '+feedDate(x.endDate)+'</span>';
    else d='Not started';
    return '<li><span class="ty-hn">#'+(all.length-i)+'</span><span class="ty-hx">Started '+(x.startDate?feedDate(x.startDate):'\u2014')+' \u00b7 '+d+'</span>'+
      (x!==t?'<button type="button" class="rt-mini del" aria-label="Delete this attempt" title="Delete this attempt" onclick="deleteTyag(\''+x.sheetId+'\')">\u00d7</button>':'')+'</li>';
  }).join('')+'</ol>':'';
  return '<button type="button" class="ty-histbtn" data-k="'+escH(k)+'" aria-expanded="'+open+'" onclick="tyToggleHist(this.getAttribute(\'data-k\'))">'+
    '<span class="ty-hcar">\u25b8</span> '+lbl+'</button>'+list;
}

function tyRowHTML(t){
  var st=tyStatus(t), lab=TY_STATUS[st], today=isoToday(), id=t.sheetId, dur=tyDurLabel(t), meta='', bar='';
  var wk=(t.days||[]).length, dl=tyDaysLabel(t), tdw=wk?' tyag day':' day';
  if(st==='wip'){
    var day=tyCount(t,t.startDate,today), todayIs=tyIsDay(t,today);
    if(t.unit==='lifelong') meta=(wk?'Tyag day ':'Day ')+day+' \u00b7 lifelong \u00b7 since '+feedDate(t.startDate);
    else{
      var tot=tyCount(t,t.startDate,t.endDate), left=tot-day;
      meta=(wk?'Tyag day ':'Day ')+day+' of '+tot+' \u00b7 '+(left?left+tdw+(left!==1?'s':'')+' to go, ends '+feedDate(t.endDate):'last'+tdw+' today');
      bar='<div class="ty-bar" aria-hidden="true"><span style="width:'+(tot?Math.min(100,day/tot*100):100)+'%"></span></div>';
    }
    if(wk) meta+='<span class="ty-today '+(todayIs?'on':'off')+'">'+(todayIs?'Today is a tyag day':'Free day today')+'</span>';
  }else if(st==='todo') meta=(t.startDate?'Starts '+feedDate(t.startDate):'No start date yet')+(dur?' \u00b7 '+dur:'');
  else if(st==='done') meta='Completed '+feedDate(t.endDate)+' \u00b7 '+dur+' from '+feedDate(t.startDate);
  else{ var kept=tyCount(t,t.startDate,t.brokenOn); meta='Broken on '+feedDate(t.brokenOn)+' \u00b7 kept '+kept+tdw+(kept!==1?'s':'')+(dur?' of '+dur:''); }
  if(dl) meta='<span class="ty-dl">\ud83d\udcc5 '+escH(dl)+'</span> \u00b7 '+meta;

  var acts='';
  if(st==='wip') acts+='<button type="button" class="btn ty-brk-btn" onclick="openTyBreak(\''+id+'\')">Mark broken</button>';
  if(st==='todo') acts+='<button type="button" class="btn gold" onclick="startTyagToday(\''+id+'\')">Start today</button>';
  if(st==='broken') acts+='<button type="button" class="btn" onclick="retryTyag(\''+id+'\')">\u21ba Start again</button>';
  acts+='<button type="button" class="rt-mini" aria-label="Edit '+escH(t.tyag)+'" title="Edit" onclick="openTyEdit(\''+id+'\')">\u270e</button>'+
        '<button type="button" class="rt-mini del" aria-label="Delete '+escH(t.tyag)+'" title="Delete" onclick="deleteTyag(\''+id+'\')">\u00d7</button>';

  var extra='';
  if(tyEditId===id){
    extra='<div class="ty-inline">'+tyFormHTML('ty-ed-',t,true)+
      '<div class="ty-foot"><button type="button" class="btn" onclick="tyEditId=\'\';renderTyag()">Cancel</button>'+
      '<button type="button" class="btn gold" onclick="saveTyagEdit(\''+id+'\')">Save</button></div></div>';
  }else if(tyBreakId===id){
    extra='<div class="ty-inline ty-inline-brk"><label class="ty-f"><span>When did it break?</span>'+
      '<input class="sin" id="ty-brk-'+id+'" type="date" min="'+t.startDate+'" max="'+today+'" value="'+today+'"></label>'+
      '<div class="ty-foot"><button type="button" class="btn" onclick="tyBreakId=\'\';renderTyag()">Cancel</button>'+
      '<button type="button" class="btn ty-brk-save" onclick="saveTyagBreak(\''+id+'\')">Save broken date</button></div></div>';
  }
  return '<li class="ty-row ty-'+st+'">'+
    '<div class="ty-main">'+ptTile(t.tyag,'',{size:'sm'})+
      '<div class="ty-txt"><div class="ty-name">'+escH(t.tyag)+'<span class="ty-badge" style="--tc:'+lab[1]+'">'+lab[0]+'</span></div>'+
      '<div class="ty-meta">'+meta+'</div>'+bar+tyHistHTML(t)+'</div>'+
      '<div class="ty-acts">'+acts+'</div></div>'+extra+'</li>';
}
function renderTyag(){
  try{ renderRoutineTyag(); }catch(e){}
  var box=document.getElementById('ty-body'); if(!box) return;
  var badge=document.getElementById('badge-tyag');
  if(tyUnsupported){ box.innerHTML='<div class="fd-note">Tyag needs the updated <b>Code.gs</b>. Deploy it (Manage deployments \u2192 New version), then reload.</div>'; return; }
  if(!tyLoaded){ box.innerHTML='<div class="fd-note">'+(tyFailed?'Couldn\u2019t load. Reload the page to try again.':'Loading\u2026')+'</div>'; return; }

  var order={wip:0,todo:1,broken:2,done:3}, counts={wip:0,todo:0,done:0,broken:0};
  var groups=tyGroups();
  groups.forEach(function(t){ counts[tyStatus(t)]++; });
  if(badge) badge.textContent=counts.wip?counts.wip+' WIP':'';
  var list=groups.filter(function(t){ return tyFilter==='all'||tyStatus(t)===tyFilter; }).sort(function(a,b){
    var sa=order[tyStatus(a)], sb=order[tyStatus(b)]; if(sa!==sb) return sa-sb;
    return (b.startDate||'9999').localeCompare(a.startDate||'9999');
  });

  var chips=tyagList.length?'<div class="ty-chips" role="group" aria-label="Filter by status">'+
    [['all','All',groups.length],['wip','WIP',counts.wip],['todo','Yet to start',counts.todo],['done','Completed',counts.done],['broken','Broken',counts.broken]].map(function(c){
      return '<button type="button" class="ty-chip'+(tyFilter===c[0]?' on':'')+'" data-f="'+c[0]+'" aria-pressed="'+(tyFilter===c[0])+'" onclick="setTyFilter(\''+c[0]+'\')">'+c[1]+' <span>'+c[2]+'</span></button>';
    }).join('')+'</div>':'';

  var rows=list.length?'<ul class="ty-list">'+list.map(tyRowHTML).join('')+'</ul>'
    :'<div class="fd-note">'+(tyagList.length?'Nothing here with this status.':'List what you want to give up and for how long. Leave the start date empty for ones you plan to start later.')+'</div>';

  // Quick add from your routine's "Tyag" habits that aren't on the list yet
  var have=tyagList.map(function(t){ return t.tyag.toLowerCase(); }), seen={};
  var sugg=(typeof habitMaster!=='undefined'?habitMaster:[]).filter(function(h){
    var k=String(h.habit||'').trim().toLowerCase();
    if(!k||seen[k]||have.indexOf(k)>-1||String(h.time||'').trim().toLowerCase()!=='tyag') return false;
    seen[k]=1; return true;
  }).map(function(h){ return h.habit.trim(); });

  var add=tyAdding
    ? '<div class="ty-inline ty-add">'+tyFormHTML('ty-new-',{startDate:isoToday(),duration:30,unit:'days',days:[]},false)+
        '<div class="ty-foot"><button type="button" class="btn" onclick="tyAdding=false;renderTyag()">Cancel</button>'+
        '<button type="button" class="btn gold" onclick="addTyag()">Add tyag</button></div></div>'
    : '<button type="button" class="btn gold ty-addbtn" onclick="tyAdding=true;renderTyag();document.getElementById(\'ty-new-name\').focus()">+ Add a tyag</button>'+
      (sugg.length?'<div class="fd-quick"><span class="fd-quick-l">From your routine</span>'+sugg.map(function(n){
        return '<button type="button" class="fd-chip" onclick="quickTyag('+jsArg(n)+')">+ '+escH(n)+'</button>'; }).join('')+'</div>':'');

  box.innerHTML=chips+rows+add;
}

/* ═══════════════════════════════════════════════════
   MASTER LIST — everything I want to do, prioritised.
   Sheet: MasterList. Priority groups Now / Next / Later / Someday;
   ↑ ↓ reorder within a group; one 'reorder' write saves all positions.
═══════════════════════════════════════════════════ */
var mlList=[];               // [{sheetId,item,priority,order,notes,status,addedOn,doneOn}]
var mlLoaded=false, mlUnsupported=false, mlFailed=false;
var mlNewPri='personal', mlEditId='', mlDoneOpen=false;   // mlNewPri = the tab you're on
var ML_PRIS=[['personal','Personal','#C9A84C'],['others','Others','#7fb3d5'],['plan','To be planned','#6bbf8e']];
function mlPriOk(p){ var x=String(p||'').toLowerCase(); return x==='others'?'others':(x==='plan'||x==='to be planned')?'plan':'personal'; }   // old Now/Next/Later/Someday → Personal

function replaceMlFromSheet(rows){
  mlLoaded=true; mlUnsupported=false; mlFailed=false;
  mlList=(rows||[]).map(function(r){ return {sheetId:r.sheetId,item:r.item||'',priority:mlPriOk(r.priority),order:Number(r.order)||0,
    notes:r.notes||'',status:r.status==='done'?'done':'open',addedOn:r.addedOn||'',doneOn:r.doneOn||''}; });
  renderMasterList();
}
/* Core payload came from an older (or still-cached) Code.gs: ask for the list on its own before giving up */
async function loadMlDirect(){
  if(mlLoaded) return;
  var r=await sheetFetch(WORKER_URL+'?action=getAllMasterList',null,20000);
  if(r&&r.status==='ok'&&Array.isArray(r.masterList)){ replaceMlFromSheet(r.masterList); return; }
  if(!mlLoaded){ mlUnsupported=true; renderMasterList(); }
}
function markMlFailed(){ if(mlLoaded||mlUnsupported) return; mlFailed=true; renderMasterList(); }

function mlFind(id){ return mlList.find(function(x){ return x.sheetId===id; }); }
function mlGroup(p){ return mlList.filter(function(x){ return x.status==='open'&&x.priority===p; }).sort(function(a,b){ return a.order-b.order; }); }
function mlSaveOrder(){
  var items=[];
  ML_PRIS.forEach(function(p){ mlGroup(p[0]).forEach(function(x,i){ x.order=i; items.push([x.sheetId,x.priority,i]); }); });
  queueSave('ml-order',{sheet:'MasterList',action:'reorder',items:JSON.stringify(items)});
}

function setMlNewPri(p){ mlNewPri=mlPriOk(p); mlEditId=''; renderMasterList();
  var b=document.querySelector('#ml-body .ml-tab[data-p="'+mlNewPri+'"]'); if(b) b.focus(); }

async function addMl(){
  var inp=document.getElementById('ml-new'); var v=inp?inp.value.trim():'';
  if(!v){ if(inp) inp.focus(); showToast('Write what you want to do.','error'); return; }
  if(mlList.some(function(x){ return x.status==='open'&&x.item.toLowerCase()===v.toLowerCase(); })){ showToast('“'+v+'” is already on your list.','error'); return; }
  var g=mlGroup(mlNewPri);
  var x={sheetId:'ml'+Date.now()+Math.floor(Math.random()*1000),item:v,priority:mlNewPri,order:g.length?g[g.length-1].order+1:0,
    notes:'',status:'open',addedOn:isoToday(),doneOn:''};
  mlList.push(x); renderMasterList();
  var ni=document.getElementById('ml-new'); if(ni) ni.focus();
  var ok=await postToSheet({sheet:'MasterList',sheetId:x.sheetId,item:x.item,priority:x.priority,order:x.order,notes:'',addedOn:x.addedOn});
  if(!ok){ mlList=mlList.filter(function(y){ return y!==x; }); renderMasterList(); showToast(LAST_SHEET_ERROR||'Couldn’t add it. Try again.','error'); return; }
  showToast('Added to '+ML_PRIS.filter(function(p){ return p[0]===x.priority; })[0][1]+' ✓','success');
}

async function mlUpdate(x,changes,undo){
  Object.assign(x,changes); renderMasterList();
  var ok=await postToSheet(Object.assign({sheet:'MasterList',action:'update',sheetId:x.sheetId},changes));
  if(!ok){ Object.assign(x,undo); renderMasterList(); showToast(LAST_SHEET_ERROR||'Couldn’t save. Try again.','error'); }
  return ok;
}
function toggleMlDone(id){
  var x=mlFind(id); if(!x) return;
  if(x.status==='open'){
    mlUpdate(x,{status:'done',doneOn:isoToday()},{status:'open',doneOn:''});
    showToast('Done ✓','success');
  } else {
    var g=mlGroup(x.priority);
    mlUpdate(x,{status:'open',doneOn:'',order:g.length?g[g.length-1].order+1:0},{status:'done',doneOn:x.doneOn,order:x.order});
  }
}
function setMlPri(id,p){
  var x=mlFind(id); if(!x) return; p=mlPriOk(p); if(p===x.priority) return;
  var g=mlGroup(p); x.priority=p; x.order=g.length?g[g.length-1].order+1:0;
  renderMasterList(); mlSaveOrder();
}
function moveMl(id,dir){
  var x=mlFind(id); if(!x) return;
  var g=mlGroup(x.priority), i=g.indexOf(x), k=i+dir;
  if(k<0||k>=g.length) return;
  g.splice(i,1); g.splice(k,0,x); g.forEach(function(y,n){ y.order=n; });
  renderMasterList(); mlSaveOrder();
  var b=document.querySelector('#ml-body .ml-row[data-id="'+id+'"] .ml-mv'+(dir<0?'-up':'-dn'));
  if(b&&!b.disabled) b.focus();
}
function editMl(id){ mlEditId=id; renderMasterList(); var t=document.getElementById('ml-ed-item'); if(t){ t.focus(); t.select(); } }
async function saveMlEdit(id){
  var x=mlFind(id); if(!x) return;
  var item=(document.getElementById('ml-ed-item')||{}).value||''; item=item.trim();
  var notes=((document.getElementById('ml-ed-notes')||{}).value||'').trim();
  if(!item){ showToast('The item can’t be empty.','error'); return; }
  mlEditId='';
  if(item===x.item&&notes===x.notes){ renderMasterList(); return; }
  if(await mlUpdate(x,{item:item,notes:notes},{item:x.item,notes:x.notes})) showToast('Saved ✓','success');
}
async function deleteMl(id){
  var x=mlFind(id); if(!x) return;
  if(!confirm('Delete “'+x.item+'” from your master list?')) return;
  mlList=mlList.filter(function(y){ return y!==x; }); renderMasterList();
  var ok=await postToSheet({sheet:'MasterList',action:'delete',sheetId:x.sheetId});
  if(!ok){ mlList.push(x); renderMasterList(); showToast(LAST_SHEET_ERROR||'Couldn’t delete it. Try again.','error'); }
}

function mlRowHTML(x,i,n){
  var id=x.sheetId, done=x.status==='done';
  if(mlEditId===id) return '<li class="ml-row ml-editing" data-id="'+id+'"><div class="ml-ed">'+
    '<label class="ty-f"><span>Item</span><input class="sin" id="ml-ed-item" type="text" maxlength="200" value="'+escH(x.item)+'" onkeydown="if(event.key===\'Enter\')saveMlEdit(\''+id+'\');if(event.key===\'Escape\'){mlEditId=\'\';renderMasterList();}"></label>'+
    '<label class="ty-f"><span>Notes <small>(optional)</small></span><textarea class="sin" id="ml-ed-notes" rows="2" placeholder="Why it matters, first step, deadline…">'+escH(x.notes)+'</textarea></label>'+
    '<div class="ty-foot"><button type="button" class="btn" onclick="mlEditId=\'\';renderMasterList()">Cancel</button>'+
    '<button type="button" class="btn gold" onclick="saveMlEdit(\''+id+'\')">Save</button></div></div></li>';
  var acts=done
    ? '<span class="ml-when">'+(x.doneOn?fmtShortDate(x.doneOn):'')+'</span>'
    : '<select class="ml-pri-sel" aria-label="List for '+escH(x.item)+'" title="Move to the other list" onchange="setMlPri(\''+id+'\',this.value)">'+
        ML_PRIS.map(function(p){ return '<option value="'+p[0]+'"'+(p[0]===x.priority?' selected':'')+'>'+p[1]+'</option>'; }).join('')+'</select>'+
      '<button type="button" class="rt-mini ml-mv-up" aria-label="Move up" title="Move up"'+(i===0?' disabled':'')+' onclick="moveMl(\''+id+'\',-1)">↑</button>'+
      '<button type="button" class="rt-mini ml-mv-dn" aria-label="Move down" title="Move down"'+(i===n-1?' disabled':'')+' onclick="moveMl(\''+id+'\',1)">↓</button>'+
      '<button type="button" class="rt-mini" aria-label="Edit '+escH(x.item)+'" title="Edit" onclick="editMl(\''+id+'\')">✎</button>';
  acts+='<button type="button" class="rt-mini del" aria-label="Delete '+escH(x.item)+'" title="Delete" onclick="deleteMl(\''+id+'\')">×</button>';
  return '<li class="ml-row'+(done?' ml-isdone':'')+'" data-id="'+id+'">'+
    '<button type="button" class="ml-chk'+(done?' on':'')+'" role="checkbox" aria-checked="'+done+'" aria-label="'+(done?'Mark not done: ':'Mark done: ')+escH(x.item)+'" onclick="toggleMlDone(\''+id+'\')">'+(done?'✓':'')+'</button>'+
    '<div class="ml-txt"><div class="ml-item">'+escH(x.item)+'</div>'+(x.notes?'<div class="ml-note">'+escH(x.notes)+'</div>':'')+'</div>'+
    '<div class="ml-acts">'+acts+'</div></li>';
}
function fmtShortDate(iso){ var p=String(iso).split('-'); if(p.length<3) return iso;
  return Number(p[2])+' '+['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][Number(p[1])-1]; }

function renderMasterList(){
  var box=document.getElementById('ml-body'); if(!box) return;
  var badge=document.getElementById('badge-mlist');
  if(mlUnsupported){ box.innerHTML='<div class="fd-note">Master list needs the updated <b>Code.gs</b>. Deploy it (Manage deployments → New version), then reload.</div>'; if(badge) badge.textContent=''; return; }
  if(!mlLoaded){ box.innerHTML='<div class="fd-note">'+(mlFailed?'Couldn’t load. Reload the page to try again.':'Loading…')+'</div>'; return; }

  var tab=mlNewPri, tabInfo=ML_PRIS.filter(function(p){ return p[0]===tab; })[0];
  var cnt={}; ML_PRIS.forEach(function(p){ cnt[p[0]]=mlGroup(p[0]).length; });
  if(badge) badge.textContent=ML_PRIS.map(function(p){ return cnt[p[0]]+' '+p[1].toLowerCase(); }).join(' \u00b7 ');
  var done=mlList.filter(function(x){ return x.status==='done'&&x.priority===tab; }).sort(function(a,b){ return (b.doneOn||'').localeCompare(a.doneOn||''); });

  var tabs='<div class="ml-tabs" role="tablist" aria-label="Master list">'+ML_PRIS.map(function(p){ var on=p[0]===tab;
      return '<button type="button" role="tab" class="ml-tab'+(on?' on':'')+'" data-p="'+p[0]+'" style="--pc:'+p[2]+'" aria-selected="'+on+'" onclick="setMlNewPri(\''+p[0]+'\')">'+
        (p[0]==='personal'?'\uD83D\uDE4B ':p[0]==='plan'?'\uD83C\uDF31 ':'\uD83E\uDD1D ')+p[1]+' <span class="ml-ct">'+cnt[p[0]]+'</span></button>'; }).join('')+'</div>';
  var add='<div class="ml-add"><input class="sin" id="ml-new" type="text" maxlength="200" placeholder="'+(tab==='plan'?'An improvement I want to make in myself\u2026 (e.g. Stop checking mails after 9 PM)':tab==='others'?'Something I need to do for someone\u2026 (e.g. Send Dad the insurance papers)':'Something I want to do\u2026')+'" onkeydown="if(event.key===\'Enter\')addMl()">'+
    '<button type="button" class="btn gold" onclick="addMl()">Add</button></div>';

  var g=mlGroup(tab);
  var groups=g.length?'<div class="ml-grp" style="--pc:'+tabInfo[2]+'"><ul class="ml-list">'+g.map(function(x,i){ return mlRowHTML(x,i,g.length); }).join('')+'</ul></div>'
    :'<div class="fd-note">'+(done.length?'Everything here is done. Add what\u2019s next.':tab==='plan'?'Improvements you want to make in yourself. Park them here, then plan them one at a time.':tab==='others'?'Things you\u2019ve promised or need to do for family, friends or colleagues. Add who it\u2019s for in the notes (\u270e).':'Everything you want to do for yourself, big or small. Reorder with \u2191 \u2193 so the most important is on top.')+'</div>';

  var doneHTML=done.length?'<details class="ml-done"'+(mlDoneOpen?' open':'')+' ontoggle="mlDoneOpen=this.open"><summary>Done <span class="ml-ct">'+done.length+'</span></summary>'+
    '<ul class="ml-list">'+done.map(function(x,i){ return mlRowHTML(x,i,done.length); }).join('')+'</ul></details>':'';

  box.innerHTML=tabs+add+groups+doneHTML;
}

/* ═══════════════════════════════════════════════════
   FOOD TRACKER — same layout as the Food sheet: one row per day,
   one column per food type; a cell = what I ate, blank = avoided.
   Weeks counted from the start date; a week row shows % of days clean.
═══════════════════════════════════════════════════ */
var fgHeads=[], fgRows={}, fgStart='';
var fgLoaded=false, fgUnsupported=false, fgFailed=false;
var fgOpen={}, fgNewFor='', fgAddingCat=false, fgEditStart=false;

function replaceFoodGridFromSheet(g){
  if(!g||!Array.isArray(g.headers)) return;
  fgLoaded=true; fgUnsupported=false; fgFailed=false;
  fgHeads=g.headers.slice(); fgStart=g.start||''; fgRows={};
  (g.rows||[]).forEach(function(r){ fgRows[r.date]=Object.assign({},r.v||{}); });
  Object.keys(_sqPending).forEach(function(k){            // unsaved edits win
    if(k.indexOf('fg:')!==0) return; var p=_sqPending[k].p; (fgRows[p.date]=fgRows[p.date]||{})[p.cat]=p.value; });
  renderFoodGrid();
}
async function loadFoodGridDirect(){
  if(fgLoaded) return;
  var r=await sheetFetch(WORKER_URL+'?action=getFoodGrid',null,20000);
  if(r&&r.status==='ok'&&r.foodGrid){ replaceFoodGridFromSheet(r.foodGrid); return; }
  if(!fgLoaded){ fgUnsupported=true; renderFoodGrid(); }
}
function markFoodGridFailed(){ if(fgLoaded||fgUnsupported) return; fgFailed=true; renderFoodGrid(); }

function fgVal(d,c){ var r=fgRows[d]; return r&&r[c]?String(r[c]):''; }
/* A cell is "Followed" (green, a success), something eaten (a slip), or blank */
var FG_OK='Followed';
function fgIsOk(v){ return /^followed$/i.test(String(v||'').trim()); }
function fgSlip(d,c){ var v=fgVal(d,c); return !!v&&!fgIsOk(v); }
function fgSlips(d){ return fgHeads.filter(function(c){ return fgSlip(d,c); }).length; }
function fgAllOk(d){ return fgHeads.length>0&&fgHeads.every(function(c){ return fgIsOk(fgVal(d,c)); }); }
function fgFirstDate(){ var ks=Object.keys(fgRows).filter(function(d){ return Object.keys(fgRows[d]||{}).length>0; }).sort(); return ks[0]||''; }
function fgStartDate(){ return fgStart||fgFirstDate()||isoToday(); }
function fgDays(){ var out=[], d=fgStartDate(), t=isoToday(), n=0; while(d<=t&&n<4000){ out.push(d); d=foodShift(d,1); n++; } return out; }
/* A day counts once it's over; today counts early if something was eaten, or every column is marked Followed */
function fgCounts(d){ return d<isoToday()||fgSlips(d)>0||fgAllOk(d); }
function fgFmt(d,opt){ var x=parseISO(d); return x.toLocaleDateString('en-IN',opt||{day:'numeric',month:'short'}); }
function fgEsc(s){ return escH(s).replace(/'/g,'&#39;'); }

/* Past entries for a column, most used first */
function fgOptions(c){
  var n={};
  Object.keys(fgRows).forEach(function(d){ var v=fgVal(d,c); if(v&&!fgIsOk(v)) n[v]=(n[v]||0)+1; });
  return Object.keys(n).sort(function(a,b){ return n[b]-n[a]||a.localeCompare(b); });
}

function fgSet(d,c,v){
  v=String(v||'').trim();
  (fgRows[d]=fgRows[d]||{})[c]=v; if(!v) delete fgRows[d][c];
  fgNewFor=''; renderFoodGrid();
  queueSave('fg:'+d+':'+c,{sheet:'Food',action:'cell',date:d,cat:c,value:v});
}
function fgPick(el){
  var d=el.getAttribute('data-d'), c=el.getAttribute('data-c'), v=el.value;
  if(v==='__new'){ fgNewFor=d+'|'+c; renderFoodGrid(); var i=document.getElementById('fg-new-in'); if(i) i.focus(); return; }
  fgSet(d,c,v);
}
function fgSaveNew(){
  var i=document.getElementById('fg-new-in'); if(!i) return;
  var d=i.getAttribute('data-d'), c=i.getAttribute('data-c'), v=i.value.trim();
  if(!v){ i.focus(); return; }
  fgSet(d,c,v); showToast('Added “'+v+'”','success');
}
function fgCancelNew(){ fgNewFor=''; renderFoodGrid(); }

async function fgSetStart(v){
  if(!/^\d{4}-\d{2}-\d{2}$/.test(v||'')) return;
  if(v>isoToday()){ showToast('Pick today or an earlier date.','error'); return; }
  var old=fgStart; fgStart=v; fgOpen={}; fgEditStart=false; renderFoodGrid();
  var ok=await postToSheet({sheet:'Food',action:'start',start:v});
  if(!ok){ fgStart=old; renderFoodGrid(); showToast(LAST_SHEET_ERROR||'Couldn’t save the start date.','error'); return; }
  showToast('Tracking from '+fgFmt(v,{day:'numeric',month:'short',year:'numeric'})+' ✓','success');
}
function fgStartFresh(){
  if(!confirm('Start fresh from today?\n\nYour past entries stay in the Sheet. Weeks and percentages will count from today.')) return;
  fgSetStart(isoToday());
}
async function fgAddCat(){
  var i=document.getElementById('fg-cat-in'); var v=i?i.value.trim():'';
  if(!v){ if(i) i.focus(); return; }
  if(fgHeads.some(function(h){ return h.toLowerCase()===v.toLowerCase(); })){ showToast('“'+v+'” is already a column.','error'); return; }
  fgHeads.push(v); fgAddingCat=false; renderFoodGrid();
  var ok=await postToSheet({sheet:'Food',action:'addcat',cat:v});
  if(!ok){ fgHeads=fgHeads.filter(function(h){ return h!==v; }); renderFoodGrid(); showToast(LAST_SHEET_ERROR||'Couldn’t add it.','error'); return; }
  showToast('Added “'+v+'” as a new column ✓','success');
}
function fgToggleWeek(n){ fgOpen[n]=!fgWeekOpen(n); renderFoodGrid();
  var b=document.querySelector('#fg-body .fg-wk-h[data-w="'+n+'"]'); if(b) b.focus(); }
var _fgCurWeek=0;
function fgWeekOpen(n){ return (n in fgOpen)?fgOpen[n]:n===_fgCurWeek; }

var FG_NARROW=!!(window.matchMedia&&matchMedia('(max-width:640px)').matches);
try{ matchMedia('(max-width:640px)').addEventListener('change',function(e){ FG_NARROW=e.matches; try{renderFoodGrid();}catch(x){} try{renderSleepTracker();}catch(x){} }); }catch(e){}
function fgDateHTML(d){ var today=d===isoToday();
  return '<div class="fg-date"><span class="fg-dw">'+fgFmt(d,{weekday:'short'})+'</span> <b>'+fgFmt(d,{day:'numeric'})+'<span class="fg-mo"> '+fgFmt(d,{month:'short'})+'</span></b>'+(today?' <span class="fg-tag">Today</span>':'')+'</div>'; }
function fgCellHTML(d,c){
  var v=fgVal(d,c);
  if(fgNewFor===d+'|'+c) return '<div class="fg-cell fg-newbox" data-l="'+fgEsc(c)+'"><input class="sin" id="fg-new-in" maxlength="60" placeholder="What did you have?" data-d="'+d+'" data-c="'+fgEsc(c)+'" onkeydown="if(event.key===\'Enter\')fgSaveNew();if(event.key===\'Escape\')fgCancelNew()">'+
    '<button type="button" class="rt-mini" title="Save" aria-label="Save" onclick="fgSaveNew()">✓</button><button type="button" class="rt-mini" title="Cancel" aria-label="Cancel" onclick="fgCancelNew()">×</button></div>';
  var ok=fgIsOk(v), opts=fgOptions(c); if(v&&!ok&&opts.indexOf(v)<0) opts.unshift(v);
  return '<div class="fg-cell" data-l="'+fgEsc(c)+'"><select class="fg-sel'+(ok?' ok':v?' had':'')+'" data-d="'+d+'" data-c="'+fgEsc(c)+'" aria-label="'+fgEsc(c)+' on '+fgFmt(d)+'" onchange="fgPick(this)">'+
    '<option value=""'+(v?'':' selected')+'>—</option>'+
    '<option value="'+FG_OK+'"'+(ok?' selected':'')+'>'+(FG_NARROW?'\u2713':'\u2713 Followed')+'</option>'+
    opts.map(function(o){ return '<option value="'+fgEsc(o)+'"'+(o===v?' selected':'')+'>'+escH(o)+'</option>'; }).join('')+
    '<option value="__new">+ Add new…</option></select></div>';
}
function fgDayHTML(d){
  var s=fgSlips(d), today=d===isoToday(), st=!fgCounts(d)?['fg-open','•','Today, still going']:(s?['fg-no','✗',s+' slipped']:['fg-ok','✓','Clean day']);
  return '<div class="fg-row fg-day'+(today?' fg-today':'')+'">'+
    fgDateHTML(d)+
    fgHeads.map(function(c){ return fgCellHTML(d,c); }).join('')+
    '<div class="fg-st '+st[0]+'" title="'+st[2]+'" aria-label="'+st[2]+'">'+st[1]+'</div></div>';
}

function renderFoodGrid(){
  var box=document.getElementById('fg-body'); if(!box) return;
  var badge=document.getElementById('badge-food');
  if(fgUnsupported){ box.innerHTML='<div class="fd-note">The food tracker needs the updated <b>Code.gs</b>. Deploy it (Manage deployments → New version), then reload.</div>'; return; }
  if(!fgLoaded){ box.innerHTML='<div class="fd-note">'+(fgFailed?'Couldn’t load. Reload the page to try again.':'Loading…')+'</div>'; return; }

  var start=fgStartDate(), days=fgDays();
  var weeks=[]; days.forEach(function(d,i){ var w=Math.floor(i/7); (weeks[w]=weeks[w]||[]).push(d); });
  _fgCurWeek=weeks.length;
  var counted=days.filter(fgCounts), clean=counted.filter(function(d){ return !fgSlips(d); });
  var pct=counted.length?Math.round(clean.length/counted.length*100):null;
  var streak=0; for(var k=days.length-1;k>=0;k--){ var d=days[k]; if(!fgCounts(d)) continue; if(fgSlips(d)) break; streak++; }
  if(badge) badge.textContent=pct==null?'':pct+'% clean';

  var cols='150px repeat('+fgHeads.length+',minmax(0,1fr)) 26px';

  var startCtl=fgEditStart
    ? '<input class="sin fg-start-in" type="date" id="fg-start-in" max="'+isoToday()+'" value="'+start+'" onchange="fgSetStart(this.value)" onblur="setTimeout(function(){ if(fgEditStart){ fgEditStart=false; renderFoodGrid(); } },200)">'
    : '<button type="button" class="fg-link" onclick="fgEditStart=true;renderFoodGrid();var i=document.getElementById(\'fg-start-in\');if(i){i.focus();try{i.showPicker()}catch(e){}}" title="Change start date">'+fgFmt(start,{day:'numeric',month:'short',year:'numeric'})+' ✎</button>';
  var top='<div class="fg-top"><div class="fg-since">Tracking since '+startCtl+'</div>'+
    '<button type="button" class="btn fg-fresh" onclick="fgStartFresh()" title="Start counting again from today">↻ Start fresh</button></div>'+
    '<div class="fg-stats">'+
      '<div class="fg-stat"><b>'+(pct==null?'—':pct+'%')+'</b><span>days clean</span></div>'+
      '<div class="fg-stat"><b>'+clean.length+'<small>/'+counted.length+'</small></b><span>clean days</span></div>'+
      '<div class="fg-stat"><b>'+streak+'</b><span>day streak</span></div></div>';

  if(!fgHeads.length){ box.innerHTML=top+'<div class="fd-note">Add a food type to start (e.g. Fried Food).</div>'+fgCatAdd(); return; }

  var head='<div class="fg-row fg-head fg-head-f"><div>Date</div>'+fgHeads.map(function(c){ return '<div title="'+fgEsc(c)+'">'+escH(c)+'</div>'; }).join('')+'<div></div></div>';

  var body=weeks.map(function(wd,i){ return {n:i+1,days:wd}; }).reverse().map(function(w){
    var cnt=w.days.filter(fgCounts), cl=cnt.filter(function(d){ return !fgSlips(d); }).length;
    var p=cnt.length?Math.round(cl/cnt.length*100):null, open=fgWeekOpen(w.n);
    var tone=p==null?'':p>=80?'good':p>=50?'mid':'low';
    var range=fgFmt(w.days[0])+' – '+fgFmt(w.days[w.days.length-1]);
    var perCat=fgHeads.map(function(c){ var n=w.days.filter(function(d){ return fgSlip(d,c); }).length;
      return '<div class="fg-wc'+(n?' had':'')+'" data-l="'+fgEsc(c)+'">'+(n?n+'×':'✓')+'</div>'; }).join('');
    return '<div class="fg-wk'+(open?' open':'')+'">'+
      '<button type="button" class="fg-row fg-wk-h" data-w="'+w.n+'" aria-expanded="'+open+'" onclick="fgToggleWeek('+w.n+')">'+
        '<div class="fg-wl"><div class="fg-wl1"><span class="fg-car">▸</span><b>Week '+w.n+'</b>'+
          '<span class="fg-pct '+tone+'">'+(p==null?'—':p+'%')+'</span></div><div class="fg-wl2">'+range+' · '+cl+'/'+cnt.length+' days clean</div></div>'+
        perCat+'<div></div></button>'+
      (open?'<div class="fg-days">'+w.days.map(fgDayHTML).join('')+'</div>':'')+'</div>';
  }).join('');

  box.innerHTML=top+'<div class="fg-grid" style="--fgcols:'+cols+';--fgcols-m:34px repeat('+fgHeads.length+',minmax(0,1fr)) 16px">'+head+body+'</div>'+
    '<div class="fg-foot"><span class="fd-hint">✓ Followed = avoided it (green). A blank counts as followed once the day is over. Otherwise pick what you had, or “+ Add new…”.</span>'+fgCatAdd()+'</div>';
  if(typeof renderGlance==='function') renderGlance();
}
function fgCatAdd(){
  return fgAddingCat
    ? '<span class="fg-catadd"><input class="sin" id="fg-cat-in" maxlength="40" placeholder="New food type" onkeydown="if(event.key===\'Enter\')fgAddCat();if(event.key===\'Escape\'){fgAddingCat=false;renderFoodGrid();}">'+
      '<button type="button" class="btn gold" onclick="fgAddCat()">Add</button><button type="button" class="btn" onclick="fgAddingCat=false;renderFoodGrid()">Cancel</button></span>'
    : '<button type="button" class="btn fg-addcat" onclick="fgAddingCat=true;renderFoodGrid();document.getElementById(\'fg-cat-in\').focus()">+ Food type</button>';
}

/* ═══════════════════════════════════════════════════
   TIME TRACKER — the actual time each timed habit happened, next to
   its target. Same shape as the food tracker: days in rows, a column
   per habit, weeks collapsed. Get up / Sleep read & write DayLog (the
   Morning sleep row), so they're never entered twice; the rest live
   in the HabitTimes sheet.
═══════════════════════════════════════════════════ */
var tgRows={}, tgPick=null, tgStart='';
var tgLoaded=false, tgUnsupported=false, tgFailed=false;
var tgOpen={}, tgChoosing=false, tgEditStart=false, _tgCurWeek=0;
var TG_GRACE=15;                         // minutes late that still count as "close"

function replaceTimeGridFromSheet(g){
  if(!g||!Array.isArray(g.rows)) return;
  tgLoaded=true; tgUnsupported=false; tgFailed=false;
  tgPick=Array.isArray(g.pick)?g.pick.map(String):null; tgStart=g.start||''; tgRows={};
  g.rows.forEach(function(r){ tgRows[r.date]=Object.assign({},r.v||{}); });
  Object.keys(_sqPending).forEach(function(k){
    if(k.indexOf('tg:')!==0) return; var p=_sqPending[k].p; (tgRows[p.date]=tgRows[p.date]||{})[p.habit]=p.value; });
  renderTimeGrid();
}
async function loadTimeGridDirect(){
  if(tgLoaded) return;
  var r=await sheetFetch(WORKER_URL+'?action=getTimeGrid',null,20000);
  if(r&&r.status==='ok'&&r.timeGrid){ replaceTimeGridFromSheet(r.timeGrid); return; }
  if(!tgLoaded){ tgUnsupported=true; renderTimeGrid(); }
}
function markTimeGridFailed(){ if(tgLoaded||tgUnsupported) return; tgFailed=true; renderTimeGrid(); }

/* "6 30 AM", "10:00 PM", "7 AM", "21:15" → minutes after midnight */
function tgParse(t){
  var m=String(t||'').match(/\b(\d{1,2})(?:[:. ](\d{2}))?\s*([AaPp])\.?\s*[Mm]\b/);
  if(m){ var h=+m[1]%12, mi=+(m[2]||0); if(h>12||mi>59) return null; if(/p/i.test(m[3])) h+=12; return h*60+mi; }
  m=String(t||'').match(/^\s*(\d{1,2}):(\d{2})\s*$/);
  if(m&&+m[1]<24&&+m[2]<60) return (+m[1])*60+(+m[2]);
  return null;
}
function tgFmt(m){ if(m==null) return ''; m=((Math.round(m)%1440)+1440)%1440; var h=Math.floor(m/60), mi=m%60;
  return (h%12||12)+':'+String(mi).padStart(2,'0')+' '+(h>=12?'PM':'AM'); }
function tgHHMM(m){ return m==null?'':String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0'); }
/* Minutes late (+) or early (−), wrapped so 12:30 AM vs an 11 PM target reads +90 */
function tgDiff(a,t){ return ((a-t+720)%1440+1440)%1440-720; }
function tgDiffTxt(d){ if(d===0) return '\u00b10'; var a=Math.abs(d), s=a>=60?Math.floor(a/60)+'h'+(a%60?String(a%60).padStart(2,'0'):''):a+'m'; return (d>0?'+':'−')+s; }
function tgTone(d){ return d<=0?'ok':d<=TG_GRACE?'mid':'late'; }

function tgKind(name){
  if(/\b(get(ting)? up|wake|woke|rise)\b/i.test(name)) return 'wake';
  if(/^\s*(sleep|go to bed|in bed|bed)\b|\bsleep (at|by|before)\b/i.test(name)) return 'sleep';
  return 'sheet';
}
function tgTarget(h){ var t=tgParse(h.time); return t!=null?t:tgParse(h.habit); }
function tgCandidates(){
  return (habitMaster||[]).filter(function(h){ return h.sheetId&&h.habit&&tgTarget(h)!=null; })
    .sort(function(a,b){ return tgTarget(a)-tgTarget(b)||a.habit.localeCompare(b.habit); });
}
/* Default until you choose: habits with a time in their name (Get up at 7 AM, No food after 8 30 PM…),
   one Get up and one Sleep, preferring the ones in today's routine */
function tgDefaultPick(){
  var named=tgCandidates().filter(function(h){ return /\d\s*[AaPp]\.?\s*[Mm]\b/.test(h.habit); });
  var inR={}; try{ itemsFor(activeRoutine).forEach(function(i){ inR[i.habitId]=1; }); }catch(e){}
  var seen={}, out=[];
  named.sort(function(a,b){ return (inR[b.sheetId]?1:0)-(inR[a.sheetId]?1:0)||String(b.sheetId).localeCompare(String(a.sheetId)); })
    .forEach(function(h){ var k=tgKind(h.habit); if(k!=='sheet'){ if(seen[k]) return; seen[k]=1; } out.push(h.sheetId); });
  return out;
}
function tgCols(){
  var ids=tgPick||tgDefaultPick(), byId={};
  tgCandidates().forEach(function(h){ byId[h.sheetId]=h; });
  return ids.map(function(id){ return byId[id]; }).filter(Boolean)
    .map(function(h){ return {id:h.sheetId,name:h.habit,target:tgTarget(h),kind:tgKind(h.habit)}; })
    .sort(function(a,b){ return a.target-b.target; });
}

function tgGet(d,c){
  if(c.kind==='wake') return tgParse(dlGet(d,'wokeAt'));
  if(c.kind==='sleep') return tgParse(dlGet(foodShift(d,1),'sleptAt'));      // the night of d is logged on d+1
  return tgParse((tgRows[d]||{})[c.name]);
}
function tgSet(el){
  var d=el.getAttribute('data-d'), id=el.getAttribute('data-id');
  var c=tgCols().find(function(x){ return x.id===id; }); if(!c) return;
  var m=tgParse(el.value);
  if(c.kind!=='sheet'){
    if(!ciLoaded||ciUnsupported){ showToast('Sleep times aren’t loaded yet. Try again in a moment.','error'); renderTimeGrid(); return; }
    dlSet(c.kind==='wake'?d:foodShift(d,1), c.kind==='wake'?'wokeAt':'sleptAt', tgHHMM(m));
    renderSleep(); renderTimeGrid(); return;
  }
  var v=m==null?'':tgFmt(m);
  (tgRows[d]=tgRows[d]||{})[c.name]=v; if(!v) delete tgRows[d][c.name];
  renderTimeGrid();
  queueSave('tg:'+d+':'+c.name,{sheet:'HabitTimes',action:'cell',date:d,habit:c.name,value:v});
}

function tgFirstDate(cols){
  var ds=Object.keys(tgRows).filter(function(d){ return Object.keys(tgRows[d]).length; });
  Object.keys(dayLog||{}).forEach(function(d){ if(dlGet(d,'wokeAt')) ds.push(d); if(dlGet(d,'sleptAt')) ds.push(foodShift(d,-1)); });
  ds.sort(); return ds[0]||'';
}
function tgStartDate(){ var s=tgStart||tgFirstDate()||isoToday(); var floor=foodShift(isoToday(),-120); return s<floor&&!tgStart?floor:s; }
function tgDays(){ var out=[], d=tgStartDate(), t=isoToday(), n=0; while(d<=t&&n<4000){ out.push(d); d=foodShift(d,1); n++; } return out; }

async function tgSetStart(v){
  if(!/^\d{4}-\d{2}-\d{2}$/.test(v||'')) return;
  if(v>isoToday()){ showToast('Pick today or an earlier date.','error'); return; }
  var old=tgStart; tgStart=v; tgOpen={}; tgEditStart=false; renderTimeGrid();
  var ok=await postToSheet({sheet:'HabitTimes',action:'start',start:v});
  if(!ok){ tgStart=old; renderTimeGrid(); showToast(LAST_SHEET_ERROR||'Couldn’t save the start date.','error'); return; }
  showToast('Tracking from '+fgFmt(v,{day:'numeric',month:'short',year:'numeric'})+' ✓','success');
}
function tgStartFresh(){
  if(!confirm('Start fresh from today?\n\nYour past times stay in the Sheet. Weeks and averages will count from today.')) return;
  tgSetStart(isoToday());
}
async function tgSavePick(){
  var ids=[].slice.call(document.querySelectorAll('#tg-body .tg-pick input:checked')).map(function(i){ return i.value; });
  if(!ids.length){ showToast('Pick at least one habit.','error'); return; }
  var old=tgPick; tgPick=ids; tgChoosing=false; tgOpen={}; renderTimeGrid();
  var ok=await postToSheet({sheet:'HabitTimes',action:'pick',ids:JSON.stringify(ids)});
  if(!ok){ tgPick=old; renderTimeGrid(); showToast(LAST_SHEET_ERROR||'Couldn’t save your choice.','error'); return; }
  showToast('Tracking '+ids.length+' habit'+(ids.length>1?'s':'')+' ✓','success');
}
function tgToggleWeek(n){ tgOpen[n]=!tgWeekOpen(n); renderTimeGrid();
  var b=document.querySelector('#tg-body .fg-wk-h[data-w="'+n+'"]'); if(b) b.focus(); }
function tgWeekOpen(n){ return (n in tgOpen)?tgOpen[n]:n===_tgCurWeek; }

/* Stats for one habit over some days: average time, on-time count */
function tgStats(c,days){
  var diffs=[]; days.forEach(function(d){ var a=tgGet(d,c); if(a!=null) diffs.push(tgDiff(a,c.target)); });
  if(!diffs.length) return {n:0};
  var avg=diffs.reduce(function(s,x){ return s+x; },0)/diffs.length;
  return {n:diffs.length, avgDiff:Math.round(avg), avg:c.target+Math.round(avg), ok:diffs.filter(function(x){ return x<=0; }).length};
}

/* 14-day sparkline: actual vs target (dashed). Dots by status, each with a tooltip. */
function tgSpark(c){
  var W=220,H=56,pad=6, days=[], t=isoToday();
  for(var i=13;i>=0;i--) days.push(foodShift(t,-i));
  var pts=days.map(function(d,i){ var a=tgGet(d,c); return a==null?null:{i:i,d:d,v:tgDiff(a,c.target)}; });
  var vals=pts.filter(Boolean).map(function(p){ return p.v; });
  if(vals.length<2) return '<div class="tg-spark-empty">Log a few days to see the trend</div>';
  var lo=Math.min(0,Math.min.apply(null,vals)), hi=Math.max(0,Math.max.apply(null,vals)); if(hi-lo<30){ var mid=(hi+lo)/2; lo=mid-15; hi=mid+15; }
  var x=function(i){ return pad+i*(W-2*pad)/13; }, y=function(v){ return pad+(v-lo)/(hi-lo)*(H-2*pad); };   // later = lower
  var path='', prev=false;
  pts.forEach(function(p){ if(!p){ prev=false; return; } path+=(prev?'L':'M')+x(p.i).toFixed(1)+' '+y(p.v).toFixed(1); prev=true; });
  var dots=pts.filter(Boolean).map(function(p){ var tone=tgTone(p.v);
    return '<g class="tg-pt"><circle cx="'+x(p.i).toFixed(1)+'" cy="'+y(p.v).toFixed(1)+'" r="7" fill="transparent"/>'+
      '<circle class="tg-dot '+tone+'" cx="'+x(p.i).toFixed(1)+'" cy="'+y(p.v).toFixed(1)+'" r="3.5"/>'+
      '<title>'+fgFmt(p.d,{weekday:'short',day:'numeric',month:'short'})+': '+tgFmt(c.target+p.v)+' ('+tgDiffTxt(p.v)+')</title></g>'; }).join('');
  return '<svg class="tg-spark" viewBox="0 0 '+W+' '+H+'" preserveAspectRatio="none" role="img" aria-label="'+escH(c.name)+': last 14 days against the '+tgFmt(c.target)+' target. Lower on the chart is later.">'+
    '<line class="tg-tline" x1="'+pad+'" x2="'+(W-pad)+'" y1="'+y(0).toFixed(1)+'" y2="'+y(0).toFixed(1)+'"/>'+
    '<path class="tg-line" d="'+path+'"/>'+dots+'</svg>';
}

function tgCellHTML(d,c){
  var a=tgGet(d,c), df=a==null?null:tgDiff(a,c.target);
  return '<div class="fg-cell tg-cell" data-l="'+fgEsc(c.name)+'"><input type="time" class="tg-in'+(df==null?'':' '+tgTone(df))+'" data-d="'+d+'" data-id="'+c.id+'" value="'+tgHHMM(a)+'" aria-label="'+fgEsc(c.name)+' on '+fgFmt(d)+'" onchange="tgSet(this)">'+
    (df==null?'':'<span class="tg-df '+tgTone(df)+'">'+tgDiffTxt(df)+'</span>')+'</div>';
}

function renderTimeGrid(){
  var box=document.getElementById('tg-body'); if(!box) return;
  var badge=document.getElementById('badge-times');
  if(tgUnsupported){ box.innerHTML='<div class="fd-note">The time tracker needs the updated <b>Code.gs</b>. Deploy it (Manage deployments → New version), then reload.</div>'; return; }
  if(!tgLoaded||!habitMaster.length&&!tgFailed){ box.innerHTML='<div class="fd-note">'+(tgFailed?'Couldn’t load. Reload the page to try again.':'Loading…')+'</div>'; return; }

  if(tgChoosing){
    var on={}; (tgPick||tgDefaultPick()).forEach(function(id){ on[id]=1; });
    box.innerHTML='<div class="tg-pick"><div class="fd-note">Pick the habits whose actual time you want to log. Times come from your Master habit list.</div>'+
      '<div class="tg-pick-list">'+tgCandidates().map(function(h){ var k=tgKind(h.habit);
        return '<label class="tg-pick-row"><input type="checkbox" value="'+escH(h.sheetId)+'"'+(on[h.sheetId]?' checked':'')+'>'+
          '<span class="tg-pick-t">'+tgFmt(tgTarget(h))+'</span><span>'+escH(h.habit)+(k!=='sheet'?' <small>(linked to Morning '+(k==='wake'?'woke at':'slept at')+')</small>':'')+'</span></label>'; }).join('')+
      '</div><div class="ty-foot"><button type="button" class="btn" onclick="tgChoosing=false;renderTimeGrid()">Cancel</button><button type="button" class="btn gold" onclick="tgSavePick()">Save</button></div></div>';
    return;
  }

  var cols=tgCols();
  var start=tgStartDate(), days=tgDays();
  var weeks=[]; days.forEach(function(d,i){ var w=Math.floor(i/7); (weeks[w]=weeks[w]||[]).push(d); });
  _tgCurWeek=weeks.length;

  var startCtl=tgEditStart
    ? '<input class="sin fg-start-in" type="date" id="tg-start-in" max="'+isoToday()+'" value="'+start+'" onchange="tgSetStart(this.value)" onblur="setTimeout(function(){ if(tgEditStart){ tgEditStart=false; renderTimeGrid(); } },200)">'
    : '<button type="button" class="fg-link" onclick="tgEditStart=true;renderTimeGrid();var i=document.getElementById(\'tg-start-in\');if(i){i.focus();try{i.showPicker()}catch(e){}}" title="Change start date">'+fgFmt(start,{day:'numeric',month:'short',year:'numeric'})+' ✎</button>';
  var top='<div class="fg-top"><div class="fg-since">Tracking since '+startCtl+'</div><div class="tg-btns">'+
    '<button type="button" class="btn fg-fresh" onclick="tgChoosing=true;renderTimeGrid()">Choose habits</button>'+
    '<button type="button" class="btn fg-fresh" onclick="tgStartFresh()" title="Start counting again from today">↻ Start fresh</button></div></div>';

  if(!cols.length){ box.innerHTML=top+'<div class="fd-note">No timed habits picked yet. Tap <b>Choose habits</b>.</div>'; if(badge) badge.textContent=''; return; }

  // Trend cards: last 7 days vs the 7 before
  var last7=[], prev7=[]; for(var i=0;i<14;i++){ var dd=foodShift(isoToday(),-i); if(dd<start) continue; (i<7?last7:prev7).push(dd); }
  var totOk=0, totN=0;
  var cards='<div class="tg-cards">'+cols.map(function(c){
    var s=tgStats(c,last7), p=tgStats(c,prev7); totOk+=s.ok||0; totN+=s.n;
    var chg='';
    if(s.n&&p.n){ var dd=s.avgDiff-p.avgDiff; chg=Math.abs(dd)<3?'<span class="tg-chg">same as the week before</span>':
      '<span class="tg-chg '+(dd<0?'ok':'late')+'">'+(dd<0?'▲ ':'▼ ')+Math.abs(dd)+'m '+(dd<0?'earlier':'later')+' than the week before</span>'; }
    return '<div class="tg-card"><div class="tg-ch"><span class="tg-cn">'+escH(c.name)+'</span><span class="tg-tg">target '+tgFmt(c.target)+'</span></div>'+
      '<div class="tg-cv">'+(s.n?'<b>'+tgFmt(s.avg)+'</b><span class="tg-df '+tgTone(s.avgDiff)+'">'+tgDiffTxt(s.avgDiff)+'</span>':'<b class="tg-none">—</b>')+
        '<span class="tg-sub">'+(s.n?'avg, last 7 days · '+s.ok+'/'+s.n+' on time':'nothing logged in the last 7 days')+'</span></div>'+
      tgSpark(c)+chg+'</div>';
  }).join('')+'</div>';
  if(badge) badge.textContent=totN?Math.round(totOk/totN*100)+'% on time':'';

  var gcols='150px repeat('+cols.length+',minmax(0,1fr))';
  var head='<div class="fg-row fg-head"><div>Date</div>'+cols.map(function(c){ return '<div title="'+fgEsc(c.name)+'">'+escH(c.name)+'<small>'+tgFmt(c.target)+'</small></div>'; }).join('')+'</div>';
  var body=weeks.map(function(wd,i){ return {n:i+1,days:wd}; }).reverse().map(function(w){
    var ok=0,n=0, open=tgWeekOpen(w.n);
    var per=cols.map(function(c){ var s=tgStats(c,w.days); ok+=s.ok||0; n+=s.n;
      return '<div class="tg-wc" data-l="'+fgEsc(c.name)+'">'+(s.n?'<b>'+tgFmt(s.avg)+'</b><span>'+s.ok+'/'+s.n+' on time</span>':'<span>—</span>')+'</div>'; }).join('');
    var p=n?Math.round(ok/n*100):null, tone=p==null?'':p>=80?'good':p>=50?'mid':'low';
    var range=fgFmt(w.days[0])+' – '+fgFmt(w.days[w.days.length-1]);
    return '<div class="fg-wk'+(open?' open':'')+'">'+
      '<button type="button" class="fg-row fg-wk-h" data-w="'+w.n+'" aria-expanded="'+open+'" onclick="tgToggleWeek('+w.n+')">'+
        '<div class="fg-wl"><div class="fg-wl1"><span class="fg-car">▸</span><b>Week '+w.n+'</b><span class="fg-pct '+tone+'">'+(p==null?'—':p+'%')+'</span></div>'+
        '<div class="fg-wl2">'+range+' · '+ok+'/'+n+' on time</div></div>'+per+'</button>'+
      (open?'<div class="fg-days">'+w.days.map(function(d){ var today=d===isoToday();
        return '<div class="fg-row fg-day tg-day'+(today?' fg-today':'')+'"><div class="fg-date">'+fgFmt(d,{weekday:'short'})+' <b>'+fgFmt(d)+'</b>'+(today?' <span class="fg-tag">Today</span>':'')+'</div>'+
          cols.map(function(c){ return tgCellHTML(d,c); }).join('')+'</div>'; }).join('')+'</div>':'')+'</div>';
  }).join('');

  box.innerHTML=top+cards+'<div class="fg-grid tg-grid" style="--fgcols:'+gcols+'">'+head+body+'</div>'+
    '<div class="fg-foot"><span class="fd-hint">On time = at or before the target. Up to '+TG_GRACE+' min late shows amber. In the trend lines the dashed line is your target and lower means later. Get up and Sleep are the same times as the Morning sleep row.</span></div>';
}

/* ═══════════════════════════════════════════════════
   MORNING READ — 5 minutes: the 7 core principles every day, plus 4 of
   the rest in rotation (the whole list comes round about once a week).
   Principles live in the Principles sheet; "Done reading" → DayLog col G.
═══════════════════════════════════════════════════ */
var principles=[], prLoaded=false, prUnsupported=false, prFailed=false, mrOpen=false;
var MR_ROTATE=4;

function replacePrinciplesFromSheet(rows){
  if(!Array.isArray(rows)) return;
  prLoaded=true; prUnsupported=false; prFailed=false;
  principles=rows.slice().sort(function(a,b){ return a.order-b.order; });
  renderMorningRead();
}
async function loadPrinciplesDirect(){
  if(prLoaded) return;
  var r=await sheetFetch(WORKER_URL+'?action=getAllPrinciples',null,20000);
  if(r&&r.status==='ok'&&Array.isArray(r.principles)){ replacePrinciplesFromSheet(r.principles); return; }
  if(!prLoaded){ prUnsupported=true; renderMorningRead(); }
}
function markPrinciplesFailed(){ if(prLoaded||prUnsupported) return; prFailed=true; renderMorningRead(); }

function mrDayNo(d){ var p=String(d).split('-'); return Math.floor(Date.UTC(+p[0],+p[1]-1,+p[2])/864e5); }
var MR_DOW=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
/* "Mon, Thu" / "weekdays" / "weekends" → [1,4] etc.; blank → [] (rotates) */
function prDays(p){
  var t=String(p.days||'').toLowerCase(), out={};
  if(/weekday/.test(t)) [1,2,3,4,5].forEach(function(d){ out[d]=1; });
  if(/weekend/.test(t)) [0,6].forEach(function(d){ out[d]=1; });
  if(/daily|every ?day/.test(t)) [0,1,2,3,4,5,6].forEach(function(d){ out[d]=1; });
  MR_DOW.forEach(function(n,i){ if(new RegExp('\\b'+n.toLowerCase()).test(t)) out[i]=1; });
  return Object.keys(out).map(Number).sort();
}
function mrDow(d){ var p=String(d).split('-'); return new Date(+p[0],+p[1]-1,+p[2]).getDay(); }
/* Today's reflections = principles set for this weekday, topped up to MR_ROTATE from the rotating ones */
/* Reflections: everything not marked every-day, shuffled once per visit, 3 at a time; ‹ › pages through them. */
var MR_PAGE=3, mrPg=0, mrOrder={};
function mrShuffled(list,key){
  var ids=list.map(function(p){ return p.sheetId; }), o=mrOrder[key];
  if(!o||o.length!==ids.length||ids.some(function(id){ return o.indexOf(id)<0; })){
    o=ids.slice(); for(var i=o.length-1;i>0;i--){ var r=Math.floor(Math.random()*(i+1)), x=o[i]; o[i]=o[r]; o[r]=x; }
    mrOrder[key]=o;
  }
  var by={}; list.forEach(function(p){ by[p.sheetId]=p; });
  return o.map(function(id){ return by[id]; });
}
function mrPage(n){ mrPg+=n; renderMorningRead(); var b=document.querySelector('.mr-pg button[data-n="'+n+'"]'); if(b) b.focus(); }
function mrToday(d){
  d=d||isoToday();
  var core=principles.filter(function(p){ return p.core; });
  var rest=principles.filter(function(p){ return !p.core; });
  var pool=mrShuffled(core,'c').concat(mrShuffled(rest,'r')), pages=Math.max(1,Math.ceil(pool.length/MR_PAGE));
  mrPg=((mrPg%pages)+pages)%pages;
  return {core:core,pick:pool.slice(mrPg*MR_PAGE,mrPg*MR_PAGE+MR_PAGE),set:[],page:mrPg,pages:pages};
}
/* What's been read each day: DayLog "Read" holds a list like "everyday, reflect, pick, kun".
   An older plain "yes" means both Morning read sections. */
var RD_KEYS=[['everyday','Morning read'],['reflect','Today\u2019s reflections'],['pick','My pick'],['post','Saved post'],
  ['learn','My learning'],['kun','Kundali'],['guide','Guide'],['grat','Gratitude']];
var mrSecOpen={};
function rdList(d){ var v=String(dlGet(d,'read')||'').trim().toLowerCase();
  if(/^(y|yes|1|true)$/.test(v)) return ['everyday','reflect'];
  return v.split(/\s*,\s*/).filter(function(k){ return RD_KEYS.some(function(x){ return x[0]===k; }); }); }
function rdHas(k,d){ return ciLoaded&&rdList(d||isoToday()).indexOf(k)>=0; }
function rdToggle(k){
  if(!ciLoaded||ciUnsupported){ showToast('Still loading. Try again in a moment.','error'); return; }
  var l=rdList(isoToday()), on=l.indexOf(k)<0;
  l=on?l.concat([k]):l.filter(function(x){ return x!==k; });
  l=RD_KEYS.map(function(x){ return x[0]; }).filter(function(x){ return l.indexOf(x)>=0; });
  dlSet(isoToday(),'read',l.join(', ')); mrSecOpen[k]=false;
  renderMorningRead(); rdPaint();
  if(on){ var n=l.length; showToast(n===RD_KEYS.length?'All 8 read today \u2713':'Done \u2713 \u00b7 '+n+' of '+RD_KEYS.length+' read today','success'); }
}
function rdBtn(k){ var on=rdHas(k);
  return '<button type="button" class="rd-btn'+(on?' on':'')+'" data-k="'+k+'" aria-pressed="'+on+'" onclick="rdToggle(\''+k+'\')" title="'+(on?'Marked as read today. Tap to undo.':'Mark as read today')+'">'+(on?'\u2713 Done':'Done')+'</button>'; }
/* Feed cards behave like the Morning read sections: a big "Done reading" at the bottom; once done the
   card folds to its title row with "Read again". */
function rdAgainBtn(k){ return '<button type="button" class="mr-clear rd-again" data-k="'+k+'" onclick="mrSecOpen[\''+k+'\']=!mrSecOpen[\''+k+'\'];rdPaint()">Read again</button>'; }
function rdFootBtn(k){ return '<div class="rd-foot"><button type="button" class="btn gold rd-big" onclick="rdToggle(\''+k+'\')">\u2713 Done reading</button></div>'; }
/* Repaint the Done buttons on the feed cards + the "x of 8" count */
function rdPaint(){
  document.querySelectorAll('.rd-btn[data-k]').forEach(function(b){ var k=b.getAttribute('data-k'), on=rdHas(k);
    b.classList.toggle('on',on); b.setAttribute('aria-pressed',on); b.textContent=on?'\u2713 Done':'Done';
    b.title=on?'Marked as read today. Tap to undo.':'Mark as read today'; });
  document.querySelectorAll('[data-rd]').forEach(function(card){ var k=card.getAttribute('data-rd'), on=rdHas(k), open=!!mrSecOpen[k];
    card.classList.toggle('rd-on',on); card.classList.toggle('rd-collapsed',on&&!open);
    var ag=card.querySelector('.rd-again'); if(ag) ag.textContent=open?'Hide':'Read again'; });
  var n=ciLoaded?rdList(isoToday()).length:0, el=document.getElementById('rd-prog');
  if(el){ el.textContent=ciLoaded?n+' of '+RD_KEYS.length+' read today':''; el.classList.toggle('all',n===RD_KEYS.length); }
}
function mrRead(d){ return rdList(d).indexOf('everyday')>=0; }
function mrStreak(){
  var d=isoToday(), n=0;
  if(!mrRead(d)) d=foodShift(d,-1);
  while(mrRead(d)&&n<3660){ n++; d=foodShift(d,-1); }
  return n;
}
function mrDone(){ if(!rdHas('everyday')) rdToggle('everyday'); }
function mrUndo(){ if(rdHas('everyday')) rdToggle('everyday'); }

/* Principle popup: everything across the dashboard that matches the principle's
   Keywords (Principles col H; falls back to words from its title) */
var PR_STOP={the:1,and:1,not:1,you:1,your:1,before:1,what:1,with:1,that:1,this:1,from:1,only:1,ever:1,don:1,need:1,things:1};
var _prLastFocus=null, _prMore={};
function prTerms(p){
  var raw=(p.keywords||'').split(',').map(function(s){ return s.trim().toLowerCase(); }).filter(Boolean);
  if(!raw.length) raw=String(p.title).toLowerCase().replace(/[^a-z\s]/g,' ').split(/\s+/).filter(function(w){ return w.length>3&&!PR_STOP[w]; });
  return raw.map(function(t){ var e=t.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
    return /\s/.test(t)?new RegExp(e,'i'):new RegExp('\\b'+e,'i'); });
}
function prScore(terms,text){ var n=0; text=String(text||''); terms.forEach(function(r){ if(r.test(text)) n++; }); return n; }
function prSources(){
  var cut=function(s,n){ s=String(s||'').replace(/\s+/g,' ').trim(); return s.length>n?s.slice(0,n-1)+'…':s; };
  return [
    {key:'rules',label:'My rules',icon:'📌',items:(dailyRules||[]).map(function(r){ return {text:[r.when,r.act,r['do']].join(' '),
      html:'<b>When '+escH(r.when)+'</b> → '+escH(r.act||r['do'])+(r.act&&r['do']?'<div class="pr-sub">'+escH(r['do'])+'</div>':'')}; })},
    {key:'plans',label:'My plans',icon:'🧠',items:(sitPlans||[]).filter(function(p){ return p.status!=='retired'; }).map(function(p){ return {text:p.situation+' '+p.approach,
      html:'<b>'+escH(p.situation)+'</b><div class="pr-sub">'+escH(cut(p.approach,240))+'</div>'}; })},
    {key:'sits',label:'My real moments',icon:'📝',items:(situations||[]).map(function(s){ return {text:[s.title,s.trigger,s.reaction,s.strategy].join(' '),
      html:'<b>'+escH(cut(s.title,160))+'</b>'+(s.reaction?'<div class="pr-sub">'+escH(cut(s.reaction,220))+'</div>':'')+(s.strategy?'<div class="pr-sub pr-lesson">→ '+escH(cut(s.strategy,200))+'</div>':'')+
        (s.dateISO?'<div class="pr-date">'+escH(s.date||s.dateISO)+(s.emotion?' · '+escH(s.emotion):'')+'</div>':'')}; })},
    {key:'kun',label:'Kundali',icon:'✨',items:(kunEntries||[]).map(function(k){ return {text:k.learning+' '+k.logic,
      html:'<b>'+escH(k.learning)+'</b>'+(k.logic?'<div class="pr-sub">'+escH(cut(k.logic,220))+'</div>':'')}; })},
    {key:'mot',label:'My learnings',icon:'🌱',items:(motEntries||[]).map(function(m){ var t=String(m.text||''), first=t.split(/\n/)[0];
      return {text:t+' '+(m.example||''), html:'<b>'+escH(cut(first,160))+'</b>'+(t.length>first.length?'<div class="pr-sub">'+escH(cut(t.slice(first.length),220))+'</div>':'')+
        (m.example?'<div class="pr-sub pr-lesson">e.g. '+escH(cut(m.example,180))+'</div>':'')}; })},
    {key:'guide',label:'Guide',icon:'🧭',items:(guide||[]).map(function(g){ return {text:[g.situation,g.action,g.why].join(' '),
      html:'<b>'+escH(g.situation)+'</b> → '+escH(g.action)+(g.why?'<div class="pr-sub">'+escH(cut(g.why,200))+'</div>':'')}; })},
    {key:'th',label:'Thoughts (old)',icon:'💡',items:(thoughts||[]).map(function(t){ return {text:t.heading+' '+t.text,
      html:'<b>'+escH(t.heading)+'</b>'+(t.text?'<div class="pr-sub">'+escH(cut(t.text,240))+'</div>':'')}; })},
    {key:'posts',label:'Posts',icon:'📌',items:(posts||[]).map(function(p){ var safe=/^https?:\/\//i.test(p.url||'');
      return {text:p.heading+' '+p.desc, html:'<b>'+escH(p.heading)+'</b>'+(p.desc?'<div class="pr-sub">'+escH(cut(p.desc,200))+'</div>':'')+
        (safe?'<a class="pr-link" href="'+escH(p.url)+'" target="_blank" rel="noopener">Open ↗</a>':'')}; })}
  ];
}
function prSummaryHTML(p){
  var pts=String(p.keyPoints||'').split(/\n+/).map(function(s){ return s.replace(/^[-•*\s]+/,'').trim(); }).filter(Boolean);
  if(!pts.length&&!p.habit&&!p.astro&&!p.reframe) return '';
  return '<div class="pr-sum">'+
    (p.reframe?'<div class="pr-feel"><span class="pr-habit-l">\ud83c\udf31 Think differently</span><span class="pr-feel-t">'+escH(p.reframe)+'</span></div>':'')+
    (pts.length?'<div class="pr-sum-h">In short</div><ul class="pr-pts">'+pts.map(function(s){ return '<li>'+escH(s)+'</li>'; }).join('')+'</ul>':'')+
    (p.habit?'<div class="pr-habit"><span class="pr-habit-l">✅ One easy habit</span><span class="pr-habit-t">'+escH(p.habit)+'</span></div>':'')+
    (p.astro?'<div class="pr-astro"><span class="pr-habit-l">\u2728 From my chart</span><span class="pr-astro-t">'+escH(p.astro)+'</span></div>':'')+
  '</div>';
}
function openPrinciple(id,btn){
  var p=principles.find(function(x){ return x.sheetId===id; }); if(!p) return;
  _prLastFocus=btn||document.activeElement; _prMore={};
  var m=document.getElementById('pr-modal');
  if(!m){ m=document.createElement('div'); m.id='pr-modal'; m.className='pr-modal';
    m.setAttribute('role','dialog'); m.setAttribute('aria-modal','true'); m.setAttribute('aria-labelledby','pr-m-title');
    m.addEventListener('click',function(e){ if(e.target===m) closePrinciple(); });
    document.body.appendChild(m); }
  m._pid=id; renderPrinciplePopup();
  m.hidden=false; document.body.style.overflow='hidden';
  var c=m.querySelector('.pr-x'); if(c) c.focus();
}
function renderPrinciplePopup(){
  var m=document.getElementById('pr-modal'); if(!m) return;
  var p=principles.find(function(x){ return x.sheetId===m._pid; }); if(!p) return;
  var terms=prTerms(p), total=0;
  var secs=prSources().map(function(src){
    var hits=src.items.map(function(it){ return {it:it,s:prScore(terms,it.text)}; }).filter(function(h){ return h.s>0; })
      .sort(function(a,b){ return b.s-a.s; });
    total+=hits.length; if(!hits.length) return '';
    var lim=_prMore[src.key]?hits.length:3;
    return '<section class="pr-sec"><h3 class="pr-h">'+src.icon+' '+src.label+' <span>'+hits.length+'</span></h3><ul class="pr-list">'+
      hits.slice(0,lim).map(function(h){ return '<li>'+h.it.html+'</li>'; }).join('')+'</ul>'+
      (hits.length>lim?'<button type="button" class="pr-more" onclick="_prMore[\''+src.key+'\']=1;renderPrinciplePopup()">Show all '+hits.length+'</button>':'')+'</section>';
  }).join('');
  m.innerHTML='<div class="pr-card">'+
    '<div class="pr-top"><div><div class="pr-grp">'+escH(p.group||'Principle')+(p.core?' · every day':'')+'</div><h2 class="pr-title" id="pr-m-title">'+escH(p.title)+'</h2></div>'+
      '<button type="button" class="pr-x" aria-label="Close" onclick="closePrinciple()">×</button></div>'+
    (p.details?'<p class="pr-det">'+escH(p.details)+'</p>':'')+prSummaryHTML(p)+
    '<div class="pr-body">'+(secs||'<div class="fd-note">Nothing in your other tabs matches yet. Add words to this principle’s <b>Keywords</b> column in the Principles tab to link it up.</div>')+'</div>'+
    '<div class="pr-foot">'+(total?total+' related entries':'')+(p.from?' · from '+escH(p.from):'')+'</div></div>';
}
function closePrinciple(){
  var m=document.getElementById('pr-modal'); if(!m||m.hidden) return;
  m.hidden=true; document.body.style.overflow='';
  if(_prLastFocus&&_prLastFocus.focus) _prLastFocus.focus();
}
document.addEventListener('keydown',function(e){ if(e.key==='Escape') closePrinciple(); });

/* ═══════════════════════════════════════════════════
   EDIT MORNING READ — change any principle, its keywords, key points and
   easy habit; reorder; and choose when it shows: every day, on set
   weekdays, or rotating. Saves straight to the Principles sheet.
═══════════════════════════════════════════════════ */
var peEditId='', peWeekOpen=false, _peLastFocus=null;
function peWhen(p){ return p.core?'core':prDays(p).length?'days':'rotate'; }
function peWhenLabel(p){
  var w=peWhen(p);
  if(w==='core') return '<span class="pe-tag core">Every day</span>';
  if(w==='days') return '<span class="pe-tag days">'+prDays(p).map(function(d){ return MR_DOW[d]; }).join(', ')+'</span>';
  return '<span class="pe-tag rot">Rotates</span>';
}
function openPrEditor(){
  _peLastFocus=document.activeElement; peEditId='';
  var m=document.getElementById('pe-modal');
  if(!m){ m=document.createElement('div'); m.id='pe-modal'; m.className='pr-modal';
    m.setAttribute('role','dialog'); m.setAttribute('aria-modal','true'); m.setAttribute('aria-labelledby','pe-title');
    m.addEventListener('click',function(e){ if(e.target===m) closePrEditor(); });
    document.body.appendChild(m); }
  m.hidden=false; document.body.style.overflow='hidden'; renderPrEditor();
  var c=m.querySelector('.pr-x'); if(c) c.focus();
}
function closePrEditor(){
  var m=document.getElementById('pe-modal'); if(!m||m.hidden) return;
  m.hidden=true; document.body.style.overflow=''; peEditId='';
  renderMorningRead(); if(_peLastFocus&&_peLastFocus.focus) _peLastFocus.focus();
}
document.addEventListener('keydown',function(e){ if(e.key==='Escape'){ var m=document.getElementById('pe-modal'); if(m&&!m.hidden){ if(peEditId){ peEditId=''; renderPrEditor(); } else closePrEditor(); } } });

function peSorted(){ return principles.slice().sort(function(a,b){ return a.order-b.order; }); }
function peFormHTML(p){
  var w=peWhen(p), days=prDays(p), groups={};
  principles.forEach(function(x){ if(x.group) groups[x.group]=1; });
  var f=function(lbl,html,hint){ return '<label class="pe-f"><span>'+lbl+(hint?' <small>'+hint+'</small>':'')+'</span>'+html+'</label>'; };
  return '<div class="pe-form" data-id="'+escH(p.sheetId)+'">'+
    f('Principle','<input class="sin" id="pe-title" maxlength="80" value="'+escH(p.title||'')+'" placeholder="e.g. Pause before responding">')+
    f('Group','<input class="sin" id="pe-group" list="pe-groups" maxlength="40" value="'+escH(p.group||'')+'" placeholder="e.g. Before you react"><datalist id="pe-groups">'+Object.keys(groups).map(function(g){ return '<option value="'+escH(g)+'">'; }).join('')+'</datalist>')+
    f('Details','<textarea class="sin" id="pe-details" rows="2" placeholder="One or two lines you’ll read each morning">'+escH(p.details||'')+'</textarea>')+
    f('Quick line','<input class="sin" id="pe-quick" maxlength="140" value="'+escH(p.quick||'')+'" placeholder="One short line for the Quick read">','blank = the first sentence of Details')+
    f('Feel good','<textarea class="sin" id="pe-reframe" rows="2" placeholder="A positive way to look at it">'+escH(p.reframe||'')+'</textarea>','shown as \u201cThink differently\u201d in the popup and cards')+
    '<div class="pe-f"><span>When it shows</span><div class="pe-seg" role="radiogroup" aria-label="When it shows">'+
      [['core','Every day'],['days','On set days'],['rotate','Rotates']].map(function(o){
        return '<button type="button" role="radio" aria-checked="'+(w===o[0])+'" class="'+(w===o[0]?'on':'')+'" data-w="'+o[0]+'" onclick="peSetWhen(this)">'+o[1]+'</button>'; }).join('')+'</div>'+
      '<div class="pe-days" id="pe-days"'+(w==='days'?'':' hidden')+'>'+MR_DOW.map(function(n,i){ i=(i+1)%7; n=MR_DOW[i];
        return '<button type="button" class="pe-day'+(days.indexOf(i)>=0?' on':'')+'" aria-pressed="'+(days.indexOf(i)>=0)+'" data-d="'+i+'" onclick="this.classList.toggle(\'on\');this.setAttribute(\'aria-pressed\',this.classList.contains(\'on\'))">'+n+'</button>'; }).join('')+'</div>'+
      '<div class="pe-whenhint" id="pe-whenhint">'+peWhenHint(w)+'</div></div>'+
    f('Key points','<textarea class="sin" id="pe-kp" rows="3" placeholder="One per line">'+escH(p.keyPoints||'')+'</textarea>','shown as “In short” in the popup, one per line')+
    f('One easy habit','<input class="sin" id="pe-habit" maxlength="160" value="'+escH(p.habit||'')+'">')+
    f('From my chart','<textarea class="sin" id="pe-astro" rows="2" placeholder="Optional: what your Kundali says about this">'+escH(p.astro||'')+'</textarea>','shown with \u2728 on the Morning read')+
    '<div class="pe-f"><span>Situations <small>when this principle matters; shows as \u201cWhen I\u2019m\u2026\u201d chips</small></span><div class="pe-sits" id="pe-sits">'+
      peSitChips(prSits(p))+'</div><input class="sin pe-sit-new" id="pe-sit-new" maxlength="40" placeholder="Add your own and press Enter, e.g. Talking to my manager" onkeydown="if(event.key===\'Enter\'){event.preventDefault();peAddSit(this);}"></div>'+
    f('Keywords','<input class="sin" id="pe-kw" value="'+escH(p.keywords||'')+'" placeholder="anger, pause, step away">','comma-separated; the popup shows entries from other tabs that contain these')+
    '<div class="pe-kwprev" id="pe-kwprev"></div>'+
    '<div class="ty-foot"><button type="button" class="btn" onclick="peEditId=\'\';renderPrEditor()">Cancel</button><button type="button" class="btn gold" onclick="peSave()">Save</button></div></div>';
}
function peSitChips(sel){
  var on={}; sel.forEach(function(s){ on[sitKey(s)]=s; });
  var names=PR_SITS.map(function(x){ return x[0]; });
  allSitsUsed().concat(sel).forEach(function(s){ if(!names.some(function(n){ return sitKey(n)===sitKey(s); })) names.push(s); });
  return names.map(function(n){ var o=!!on[sitKey(n)];
    return '<button type="button" class="pe-sit'+(o?' on':'')+'" aria-pressed="'+o+'" data-s="'+escH(n)+'" onclick="this.classList.toggle(\'on\');this.setAttribute(\'aria-pressed\',this.classList.contains(\'on\'))">'+sitIcon(n)+' '+escH(n)+'</button>'; }).join('');
}
function peAddSit(inp){
  var v=inp.value.trim(); if(!v) return;
  var box=document.getElementById('pe-sits'), ex=[].filter.call(box.querySelectorAll('.pe-sit'),function(b){ return sitKey(b.getAttribute('data-s'))===sitKey(v); })[0];
  if(ex){ ex.classList.add('on'); ex.setAttribute('aria-pressed','true'); }
  else { var b=document.createElement('button'); b.type='button'; b.className='pe-sit on'; b.setAttribute('aria-pressed','true'); b.setAttribute('data-s',v);
    b.textContent=sitIcon(v)+' '+v; b.onclick=function(){ this.classList.toggle('on'); this.setAttribute('aria-pressed',this.classList.contains('on')); }; box.appendChild(b); }
  inp.value='';
}
function peWhenHint(w){
  return w==='core'?'Shows in “Every day”, every morning.':w==='days'?'Shows in “Today’s reflections” on the days you pick.':'Takes turns in “Today’s reflections” with the other rotating ones ('+MR_ROTATE+' a day, minus any set for that day).';
}
function peSetWhen(btn){
  var box=btn.parentNode; [].forEach.call(box.children,function(b){ var on=b===btn; b.classList.toggle('on',on); b.setAttribute('aria-checked',on); });
  var w=btn.getAttribute('data-w'), d=document.getElementById('pe-days'); if(d) d.hidden=w!=='days';
  var h=document.getElementById('pe-whenhint'); if(h) h.textContent=peWhenHint(w);
}
function peKwPreview(){
  var el=document.getElementById('pe-kwprev'), i=document.getElementById('pe-kw'); if(!el||!i) return;
  var terms=prTerms({keywords:i.value,title:(document.getElementById('pe-title')||{}).value||''}), n=0, by=[];
  prSources().forEach(function(src){ var c=src.items.filter(function(it){ return prScore(terms,it.text)>0; }).length; if(c){ n+=c; by.push(src.label+' '+c); } });
  el.textContent=n?'Matches '+n+' entries: '+by.join(' · '):'No matches yet in your other tabs.';
}
async function peSave(){
  var form=document.querySelector('#pe-modal .pe-form'); if(!form) return;
  var id=form.getAttribute('data-id'), v=function(x){ return (document.getElementById(x)||{}).value||''; };
  var title=v('pe-title').trim(); if(!title){ showToast('Give the principle a name.','error'); document.getElementById('pe-title').focus(); return; }
  var wb=form.querySelector('.pe-seg .on'), w=wb?wb.getAttribute('data-w'):'rotate';
  var days=[].map.call(form.querySelectorAll('.pe-day.on'),function(b){ return MR_DOW[+b.getAttribute('data-d')]; });
  if(w==='days'&&!days.length){ showToast('Pick at least one day, or choose Rotates.','error'); return; }
  var sits=[].map.call(form.querySelectorAll('.pe-sit.on'),function(b){ return b.getAttribute('data-s'); });
  var pend=(document.getElementById('pe-sit-new')||{}).value; if(pend&&pend.trim()&&sits.map(sitKey).indexOf(sitKey(pend))<0) sits.push(pend.trim());
  var p=principles.find(function(x){ return x.sheetId===id; }), isNew=!p;
  var nx={sheetId:id,group:v('pe-group').trim(),title:title,details:v('pe-details').trim(),core:w==='core',
    keywords:v('pe-kw').trim(),keyPoints:v('pe-kp').trim(),habit:v('pe-habit').trim(),days:w==='days'?days.join(', '):'',situations:sits.join(', '),astro:v('pe-astro').trim(),quick:v('pe-quick').trim(),reframe:v('pe-reframe').trim(),
    order:p?p.order:(principles.reduce(function(m,x){ return Math.max(m,x.order); },-1)+1),from:p?p.from:'Added in dashboard'};
  var old=p?Object.assign({},p):null;
  if(p) Object.assign(p,nx); else principles.push(nx);
  peEditId=''; renderPrEditor(); renderMorningRead();
  var ok=await postToSheet({sheet:'Principles',action:'save',sheetId:id,group:nx.group,title:nx.title,details:nx.details,core:nx.core?'yes':'',
    keywords:nx.keywords,keyPoints:nx.keyPoints,habit:nx.habit,days:nx.days,situations:nx.situations,astro:nx.astro,quick:nx.quick,reframe:nx.reframe,order:nx.order});
  if(!ok){ if(old) Object.assign(p,old); else principles=principles.filter(function(x){ return x!==nx; }); renderPrEditor(); renderMorningRead();
    showToast(LAST_SHEET_ERROR||'Couldn’t save. Try again.','error'); return; }
  showToast(isNew?'Added ✓':'Saved ✓','success');
}
function peMove(id,dir){
  var list=peSorted(), i=list.findIndex(function(x){ return x.sheetId===id; }), k=i+dir;
  if(i<0||k<0||k>=list.length) return;
  var t=list[i]; list[i]=list[k]; list[k]=t;
  list.forEach(function(x,n){ x.order=n; });
  renderPrEditor(); renderMorningRead();
  queueSave('pr-order',{sheet:'Principles',action:'reorder',ids:JSON.stringify(list.map(function(x){ return x.sheetId; }))});
  var b=document.querySelector('#pe-modal .pe-row[data-id="'+id+'"] .'+(dir<0?'pe-up':'pe-dn')); if(b&&!b.disabled) b.focus();
}
async function peDelete(id){
  var p=principles.find(function(x){ return x.sheetId===id; }); if(!p) return;
  if(!confirm('Delete “'+p.title+'” from your morning read?')) return;
  principles=principles.filter(function(x){ return x!==p; }); renderPrEditor(); renderMorningRead();
  var ok=await postToSheet({sheet:'Principles',action:'delete',sheetId:id});
  if(!ok){ principles.push(p); renderPrEditor(); renderMorningRead(); showToast(LAST_SHEET_ERROR||'Couldn’t delete.','error'); }
}
function peStartAdd(){ peEditId='pr'+Date.now(); renderPrEditor(); var t=document.getElementById('pe-title'); if(t) t.focus(); }
function peStartEdit(id){ peEditId=id; renderPrEditor(); var t=document.getElementById('pe-title'); if(t) t.focus(); }

function peWeekHTML(){
  var out='', d=isoToday();
  for(var i=0;i<7;i++){ var dd=foodShift(d,i), t=mrToday(dd);
    out+='<div class="pe-wd'+(i===0?' today':'')+'"><div class="pe-wdh">'+(i===0?'Today':MR_DOW[mrDow(dd)])+' <small>'+fgFmt(dd)+'</small></div><ul>'+
      t.pick.map(function(p){ return '<li class="'+(t.set.indexOf(p)>=0?'set':'')+'">'+escH(p.title)+'</li>'; }).join('')+'</ul></div>'; }
  return out;
}
function renderPrEditor(){
  var m=document.getElementById('pe-modal'); if(!m||m.hidden) return;
  var list=peSorted(), nCore=list.filter(function(p){ return p.core; }).length, nSet=list.filter(function(p){ return !p.core&&prDays(p).length; }).length;
  var editingNew=peEditId&&!principles.some(function(x){ return x.sheetId===peEditId; });
  var rows=list.map(function(p,i){
    if(p.sheetId===peEditId) return '<li class="pe-row editing" data-id="'+escH(p.sheetId)+'">'+peFormHTML(p)+'</li>';
    return '<li class="pe-row" data-id="'+escH(p.sheetId)+'">'+
      '<div class="pe-mv"><button type="button" class="rt-mini pe-up" aria-label="Move up"'+(i===0?' disabled':'')+' onclick="peMove(\''+escH(p.sheetId)+'\',-1)">↑</button>'+
      '<button type="button" class="rt-mini pe-dn" aria-label="Move down"'+(i===list.length-1?' disabled':'')+' onclick="peMove(\''+escH(p.sheetId)+'\',1)">↓</button></div>'+
      '<div class="pe-main"><div class="pe-t">'+escH(p.title)+' '+peWhenLabel(p)+'</div>'+
        '<div class="pe-s">'+(prSits(p).length?'<span class="pe-sitline">'+prSits(p).map(sitIcon).join(' ')+'</span> ':'')+(p.group?escH(p.group)+' · ':'')+(p.keywords?'<span class="pe-kw">🔎 '+escH(p.keywords.length>70?p.keywords.slice(0,69)+'…':p.keywords)+'</span>':'<span class="pe-kw none">no keywords</span>')+'</div></div>'+
      '<div class="pe-acts"><button type="button" class="btn pe-editbtn" onclick="peStartEdit(\''+escH(p.sheetId)+'\')">✎ Edit</button>'+
      '<button type="button" class="rt-mini del" aria-label="Delete '+escH(p.title)+'" onclick="peDelete(\''+escH(p.sheetId)+'\')">×</button></div></li>';
  }).join('');
  m.innerHTML='<div class="pr-card pe-card">'+
    '<div class="pr-top"><div><div class="pr-grp">Morning read</div><h2 class="pr-title" id="pe-title-h">Edit your principles</h2></div>'+
      '<button type="button" class="pr-x" aria-label="Close" onclick="closePrEditor()">×</button></div>'+
    '<p class="pr-det">'+nCore+' every day · '+nSet+' on set days · '+(list.length-nCore-nSet)+' rotating. Order here is the order you read them in.</p>'+
    '<div class="pe-bar"><button type="button" class="btn gold" onclick="peStartAdd()"'+(editingNew?' disabled':'')+'>+ Add a principle</button>'+
      '<button type="button" class="btn" aria-expanded="'+peWeekOpen+'" onclick="peWeekOpen=!peWeekOpen;renderPrEditor()">📅 '+(peWeekOpen?'Hide':'See')+' the week ahead</button></div>'+
    (peWeekOpen?'<div class="pe-week">'+peWeekHTML()+'</div><div class="fd-hint pe-weekhint">Today’s reflections for the next 7 days. <b>Bold</b> = set for that day; the rest rotate.</div>':'')+
    (editingNew?'<div class="pe-row editing pe-new" data-id="'+peEditId+'">'+peFormHTML({sheetId:peEditId})+'</div>':'')+
    '<ol class="pe-list">'+rows+'</ol></div>';
  var kw=document.getElementById('pe-kw'); if(kw){ kw.addEventListener('input',peKwPreview); peKwPreview(); }
}

/* Situations: the everyday moments a principle is for ("Getting a call", "Reading an email"…).
   Principles col L. The Morning read shows a "When I'm…" chip row; tap one to see just those principles. */
var PR_SITS=[['Getting a call','📞'],['Reading an email','📧'],['Sending an email','📤'],['Added to a mail trail','📨'],
  ['In a meeting','💬'],['Before a meeting','🗓️'],['In an argument','🗣️'],['Feeling angry','😤'],
  ['Someone is rude','🙄'],['Someone complains','👂'],['Getting feedback','📝'],['Giving feedback','🎯'],
  ['New task arrives','📥'],['Starting work','🚀'],['Under pressure','⏱️'],['Things going well','🎉'],
  ['Making plans','🧭'],['Agreeing on something','🤝'],['Money decision','💰'],['At home','🏠'],
  ['Feeling low','🌧️'],['Worrying','😟'],['Morning','🌅'],['End of day','🌙']];
var mrSit='';
function prSits(p){ return String(p.situations||'').split(',').map(function(s){ return s.trim(); }).filter(Boolean); }
function sitIcon(n){ var f=PR_SITS.filter(function(x){ return x[0].toLowerCase()===String(n).toLowerCase(); })[0]; return f?f[1]:'📍'; }
function sitKey(n){ return String(n).trim().toLowerCase(); }
function allSitsUsed(){
  var seen={}, out=[];
  principles.forEach(function(p){ prSits(p).forEach(function(s){ var k=sitKey(s); if(!seen[k]){ seen[k]=s; } }); });
  PR_SITS.forEach(function(x){ var k=sitKey(x[0]); if(seen[k]){ out.push(seen[k]); delete seen[k]; } });
  return out.concat(Object.keys(seen).map(function(k){ return seen[k]; }));
}
function mrSitBar(){
  var used=allSitsUsed(); if(!used.length) return '';
  return '<div class="mr-sitbar" role="group" aria-label="Quick look by situation"><span class="mr-sitlbl">When I’m…</span>'+
    used.map(function(s){ var on=sitKey(s)===sitKey(mrSit);
      return '<button type="button" class="mr-sit'+(on?' on':'')+'" aria-pressed="'+on+'" onclick="mrPickSit('+jsArg(s)+')">'+sitIcon(s)+' '+escH(s)+'</button>'; }).join('')+'</div>';
}
function mrPickSit(s){ mrSit=sitKey(s)===sitKey(mrSit)?'':s; renderMorningRead();
  var b=document.querySelector('#mr-body .mr-sit.on')||document.querySelector('#mr-body .mr-sitbar .mr-sit'); if(b) b.focus(); }
function mrSitTags(p){ var ss=prSits(p); if(!ss.length) return '';
  return '<div class="mr-tags">'+ss.map(function(s){ return '<span class="mr-tag">'+sitIcon(s)+' '+escH(s)+'</span>'; }).join('')+'</div>'; }

/* Quick read (default): title + the first sentence of the details; chart lines and tags stay in the popup */
function mrQuick(){ try{ return localStorage.getItem('mr_view')!=='full'; }catch(e){ return true; } }
function mrSetView(v){ try{ localStorage.setItem('mr_view',v); }catch(e){} renderMorningRead(); }
function mrIsFeel(p){ return /^how i feel/i.test(p.group||''); }
function mrFirst(t){ t=String(t||'').trim(); var m=t.match(/^.*?[.!?](?=\s|$)/); return m?m[0]:t; }
function mrItem(p,i,showGroup){
  return '<li><button type="button" class="mr-it" onclick="openPrinciple(\''+escH(p.sheetId)+'\',this)" title="See what else you\u2019ve written about this">'+(i!=null?'<span class="mr-n">'+(i+1)+'</span>':'')+
    '<div class="mr-tx"><div class="mr-t">'+escH(p.title)+(showGroup&&p.group?' <span class="mr-g">'+escH(p.group)+'</span>':'')+'</div>'+
    (mrQuick()
      ? ((p.quick||p.details)?'<div class="mr-d">'+escH(p.quick||mrFirst(p.details))+'</div>':'')
      : (p.details?'<div class="mr-d">'+escH(p.details)+'</div>':'')+(p.astro?'<div class="mr-astro"><span aria-hidden="true">\u2728</span> '+escH(p.astro)+'</div>':'')+mrSitTags(p))+
    '</div><span class="mr-go" aria-hidden="true">\u203a</span></button></li>';
}
/* Search across every principle (title, think line, details, keywords, key points, habit, feel-good). */
var mrQ='';
function mrSearch(q){
  mrQ=String(q||'').trim();
  var sr=document.getElementById('mr-sr'), body=document.getElementById('mr-body'), foot=document.getElementById('mr-foot');
  if(!sr) return;
  var on=!!mrQ; sr.hidden=!on; if(body) body.hidden=on; if(foot) foot.hidden=on;
  var clr=document.getElementById('mr-qx'); if(clr) clr.hidden=!on;
  if(!on){ sr.innerHTML=''; return; }
  var terms=mrQ.toLowerCase().split(/\s+/).filter(function(w){ return w.length>1; });
  if(!terms.length){ sr.innerHTML=''; return; }
  var F=[['title',6],['quick',3],['keywords',3],['group',2],['details',2],['keyPoints',1],['habit',1],['reframe',1],['situations',1]];
  var hits=principles.map(function(p){
    var sc=0, all=terms.every(function(w){
      var got=0; F.forEach(function(f){ if(String(p[f[0]]||'').toLowerCase().indexOf(w)>=0) got+=f[1]; }); sc+=got; return got>0; });
    return {p:p,s:all?sc+(p.core?1:0):0};
  }).filter(function(h){ return h.s>0; }).sort(function(a,b){ return b.s-a.s||a.p.order-b.p.order; });
  sr.innerHTML='<div class="mr-sec"><div class="mr-h mr-hrow"><span>'+hits.length+' match'+(hits.length===1?'':'es')+' for \u201c'+escH(mrQ)+'\u201d</span></div>'+
    (hits.length?'<ul class="mr-list mr-feel">'+hits.map(function(h){ return mrItem(h.p,null,true); }).join('')+'</ul>'
      :'<div class="fd-note">Nothing matches. Try a shorter word, like \u201canger\u201d, \u201csleep\u201d or \u201cjob\u201d.</div>')+'</div>';
}
function renderMorningRead(){
  var box=document.getElementById('mr-box'); if(!box) return;
  var body=document.getElementById('mr-body'), meta=document.getElementById('mr-meta');
  if(prUnsupported){ body.innerHTML='<div class="fd-note">The morning read needs the updated <b>Code.gs</b>. Deploy it (Manage deployments → New version), then reload.</div>'; meta.textContent=''; return; }
  if(!prLoaded){ body.innerHTML='<div class="fd-note">'+(prFailed?'Couldn’t load. Reload the page to try again.':'Loading…')+'</div>'; return; }
  if(!principles.length){ body.innerHTML='<div class="fd-note">Your Principles tab is empty. Add a few rows there (mark the daily ones <b>yes</b> under Core).</div>'; return; }

  var read=false, streak=ciLoaded?mrStreak():0, t=mrToday();
  meta.innerHTML=(streak?'<span class="mr-streak">🔥 '+streak+'-day streak</span>':'<span class="mr-time">'+(mrQuick()?'~2 min':'~8 min')+'</span>')+
    '<span class="mr-view" role="group" aria-label="How much to show">'+
      '<button type="button" class="'+(mrQuick()?'on':'')+'" aria-pressed="'+mrQuick()+'" onclick="mrSetView(\'quick\')" title="Title and one line each">Quick</button>'+
      '<button type="button" class="'+(mrQuick()?'':'on')+'" aria-pressed="'+!mrQuick()+'" onclick="mrSetView(\'full\')" title="Full details, chart notes and situations">Full</button></span>'+
    '<button type="button" class="mr-edit mr-cards" onclick="fcOpen(this)" title="One principle at a time, like flashcards">\ud83c\udccf Cards</button>'+
    '<button type="button" class="mr-edit" onclick="openPrEditor()" title="Edit, reorder and schedule your principles">\u270e Edit</button>';
  box.classList.toggle('done',read&&!mrOpen);
  if(mrQ) mrSearch(mrQ);

  var foot=document.getElementById('mr-foot');
  if(mrSit){
    var hits=principles.slice().sort(function(a,b){ return a.order-b.order; }).filter(function(p){ return prSits(p).some(function(s){ return sitKey(s)===sitKey(mrSit); }); });
    if(foot) foot.innerHTML='';
    body.innerHTML=mrSitBar()+'<div class="mr-sec"><div class="mr-h">'+sitIcon(mrSit)+' '+escH(mrSit)+' \u00b7 '+hits.length+' principle'+(hits.length!==1?'s':'')+
      ' <button type="button" class="mr-clear" onclick="mrPickSit('+jsArg(mrSit)+')">Show all</button></div><ol class="mr-list mr-feel">'+hits.map(function(p,i){ return mrItem(p,i,true); }).join('')+'</ol></div>';
    return;
  }
  if(false){
    if(foot) foot.innerHTML='';
    body.innerHTML=mrSitBar()+'<div class="mr-donebar"><span class="mr-ok">✓ Read today</span>'+
      '<span class="mr-core-line">'+t.core.map(function(p){ return escH(p.title); }).join(' · ')+'</span>'+
      '<button type="button" class="btn mr-again" onclick="mrOpen=true;renderMorningRead()">Read again</button></div>';
    return;
  }
  var sec=function(k,title,items,list){
    if(!items.length) return '';
    var done=rdHas(k), open=!done||mrSecOpen[k];
    var head='<div class="mr-h mr-hrow"><span>'+title+(done?' <span class="mr-hdone">\u2713 read today</span>':'')+'</span>'+
      (done&&k!=='everyday'?'<button type="button" class="mr-clear" onclick="mrSecOpen[\''+k+'\']=!mrSecOpen[\''+k+'\'];renderMorningRead()">'+(open?'Hide':'Read again')+'</button>':'')+rdBtn(k)+'</div>';
    if(!open&&k!=='everyday') return '<div class="mr-sec mr-sec-done">'+head+'<div class="mr-core-line">'+items.map(function(p){ return escH(p.title); }).join(' \u00b7 ')+'</div></div>';
    return '<div class="mr-sec">'+head+list+
      (done?'':'<div class="mr-secfoot"><button type="button" class="btn gold rd-big" onclick="rdToggle(\''+k+'\')"'+(ciLoaded?'':' disabled')+'>\u2713 Done reading</button></div>')+'</div>';
  };
  body.innerHTML=mrSitBar()+
    sec('everyday','Today\u2019s 3'+(t.pages>1?' <span class="mr-pg"><button type="button" data-n="-1" onclick="mrPage(-1)" aria-label="Previous 3">\u2039</button><span>'+(t.page+1)+' / '+t.pages+'</span><button type="button" data-n="1" onclick="mrPage(1)" aria-label="Next 3">\u203a</button></span>':''),t.pick,
      '<ul class="mr-list mr-feel">'+t.pick.map(function(p){ return mrItem(p,null,true); }).join('')+'</ul>');
  if(foot) foot.innerHTML='<div class="mr-foot"><span class="fd-hint">Tap a principle to go deeper. Every-day ones (set in <b>\u270e Edit</b>) come first; \u203a for the next 3.</span></div>';
  rdPaint();
}

/* ═══════════════════════════════════════════════════
   FLASHCARDS — the Morning read one principle at a time: what to do, why,
   then Next. Deck = Every day + Today's reflections (or the chosen situation).
   Swipe, arrow keys or the buttons move between cards.
═══════════════════════════════════════════════════ */
var fcDeck=[], fcI=0, fcLastFocus=null, fcTX=null, fcMoved=null;
var FC_FEED=[['pick','feed-pick','My pick'],['learn','feed-learning','My learning'],
  ['kun','feed-kundali','Kundali'],['guide','feed-guide','Guide'],['grat','feed-gratitude','Gratitude']];
/* Feed cards are the real feed elements, moved into the card while it's showing and put back afterwards,
   so their links, notes, ‹ › and Done keep working. */
function fcRestore(){
  if(!fcMoved) return; var x=fcMoved; fcMoved=null;
  x.el.classList.remove('fc-feed');
  if(x.next&&x.next.parentNode===x.parent) x.parent.insertBefore(x.el,x.next); else x.parent.appendChild(x.el);
}
function fcBuild(){
  if(mrSit) return principles.slice().sort(function(a,b){ return a.order-b.order; })
    .filter(function(p){ return prSits(p).some(function(s){ return sitKey(s)===sitKey(mrSit); }); })
    .map(function(p){ return {p:p,tag:sitIcon(mrSit)+' '+mrSit}; });
  var t=mrToday();
  var feed=FC_FEED.filter(function(f){ return document.getElementById(f[1]); }).map(function(f){ return {feed:f[1],tag:'My feed \u00b7 '+f[2],k:f[0]}; });
  return t.pick.map(function(p){ return {p:p,tag:p.core?'Every day':'To reflect on',k:'everyday'}; }).concat(feed);
}
/* One saved post per card, different each day. Prefer posts that match the principle's keywords;
   if none match (or all were used by earlier cards), take any unused post. The day number rotates the choice. */
function fcAssignPosts(){
  var ps=(posts||[]).filter(function(x){ return x&&(x.heading||x.desc); });
  var used={}, day=mrDayNo(isoToday());
  fcDeck.forEach(function(c){ c.post=null; c.postMatch=false; });
  if(!ps.length) return;
  // pass 1: cards with matching posts (heading words count double), rotating among the best few each day
  fcDeck.forEach(function(c,i){
    if(!c.p) return;
    var terms=prTerms(c.p);
    var hits=ps.map(function(x,k){ return {k:k,s:2*prScore(terms,x.heading||'')+prScore(terms,x.desc||'')}; })
      .filter(function(h){ return h.s>0&&!used[h.k]; }).sort(function(a,b){ return b.s-a.s||a.k-b.k; });
    if(!hits.length) return;
    var top=hits.slice(0,Math.max(3,hits.filter(function(h){ return h.s===hits[0].s; }).length));
    var k=top[(day+i)%top.length].k; used[k]=1; c.post=ps[k]; c.postMatch=true;
  });
  // pass 2: the rest get any unused post, different each day
  var free=ps.map(function(x,k){ return k; }).filter(function(k){ return !used[k]; });
  fcDeck.forEach(function(c,i){
    if(c.post||!c.p) return;
    if(!free.length) free=ps.map(function(x,k){ return k; });
    var at=(day*7+i*13)%free.length; c.post=ps[free[at]]; free.splice(at,1);
  });
}
function fcPostHTML(c){
  var x=c.post; if(!x) return '';
  var safe=/^https?:\/\//i.test(x.url||''), d=String(x.desc||'').replace(/\s+/g,' ').trim();
  var h=escH(x.heading||d);
  return '<div class="fc-post"><span class="pr-habit-l">📌 Today’s post'+(c.postMatch?'':' · to reflect on')+'</span>'+
    (safe?'<a class="fc-post-h" href="'+escH(x.url)+'" target="_blank" rel="noopener">'+h+' ↗</a>':'<b class="fc-post-h">'+h+'</b>')+
    (d&&x.heading?'<p class="fc-drop2">'+escH(d)+'</p>':'')+'</div>';
}
function fcOpen(btn){
  if(!prLoaded||!principles.length){ showToast('Still loading. Try again in a moment.','error'); return; }
  fcDeck=fcBuild(); fcI=0; if(!fcDeck.length) return; fcAssignPosts();
  fcLastFocus=btn||document.activeElement;
  var m=document.getElementById('fc-modal');
  if(!m){ m=document.createElement('div'); m.id='fc-modal'; m.className='pr-modal fc-modal';
    m.setAttribute('role','dialog'); m.setAttribute('aria-modal','true'); m.setAttribute('aria-label','Morning read cards');
    m.addEventListener('click',function(e){ if(e.target===m) fcClose(); });
    m.addEventListener('touchstart',function(e){ var t=e.changedTouches[0]; fcTX=[t.clientX,t.clientY]; },{passive:true});
    m.addEventListener('touchend',function(e){ if(!fcTX) return; var t=e.changedTouches[0], dx=t.clientX-fcTX[0], dy=t.clientY-fcTX[1]; fcTX=null;
      if(Math.abs(dx)>60&&Math.abs(dx)>Math.abs(dy)*1.5) fcGo(dx<0?1:-1); },{passive:true});
    document.body.appendChild(m); }
  m.hidden=false; document.body.style.overflow='hidden'; fcRender();
}
function fcClose(){
  var m=document.getElementById('fc-modal'); if(!m||m.hidden) return;
  fcRestore();
  m.hidden=true; document.body.style.overflow='';
  if(fcLastFocus&&fcLastFocus.focus) fcLastFocus.focus();
}
function fcGo(n){ var to=fcI+n; if(to<0||to>fcDeck.length) return; fcI=to; fcRender(); }
function fcMore(){ var c=fcDeck[fcI]; if(!c||!c.p) return; fcClose(); openPrinciple(c.p.sheetId); }
function fcMarkRead(){
  var ks={}; fcDeck.forEach(function(c){ if(c.k) ks[c.k]=1; });
  Object.keys(ks).forEach(function(k){ if(!rdHas(k)) rdToggle(k); });
  showToast('Marked as read 🙏'); fcRender();
}
function fcRender(){
  var m=document.getElementById('fc-modal'); if(!m) return;
  fcRestore();
  var N=fcDeck.length, pct=Math.round(Math.min(fcI+1,N)/N*100);
  var bar='<div class="fc-bar" aria-hidden="true"><span style="width:'+(fcI>=N?100:pct)+'%"></span></div>';
  if(fcI>=N){
    var ks={}; fcDeck.forEach(function(c){ if(c.k) ks[c.k]=1; });
    var allDone=Object.keys(ks).every(function(k){ return rdHas(k); });
    m.innerHTML='<div class="pr-card fc-card fc-end">'+bar+
      '<div class="fc-endic" aria-hidden="true">🙏</div><h2 class="pr-title">All '+N+' done</h2>'+
      '<p class="fc-endt">Go gently today. Humble, grateful, and kind.</p>'+
      '<div class="fc-endb">'+(Object.keys(ks).length?(allDone?'<span class="mr-ok">✓ Marked as read today</span>':'<button type="button" class="btn gold" onclick="fcMarkRead()"'+(ciLoaded?'':' disabled')+'>✓ Mark all as read today</button>'):'')+
      '<button type="button" class="btn" onclick="fcI=0;fcRender()">↺ Start again</button><button type="button" class="btn" onclick="fcClose()">Close</button></div></div>';
    var b=m.querySelector('.fc-endb .btn'); if(b) b.focus(); return;
  }
  var c=fcDeck[fcI], p=c.p;
  if(c.feed){
    m.innerHTML='<div class="pr-card fc-card">'+bar+
      '<div class="pr-top"><div class="pr-grp">'+escH(c.tag)+'</div>'+
        '<div class="fc-top-r"><span class="fc-n">'+(fcI+1)+' / '+N+'</span><button type="button" class="pr-x" aria-label="Close" onclick="fcClose()">\u00d7</button></div></div>'+
      '<div class="fc-body fc-feedbody"><div class="fc-slot"></div></div>'+
      '<div class="fc-nav"><button type="button" class="btn fc-prev" onclick="fcGo(-1)"'+(fcI?'':' disabled')+' aria-label="Previous card">\u2039 Back</button><span></span>'+
        '<button type="button" class="btn gold fc-next" onclick="fcGo(1)">'+(fcI===N-1?'Finish \u2713':'Next \u203a')+'</button></div></div>';
    var el=document.getElementById(c.feed), slot=m.querySelector('.fc-slot');
    if(el&&slot){ fcMoved={el:el,parent:el.parentNode,next:el.nextSibling}; el.classList.add('fc-feed'); slot.appendChild(el); }
    m.scrollTop=0; fcFit();
    var nf=m.querySelector('.fc-next'); if(nf) nf.focus({preventScroll:true});
    return;
  }
  var essence=p.quick||mrFirst(p.details);
  m.innerHTML='<div class="pr-card fc-card">'+bar+
    '<div class="pr-top"><div class="pr-grp">'+escH(c.tag)+(p.group&&p.group!==c.tag?' · '+escH(p.group):'')+'</div>'+
      '<div class="fc-top-r"><span class="fc-n">'+(fcI+1)+' / '+N+'</span><button type="button" class="pr-x" aria-label="Close" onclick="fcClose()">×</button></div></div>'+
    '<div class="fc-body">'+
    '<h2 class="pr-title fc-title" id="fc-title">'+escH(p.title)+'</h2>'+
    (essence?'<p class="fc-ess">'+escH(essence)+'</p>':'')+
    (p.habit?'<div class="pr-habit"><span class="pr-habit-l">✅ What to do</span><span class="pr-habit-t">'+escH(p.habit)+'</span></div>':'')+
    (p.reframe?'<div class="pr-feel"><span class="pr-habit-l">\ud83c\udf31 Think differently</span><span class="pr-feel-t">'+escH(p.reframe)+'</span></div>':'')+
    (p.details&&p.details!==essence?'<div class="fc-why"><span class="pr-habit-l">💡 Why</span><p>'+escH(p.details)+'</p></div>':'')+
    (p.astro?'<div class="pr-astro fc-drop1"><span class="pr-habit-l">✨ From my chart</span><span class="pr-astro-t">'+escH(p.astro)+'</span></div>':'')+
    fcPostHTML(c)+'</div>'+
    '<div class="fc-nav">'+
      '<button type="button" class="btn fc-prev" onclick="fcGo(-1)"'+(fcI?'':' disabled')+' aria-label="Previous card">‹ Back</button>'+
      '<button type="button" class="fc-more" onclick="fcMore()" title="Key points and everything related">More</button>'+
      '<button type="button" class="btn gold fc-next" onclick="fcGo(1)">'+(fcI===N-1?'Finish ✓':'Next ›')+'</button></div></div>';
  fcFit();
  var nx=m.querySelector('.fc-next'); if(nx) nx.focus({preventScroll:true});
}
/* Make the card fit one screen: shrink the text step by step; if still too tall, hide the post's description,
   then the chart note, and only as a last resort let the card scroll. */
function fcFit(){
  var m=document.getElementById('fc-modal'); if(!m||m.hidden) return;
  var card=m.querySelector('.fc-card'), body=m.querySelector('.fc-body'); if(!card||!body) return;
  card.classList.remove('fc-hide1','fc-hide2','fc-hide3','fc-scroll');
  var over=function(){ return body.scrollHeight>body.clientHeight+1; }, s=1;
  card.style.setProperty('--fcs',1);
  while(over()&&s>0.8){ s=Math.round((s-0.04)*100)/100; card.style.setProperty('--fcs',s); }
  if(over()) card.classList.add('fc-hide2');
  if(over()) card.classList.add('fc-hide1');
  if(over()) card.classList.add('fc-hide3');
  while(over()&&s>0.7){ s=Math.round((s-0.03)*100)/100; card.style.setProperty('--fcs',s); }
  if(over()) card.classList.add('fc-scroll');
}
window.addEventListener('resize',function(){ fcFit(); });
document.addEventListener('keydown',function(e){
  var m=document.getElementById('fc-modal'); if(!m||m.hidden) return;
  if(e.key==='Escape') fcClose();
  else if(e.key==='ArrowRight') fcGo(1);
  else if(e.key==='ArrowLeft') fcGo(-1);
});

/* ═══════════════════════════════════════════════════
   IMPROVEMENT TRACKER — bad habits I'm changing. Each habit has a
   7-day strip, days since the last slip, and a log of every time it
   came up: date · what happened · how I responded · handled / slipped.
   "No slip today" logs a clean day. Sheets: ImproveHabits, ImproveInstances.
═══════════════════════════════════════════════════ */
var impHabits=[], impInst=[], impLoaded=false, impUnsupported=false, impFailed=false;
var impLogFor='', impLogDate='', impEditInst='', impEditHabit='', impShowAll={}, impRetiredOpen=false;
var IMP_OUT={handled:['👍','Handled it','#C9A84C'],slipped:['👎','Slipped','#E07B7B'],clean:['✓','No slip','#6BBF8E']};

function replaceImproveFromSheet(d){
  if(!d||!Array.isArray(d.habits)) return;
  impLoaded=true; impUnsupported=false; impFailed=false;
  impHabits=d.habits.slice(); impInst=(d.instances||[]).slice();
  renderImprove(); renderTodayHabits();
}
async function loadImproveDirect(){
  if(impLoaded) return;
  var r=await sheetFetch(WORKER_URL+'?action=getImprove',null,20000);
  if(r&&r.status==='ok'&&r.improve){ replaceImproveFromSheet(r.improve); return; }
  if(!impLoaded){ impUnsupported=true; renderImprove(); }
}
function markImproveFailed(){ if(impLoaded||impUnsupported) return; impFailed=true; renderImprove(); }

function impOf(hid){ return impInst.filter(function(x){ return x.habitId===hid; }); }
function impDay(hid,d){ var xs=impOf(hid).filter(function(x){ return x.date===d; });
  if(!xs.length) return ''; if(xs.some(function(x){ return x.outcome==='slipped'; })) return 'slipped';
  if(xs.some(function(x){ return x.outcome==='handled'; })) return 'handled'; return 'clean'; }
function impSinceSlip(h){
  var s=impOf(h.sheetId).filter(function(x){ return x.outcome==='slipped'; }).map(function(x){ return x.date; }).sort().pop();
  var from=s||h.addedOn||isoToday(); return {n:tySpan(from,isoToday())-(s?1:0), since:!!s};
}

async function impAddHabit(){
  var n=document.getElementById('imp-new'), ins=document.getElementById('imp-new-instead');
  var v=n?n.value.trim():''; if(!v){ if(n) n.focus(); showToast('Write the habit you want to change.','error'); return; }
  var h={sheetId:'ih'+Date.now(),habit:v,instead:ins?ins.value.trim():'',order:impHabits.length,addedOn:isoToday(),status:'active'};
  impHabits.push(h); n.value=''; if(ins) ins.value=''; renderImprove();
  var ok=await postToSheet({sheet:'Improve',kind:'habit',sheetId:h.sheetId,habit:h.habit,instead:h.instead,order:h.order,addedOn:h.addedOn,status:'active'});
  if(!ok){ impHabits=impHabits.filter(function(x){ return x!==h; }); renderImprove(); showToast(LAST_SHEET_ERROR||'Couldn’t add it.','error'); return; }
  showToast('Tracking “'+h.habit+'” ✓','success');
}
async function impSaveHabit(id){
  var h=impHabits.find(function(x){ return x.sheetId===id; }); if(!h) return;
  var t=(document.getElementById('imp-eh-'+id)||{}).value||'', i=(document.getElementById('imp-ei-'+id)||{}).value||'';
  if(!t.trim()){ showToast('The habit can’t be empty.','error'); return; }
  var old=Object.assign({},h); h.habit=t.trim(); h.instead=i.trim(); impEditHabit=''; renderImprove();
  var ok=await postToSheet({sheet:'Improve',kind:'habit',sheetId:id,habit:h.habit,instead:h.instead,status:h.status});
  if(!ok){ Object.assign(h,old); renderImprove(); showToast(LAST_SHEET_ERROR||'Couldn’t save.','error'); }
}
async function impSetStatus(id,st){
  var h=impHabits.find(function(x){ return x.sheetId===id; }); if(!h) return;
  if(st==='retired'&&!confirm('Move “'+h.habit+'” to “Changed for good”? Its history stays.')) return;
  var old=h.status; h.status=st; renderImprove();
  var ok=await postToSheet({sheet:'Improve',kind:'habit',sheetId:id,habit:h.habit,instead:h.instead,status:st});
  if(!ok){ h.status=old; renderImprove(); showToast(LAST_SHEET_ERROR||'Couldn’t save.','error'); return; }
  showToast(st==='retired'?'Well done ✓':'Back on your list','success');
}
async function impDeleteHabit(id){
  var h=impHabits.find(function(x){ return x.sheetId===id; }); if(!h) return;
  var n=impOf(id).length;
  if(!confirm('Delete “'+h.habit+'”'+(n?' and its '+n+' logged entr'+(n>1?'ies':'y'):'')+'? This can’t be undone.')) return;
  impHabits=impHabits.filter(function(x){ return x!==h; }); var gone=impOf(id); impInst=impInst.filter(function(x){ return x.habitId!==id; }); renderImprove();
  var ok=await postToSheet({sheet:'Improve',kind:'habit',action:'delete',sheetId:id});
  if(!ok){ impHabits.push(h); impInst=impInst.concat(gone); renderImprove(); showToast(LAST_SHEET_ERROR||'Couldn’t delete.','error'); return; }
  gone.forEach(function(x){ queueSave('ii-del:'+x.sheetId,{sheet:'Improve',kind:'instance',action:'delete',sheetId:x.sheetId}); });
}

/* "Habits I'm following" can log instances too. Their entries live in ImproveInstances
   with habitId "hf<hash of the wording>"; editing the wording relinks them. */
function hfId(t){ var h=5381, s=String(t); for(var i=0;i<s.length;i++) h=((h<<5)+h+s.charCodeAt(i))|0; return 'hf'+(h>>>0).toString(36); }
var hfOpen={};
function impTarget(id){
  var h=impHabits.find(function(x){ return x.sheetId===id; }); if(h) return h;
  var t=(habitList||[]).find(function(x){ return hfId(x)===id; });
  return t?{sheetId:id,habit:t,follow:true}:null;
}
function hfRelink(oldT,newT){
  var a=hfId(oldT), b=hfId(newT); if(a===b) return;
  impInst.forEach(function(x){ if(x.habitId!==a) return; x.habitId=b; x.habit=newT;
    queueSave('ii:'+x.sheetId,{sheet:'Improve',kind:'instance',sheetId:x.sheetId,habitId:b,habit:newT,date:x.date,instance:x.instance,response:x.response,outcome:x.outcome}); });
  if(hfOpen[a]){ hfOpen[b]=1; delete hfOpen[a]; }
}
function hfPanelHTML(t){
  var id=hfId(t);
  if(impLogFor===id) return '<div class="hf-panel">'+impLogFormHTML({sheetId:id,habit:t})+'</div>';
  var log=impOf(id).filter(function(x){ return x.outcome!=='clean'; }).sort(function(a,b){ return b.date.localeCompare(a.date)||b.sheetId.localeCompare(a.sheetId); });
  if(!log.length) return '';
  var open=!!hfOpen[id], c={handled:0,slipped:0}; log.forEach(function(x){ if(c[x.outcome]!=null) c[x.outcome]++; });
  return '<div class="hf-panel"><button type="button" class="hf-sum" aria-expanded="'+open+'" onclick="hfOpen['+jsArg(id)+']=!hfOpen['+jsArg(id)+'];renderTodayHabits()">'+
      '<span class="ty-hcar">\u25b8</span> '+log.length+' logged \u00b7 \uD83D\uDC4D '+c.handled+' \u00b7 \uD83D\uDC4E '+c.slipped+' \u00b7 last '+feedDate(log[0].date)+'</button>'+
    (open?'<ul class="imp-list hf-list">'+log.map(function(x){ var o=IMP_OUT[x.outcome]||IMP_OUT.handled;
      return '<li><div class="imp-lh"><span class="imp-ld">'+feedDate(x.date)+'</span><span class="imp-pill '+x.outcome+'">'+o[0]+' '+o[1]+'</span>'+
        '<span class="imp-la"><button type="button" class="rt-mini" aria-label="Edit entry" onclick="impOpenLog('+jsArg(id)+','+jsArg(x.date)+','+jsArg(x.sheetId)+')">\u270e</button>'+
        '<button type="button" class="rt-mini del" aria-label="Delete entry" onclick="impDeleteInst('+jsArg(x.sheetId)+')">\u00d7</button></span></div>'+
        '<div class="imp-li">'+escH(x.instance)+'</div>'+(x.response?'<div class="imp-lr">\u2192 '+escH(x.response)+'</div>':'')+'</li>'; }).join('')+'</ul>':'')+
  '</div>';
}
function impOpenLog(hid,date,instId){
  if(!impLoaded){ showToast('Still loading. Try again in a moment.','error'); return; }
  impLogFor=hid; impLogDate=date||isoToday(); impEditInst=instId||''; renderImprove(); renderTodayHabits();
  var f=document.getElementById('imp-l-inst'); if(f) f.closest('.imp-log').scrollIntoView({block:'nearest',behavior:'smooth'});
  var t=document.getElementById('imp-l-inst'); if(t) t.focus();
}
function impPickOutcome(btn){ [].forEach.call(btn.parentNode.children,function(b){ var on=b===btn; b.classList.toggle('on',on); b.setAttribute('aria-checked',on); }); }
async function impSaveLog(){
  var h=impTarget(impLogFor); if(!h) return;
  var date=(document.getElementById('imp-l-date')||{}).value||'', inst=((document.getElementById('imp-l-inst')||{}).value||'').trim(),
      resp=((document.getElementById('imp-l-resp')||{}).value||'').trim(), ob=document.querySelector('.imp-log .imp-out .on');
  if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||date>isoToday()){ showToast('Pick today or an earlier date.','error'); return; }
  if(!inst){ showToast('Write what happened.','error'); document.getElementById('imp-l-inst').focus(); return; }
  if(!ob){ showToast('Did you handle it, or slip?','error'); return; }
  var out=ob.getAttribute('data-o'), x=impEditInst?impInst.find(function(y){ return y.sheetId===impEditInst; }):null, old=x?Object.assign({},x):null;
  if(x) Object.assign(x,{date:date,instance:inst,response:resp,outcome:out});
  else { x={sheetId:'ii'+Date.now(),habitId:h.sheetId,habit:h.habit,date:date,instance:inst,response:resp,outcome:out}; impInst.push(x);
    impInst=impInst.filter(function(y){ return !(y.habitId===h.sheetId&&y.date===date&&y.outcome==='clean'); }); }
  impLogFor=''; impEditInst=''; if(h.follow) hfOpen[h.sheetId]=1; else impShowAll[h.sheetId]=1; renderImprove(); renderTodayHabits();
  var ok=await postToSheet({sheet:'Improve',kind:'instance',sheetId:x.sheetId,habitId:h.sheetId,habit:h.habit,date:date,instance:inst,response:resp,outcome:out});
  if(!ok){ if(old) Object.assign(x,old); else impInst=impInst.filter(function(y){ return y!==x; }); renderImprove(); renderTodayHabits(); showToast(LAST_SHEET_ERROR||'Couldn’t save.','error'); return; }
  showToast(out==='handled'?'Logged. Nicely handled ✓':'Logged. Tomorrow’s a new day.','success');
}
async function impToggleClean(hid){
  var d=isoToday(), c=impOf(hid).find(function(x){ return x.date===d&&x.outcome==='clean'; });
  var h=impHabits.find(function(x){ return x.sheetId===hid; }); if(!h) return;
  if(c){ impInst=impInst.filter(function(x){ return x!==c; }); renderImprove();
    var ok0=await postToSheet({sheet:'Improve',kind:'instance',action:'delete',sheetId:c.sheetId});
    if(!ok0){ impInst.push(c); renderImprove(); showToast(LAST_SHEET_ERROR||'Couldn’t undo.','error'); } return; }
  var x={sheetId:'ii'+Date.now(),habitId:hid,habit:h.habit,date:d,instance:'',response:'',outcome:'clean'}; impInst.push(x); renderImprove();
  var ok=await postToSheet({sheet:'Improve',kind:'instance',sheetId:x.sheetId,habitId:hid,habit:h.habit,date:d,instance:'',response:'',outcome:'clean'});
  if(!ok){ impInst=impInst.filter(function(y){ return y!==x; }); renderImprove(); showToast(LAST_SHEET_ERROR||'Couldn’t save.','error'); return; }
  showToast('No slip today ✓','success');
}
async function impDeleteInst(id){
  var x=impInst.find(function(y){ return y.sheetId===id; }); if(!x) return;
  if(!confirm('Delete this entry from '+feedDate(x.date)+'?')) return;
  impInst=impInst.filter(function(y){ return y!==x; }); renderImprove(); renderTodayHabits();
  var ok=await postToSheet({sheet:'Improve',kind:'instance',action:'delete',sheetId:id});
  if(!ok){ impInst.push(x); renderImprove(); renderTodayHabits(); showToast(LAST_SHEET_ERROR||'Couldn’t delete.','error'); }
}

function impLogFormHTML(h){
  var x=impEditInst?impInst.find(function(y){ return y.sheetId===impEditInst; }):null, out=x?x.outcome:'';
  return '<div class="imp-log">'+
    '<div class="imp-log-h">'+(x?'Edit entry':'Log an instance')+'</div>'+
    '<label class="pe-f"><span>Date</span><input class="sin imp-date" type="date" id="imp-l-date" max="'+isoToday()+'" value="'+(x?x.date:impLogDate)+'"></label>'+
    '<label class="pe-f"><span>What happened</span><textarea class="sin" id="imp-l-inst" rows="2" placeholder="e.g. Vendor missed the deadline again on the 4 PM call">'+escH(x?x.instance:'')+'</textarea></label>'+
    '<label class="pe-f"><span>How I responded</span><textarea class="sin" id="imp-l-resp" rows="2" placeholder="e.g. Took 3 breaths, said I’d reply by mail, and did after 10 minutes">'+escH(x?x.response:'')+'</textarea></label>'+
    '<div class="pe-f"><span>How did it go?</span><div class="pe-seg imp-out" role="radiogroup" aria-label="How did it go">'+
      ['handled','slipped'].map(function(o){ return '<button type="button" role="radio" data-o="'+o+'" aria-checked="'+(out===o)+'" class="'+(out===o?'on ':'')+'o-'+o+'" onclick="impPickOutcome(this)">'+IMP_OUT[o][0]+' '+(o==='handled'?'Handled it well':'Slipped')+'</button>'; }).join('')+
    '</div></div>'+
    '<div class="ty-foot"><button type="button" class="btn" onclick="impLogFor=\'\';impEditInst=\'\';renderImprove();renderTodayHabits()">Cancel</button><button type="button" class="btn gold" onclick="impSaveLog()">Save</button></div></div>';
}
function impCardHTML(h){
  var id=h.sheetId;
  var log=impOf(id).filter(function(x){ return x.outcome!=='clean'; }).sort(function(a,b){ return b.date.localeCompare(a.date)||b.sheetId.localeCompare(a.sheetId); });
  var lopen=!!impShowAll[id], lc={handled:0,slipped:0}; log.forEach(function(x){ if(lc[x.outcome]!=null) lc[x.outcome]++; });
  if(impEditHabit===id) return '<div class="imp-row editing"><div class="imp-hedit"><input class="sin" id="imp-eh-'+id+'" value="'+escH(h.habit)+'" maxlength="100"><input class="sin" id="imp-ei-'+id+'" value="'+escH(h.instead)+'" maxlength="160" placeholder="What I’ll do instead (optional)">'+
      '<div class="ty-foot"><button type="button" class="btn" onclick="impEditHabit=\'\';renderImprove()">Cancel</button><button type="button" class="btn gold" onclick="impSaveHabit(\''+id+'\')">Save</button></div></div></div>';
  return '<div class="imp-row">'+
    '<div class="imp-rmain"><div class="imp-name">'+escH(h.habit)+'</div>'+
      (h.instead?'<div class="imp-instead">Instead: '+escH(h.instead)+'</div>':'')+
      '<div class="imp-rline">'+
        (log.length?'<button type="button" class="hf-sum" aria-expanded="'+lopen+'" onclick="impShowAll['+jsArg(id)+']=!impShowAll['+jsArg(id)+'];renderImprove()">'+
          '<span class="ty-hcar">▸</span> '+log.length+' logged · 👍 '+lc.handled+' · 👎 '+lc.slipped+' · last '+feedDate(log[0].date)+'</button>'
          :'<span class="imp-none">Nothing logged yet</span>')+
    '<span class="th-habit-acts imp-racts"><button type="button" class="th-habit-log" onclick="impOpenLog(\''+id+'\')" title="Log a time this came up">+ Log</button>'+
      '<button type="button" class="th-habit-edit" title="Edit" aria-label="Edit '+escH(h.habit)+'" onclick="impEditHabit=\''+id+'\';renderImprove()">✎</button>'+
      '<button type="button" class="th-habit-edit" title="Changed for good" aria-label="Mark as changed for good" onclick="impSetStatus(\''+id+'\',\'retired\')">🏁</button>'+
      '<button type="button" class="th-habit-del" title="Delete" aria-label="Delete '+escH(h.habit)+'" onclick="impDeleteHabit(\''+id+'\')">×</button></span></div></div>'+
    (impLogFor===id?'<div class="hf-panel imp-panel">'+impLogFormHTML(h)+'</div>':'')+
    (log.length&&lopen&&impLogFor!==id?'<div class="hf-panel imp-panel"><ul class="imp-list hf-list">'+log.map(function(x){ var o=IMP_OUT[x.outcome]||IMP_OUT.handled;
      return '<li><div class="imp-lh"><span class="imp-ld">'+feedDate(x.date)+'</span><span class="imp-pill '+x.outcome+'">'+o[0]+' '+o[1]+'</span>'+
        '<span class="imp-la"><button type="button" class="rt-mini" aria-label="Edit entry" onclick="impOpenLog(\''+id+'\',\''+x.date+'\',\''+x.sheetId+'\')">✎</button>'+
        '<button type="button" class="rt-mini del" aria-label="Delete entry" onclick="impDeleteInst(\''+x.sheetId+'\')">×</button></span></div>'+
        '<div class="imp-li">'+escH(x.instance)+'</div>'+(x.response?'<div class="imp-lr">→ '+escH(x.response)+'</div>':'')+'</li>'; }).join('')+'</ul></div>':'')+
  '</div>';
}
function renderImprove(){
  var box=document.getElementById('imp-body'); if(!box) return;
  if(impUnsupported){ box.innerHTML='<div class="fd-note">The Improvement tracker needs the updated <b>Code.gs</b>. Deploy it (Manage deployments → New version), then reload.</div>'; return; }
  if(!impLoaded){ box.innerHTML='<div class="fd-note">'+(impFailed?'Couldn’t load. Reload the page to try again.':'Loading…')+'</div>'; return; }
  var act=impHabits.filter(function(h){ return h.status!=='retired'; }).sort(function(a,b){ return a.order-b.order; });
  var ret=impHabits.filter(function(h){ return h.status==='retired'; });
  setBadge('imp-badge',act.length);
  var b=document.getElementById('badge-improve'); if(b) b.textContent=act.length?act.length+' active':'';
  box.innerHTML=
    (act.length?'<div class="imp-rows">'+act.map(impCardHTML).join('')+'</div>':'<div class="fd-note">Add a habit you want to change, like “Reacting angrily on calls” or “Scrolling the phone in bed”.</div>')+
    '<div class="imp-add"><div class="imp-add-h">Add a habit to change</div>'+
      '<input class="sin" id="imp-new" maxlength="100" placeholder="The habit, e.g. Reacting angrily on calls" onkeydown="if(event.key===\'Enter\')impAddHabit()">'+
      '<input class="sin" id="imp-new-instead" maxlength="160" placeholder="What I’ll do instead (optional), e.g. 3 breaths, then reply by mail" onkeydown="if(event.key===\'Enter\')impAddHabit()">'+
      '<button type="button" class="btn gold" onclick="impAddHabit()">Add</button></div>'+
    (ret.length?'<details class="ml-done imp-ret"'+(impRetiredOpen?' open':'')+' ontoggle="impRetiredOpen=this.open"><summary>🏁 Changed for good <span class="ml-ct">'+ret.length+'</span></summary><ul class="imp-retl">'+
      ret.map(function(h){ return '<li><span>'+escH(h.habit)+'</span><span class="imp-rc">'+impOf(h.sheetId).filter(function(x){ return x.outcome!=='clean'; }).length+' entries</span>'+
        '<button type="button" class="btn" onclick="impSetStatus(\''+h.sheetId+'\',\'active\')">Track again</button></li>'; }).join('')+'</ul></details>':'');
}

/* ═══════════════════════════════════════════════════
   MY THOUGHTS (Morning tab) — a thought and a real-life example.
   Sheet: MyThoughts. Newest first; 5 shown, then "Show all".
═══════════════════════════════════════════════════ */
var myThoughts=[], mtLoaded=false, mtUnsupported=false, mtFailed=false, mtEditId='', mtAll=false;
function replaceMyThoughtsFromSheet(rows){
  if(!Array.isArray(rows)) return;
  mtLoaded=true; mtUnsupported=false; mtFailed=false; myThoughts=rows.slice(); renderMyThoughts();
}
async function loadMyThoughtsDirect(){
  if(mtLoaded) return;
  var r=await sheetFetch(WORKER_URL+'?action=getMyThoughts',null,20000);
  if(r&&r.status==='ok'&&Array.isArray(r.myThoughts)){ replaceMyThoughtsFromSheet(r.myThoughts); return; }
  if(!mtLoaded){ mtUnsupported=true; renderMyThoughts(); }
}
function markMyThoughtsFailed(){ if(mtLoaded||mtUnsupported) return; mtFailed=true; renderMyThoughts(); }
async function mtSave(inPlace){
  var pre=inPlace?'mt-e-':'mt-';
  var t=((document.getElementById(pre+'thought')||{}).value||'').trim(), e=((document.getElementById(pre+'example')||{}).value||'').trim();
  if(!t){ showToast('Write the thought first.','error'); document.getElementById(pre+'thought').focus(); return; }
  if(!inPlace) mtEditId='';
  var x=mtEditId?myThoughts.find(function(y){ return y.sheetId===mtEditId; }):null, old=x?Object.assign({},x):null;
  if(x){ x.thought=t; x.example=e; } else { x={sheetId:'mt'+Date.now(),date:isoToday(),thought:t,example:e}; myThoughts.push(x); }
  mtEditId=''; renderMyThoughts();
  var ok=await postToSheet({sheet:'MyThoughts',sheetId:x.sheetId,date:x.date,thought:x.thought,example:x.example});
  if(!ok){ if(old) Object.assign(x,old); else myThoughts=myThoughts.filter(function(y){ return y!==x; }); renderMyThoughts(); showToast(LAST_SHEET_ERROR||'Couldn’t save. Try again.','error'); return; }
  showToast(old?'Saved ✓':'Thought saved ✓','success');
}
function mtEdit(id){ mtEditId=id; mtAll=true; renderMyThoughts(); var t=document.getElementById('mt-e-thought'); if(t){ t.focus(); t.scrollIntoView({block:'center',behavior:'smooth'}); } }
async function mtDelete(id){
  var x=myThoughts.find(function(y){ return y.sheetId===id; }); if(!x) return;
  if(!confirm('Delete this thought?')) return;
  myThoughts=myThoughts.filter(function(y){ return y!==x; }); renderMyThoughts();
  var ok=await postToSheet({sheet:'MyThoughts',action:'delete',sheetId:id});
  if(!ok){ myThoughts.push(x); renderMyThoughts(); showToast(LAST_SHEET_ERROR||'Couldn’t delete.','error'); }
}
/* ═══════════════════════════════════════════════════
   MY 3 THOUGHTS (top of the Morning tab): stay the same every day until changed.
   Saved in the Settings sheet as pinThoughts (JSON list); a local copy shows them instantly.
═══════════════════════════════════════════════════ */
var appSettings={}, stLoaded=false, pinEditing=false;
document.addEventListener('DOMContentLoaded',function(){ try{ renderPins(); renderGodGrat(); }catch(e){} });
/* Each thought: {t:text, ps:[{id,h,d,u,i}], ex:examples from my life, dt:details}. ex and dt are optional.
   h/d/u/i are a small copy of the linked post (heading, short description, link, pictures) so the links show
   at once; posts arrive with the second, larger load, and then the live post replaces the copy.
   Older saves (ids only, {t,p}, plain strings) still load. */
var PIN_MAX=40, PIN_POSTS=5, pinDraft=null, pinAuto=false, pinSnap={};
function pinRef(r){
  if(r&&typeof r==='object'){ var o={id:String(r.id||'')}; if(r.h) o.h=String(r.h); if(r.d) o.d=String(r.d); if(r.u) o.u=String(r.u); if(r.i) o.i=String(r.i); return o.id?o:null; }
  return r?{id:String(r)}:null;
}
function pinNorm(x){
  if(typeof x==='string') return {t:x,ps:[],ex:'',dt:'',c:''};
  var ps=Array.isArray(x&&x.ps)?x.ps:(x&&x.p?[x.p]:[]);
  return {t:String(x&&x.t||''),ps:ps.map(pinRef).filter(Boolean),ex:String(x&&x.ex||''),dt:String(x&&x.dt||''),c:pinCat(x&&x.c)};
}
/* Three groups: Thoughts control (t), Behaviour control (b), Professional (p). '' = not tagged yet. */
var PIN_CATS=[['t','\ud83e\udde0 Thoughts control','How I think about things'],['b','\ud83d\ude4b Behaviour control','How I act and react'],['p','\ud83d\udcbc Professional','How I work and lead']];
function pinCat(v){ v=String(v||'').toLowerCase(); return v==='t'||v==='b'||v==='p'?v:''; }
function pinCatName(c){ var x=PIN_CATS.find(function(k){ return k[0]===c; }); return x?x[1]:'Not tagged yet'; }
/* Number of each thought within its group, by its place in the full list */
function pinNums(v){ var n={t:0,b:0,'':0}; return v.map(function(x){ return ++n[x.c]; }); }
function pinOut(x){ var o={t:x.t,ps:x.ps}; if(x.c) o.c=x.c; if(String(x.ex||'').trim()) o.ex=String(x.ex).trim(); if(String(x.dt||'').trim()) o.dt=String(x.dt).trim(); return o; }
function pinSnapOf(id){
  var p=pinPost(id);
  if(p){ var o={id:id,h:String(p.heading||''),d:String(p.desc||'').trim().slice(0,280),u:/^https?:\/\//i.test(p.url||'')?p.url:''};
    var im=parseImgs(p.images).slice(0,4).map(function(x){ return x.url+(x.thumb!==x.url?'|'+x.thumb:''); }).join('\n'); if(im) o.i=im; return o; }
  return pinSnap[id]||{id:id};
}
/* Older links hold only the post id (or no pictures); once posts arrive, store the copy too (one quiet save). */
var pinUpgraded=false;
function pinUpgrade(){
  if(pinUpgraded||pinEditing||!stLoaded) return;
  var v=pinGet(), need=v.some(function(x){ return x.ps.some(function(r){ var p=pinPost(r.id); return p&&(!r.h||(!r.i&&parseImgs(p.images).length)); }); });
  if(!need) return; pinUpgraded=true;
  pinStore(v.map(function(x){ return Object.assign({},x,{ps:x.ps.map(function(r){ return pinPost(r.id)?pinSnapOf(r.id):r; })}); }),true);
}
function pinView(ref){
  var p=pinPost(ref.id);
  if(p) return {h:p.heading||'',d:String(p.desc||'').trim(),u:/^https?:\/\//i.test(p.url||'')?p.url:'',im:parseImgs(p.images)};
  return ref.h?{h:ref.h,d:ref.d||'',u:/^https?:\/\//i.test(ref.u||'')?ref.u:'',im:parseImgs(ref.i)}:null;
}
function pinGet(){
  try{ var v=JSON.parse(appSettings.pinThoughts||localStorage.getItem('pin_thoughts')||'[]'); if(!Array.isArray(v)) return [];
    return v.map(pinNorm).filter(function(x){ return x.t; }); }catch(e){ return []; }
}
/* Save the whole list. quiet = no toast (background upgrades). Returns true when the sheet took it. */
async function pinStore(list,quiet){
  var old=appSettings.pinThoughts, val=JSON.stringify(list.map(pinOut));
  appSettings.pinThoughts=val; try{ localStorage.setItem('pin_thoughts',val); }catch(e){}
  if(!pinEditing) renderPins(); pinRefreshPosts();
  var ok=await postToSheet({sheet:'Settings',name:'pinThoughts',value:val});
  if(!ok){ appSettings.pinThoughts=old; try{ localStorage.setItem('pin_thoughts',old||'[]'); }catch(e){} if(!pinEditing) renderPins(); pinRefreshPosts();
    if(!quiet) showToast(LAST_SHEET_ERROR||'Couldn\u2019t save. Try again.','error'); }
  return ok;
}
/* Posts tab: which of My thoughts link to a post */
function pinThoughtsFor(post){
  var k=pinPostKey(post), out=[];
  var v=pinGet(), nums=pinNums(v);
  v.forEach(function(x,i){ if(x.ps.some(function(r){ return r.id===k; })) out.push({n:nums[i],t:x.t,c:x.c}); });
  return out;
}
function pinRefreshPosts(){ try{ if(document.getElementById('pg-posts')&&typeof renderPosts==='function') renderPosts(); }catch(e){} }
function pinPostKey(x){ return String(x.sheetId||x.id||''); }
function pinPost(id){ if(!id) return null; return (posts||[]).find(function(x){ return pinPostKey(x)===id; })||null; }
function replaceSettingsFromSheet(o){
  if(!o||typeof o!=='object') return; appSettings=o; stLoaded=true;
  if(o.pinThoughts!=null){ try{ localStorage.setItem('pin_thoughts',o.pinThoughts); }catch(e){} }
  if(o.annualGoals!=null){ try{ localStorage.setItem('ag_goals',o.annualGoals); }catch(e){} }
  try{ if(o.myThemes!=null) localStorage.setItem('my_themes',o.myThemes); else localStorage.removeItem('my_themes'); }catch(e){}
  renderPins(); pinRefreshPosts(); renderAGoals(); renderThemes();
}
async function loadSettingsDirect(){
  var r=await sheetFetch(WORKER_URL+'?action=getSettings',null,20000);
  if(r&&r.status==='ok'&&r.settings) replaceSettingsFromSheet(r.settings); else { stLoaded=true; renderPins(); }
}
/* Editing happens one thought at a time: ✎ Edit on a card (pinOne = its index) or + Add (pinOne = -1).
   pinDraft holds that single thought, so the post / example helpers below work on index 0. */
var pinOne=null;
/* Tabs: one group at a time. 't' Thoughts, 'b' Behaviour, 'p' Professional, '' Not tagged (only when some are). */
function pinTabs(v){ var t=['t','b','p']; if(v.some(function(x){ return !x.c; })) t.push(''); return t; }
function pinTab(v){ var s; try{ s=localStorage.getItem('pin_tab'); }catch(e){} var t=pinTabs(v); return t.indexOf(s==null?'t':s)>-1?(s==null?'t':s):'t'; }
function pinSetTab(c,focus){ try{ localStorage.setItem('pin_tab',c); }catch(e){} if(pinOne!==null&&pinOne>=0){ if(!pinConfirmLeave()) return; pinOne=null; pinDraft=null; pinEditing=false; } renderPins(); if(focus){ var b=document.querySelector('#pin-box .pin-tab[aria-selected="true"]'); if(b) b.focus(); } }
function pinTabKey(e){ if(e.key!=='ArrowLeft'&&e.key!=='ArrowRight') return; var v=pinGet(), t=pinTabs(v), i=t.indexOf(pinTab(v)); e.preventDefault(); pinSetTab(t[(i+(e.key==='ArrowRight'?1:t.length-1))%t.length],true); }
/* View: 'cards' (full cards, edit + drag) or 'list' (compact lines, both groups on one screen; tap = Details) */
function pinViewMode(){ try{ return localStorage.getItem('pin_view')==='list'?'list':'cards'; }catch(e){ return 'cards'; } }
function pinSetView(m){ try{ localStorage.setItem('pin_view',m); }catch(e){} if(pinOne!==null&&!pinConfirmLeave()) return; pinOne=null; pinDraft=null; pinEditing=false; renderPins(); var b=document.querySelector('#pin-box .pin-vw button[aria-pressed="true"]'); if(b) b.focus(); }
function pinReadDraft(){
  if(!pinDraft) return;
  pinDraft.forEach(function(d,i){
    var t=document.getElementById('pin-t-'+i); if(t) d.t=t.value;
    var e=document.getElementById('pin-ex-'+i); if(e) d.ex=e.value;
    var c=document.querySelector('input[name="pin-c-'+i+'"]:checked'); if(c) d.c=c.value;
    d.ps=d.ps.map(function(v,k){ var s=document.getElementById('pin-p-'+i+'-'+k); return s?s.value:v; });
  });
}
function pinBlank(c){ return {t:'',ps:[],ex:'',dt:'',c:c||'',exOpen:false}; }
function pinFocusOne(){ var f=document.getElementById('pin-t-0'); if(f){ f.focus(); f.scrollIntoView({block:'center',behavior:'smooth'}); } }
function pinOpenOne(i){
  if(pinOne!==null&&!pinConfirmLeave()) return;
  var v=pinGet();
  pinSnap={}; v.forEach(function(x){ x.ps.forEach(function(r){ if(r.h) pinSnap[r.id]=r; }); });
  if(i<0){ if(v.length>=PIN_MAX){ showToast('That\u2019s the most for now ('+PIN_MAX+').','error'); return; } pinDraft=[pinBlank(pinTab(v))]; }
  else{ var x=v[i]; if(!x) return; pinDraft=[{t:x.t,ex:x.ex,dt:x.dt,c:x.c,exOpen:!!x.ex,ps:x.ps.map(function(r){ return r.id; })}]; }
  pinOne=i; pinEditing=true; pinAuto=false; renderPins(); pinFocusOne();
}
/* Leaving one open edit for another: keep it if nothing was typed, otherwise ask. */
function pinConfirmLeave(){
  pinReadDraft(); var d=pinDraft&&pinDraft[0]; if(!d) return true;
  var orig=pinOne>=0?pinGet()[pinOne]:null;
  var changed=orig?(d.t!==orig.t||d.ex!==orig.ex||d.c!==orig.c||d.ps.join()!==orig.ps.map(function(r){ return r.id; }).join()):!!(d.t.trim()||d.ex.trim()||d.ps.length);
  return !changed||confirm('Discard the changes to the thought you were editing?');
}
function pinCancelOne(){ var i=pinOne; pinOne=null; pinDraft=null; pinEditing=false; renderPins(); var b=i>=0?document.querySelector('#pin-box .pin-card[data-i="'+i+'"] .pin-edb'):document.querySelector('#pin-box .pin-addt'); if(b) b.focus(); }
function pinAddPost(i){ pinReadDraft(); var d=pinDraft[i]; if(d.ps.length>=PIN_POSTS){ showToast('Up to '+PIN_POSTS+' posts per thought.','error'); return; } d.ps.push(''); renderPins(); var s=document.getElementById('pin-p-'+i+'-'+(d.ps.length-1)); if(s) s.focus(); }
function pinRemovePost(i,k){ pinReadDraft(); pinDraft[i].ps.splice(k,1); renderPins(); var b=document.querySelector('#pin-box .pin-one .pin-addp'); if(b) b.focus(); }
function pinOpenEx(i){ pinReadDraft(); pinDraft[i].exOpen=true; renderPins(); var e=document.getElementById('pin-ex-'+i); if(e) e.focus(); }
async function pinSaveOne(){
  pinReadDraft();
  var d=pinDraft[0], seen={}, t=String(d.t||'').trim();
  if(!t){ showToast('Write the thought first.','error'); pinFocusOne(); return; }
  var x={t:t,ex:String(d.ex||'').trim(),dt:d.dt||'',c:pinCat(d.c),ps:d.ps.filter(function(p){ if(!p||seen[p]) return false; seen[p]=1; return true; }).map(pinSnapOf)};
  var list=pinGet(), at=pinOne;
  if(at>=0&&list[at]) list[at]=x; else { list.push(x); at=list.length-1; }
  try{ localStorage.setItem('pin_tab',x.c); }catch(e){}
  pinOne=null; pinDraft=null; pinEditing=false;
  var ok=await pinStore(list);
  if(!ok){ pinOpenOne(at<list.length?at:-1); return; }
  showToast('Saved \u2713','success');
  var b=document.querySelector('#pin-box .pin-card[data-i="'+at+'"] .pin-edb'); if(b) b.focus();
}
async function pinDeleteOne(){
  var i=pinOne; if(i===null||i<0) return pinCancelOne();
  var list=pinGet(); if(!list[i]) return pinCancelOne();
  if(!confirm('Delete this thought?')) return;
  list.splice(i,1); pinOne=null; pinDraft=null; pinEditing=false;
  if(await pinStore(list)) showToast('Deleted','success');
}
/* Kept for older calls: the old "edit everything" mode now opens + Add. */
function pinEdit(on){ if(on) pinOpenOne(-1); else pinCancelOne(); }
function pinToggle(id){ var el=document.getElementById('pin-pd-'+id), b=document.getElementById('pin-pb-'+id); if(!el) return; el.hidden=!el.hidden; if(b) b.setAttribute('aria-expanded',!el.hidden); }
/* One linked post: chip + its panel (description, pictures, links). key makes the ids unique. */
function pinPostHTML(ref,key){
  var p=pinView(ref); if(!p||!p.h) return '';
  var ims=p.im||[];
  var pics=ims.length?'<div class="pin-imgs">'+ims.slice(0,4).map(function(im,n){
      return '<button type="button" class="pin-imgb" onclick="openLightbox('+jsArg(im.url)+')" aria-label="Open picture '+(n+1)+' of '+escH(p.h)+'"><img src="'+escH(im.thumb)+'" alt="" loading="lazy" onerror="this.parentNode.classList.add(\'bad\')"></button>'; }).join('')+'</div>':'';
  var links=(p.u?'<a class="pr-link" href="'+escH(p.u)+'" target="_blank" rel="noopener">Open post \u2197</a>':'')+
    (ims.length?'<a class="pr-link" href="'+escH(ims[0].url)+'" target="_blank" rel="noopener">Open picture'+(ims.length>1?'s':'')+' \u2197</a>':'');
  return '<button type="button" class="pin-chip" id="pin-pb-'+key+'" aria-expanded="false" aria-controls="pin-pd-'+key+'" onclick="pinToggle(\''+key+'\')">\ud83d\udccc '+escH(p.h)+(ims.length?' \ud83d\uddbc':'')+'</button>'+
    '<div class="pin-pd" id="pin-pd-'+key+'" hidden>'+(p.d?'<p>'+escH(p.d)+'</p>':'')+pics+
      (links?'<div class="pin-links">'+links+'</div>':(p.d?'':'<p class="fd-note">No description, picture or link saved for this post.</p>'))+'</div>';
}
function pinFormHTML(d,isNew){
  var i=0, all=(posts||[]).filter(function(x){ return x&&x.heading; });
  var opts=function(sel){
    var missing=sel&&!all.some(function(x){ return pinPostKey(x)===sel; });
    return '<option value="">Choose a saved post\u2026</option>'+
      (missing?'<option value="'+escH(sel)+'" selected>'+escH((pinSnap[sel]&&pinSnap[sel].h)||'Linked post (loading\u2026)')+'</option>':'')+all.map(function(x){ var k=pinPostKey(x), h=x.heading.length>60?x.heading.slice(0,59)+'\u2026':x.heading;
    return '<option value="'+escH(k)+'"'+(k===sel?' selected':'')+'>'+escH(h)+'</option>'; }).join(''); };
  return '<div class="pin-one" role="group" aria-label="'+(isNew?'New thought':'Edit thought')+'">'+
    '<div class="pin-fields">'+
      '<textarea class="sin pin-tin" id="pin-t-0" rows="2" maxlength="400" placeholder="e.g. Today is Yours, God. I do my part." aria-label="Thought">'+escH(d.t||'')+'</textarea>'+
      '<div class="pin-cat" role="radiogroup" aria-label="Group">'+PIN_CATS.map(function(k){
        return '<label class="pin-catl"><input type="radio" name="pin-c-0" value="'+k[0]+'"'+(d.c===k[0]?' checked':'')+' aria-label="'+k[1].replace(/^\S+\s/,'')+'"><span>'+k[1].replace(' control','')+'</span></label>'; }).join('')+'</div>'+
      (d.exOpen||d.ex?'<label class="pin-exl"><span>\ud83d\udcdd Examples from my life <small>(optional)</small></span><textarea class="sin" id="pin-ex-0" rows="2" maxlength="1000" placeholder="e.g. 1. Maa\u2019s behaviour  2. A work call last week">'+escH(d.ex||'')+'</textarea></label>':'')+
      d.ps.map(function(p,k){
        return '<div class="pin-prow"><select class="sin pin-sel" id="pin-p-0-'+k+'" aria-label="Linked post '+(k+1)+'">'+opts(p)+'</select>'+
          '<button type="button" class="pin-px" onclick="pinRemovePost(0,'+k+')" aria-label="Remove linked post '+(k+1)+'">\u2212</button></div>';
      }).join('')+
      '<div class="pin-adds">'+
        (all.length?'<button type="button" class="pin-addp" onclick="pinAddPost(0)"'+(d.ps.length>=PIN_POSTS?' disabled':'')+'>+ \ud83d\udccc '+(d.ps.length?'Another post':'Link a post')+'</button>'
          :'<span class="pin-addp pin-wait" aria-live="polite">\ud83d\udccc Loading your saved posts\u2026</span>')+
        (d.exOpen||d.ex?'':'<button type="button" class="pin-addp pin-addex" onclick="pinOpenEx(0)">+ \ud83d\udcdd Example from my life</button>')+
      '</div>'+
      '<div class="ty-foot pin-foot">'+(isNew?'':'<button type="button" class="btn pin-del" onclick="pinDeleteOne()">Delete</button>')+'<span class="pin-sp"></span>'+
        '<button type="button" class="btn" onclick="pinCancelOne()">Cancel</button><button type="button" class="btn gold" onclick="pinSaveOne()">Save</button></div>'+
    '</div></div>';
}
function renderPins(){
  var box=document.getElementById('pin-box'); if(!box) return;
  if(pinDrag) return;                                   // don't redraw under a drag
  var v=pinGet();
  if(pinAuto&&v.length){ pinOne=null; pinDraft=null; pinEditing=false; pinAuto=false; }
  if(pinOne===null&&!v.length){ pinOne=-1; pinDraft=[pinBlank()]; pinEditing=true; pinAuto=true; }
  if(pinOne!==null&&pinOne>=0&&!v[pinOne]){ pinOne=null; pinDraft=null; pinEditing=false; }
  var mode=pinViewMode();
  var head='<div class="pin-top"><span class="pin-lbl">\ud83d\udcad My thoughts</span><span class="pin-sp"></span>'+
    (v.length?'<span class="pin-vw" role="group" aria-label="View"><button type="button" aria-pressed="'+(mode==='cards')+'" onclick="pinSetView(\'cards\')">\u25a6 Cards</button><button type="button" aria-pressed="'+(mode==='list')+'" onclick="pinSetView(\'list\')">\u2630 List</button></span>':'')+
    (pinOne===-1?'':'<button type="button" class="mt-editbtn pin-addt" onclick="pinOpenOne(-1)" aria-label="Add a thought">+ Add</button>')+'</div>';
  var tab=pinTab(v), TABN={t:'<span class="pin-te">\ud83e\udde0 </span>Thoughts',b:'<span class="pin-te">\ud83d\ude4b </span>Behaviour',p:'<span class="pin-te">\ud83d\udcbc </span>Professional','':'<span class="pin-te">\u2754 </span>Untagged'};
  if(v.length) head+='<div class="pin-tabs'+(pinTabs(v).length>2?' pin-tabs-3':'')+(pinTabs(v).length>3?' pin-tabs-4':'')+'" role="tablist" aria-label="Groups" onkeydown="pinTabKey(event)">'+pinTabs(v).map(function(c){
      var n=v.filter(function(x){ return x.c===c; }).length, on=c===tab;
      return '<button type="button" role="tab" class="pin-tab pin-tab-'+(c||'none')+'" aria-selected="'+on+'" tabindex="'+(on?0:-1)+'" onclick="pinSetTab(\''+c+'\')"><span class="pin-tl">'+TABN[c]+'</span><span class="pin-tc">'+n+'</span></button>';
    }).join('')+'</div>';
  var inTab=function(k){ return k[0]===tab; };
  if(mode==='list'&&v.length&&pinOne===null){
    var ln=pinNums(v);
    box.innerHTML=head+'<div class="pin-lst" role="tabpanel">'+PIN_CATS.concat([['','Not tagged yet','']]).filter(inTab).map(function(k){
      var idx=[]; v.forEach(function(x,i){ if(x.c===k[0]) idx.push(i); });
      if(!idx.length) return '<div class="fd-note pin-empty">Nothing here yet. Tap + Add to write one.</div>';
      return '<section class="pin-lg pin-grp-'+(k[0]||'none')+'">'+
        '<ol class="pin-ll">'+idx.map(function(i){ var x=v[i];
          return '<li><button type="button" class="pin-li" onclick="pinDetOpen('+i+',this)"><span class="pin-ln">'+ln[i]+'</span><span class="pin-lt">'+escH(x.t)+'</span>'+
            ((x.ps.length||x.ex||x.dt)?'<span class="pin-lm" aria-hidden="true">'+(x.ps.length?'\ud83d\udccc':'')+(x.ex?'\ud83d\udcdd':'')+(x.dt?'\u2139\ufe0f':'')+'</span>':'')+'</button></li>'; }).join('')+'</ol></section>';
    }).join('')+'</div><div class="fd-hint">Tap a thought for its details. Switch to \u25a6 Cards to edit or reorder.</div>';
    return;
  }
  var newForm=pinOne===-1?'<div class="pin-card pin-card-new">'+pinFormHTML(pinDraft[0],true)+'</div>':'';
  var nums=pinNums(v);
  var card=function(x,i){
    if(pinOne===i) return '<li class="pin-card pin-card-ed" data-i="'+i+'">'+pinFormHTML(pinDraft[0],false)+'</li>';
    var chips=x.ps.map(function(ref,k){ return pinPostHTML(ref,i+'-'+k); }).join('');
    return '<li class="pin-card" data-i="'+i+'">'+
      '<div class="pin-side"><button type="button" class="pin-drag" data-i="'+i+'" aria-label="Move: '+escH(x.t.slice(0,50))+'. Drag, or use the up and down arrow keys." title="Drag to reorder">\u283f</button>'+
        '<span class="pin-cn" aria-hidden="true">'+nums[i]+'</span></div>'+
      '<div class="pin-cb"><span class="pin-tx">'+escH(x.t)+'</span>'+
      (x.ex?'<div class="pin-ex"><span class="pin-exh">\ud83d\udcdd From my life</span><span class="pin-ext">'+escH(x.ex)+'</span></div>':'')+
      (chips?'<div class="pin-chips">'+chips+'</div>':'')+
      '<div class="pin-acts"><button type="button" class="pin-detb'+(x.dt?' has':'')+'" onclick="pinDetOpen('+i+',this)" aria-label="Details for: '+escH(x.t.slice(0,60))+'">\u2139\ufe0f Details'+(x.dt?' \u2022':'')+'</button>'+
        '<button type="button" class="pin-detb pin-edb" onclick="pinOpenOne('+i+')" aria-label="Edit: '+escH(x.t.slice(0,60))+'">\u270e Edit</button></div>'+
      '</div></li>';
  };
  var groups=PIN_CATS.concat([['','Not tagged yet','Tap \u270e Edit on a thought to pick its group']]).filter(inTab).map(function(k){
    var idx=[]; v.forEach(function(x,i){ if(x.c===k[0]) idx.push(i); });
    return '<section class="pin-grp pin-grp-'+(k[0]||'none')+'" data-c="'+k[0]+'" role="tabpanel">'+
      '<p class="pin-gs">'+k[2]+'</p>'+
      '<ol class="pin-cards">'+idx.map(function(i){ return card(v[i],i); }).join('')+'</ol>'+
      (idx.length?'':'<div class="fd-note pin-empty">Nothing here yet. Tap + Add, or move a thought here with its \u270e Edit.</div>')+'</section>';
  }).join('');
  box.innerHTML=head+newForm+(v.length?groups:'')+(pinOne===-1&&!v.length?'<div class="fd-hint">These stay here every day until you change them.</div>':'');
}

/* ── Drag to reorder (finger or mouse) on the ⠿ handle; dropping in the other group moves the thought there.
   Keyboard: focus the handle, ↑ / ↓ moves it one place (and across into the next group at the edges). ── */
var pinDrag=null;
function pinDragStart(e){
  var h=e.target.closest&&e.target.closest('.pin-drag'); if(!h||pinOne!==null) return;
  if(e.button!==undefined&&e.button!==0) return;
  e.preventDefault();
  var li=h.closest('.pin-card'), r=li.getBoundingClientRect();
  var ph=document.createElement('li'); ph.className='pin-ph'; ph.style.height=r.height+'px';
  li.parentNode.insertBefore(ph,li);
  li.classList.add('pin-lifting'); li.style.width=r.width+'px'; li.style.left=r.left+'px'; li.style.top=r.top+'px';
  document.body.appendChild(li);
  pinDrag={li:li,ph:ph,i:+li.getAttribute('data-i'),dy:e.clientY-r.top,y:e.clientY,id:e.pointerId,moved:false};
  try{ h.setPointerCapture(e.pointerId); }catch(x){}
  document.body.classList.add('pin-dragging');
}
function pinDragMove(e){
  var d=pinDrag; if(!d||e.pointerId!==d.id) return;
  e.preventDefault(); d.y=e.clientY; d.moved=true;
  d.li.style.top=(e.clientY-d.dy)+'px';
  var box=document.getElementById('pin-box'), y=e.clientY;
  // which group is under the finger
  var secs=[].slice.call(box.querySelectorAll('.pin-grp')), sec=secs[0];
  secs.forEach(function(s){ if(s.getBoundingClientRect().top-8<=y) sec=s; });
  if(!sec) return;
  var ol=sec.querySelector('.pin-cards'), cards=[].slice.call(ol.querySelectorAll('.pin-card')), before=null;
  for(var k=0;k<cards.length;k++){ var cr=cards[k].getBoundingClientRect(); if(y<cr.top+cr.height/2){ before=cards[k]; break; } }
  if(before) ol.insertBefore(d.ph,before); else ol.appendChild(d.ph);
  sec.classList.add('pin-over'); secs.forEach(function(s){ if(s!==sec) s.classList.remove('pin-over'); });
  // scroll when near the screen edges
  var edge=70, vh=window.innerHeight;
  if(y<edge) window.scrollBy(0,-Math.ceil((edge-y)/4)); else if(y>vh-edge) window.scrollBy(0,Math.ceil((y-(vh-edge))/4));
}
async function pinDragEnd(e){
  var d=pinDrag; if(!d||(e&&e.pointerId!==d.id)) return;
  pinDrag=null; document.body.classList.remove('pin-dragging');
  var box=document.getElementById('pin-box');
  [].slice.call(box.querySelectorAll('.pin-grp')).forEach(function(s){ s.classList.remove('pin-over'); });
  var sec=d.ph.closest('.pin-grp'), c=sec?sec.getAttribute('data-c'):null;
  // the card right after the placeholder (in that group) tells us where to insert
  var next=d.ph.nextElementSibling; while(next&&!next.classList.contains('pin-card')) next=next.nextElementSibling;
  var prev=d.ph.previousElementSibling; while(prev&&!prev.classList.contains('pin-card')) prev=prev.previousElementSibling;
  d.li.remove(); d.ph.remove();
  if(!d.moved||c===null){ renderPins(); return; }
  pinMoveTo(d.i,c,next?+next.getAttribute('data-i'):null,prev?+prev.getAttribute('data-i'):null);
}
/* Move thought s into group c, before card `before` (or after card `after`, or to the end of the list). */
async function pinMoveTo(s,c,before,after){
  var list=pinGet(), x=list[s]; if(!x) return;
  var same=x.c===c&&((before!==null&&before===s+1&&after===s-1)||(before===null&&after===s)||(after===null&&before===s));
  x.c=pinCat(c);
  list.splice(s,1);
  var adj=function(j){ return j>s?j-1:j; };
  var at=before!==null?adj(before):(after!==null?adj(after)+1:list.length);
  list.splice(at,0,x);
  if(same){ renderPins(); return; }
  await pinStore(list);
  var h=document.querySelector('#pin-box .pin-card[data-i="'+at+'"] .pin-drag'); if(h) h.focus();
}
function pinDragKey(e){
  var h=e.target.closest&&e.target.closest('.pin-drag'); if(!h||(e.key!=='ArrowUp'&&e.key!=='ArrowDown')) return;
  e.preventDefault();
  var v=pinGet(), i=+h.getAttribute('data-i'), x=v[i]; if(!x) return;
  var order=PIN_CATS.map(function(k){ return k[0]; }).concat(['']);
  var same=v.map(function(y,j){ return y.c===x.c?j:-1; }).filter(function(j){ return j>-1; }), pos=same.indexOf(i);
  if(e.key==='ArrowUp'){
    if(pos>0) return pinMoveTo(i,x.c,same[pos-1],null);
    var gi=-1; if(gi>0){ var pc=order[gi-1], ps=v.map(function(y,j){ return y.c===pc?j:-1; }).filter(function(j){ return j>-1; });
      return pinMoveTo(i,pc,null,ps.length?ps[ps.length-1]:null); }
  } else {
    if(pos<same.length-1) return pinMoveTo(i,x.c,null,same[pos+1]);
    var gj=order.length; if(gj<order.length-1&&order[gj+1]!==''){ var nc=order[gj+1], ns=v.map(function(y,j){ return y.c===nc?j:-1; }).filter(function(j){ return j>-1; });
      return pinMoveTo(i,nc,ns.length?ns[0]:null,null); }
  }
}
document.addEventListener('pointerdown',function(e){ if(e.target.closest&&e.target.closest('#pin-box .pin-drag')) pinDragStart(e); });
document.addEventListener('pointermove',function(e){ if(pinDrag) pinDragMove(e); },{passive:false});
document.addEventListener('pointerup',function(e){ if(pinDrag) pinDragEnd(e); });
document.addEventListener('pointercancel',function(e){ if(pinDrag) pinDragEnd(e); });
document.addEventListener('keydown',function(e){ if(e.target.closest&&e.target.closest('#pin-box .pin-drag')) pinDragKey(e); });

/* Details card: more about one thought. Write details and examples; see its linked posts. */
var pinDetI=-1, pinDetFocus=null;
function pinDetOpen(i,btn){
  var x=pinGet()[i]; if(!x) return;
  pinDetI=i; pinDetFocus=btn||document.activeElement;
  var m=document.getElementById('pin-det');
  if(!m){ m=document.createElement('div'); m.id='pin-det'; m.className='pr-modal';
    m.setAttribute('role','dialog'); m.setAttribute('aria-modal','true'); m.setAttribute('aria-labelledby','pin-det-t');
    m.addEventListener('click',function(e){ if(e.target===m) pinDetClose(); });
    document.body.appendChild(m); }
  var posts_=x.ps.map(function(ref,k){ return pinPostHTML(ref,'d'+i+'-'+k); }).join('');
  m.innerHTML='<div class="pr-card pin-dcard">'+
    '<div class="pr-top"><div><div class="pr-grp">'+escH(pinCatName(x.c))+' \u00b7 '+pinNums(pinGet())[i]+'</div><h2 class="pr-title pin-dt" id="pin-det-t">'+escH(x.t)+'</h2></div>'+
      '<button type="button" class="pr-x" aria-label="Close" onclick="pinDetClose()">\u00d7</button></div>'+
    '<label class="pin-df"><span>\u2139\ufe0f Details</span><textarea class="sin" id="pin-det-dt" rows="5" maxlength="3000" placeholder="Why this matters to me, what triggers it, what I\u2019ll do differently\u2026">'+escH(x.dt||'')+'</textarea></label>'+
    '<label class="pin-df"><span>\ud83d\udcdd Examples from my life <small>(optional)</small></span><textarea class="sin" id="pin-det-ex" rows="3" maxlength="1000" placeholder="Times this happened to me\u2026">'+escH(x.ex||'')+'</textarea></label>'+
    (posts_?'<div class="pin-df"><span>\ud83d\udccc Linked posts</span><div class="pin-chips">'+posts_+'</div></div>':'')+
    '<div class="ty-foot"><button type="button" class="btn" onclick="pinDetClose()">Cancel</button><button type="button" class="btn gold" onclick="pinDetSave()">Save</button></div></div>';
  m.hidden=false; document.body.style.overflow='hidden';
  var f=document.getElementById('pin-det-dt'); if(f) f.focus();
}
function pinDetClose(){
  var m=document.getElementById('pin-det'); if(!m||m.hidden) return;
  m.hidden=true; document.body.style.overflow=''; pinDetI=-1;
  if(pinDetFocus&&document.body.contains(pinDetFocus)) pinDetFocus.focus();
}
async function pinDetSave(){
  var list=pinGet(), x=list[pinDetI]; if(!x){ pinDetClose(); return; }
  x.dt=(document.getElementById('pin-det-dt')||{}).value||''; x.ex=(document.getElementById('pin-det-ex')||{}).value||'';
  var i=pinDetI; pinDetClose(); renderPins();
  var ok=await pinStore(list);
  renderPins(); if(ok) showToast('Saved \u2713','success');
  var b=document.querySelectorAll('#pin-box .pin-detb')[i]; if(b) b.focus();
}
document.addEventListener('keydown',function(e){ if(e.key==='Escape') pinDetClose(); });

/* ═══════════════════════════════════════════════════
   GRATEFUL TO GOD TODAY (below the Morning read): one line, saved as today's entry in the Gratitude sheet.
   If today already has a Gratitude entry, this shows and edits its first line.
═══════════════════════════════════════════════════ */
var ggEditing=false;
function ggToday(){ var t=isoToday(); return (gratEntries||[]).find(function(e){ return e.dateISO===t; })||null; }
function ggEdit(on){ ggEditing=on; renderGodGrat(); if(on){ var f=document.getElementById('gg-in'); if(f){ f.focus(); f.select(); } } }
async function ggSave(){
  var f=document.getElementById('gg-in'), txt=f?f.value.trim():'';
  if(!txt){ showToast('Write one thing first.','error'); if(f) f.focus(); return; }
  var e=ggToday(), ok;
  if(e){
    var prev=e.items.slice(); e.items=[txt].concat(e.items.slice(1)); saveGratitude(); ggEditing=false; renderGodGrat();
    ok=await postToSheet({sheet:'Gratitude',action:'edit_gratitude',sheetId:e.sheetId||'',dateISO:e.dateISO,item1:e.items[0]||'',item2:e.items[1]||'',item3:e.items[2]||'',emotion:e.emotion||''});
    if(!ok){ e.items=prev; saveGratitude(); }
  } else {
    var now=new Date(), gid=String(Date.now());
    e={id:Date.now(),timestamp:Date.now(),sheetId:gid,dateISO:isoToday(),date:now.toLocaleDateString('en-IN',{day:'2-digit',month:'short',year:'numeric'}),items:[txt],emotion:'grateful'};
    gratEntries.unshift(e); saveGratitude(); ggEditing=false; renderGodGrat();
    ok=await postToSheet({sheet:'Gratitude',sheetId:gid,date:e.date,dateISO:e.dateISO,item1:txt,item2:'',item3:'',emotion:'grateful'});
    if(!ok){ gratEntries=gratEntries.filter(function(x){ return x!==e; }); saveGratitude(); }
  }
  if(!ok){ ggEditing=true; renderGodGrat(); showToast(LAST_SHEET_ERROR||'Couldn’t save. Try again.','error'); return; }
  try{ updateGratStats(); renderGratitude(); }catch(x){}
  showToast('Thank you, God 🙏','success');
}
function renderGodGrat(){
  var box=document.getElementById('gg-box'); if(!box) return;
  var e=ggToday(), cur=e&&e.items&&e.items[0]?e.items[0]:'', edit=ggEditing||!cur;
  box.innerHTML='<div class="pin-top"><span class="gg-lbl">🙏 Grateful to God today</span>'+
    (!edit?'<button type="button" class="mt-editbtn" onclick="ggEdit(true)" aria-label="Change today’s gratitude">✎ Edit</button>':'')+'</div>'+
    (edit?'<div class="gg-form"><input class="sin" id="gg-in" maxlength="200" value="'+escH(cur)+'" placeholder="One thing I’m grateful to God for today…" aria-label="One thing I’m grateful to God for today" onkeydown="if(event.key===\'Enter\')ggSave()">'+
        (cur?'<button type="button" class="btn" onclick="ggEdit(false)">Cancel</button>':'')+'<button type="button" class="btn gold" onclick="ggSave()">Save</button></div>'
      :'<p class="gg-t">'+escH(cur)+'</p>');
}

/* ═══════════════════════════════════════════════════
   THOUGHT → HOW TO AVOID (Morning tab, below the Morning read). Sheet: ThoughtFixes.
═══════════════════════════════════════════════════ */
var thoughtFixes=[], tfLoaded=false, tfUnsupported=false, tfFailed=false, tfEditId='', tfPg=0, TF_PAGE=5;
function tfOpen(){ try{ return localStorage.getItem('tf_open')!=='0'; }catch(e){ return true; } }
function tfToggle(){ try{ localStorage.setItem('tf_open',tfOpen()?'0':'1'); }catch(e){} renderThoughtFixes(); }
function tfMove(n){ tfPg+=n; renderThoughtFixes(); var b=document.querySelector('#tf-body .tf-pg button[data-n="'+n+'"]'); if(b) b.focus(); }
function replaceThoughtFixesFromSheet(rows){
  if(!Array.isArray(rows)) return;
  tfLoaded=true; tfUnsupported=false; tfFailed=false; thoughtFixes=rows.slice(); renderThoughtFixes();
}
async function loadThoughtFixesDirect(){
  var r=await sheetFetch(WORKER_URL+'?action=getThoughtFixes',null,20000);
  if(r&&r.status==='ok'&&Array.isArray(r.thoughtFixes)){ replaceThoughtFixesFromSheet(r.thoughtFixes); return; }
  if(!tfLoaded){ tfUnsupported=true; renderThoughtFixes(); }
}
function markThoughtFixesFailed(){ if(tfLoaded||tfUnsupported) return; tfFailed=true; renderThoughtFixes(); }
async function tfSave(inPlace){
  var pre=inPlace?'tf-e-':'tf-';
  var t=((document.getElementById(pre+'thought')||{}).value||'').trim(), a=((document.getElementById(pre+'avoid')||{}).value||'').trim();
  if(!t){ showToast('Write the thought first.','error'); document.getElementById(pre+'thought').focus(); return; }
  if(!inPlace) tfEditId='';
  var x=tfEditId?thoughtFixes.find(function(y){ return y.sheetId===tfEditId; }):null, old=x?Object.assign({},x):null;
  if(x){ x.thought=t; x.avoid=a; } else { x={sheetId:'tf'+Date.now(),date:isoToday(),thought:t,avoid:a}; thoughtFixes.push(x); }
  tfEditId=''; renderThoughtFixes();
  var ok=await postToSheet({sheet:'ThoughtFixes',sheetId:x.sheetId,date:x.date,thought:x.thought,avoid:x.avoid});
  if(!ok){ if(old) Object.assign(x,old); else thoughtFixes=thoughtFixes.filter(function(y){ return y!==x; }); renderThoughtFixes(); showToast(LAST_SHEET_ERROR||'Couldn’t save. Try again.','error'); return; }
  showToast('Saved ✓','success');
}
function tfEdit(id){ tfEditId=id; var L=tfSorted(), i=L.findIndex(function(x){ return x.sheetId===id; }); if(i>=0) tfPg=Math.floor(i/TF_PAGE); renderThoughtFixes(); var t=document.getElementById('tf-e-thought'); if(t){ t.focus(); t.scrollIntoView({block:'center',behavior:'smooth'}); } }
async function tfDelete(id){
  var x=thoughtFixes.find(function(y){ return y.sheetId===id; }); if(!x) return;
  if(!confirm('Delete this?')) return;
  thoughtFixes=thoughtFixes.filter(function(y){ return y!==x; }); renderThoughtFixes();
  var ok=await postToSheet({sheet:'ThoughtFixes',action:'delete',sheetId:id});
  if(!ok){ thoughtFixes.push(x); renderThoughtFixes(); showToast(LAST_SHEET_ERROR||'Couldn’t delete.','error'); }
}
function tfSorted(){ return thoughtFixes.slice().sort(function(a,b){ return (b.date||'').localeCompare(a.date||'')||b.sheetId.localeCompare(a.sheetId); }); }
function renderThoughtFixes(){
  var box=document.getElementById('tf-body'); if(!box) return;
  var badge=document.getElementById('badge-tf');
  if(tfUnsupported){ box.innerHTML='<div class="fd-note">This needs the updated <b>Code.gs</b>. Deploy it, then reload.</div>'; return; }
  if(!tfLoaded){ box.innerHTML='<div class="fd-note">'+(tfFailed?'Couldn’t load. Reload the page to try again.':'Loading…')+'</div>'; return; }
  if(badge) badge.textContent=thoughtFixes.length||'';
  var open=tfOpen(), hb=document.getElementById('tf-hdbtn');
  if(hb){ hb.setAttribute('aria-expanded',open); hb.classList.toggle('open',open); }
  if(!open){ box.innerHTML=''; box.hidden=true; return; }
  box.hidden=false;
  var list=tfSorted(), pages=Math.max(1,Math.ceil(list.length/TF_PAGE));
  tfPg=((tfPg%pages)+pages)%pages;
  var shown=list.slice(tfPg*TF_PAGE,tfPg*TF_PAGE+TF_PAGE);
  box.innerHTML='<div class="mt-form tf-form">'+
      '<label class="pe-f"><span>Thought</span><textarea class="sin" id="tf-thought" rows="2" placeholder="e.g. I felt ignored in the team call and got angry"></textarea></label>'+
      '<label class="pe-f"><span>How to avoid</span><textarea class="sin" id="tf-avoid" rows="2" placeholder="e.g. Take one breath, ask a question, raise it calmly later"></textarea></label>'+
      '<div class="ty-foot"><button type="button" class="btn gold" onclick="tfSave()">Add</button></div></div>'+
    (list.length>TF_PAGE?'<div class="tf-pg"><button type="button" data-n="-1" onclick="tfMove(-1)" aria-label="Previous 5">\u2039</button><span>'+(tfPg*TF_PAGE+1)+'\u2013'+(tfPg*TF_PAGE+shown.length)+' of '+list.length+'</span><button type="button" data-n="1" onclick="tfMove(1)" aria-label="Next 5">\u203a</button></div>':'')+
    (list.length?'<ul class="mt-list tf-list">'+shown.map(function(x){
      if(x.sheetId===tfEditId) return '<li class="mt-item mt-editing"><div class="mt-top"><span class="mt-date">Editing · '+(x.date?feedDate(x.date):'')+'</span></div>'+
        '<label class="pe-f"><span>Thought</span><textarea class="sin" id="tf-e-thought" rows="2">'+escH(x.thought)+'</textarea></label>'+
        '<label class="pe-f"><span>How to avoid</span><textarea class="sin" id="tf-e-avoid" rows="2">'+escH(x.avoid)+'</textarea></label>'+
        '<div class="ty-foot"><button type="button" class="btn" onclick="tfEditId=\'\';renderThoughtFixes()">Cancel</button><button type="button" class="btn gold" onclick="tfSave(true)">Save changes</button></div></li>';
      return '<li class="mt-item"><div class="mt-top"><span class="mt-date">'+(x.date?feedDate(x.date):'')+'</span>'+
        '<span class="imp-la"><button type="button" class="mt-editbtn" aria-label="Edit" onclick="tfEdit('+jsArg(x.sheetId)+')">✎ Edit</button>'+
        '<button type="button" class="rt-mini del" aria-label="Delete" onclick="tfDelete('+jsArg(x.sheetId)+')">×</button></span></div>'+
        '<div class="tf-row"><span class="tf-l">Thought</span><div class="mt-t">'+escH(x.thought)+'</div></div>'+
        (x.avoid?'<div class="tf-row tf-fix"><span class="tf-l">How to avoid</span><div>'+escH(x.avoid)+'</div></div>':'')+'</li>'; }).join('')+'</ul>'+
''
    :'<div class="fd-note">Nothing yet. Write a thought that bothered you and how you’ll handle it next time.</div>');
}

/* ═══════════════════════════════════════════════════
   POST FOR TODAY (above the Morning read): one saved post, picked by the date; ‹ › to browse.
═══════════════════════════════════════════════════ */
var pdOff=0;
function pdList(){ return (posts||[]).filter(function(x){ return x&&(x.heading||x.desc); }); }
function pdMove(n){ pdOff+=n; renderPostOfDay(); var b=document.querySelector('#pd-box .pd-nav button[data-n="'+n+'"]'); if(b) b.focus(); }
function renderPostOfDay(){
  var box=document.getElementById('pd-box'); if(!box) return;
  var ps=pdList(); if(!ps.length){ box.hidden=true; return; }
  box.hidden=false;
  var day=mrDayNo(isoToday()), base=(day*37)%ps.length, i=(((base+pdOff)%ps.length)+ps.length)%ps.length, x=ps[i];
  var safe=/^https?:\/\//i.test(x.url||''), d=String(x.desc||'').trim();
  box.innerHTML='<div class="pd-top"><span class="pd-lbl">📌 Post for today</span>'+
      '<span class="pd-nav"><button type="button" data-n="-1" onclick="pdMove(-1)" aria-label="Previous post">‹</button>'+
      '<span>'+(pdOff?(i+1)+' / '+ps.length:'Today')+'</span><button type="button" data-n="1" onclick="pdMove(1)" aria-label="Next post">›</button></span></div>'+
    '<h3 class="pd-h">'+escH(x.heading||'')+'</h3>'+
    (d&&x.heading?'<p class="pd-d">'+escH(d)+'</p>':'')+
    (safe?'<a class="pr-link" href="'+escH(x.url)+'" target="_blank" rel="noopener">Open post ↗</a>':'');
}

function renderMyThoughts(){
  var box=document.getElementById('mt-body'); if(!box) return;
  var badge=document.getElementById('badge-mythoughts');
  if(mtUnsupported){ box.innerHTML='<div class="fd-note">My thoughts needs the updated <b>Code.gs</b>. Deploy it (Manage deployments → New version), then reload.</div>'; return; }
  if(!mtLoaded){ box.innerHTML='<div class="fd-note">'+(mtFailed?'Couldn’t load. Reload the page to try again.':'Loading…')+'</div>'; return; }
  if(badge) badge.textContent=myThoughts.length||'';
  setBadge('pt-badge',myThoughts.length);
  var ed=null;
  var list=myThoughts.slice().sort(function(a,b){ return (b.date||'').localeCompare(a.date||'')||b.sheetId.localeCompare(a.sheetId); });
  var lim=mtAll?list.length:5;
  box.innerHTML='<div class="mt-form">'+
      '<label class="pe-f"><span>Thought</span><textarea class="sin" id="mt-thought" rows="2" placeholder="e.g. Most of my anger comes from wanting to be in control">'+escH(ed?ed.thought:'')+'</textarea></label>'+
      '<label class="pe-f"><span>Real-life example</span><textarea class="sin" id="mt-example" rows="2" placeholder="e.g. On the Esskay call I pushed hard because I felt it all depended on me">'+escH(ed?ed.example:'')+'</textarea></label>'+
      '<div class="ty-foot">'+(ed?'<button type="button" class="btn" onclick="mtEditId=\'\';renderMyThoughts()">Cancel</button>':'')+
        '<button type="button" class="btn gold" onclick="mtSave()">'+(ed?'Save changes':'Add thought')+'</button></div></div>'+
    (list.length?'<ul class="mt-list">'+list.slice(0,lim).map(function(x){
      if(x.sheetId===mtEditId) return '<li class="mt-item mt-editing"><div class="mt-top"><span class="mt-date">Editing \u00b7 '+(x.date?feedDate(x.date):'')+'</span></div>'+
        '<label class="pe-f"><span>Thought</span><textarea class="sin" id="mt-e-thought" rows="3">'+escH(x.thought)+'</textarea></label>'+
        '<label class="pe-f"><span>Real-life example</span><textarea class="sin" id="mt-e-example" rows="2">'+escH(x.example)+'</textarea></label>'+
        '<div class="ty-foot"><button type="button" class="btn" onclick="mtEditId=\'\';renderMyThoughts()">Cancel</button><button type="button" class="btn gold" onclick="mtSave(true)">Save changes</button></div></li>';
      return '<li class="mt-item"><div class="mt-top"><span class="mt-date">'+(x.date?feedDate(x.date):'')+'</span>'+
        '<span class="imp-la"><button type="button" class="mt-editbtn" aria-label="Edit this thought" onclick="mtEdit('+jsArg(x.sheetId)+')">\u270e Edit</button>'+
        '<button type="button" class="rt-mini del" aria-label="Delete thought" onclick="mtDelete('+jsArg(x.sheetId)+')">\u00d7</button></span></div>'+
        '<div class="mt-t">'+escH(x.thought)+'</div>'+(x.example?'<div class="mt-ex"><span>Real life:</span> '+escH(x.example)+'</div>':'')+'</li>'; }).join('')+'</ul>'+
      (list.length>lim?'<button type="button" class="pr-more" onclick="mtAll=true;renderMyThoughts()">Show all '+list.length+'</button>':'')
    :'<div class="fd-note">Nothing here yet. Write down a thought and a moment from your life that shows it.</div>');
}

/* Plans now live inside the Morning read, in a collapsible block */
function mrPlansOpen(){ try{ return localStorage.getItem('mr_plans')==='1'; }catch(e){ return false; } }
function toggleMrPlans(force){
  var open=force===undefined?!mrPlansOpen():!!force; try{ localStorage.setItem('mr_plans',open?'1':'0'); }catch(e){}
  applyMrPlans();
}
function applyMrPlans(){
  var b=document.getElementById('mr-plans-body'), h=document.getElementById('mr-plans-hd'); if(!b||!h) return;
  var open=mrPlansOpen(); b.hidden=!open; h.setAttribute('aria-expanded',open);
  var n=(sitPlans||[]).filter(function(p){ return p.status!=='retired'; }).length, c=document.getElementById('mr-plans-ct'); if(c) c.textContent=n||'';
}

/* ═══════════════════════════════════════════════════
   MONTHLY GOALS — a goal per category for this month and next.
   Sheet MonthlyGoals (category rows × month columns). ‹ › moves the
   two-month window to look back or ahead. Goals save as you leave the box.
═══════════════════════════════════════════════════ */
var mgCats=[], mgGoals={}, mgLoaded=false, mgUnsupported=false, mgFailed=false, mgOffset=0, mgEditCat='';
var MG_MON=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
function replaceMonthlyGoalsFromSheet(d){
  if(!d||!Array.isArray(d.cats)) return;
  mgLoaded=true; mgUnsupported=false; mgFailed=false;
  mgCats=d.cats.slice().sort(function(a,b){ return a.order-b.order; }); mgGoals=Object.assign({},d.goals||{});
  mgStatus=Object.assign({},d.status||{}); mgMaster=(d.master||[]).slice();
  Object.keys(_sqPending).forEach(function(k){ if(k.indexOf('mg:')!==0) return; var p=_sqPending[k].p; (mgGoals[p.sheetId]=mgGoals[p.sheetId]||{})[p.month]=p.value; });
  renderMonthlyGoals();
}
async function loadMonthlyGoalsDirect(){
  if(mgLoaded) return;
  var r=await sheetFetch(WORKER_URL+'?action=getMonthlyGoals',null,20000);
  if(r&&r.status==='ok'&&r.monthlyGoals){ replaceMonthlyGoalsFromSheet(r.monthlyGoals); return; }
  if(!mgLoaded){ mgUnsupported=true; renderMonthlyGoals(); }
}
function markMonthlyGoalsFailed(){ if(mgLoaded||mgUnsupported) return; mgFailed=true; renderMonthlyGoals(); }
function mgMonth(off){ var p=isoToday().split('-'), y=+p[0], m=+p[1]-1+off; y+=Math.floor(m/12); m=((m%12)+12)%12; return y+'-'+String(m+1).padStart(2,'0'); }
function mgLabel(k){ var p=k.split('-'); return MG_MON[+p[1]-1]+' '+p[0]; }
function mgGoal(id,k){ return (mgGoals[id]||{})[k]||''; }
function mgSetGoal(el){
  var id=el.getAttribute('data-id'), k=el.getAttribute('data-m'), v=el.value.trim();
  if(v===mgGoal(id,k)) return;
  (mgGoals[id]=mgGoals[id]||{})[k]=v; if(!v) delete mgGoals[id][k];
  queueSave('mg:'+id+':'+k,{sheet:'MonthlyGoals',action:'goal',sheetId:id,month:k,value:v});
  var s=document.getElementById('mg-saved'); if(s){ s.textContent='Saved ✓'; clearTimeout(mgSetGoal._t); mgSetGoal._t=setTimeout(function(){ s.textContent=''; },1800); }
}
function mgGrow(el){ el.style.height='auto'; el.style.height=Math.max(36,el.scrollHeight)+'px'; }
async function mgAddCat(){
  var i=document.getElementById('mg-newcat'), v=i?i.value.trim():''; if(!v){ if(i) i.focus(); return; }
  if(mgCats.some(function(c){ return c.name.toLowerCase()===v.toLowerCase(); })){ showToast('“'+v+'” is already a category.','error'); return; }
  var c={sheetId:'mg'+Date.now(),name:v,order:mgCats.length?mgCats[mgCats.length-1].order+1:0}; mgCats.push(c); renderMonthlyGoals();
  var ok=await postToSheet({sheet:'MonthlyGoals',action:'cat',sheetId:c.sheetId,name:c.name,order:c.order});
  if(!ok){ mgCats=mgCats.filter(function(x){ return x!==c; }); renderMonthlyGoals(); showToast(LAST_SHEET_ERROR||'Couldn’t add it.','error'); return; }
  showToast('Added “'+v+'” ✓','success');
  var n=document.getElementById('mg-newcat'); if(n) n.focus();
}
async function mgRenameCat(id){
  var c=mgCats.find(function(x){ return x.sheetId===id; }), i=document.getElementById('mg-cn-'+id); if(!c||!i) return;
  var v=i.value.trim(); mgEditCat='';
  if(!v||v===c.name){ renderMonthlyGoals(); return; }
  var old=c.name; c.name=v; renderMonthlyGoals();
  var ok=await postToSheet({sheet:'MonthlyGoals',action:'cat',sheetId:id,name:v});
  if(!ok){ c.name=old; renderMonthlyGoals(); showToast(LAST_SHEET_ERROR||'Couldn’t rename.','error'); }
}
function mgMove(id,dir){
  var i=mgCats.findIndex(function(x){ return x.sheetId===id; }), k=i+dir; if(i<0||k<0||k>=mgCats.length) return;
  var t=mgCats[i]; mgCats[i]=mgCats[k]; mgCats[k]=t; mgCats.forEach(function(x,n){ x.order=n; }); renderMonthlyGoals();
  queueSave('mg-order',{sheet:'MonthlyGoals',action:'reorder',ids:JSON.stringify(mgCats.map(function(x){ return x.sheetId; }))});
  var b=document.querySelector('#mg-body .mg-row[data-id="'+id+'"] .'+(dir<0?'mg-up':'mg-dn')); if(b&&!b.disabled) b.focus();
}
async function mgDelCat(id){
  var c=mgCats.find(function(x){ return x.sheetId===id; }); if(!c) return;
  var n=Object.keys(mgGoals[id]||{}).length;
  if(!confirm('Remove the “'+c.name+'” category'+(n?' and its '+n+' goal'+(n>1?'s':''):'')+'?')) return;
  mgCats=mgCats.filter(function(x){ return x!==c; }); renderMonthlyGoals();
  var ok=await postToSheet({sheet:'MonthlyGoals',action:'delcat',sheetId:id});
  if(!ok){ mgCats.push(c); mgCats.sort(function(a,b){ return a.order-b.order; }); renderMonthlyGoals(); showToast(LAST_SHEET_ERROR||'Couldn’t remove.','error'); }
}
var mgStatus={}, mgMaster=[], mgListOpen={};
var MG_ST=[['done','\u2713 Done','#6BBF8E'],['partly','\u25D0 Partly','#C9A84C'],['missed','\u2717 Missed','#E07B7B']];
function mgGetStatus(id,k){ return (mgStatus[id]||{})[k]||''; }
async function mgSetStatus(id,k,v){
  var old=mgGetStatus(id,k); if(old===v) v='';
  (mgStatus[id]=mgStatus[id]||{})[k]=v; if(!v) delete mgStatus[id][k]; renderMonthlyGoals();
  var ok=await postToSheet({sheet:'MonthlyGoals',action:'status',sheetId:id,month:k,status:v});
  if(!ok){ (mgStatus[id]=mgStatus[id]||{})[k]=old; renderMonthlyGoals(); showToast(LAST_SHEET_ERROR||'Couldn\u2019t save.','error'); }
}
function mgUse(id,gid){
  var g=mgMaster.find(function(x){ return x.goalId===gid; }); if(!g) return;
  var k=mgMonth(mgOffset); (mgGoals[id]=mgGoals[id]||{})[k]=g.goal; mgListOpen[id]=false; renderMonthlyGoals();
  queueSave('mg:'+id+':'+k,{sheet:'MonthlyGoals',action:'goal',sheetId:id,month:k,value:g.goal});
  showToast('Set as the '+mgLabel(k)+' goal \u2713','success');
}
async function mgAddMaster(id){
  var i=document.getElementById('mg-ml-'+id), v=i?i.value.trim():''; if(!v){ if(i) i.focus(); return; }
  var c=mgCats.find(function(x){ return x.sheetId===id; });
  var g={goalId:'gm'+Date.now(),sheetId:id,goal:v}; mgMaster.push(g); renderMonthlyGoals();
  var n=document.getElementById('mg-ml-'+id); if(n) n.focus();
  var ok=await postToSheet({sheet:'MonthlyGoals',action:'masteradd',goalId:g.goalId,sheetId:id,category:c?c.name:'',goal:v,addedOn:isoToday()});
  if(!ok){ mgMaster=mgMaster.filter(function(x){ return x!==g; }); renderMonthlyGoals(); showToast(LAST_SHEET_ERROR||'Couldn\u2019t add it.','error'); }
}
async function mgDelMaster(gid){
  var g=mgMaster.find(function(x){ return x.goalId===gid; }); if(!g) return;
  mgMaster=mgMaster.filter(function(x){ return x!==g; }); renderMonthlyGoals();
  var ok=await postToSheet({sheet:'MonthlyGoals',action:'masterdel',goalId:gid,sheetId:g.sheetId});
  if(!ok){ mgMaster.push(g); renderMonthlyGoals(); showToast(LAST_SHEET_ERROR||'Couldn\u2019t remove it.','error'); }
}
function renderMonthlyGoals(){
  var box=document.getElementById('mg-body'); if(!box) return;
  if(mgUnsupported){ box.innerHTML='<div class="fd-note">Monthly goals needs the updated <b>Code.gs</b>. Deploy it (Manage deployments \u2192 New version), then reload.</div>'; return; }
  if(!mgLoaded){ box.innerHTML='<div class="fd-note">'+(mgFailed?'Couldn\u2019t load. Reload the page to try again.':'Loading\u2026')+'</div>'; return; }
  var k=mgMonth(mgOffset), cur=mgMonth(0), canTrack=k<=cur;
  var withGoal=mgCats.filter(function(c){ return mgGoal(c.sheetId,k); });
  var nDone=withGoal.filter(function(c){ return mgGetStatus(c.sheetId,k)==='done'; }).length;
  var badge=document.getElementById('badge-goals');
  if(badge){ var cg=mgCats.filter(function(c){ return mgGoal(c.sheetId,cur); }), cd=cg.filter(function(c){ return mgGetStatus(c.sheetId,cur)==='done'; }).length;
    badge.textContent=cg.length?cd+'/'+cg.length+' done in '+MG_MON[+cur.split('-')[1]-1]:''; }
  var tag=k===cur?'<span class="mg-now">this month</span>':k===mgMonth(1)?'<span class="mg-next">next month</span>':k<cur?'<span class="mg-next">past</span>':'';
  var head='<div class="mg-nav"><button type="button" class="feed-step" aria-label="Previous month" onclick="mgOffset--;renderMonthlyGoals()">\u2039</button>'+
    '<span class="mg-range">'+mgLabel(k)+' '+tag+'</span>'+
    '<button type="button" class="feed-step" aria-label="Next month" onclick="mgOffset++;renderMonthlyGoals()">\u203a</button>'+
    (mgOffset?'<button type="button" class="mr-clear" onclick="mgOffset=0;renderMonthlyGoals()">This month</button>':'')+
    '<span class="mg-sum">'+(withGoal.length?(canTrack?nDone+' of '+withGoal.length+' done':withGoal.length+' goal'+(withGoal.length>1?'s':'')+' set'):'')+'</span>'+
    '<span class="mg-saved" id="mg-saved" aria-live="polite"></span></div>';
  var rows=mgCats.map(function(c,i){
    var id=c.sheetId, g=mgGoal(id,k), st=mgGetStatus(id,k), list=mgMaster.filter(function(x){ return x.sheetId===id; }), lo=!!mgListOpen[id];
    var name=mgEditCat===id
      ? '<input class="sin mg-cn" id="mg-cn-'+id+'" value="'+escH(c.name)+'" maxlength="40" onkeydown="if(event.key===\'Enter\')this.blur();if(event.key===\'Escape\'){mgEditCat=\'\';renderMonthlyGoals();}" onblur="mgRenameCat(\''+id+'\')">'
      : '<button type="button" class="mg-name" title="Rename" onclick="mgEditCat=\''+id+'\';renderMonthlyGoals();var x=document.getElementById(\'mg-cn-'+id+'\');if(x){x.focus();x.select();}">'+escH(c.name)+'</button>';
    return '<div class="mg-card'+(st?' st-'+st:'')+'" data-id="'+id+'">'+
      '<div class="mg-ctop">'+name+
        '<span class="mg-acts"><button type="button" class="mg-listbtn" aria-expanded="'+lo+'" onclick="mgListOpen[\''+id+'\']=!mgListOpen[\''+id+'\'];renderMonthlyGoals()">\uD83D\uDCCB Goal list'+(list.length?' ('+list.length+')':'')+'</button>'+
        '<button type="button" class="rt-mini mg-up" aria-label="Move '+escH(c.name)+' up"'+(i===0?' disabled':'')+' onclick="mgMove(\''+id+'\',-1)">\u2191</button>'+
        '<button type="button" class="rt-mini mg-dn" aria-label="Move '+escH(c.name)+' down"'+(i===mgCats.length-1?' disabled':'')+' onclick="mgMove(\''+id+'\',1)">\u2193</button>'+
        '<button type="button" class="rt-mini del" aria-label="Remove '+escH(c.name)+'" onclick="mgDelCat(\''+id+'\')">\u00d7</button></span></div>'+
      '<textarea class="mg-in" rows="1" data-id="'+id+'" data-m="'+k+'" placeholder="Goal for '+escH(c.name)+' in '+mgLabel(k)+'\u2026" oninput="mgGrow(this)" onblur="mgSetGoal(this)" aria-label="'+escH(c.name)+' goal for '+mgLabel(k)+'">'+escH(g)+'</textarea>'+
      (g&&canTrack?'<div class="mg-st" role="group" aria-label="Did it happen?"><span class="mg-stl">'+(k===cur?'So far:':'How it went:')+'</span>'+MG_ST.map(function(s){ var on=st===s[0];
        return '<button type="button" class="mg-stb s-'+s[0]+(on?' on':'')+'" aria-pressed="'+on+'" onclick="mgSetStatus(\''+id+'\',\''+k+'\',\''+s[0]+'\')">'+s[1]+'</button>'; }).join('')+'</div>':'')+
      (lo?'<div class="mg-list"><div class="mg-lh">Goal list for '+escH(c.name)+' <span>pick one for '+mgLabel(k)+', or keep ideas here for later</span></div>'+
        (list.length?'<ul>'+list.map(function(x){ return '<li><span class="mg-lt">'+escH(x.goal)+'</span>'+
          '<button type="button" class="btn mg-use" onclick="mgUse(\''+id+'\',\''+x.goalId+'\')">Use for '+MG_MON[+k.split('-')[1]-1]+'</button>'+
          '<button type="button" class="rt-mini del" aria-label="Remove from list" onclick="mgDelMaster(\''+x.goalId+'\')">\u00d7</button></li>'; }).join('')+'</ul>':'<div class="fd-hint">No goals in this list yet.</div>')+
        '<div class="mg-ladd"><input class="sin" id="mg-ml-'+id+'" maxlength="140" placeholder="Add a goal to the '+escH(c.name)+' list" onkeydown="if(event.key===\'Enter\')mgAddMaster(\''+id+'\')"><button type="button" class="btn gold" onclick="mgAddMaster(\''+id+'\')">Add</button></div></div>':'')+
    '</div>';
  }).join('');
  box.innerHTML=head+'<div class="mg-cards">'+rows+'</div>'+
    '<div class="mg-add"><input class="sin" id="mg-newcat" maxlength="40" placeholder="Add a category, e.g. Family, Finance, Learning" onkeydown="if(event.key===\'Enter\')mgAddCat()"><button type="button" class="btn gold" onclick="mgAddCat()">Add</button></div>'+
    '<div class="fd-hint mg-hint">Goals save when you click out of the box. Tap a category name to rename it. \uD83D\uDCCB Goal list keeps ideas per category to pick from.</div>';
  box.querySelectorAll('.mg-in').forEach(mgGrow);
}

/* ═══════════════════════════════════════════════════
   SLEEP & GET-UP TRACKER (Routine, below the Food tracker)
   Date · slept the night before · got up · why not on time · adhered.
   Times are the same DayLog values as the Morning sleep row (sleptAt on a
   date = the night before it). "Why late" and "Adhered" are DayLog H and I.
   Adhered is worked out (woke by SW_WAKE and slept by SW_SLEEP) unless set by hand.
   Weeks run Mon–Sun from SW_START; weeks that have ended start collapsed.
═══════════════════════════════════════════════════ */
var SW_START='2026-11-26', SW_WAKE=7*60, SW_SLEEP=23*60, swOpen={};
function swMin(t){ var m=String(t||'').match(/^(\d{1,2}):(\d{2})/); return m?(+m[1])*60+(+m[2]):null; }
function swLate(min,target){ return ((min-target+720)%1440+1440)%1440-720; }   // + = later than target, wraps past midnight
function swAuto(d){
  var w=swMin(dlGet(d,'wokeAt')), s=swMin(dlGet(d,'sleptAt'));
  if(w==null&&s==null) return '';
  var okW=w==null||w<=SW_WAKE, okS=s==null||swLate(s,SW_SLEEP)<=0;
  return okW&&okS?'yes':'no';
}
function swAdh(d){ var m=String(dlGet(d,'adhered')||'').toLowerCase(); return m==='yes'||m==='no'?m:swAuto(d); }
function swSet(el){
  if(!ciLoaded||ciUnsupported){ showToast('Still loading. Try again in a moment.','error'); renderSleepTracker(); return; }
  var d=el.getAttribute('data-d'), f=el.getAttribute('data-f'), v=el.value;
  if(f==='adhered') v=v==='auto'?'':v;
  dlSet(d,f,v);
  if(f==='sleptAt'||f==='wokeAt'){ try{ renderSleep(); }catch(e){} }
  renderSleepTracker();
}
function swWeeks(){
  var t=isoToday(), out=[], d=SW_START; if(t<SW_START) return out;
  var cur=[];
  while(d<=t){ cur.push(d); if(mrDow(d)===0||d===t){ out.push(cur); cur=[]; } d=foodShift(d,1); }
  return out;
}
function swReasons(){
  var n={}; Object.keys(dayLog||{}).forEach(function(d){ var r=dlGet(d,'wakeWhy'); if(r) n[r]=(n[r]||0)+1; });
  return Object.keys(n).sort(function(a,b){ return n[b]-n[a]; });
}
function swFmt12(t){ var m=swMin(t); return m==null?'':tgFmt(m); }
function renderSleepTracker(){
  var box=document.getElementById('sw-body'); if(!box) return;
  if(!ciLoaded){ box.innerHTML='<div class="fd-note">Loading…</div>'; return; }
  if(ciUnsupported){ box.innerHTML='<div class="fd-note">Sleep times need the updated <b>Code.gs</b>.</div>'; return; }
  var weeks=swWeeks(), t=isoToday();
  if(!weeks.length){ box.innerHTML='<div class="fd-note">Starts on '+fgFmt(SW_START,{day:'numeric',month:'short'})+'.</div>'; return; }
  var all=[].concat.apply([],weeks), yes=all.filter(function(d){ return swAdh(d)==='yes'; }).length, marked=all.filter(function(d){ return swAdh(d); }).length;
  var badge=document.getElementById('badge-sleepw'); if(badge) badge.textContent=marked?yes+'/'+marked+' adhered':'';
  var reasons=swReasons();
  var head='<div class="sw-row sw-head"><div>Date</div><div><span class="sw-lf">Slept (prev. night)</span><span class="sw-ls">Slept</span></div><div><span class="sw-lf">Got up</span><span class="sw-ls">Up</span></div><div><span class="sw-lf">Why not on time</span><span class="sw-ls">Why late</span></div><div><span class="sw-lf">Adhered</span><span class="sw-ls">OK?</span></div></div>';
  var body=weeks.map(function(w,i){ return {n:i+1,days:w}; }).reverse().map(function(w){
    var last=w.days[w.days.length-1], ended=mrDow(last)===0&&last<t, open=(w.n in swOpen)?swOpen[w.n]:!ended;
    var y=w.days.filter(function(d){ return swAdh(d)==='yes'; }).length, mk=w.days.filter(function(d){ return swAdh(d); }).length;
    var wk=w.days.map(function(d){ return swMin(dlGet(d,'wokeAt')); }).filter(function(x){ return x!=null; });
    var avg=wk.length?tgFmt(Math.round(wk.reduce(function(a,b){ return a+b; },0)/wk.length)):'';
    var p=mk?Math.round(y/mk*100):null, tone=p==null?'':p>=80?'good':p>=50?'mid':'low';
    var rows=w.days.slice().reverse().map(function(d){
      var a=swAdh(d), man=String(dlGet(d,'adhered')||'').toLowerCase(), auto=swAuto(d), today=d===t;
      var N=FG_NARROW;
      var sel='<select class="sw-adh '+(a||'none')+(man?'':' auto')+'" data-d="'+d+'" data-f="adhered" onchange="swSet(this)" aria-label="Adhered on '+fgFmt(d)+'">'+
        '<option value="auto"'+(man?'':' selected')+'>'+(auto==='yes'?(N?'✓':'✓ Yes (auto)'):auto==='no'?(N?'✗':'✗ No (auto)'):'—')+'</option>'+
        '<option value="yes"'+(man==='yes'?' selected':'')+'>✓ Yes</option><option value="no"'+(man==='no'?' selected':'')+'>✗ No</option></select>';
      return '<div class="sw-row sw-day'+(today?' sw-today':'')+'">'+
        fgDateHTML(d).replace('fg-date','fg-date sw-date')+
        '<label class="sw-c" data-l="Slept (night before)"><input type="time" class="sw-in" data-d="'+d+'" data-f="sleptAt" value="'+escH(dlGet(d,'sleptAt')||'')+'" onchange="swSet(this)" aria-label="Slept the night before '+fgFmt(d)+'"></label>'+
        '<label class="sw-c" data-l="Got up"><input type="time" class="sw-in'+(swMin(dlGet(d,'wokeAt'))>SW_WAKE?' late':'')+'" data-d="'+d+'" data-f="wokeAt" value="'+escH(dlGet(d,'wokeAt')||'')+'" onchange="swSet(this)" aria-label="Got up on '+fgFmt(d)+'"></label>'+
        '<label class="sw-c" data-l="Why not on time"><input class="sin sw-why" list="sw-reasons" maxlength="120" data-d="'+d+'" data-f="wakeWhy" value="'+escH(dlGet(d,'wakeWhy')||'')+'" placeholder="'+(a==='no'?(FG_NARROW?'why?':'What got in the way?'):'')+'" onchange="swSet(this)" aria-label="Why not on time on '+fgFmt(d)+'"></label>'+
        '<label class="sw-c" data-l="Adhered">'+sel+'</label></div>';
    }).join('');
    return '<div class="fg-wk'+(open?' open':'')+'"><button type="button" class="sw-wk-h" aria-expanded="'+open+'" onclick="swOpen['+w.n+']='+!open+';renderSleepTracker()">'+
      '<span class="fg-car">▸</span><b>Week '+w.n+'</b><span class="sw-rng">'+fgFmt(w.days[0])+' – '+fgFmt(last)+(ended?'':' · this week')+'</span>'+
      '<span class="fg-pct '+tone+'">'+(p==null?'—':y+'/'+mk+' adhered')+'</span>'+(avg?'<span class="sw-avg">avg get-up '+avg+'</span>':'')+'</button>'+
      (open?'<div class="sw-days">'+head+rows+'</div>':'')+'</div>';
  }).join('');
  box.innerHTML='<datalist id="sw-reasons">'+reasons.map(function(r){ return '<option value="'+escH(r)+'">'; }).join('')+'</datalist>'+
    '<div class="sw-grid">'+body+'</div>'+
    '<div class="fd-hint sw-hint">Targets: up by '+tgFmt(SW_WAKE)+', asleep by '+tgFmt(SW_SLEEP)+'. Adhered is worked out from your times; pick Yes or No to override. Times are the same as the Morning sleep row.</div>';
}

/* ═══════════════════════════════════════════════════
   SAVE QUEUE — one write per key in flight; only the newest state
   waits behind it, so changes can never reach the Sheet out of order.
═══════════════════════════════════════════════════ */
var _sqPending={}, _sqFlight={};
function queueSave(key,payload,onDone){
  _sqPending[key]={p:payload,cb:onDone};
  if(_sqFlight[key]) return;
  (async function(){
    _sqFlight[key]=true;
    while(key in _sqPending){
      var job=_sqPending[key]; delete _sqPending[key];
      var ok=await postToSheet(job.p);
      if(job.cb) job.cb(ok);
      if(!ok && !(key in _sqPending)) showToast(LAST_SHEET_ERROR||'Couldn\u2019t save. Try again.','error');
    }
    delete _sqFlight[key];
  })();
}

/* ═══════════════════════════════════════════════════
   DAY LOG (sleep, notes, weekly answers) + EVENING CHECK-IN
   Sheets: DayLog (one row per day) and RuleCheck (one row per rule per day).
   Sleep on date D = the night before D, so it lines up with that day.
═══════════════════════════════════════════════════ */
var dayLog={};               // date -> {sleptAt, wokeAt, note, weekNote}
var ruleChecks={};           // date -> {ruleId: 'followed'|'slipped'|'na'}
var ciLoaded=false, ciUnsupported=false, ciFailed=false;
var ciDate='';               // the day being checked in ('' = automatic)
var ciOpenEarly=false;

function replaceCheckinFromSheet(checks,log){
  ciLoaded=true; ciUnsupported=false; ciFailed=false;
  if(Array.isArray(checks)){
    var m={}; checks.forEach(function(c){ (m[c.dateISO]=m[c.dateISO]||{})[c.ruleId]=c.result; });
    Object.keys(_sqPending).forEach(function(k){   // unsaved marks win
      var p=_sqPending[k].p; if(p.sheet!=='RuleCheck') return;
      m[p.dateISO]=m[p.dateISO]||{}; if(p.result) m[p.dateISO][p.ruleId]=p.result; else delete m[p.dateISO][p.ruleId];
    });
    ruleChecks=m;
  }
  if(Array.isArray(log)){
    var d={}; log.forEach(function(r){ d[r.dateISO]={sleptAt:r.sleptAt||'',wokeAt:r.wokeAt||'',note:r.note||'',weekNote:r.weekNote||'',read:r.read||'',wakeWhy:r.wakeWhy||'',adhered:r.adhered||''}; });
    Object.keys(_sqPending).forEach(function(k){
      var p=_sqPending[k].p; if(p.sheet!=='DayLog'||p.field==='sleptAt'||p.field==='wokeAt') return;   // sleep shows its own pending state
      (d[p.dateISO]=d[p.dateISO]||{})[p.field]=p.value;
    });
    dayLog=d;
  }
  renderSleep(); renderCheckin(); renderWeekly(); renderMorningRead(); rdPaint(); renderSleepTracker();
}
function markCheckinUnsupported(){ if(ciLoaded) return; ciUnsupported=true; renderSleep(); renderCheckin(); renderWeekly(); }
function markCheckinFailed(){ if(ciLoaded||ciUnsupported) return; ciFailed=true; renderSleep(); renderCheckin(); renderWeekly(); }

function dlGet(d,f){ return (dayLog[d]||{})[f]||''; }
function dlSet(d,f,v){
  if(!ciLoaded||ciUnsupported) return;
  v=String(v||'').trim();
  if(dlGet(d,f)===v) return;
  (dayLog[d]=dayLog[d]||{})[f]=v;
  queueSave('dl|'+d+'|'+f,{sheet:'DayLog',dateISO:d,field:f,value:v});
}

/* Sleep and wake times: what you see is always what the Sheet holds.
   While saving, the typed time shows as pending; after the save the day is
   read back from the Sheet, and "Saved to Sheet" only appears if it's there. */
var slPending={};
function slSave(field,val){
  if(!ciLoaded||ciUnsupported) return;
  var d=isoToday(); val=String(val||'').trim();
  if(!(field in slPending) && dlGet(d,field)===val) return;
  slPending[field]=val; slSync('Saving\u2026',''); renderSleep();
  var key='dl|'+d+'|'+field;
  queueSave(key,{sheet:'DayLog',dateISO:d,field:field,value:val},async function(ok){
    if(key in _sqPending) return;            // a newer change is on its way; check that one instead
    if(!ok){ delete slPending[field]; slSync('Not saved. Check your connection and try again.','err'); renderSleep(); return; }
    var r=await sheetFetch(WORKER_URL+'?action=getAllDayLog',null,20000);
    if(key in _sqPending) return;
    delete slPending[field];
    if(r&&r.status==='ok'){
      replaceCheckinFromSheet(null,r.dayLog);
      var got=dlGet(d,field);
      slSync(got===val?'Saved to Sheet \u2713':'Not saved. Try again.',got===val?'ok':'err');
    }else{
      slSync('Saved, but couldn\u2019t re-check the Sheet.','');
    }
    renderSleep();
  });
}
var _slMsg=['',''];
function slSync(t,c){ _slMsg=[t,c]; var el=document.getElementById('sl-sync'); if(el){ el.textContent=t; el.className='sl-sync '+(c||''); } }

/* Minutes after noon-to-noon, so 00:30 counts as later than 23:30 */
function bedMins(t){
  if(!/^\d{1,2}:\d{2}$/.test(t||'')) return null;
  var p=t.split(':'), m=(+p[0])*60+(+p[1]);
  return m<12*60 ? m+24*60 : m;
}
function fmtBed(m){
  if(m==null) return '';
  m=Math.round(m)%(24*60); var h=Math.floor(m/60), mi=m%60, ap=h>=12?'PM':'AM', h12=h%12||12;
  return h12+':'+String(mi).padStart(2,'0')+' '+ap;
}
function sleepLen(slept,woke){
  var a=bedMins(slept); if(a==null||!/^\d{1,2}:\d{2}$/.test(woke||'')) return null;
  var p=woke.split(':'), b=(+p[0])*60+(+p[1])+24*60;
  var d=b-a; return d>0&&d<16*60?d:null;
}

/* ── Sleep row (Morning) ── */
function renderSleep(){
  if(typeof renderSleepTracker==='function') setTimeout(renderSleepTracker,0);
  if(typeof renderTimeGrid==='function') setTimeout(renderTimeGrid,0);
  var el=document.getElementById('sleep-row'); if(!el) return;
  if(ciUnsupported||(!ciLoaded&&ciFailed)){ el.hidden=true; return; }
  el.hidden=false;
  var d=isoToday();
  var s=('sleptAt' in slPending)?slPending.sleptAt:dlGet(d,'sleptAt');
  var w=('wokeAt' in slPending)?slPending.wokeAt:dlGet(d,'wokeAt');
  var len=sleepLen(s,w);
  var dis=ciLoaded?'':' disabled';
  el.innerHTML='<span class="sl-l">&#128564; Last night</span>'+
    '<label class="sl-f">slept at <input type="time" id="sl-slept" value="'+escH(s)+'"'+dis+' onchange="slSave(\'sleptAt\',this.value)"></label>'+
    '<label class="sl-f">woke at <input type="time" id="sl-woke" value="'+escH(w)+'"'+dis+' onchange="slSave(\'wokeAt\',this.value)"></label>'+
    (len!=null?'<span class="sl-len'+(len>=7*60?' good':'')+'">'+Math.floor(len/60)+'h '+String(len%60).padStart(2,'0')+'m</span>':'')+
    (s&&bedMins(s)<=23*60?'<span class="sl-ok">By 11 \u2713</span>':'')+
    '<span class="sl-sync '+_slMsg[1]+'" id="sl-sync" role="status">'+_slMsg[0]+'</span>';
}

/* Coming back to the tab: pick up what you saved on another device (e.g. your
   phone), and move to the new day if the date changed while it was open.
   Light requests only; nothing you're typing is overwritten. */
var _lastSync=Date.now(), _lastDay=isoToday();
document.addEventListener('visibilitychange',function(){
  if(document.visibilityState!=='visible') return;
  var dayChanged=isoToday()!==_lastDay;
  if(dayChanged){ _lastDay=isoToday(); try{ renderFeed(); renderFood(); }catch(e){} }
  if(!dayChanged && Date.now()-_lastSync<60000) return;
  _lastSync=Date.now();
  refreshDayData();
});
async function refreshDayData(){
  if(!ciLoaded||ciUnsupported) return;
  var r=await Promise.all([sheetFetch(WORKER_URL+'?action=getAllDayLog',null,20000),sheetFetch(WORKER_URL+'?action=getAllRuleChecks',null,20000),
    fcLoaded?sheetFetch(WORKER_URL+'?action=getAllFocusLog',null,20000):null]);
  if(r[2]&&r[2].status==='ok') replaceFocusFromSheet(null,r[2].focusLog);
  var log=r[0]&&r[0].status==='ok'?r[0].dayLog:null, chk=r[1]&&r[1].status==='ok'?r[1].ruleChecks:null;
  if(!log&&!chk) return;
  var a=document.activeElement, typing=a&&(a.id==='sl-slept'||a.id==='sl-woke'||a.id==='ci-note'||a.id==='wk-note');
  if(typing) return;                       // try again next time rather than disturb you
  replaceCheckinFromSheet(chk,log);
}

/* ── Evening check-in ── */
var CI_OPTS=[['followed','Followed'],['slipped','Slipped'],['na','Didn\u2019t come up']];
function ciDay(){
  if(ciDate) return ciDate;
  return isoToday();
}
function ciMark(d,id){ return (ruleChecks[d]||{})[id]||''; }
function setRuleCheck(id,res){
  if(!ciLoaded||ciUnsupported) return;
  var d=ciDay(), cur=ciMark(d,id), r=dailyRules.find(function(x){ return x.sheetId===id; });
  var next=cur===res?'':res;
  ruleChecks[d]=ruleChecks[d]||{};
  if(next) ruleChecks[d][id]=next; else delete ruleChecks[d][id];
  queueSave('rc|'+d+'|'+id,{sheet:'RuleCheck',dateISO:d,ruleId:id,rule:r?('When '+r.when+' \u2192 '+r.do):'',result:next});
  renderCheckin(); renderWeekly();
  var b=document.querySelector('.ci-opt[data-id="'+id+'"][data-r="'+res+'"]'); if(b) b.focus();
}
function setCiDate(d){ ciDate=d; ciOpenEarly=true; renderCheckin(); }
function openCheckinEarly(){ ciOpenEarly=true; renderCheckin(); var f=document.querySelector('#ci-body .ci-opt'); if(f) f.focus(); }

function renderCheckin(){
  var box=document.getElementById('ci-box'); if(!box) return;
  var body=document.getElementById('ci-body'), meta=document.getElementById('ci-meta');
  if(ciUnsupported){ body.innerHTML='<div class="dr-note">The evening check-in needs the updated <b>Code.gs</b>. Deploy it (Manage deployments \u2192 New version), then reload.</div>'; meta.textContent=''; return; }
  if(!ciLoaded){ body.innerHTML='<div class="dr-note">'+(ciFailed?'Couldn\u2019t load your check-in. Reload to try again.':'Loading\u2026')+'</div>'; meta.textContent=''; return; }
  var rules=drShown().filter(function(r){ return r.when&&r.do; });
  if(!rules.length){ body.innerHTML='<div class="dr-note">Add your rules above, and each evening you can mark how they went.</div>'; meta.textContent=''; return; }

  var today=isoToday(), y=foodShift(today,-1), d=ciDay(), hr=new Date().getHours();
  var marks=ruleChecks[d]||{}, n=rules.filter(function(r){ return marks[r.sheetId]; }).length;
  meta.textContent=(d===today?'Today':d===y?'Yesterday':feedDate(d))+' \u00b7 '+n+' of '+rules.length+' marked';

  // Before 6 PM, a quiet one-liner, unless you've already started or opened it
  var early=d===today && hr<18 && !n && !ciOpenEarly;
  var yMissed=hr<14 && d===today && rules.some(function(r){ return !ciMark(y,r.sheetId); }) && !Object.keys(ruleChecks[y]||{}).length;
  if(early){
    body.innerHTML='<div class="ci-early"><span>Tonight, take two minutes to mark how your rules went.</span>'+
      '<button type="button" class="btn" onclick="openCheckinEarly()">Open now</button>'+
      (yMissed?'<button type="button" class="btn" onclick="setCiDate(\''+y+'\')">Check in for yesterday</button>':'')+'</div>';
    box.classList.remove('active'); return;
  }
  box.classList.add('active');
  var rows=rules.map(function(r){
    var m=marks[r.sheetId]||'';
    return '<li class="ci-row'+(m?' '+m:'')+'">'+ptTile(r.when,r.do,{size:'sm'})+
      '<span class="ci-when"><b>When</b> '+escH(r.when)+'</span>'+
      '<span class="ci-opts" role="group" aria-label="How did it go?">'+CI_OPTS.map(function(o){
        return '<button type="button" class="ci-opt '+o[0]+'" data-id="'+r.sheetId+'" data-r="'+o[0]+'" aria-pressed="'+(m===o[0])+'" onclick="setRuleCheck(\''+r.sheetId+'\',\''+o[0]+'\')">'+o[1]+'</button>';
      }).join('')+'</span></li>';
  }).join('');
  var f=rules.filter(function(r){ return marks[r.sheetId]==='followed'; }).length;
  var s=rules.filter(function(r){ return marks[r.sheetId]==='slipped'; }).length;
  var done=n===rules.length?'<div class="ci-done">Done \u2713 '+f+' followed'+(s?', '+s+' slipped':'')+'. '+(s?'Tomorrow is another go.':'Good day.')+'</div>':'';
  var switcher=d===today
    ? (yMissed||Object.keys(ruleChecks[y]||{}).length<rules.length?'<button type="button" class="ci-sw" onclick="setCiDate(\''+y+'\')">Yesterday</button>':'')
    : '<button type="button" class="ci-sw" onclick="setCiDate(\''+today+'\')">Back to today</button>';
  body.innerHTML='<ul class="ci-list">'+rows+'</ul>'+done+
    '<label class="sfl" for="ci-note" style="margin-top:10px">One line about '+(d===today?'today':'that day')+' <span style="color:var(--text-3);font-weight:400">(optional)</span></label>'+
    '<textarea class="sin" id="ci-note" rows="1" placeholder="What went well, or what tripped you up?" onblur="dlSet(ciDay(),\'note\',this.value)">'+escH(dlGet(d,'note'))+'</textarea>'+
    '<div class="ci-foot">'+switcher+'</div>';
}

/* ═══════════════════════════════════════════════════
   WEEKLY REVIEW (Morning, collapsible). Week = Monday–Sunday.
═══════════════════════════════════════════════════ */
var wkOffset=0;              // 0 = this week, -1 = last week …
function weekStart(off){
  var d=new Date(isoToday()+'T12:00:00'); var dow=(d.getDay()+6)%7;   // Mon=0
  d.setDate(d.getDate()-dow+7*(off||0));
  return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
}
function setWeek(dir){ wkOffset=Math.min(0,wkOffset+dir); renderWeekly(); }

function dayRoutine(d){
  try{
    var name=routineForDate(d); if(!name) return null;
    var items=itemsOn(name,d); if(!items.length) return null;
    var ids=items.map(function(i){ return i.habitId; });
    var done=doneFor(name,d).filter(function(x){ return ids.indexOf(x)>-1; }).length;
    return {done:done,total:items.length};
  }catch(e){ return null; }
}
function dayFood(d){
  var list=(typeof foodListOn==='function')?foodListOn(d):[], y=0, n=0;
  list.forEach(function(h){ var m=foodMark(h.sheetId,d); if(m&&m.s==='yes') y++; else if(m&&m.s==='no') n++; });
  return {y:y,n:n};
}
function daySlips(d){ var m=ruleChecks[d]||{}; return Object.keys(m).filter(function(k){ return m[k]==='slipped'; }).length; }
function pct(a,b){ return b?Math.round(a/b*100):null; }

function renderWeekly(){
  var box=document.getElementById('wk-body'); if(!box) return;
  var ws=weekStart(wkOffset), today=isoToday();
  var days=[]; for(var i=0;i<7;i++){ var d=foodShift(ws,i); if(d<=today) days.push(d); }
  var we=foodShift(ws,6);
  var lbl=wkOffset===0?'This week':wkOffset===-1?'Last week':'Week of '+feedDate(ws);

  // Routine
  var rD=0,rT=0; days.forEach(function(d){ var r=dayRoutine(d); if(r){ rD+=r.done; rT+=r.total; } });
  // Food
  var fY=0,fN=0; days.forEach(function(d){ var f=dayFood(d); fY+=f.y; fN+=f.n; });
  // Rules
  var per={}, rF=0, rS=0;
  dailyRules.forEach(function(r){ per[r.sheetId]={r:r,f:0,s:0,na:0}; });
  days.forEach(function(d){ var m=ruleChecks[d]||{}; Object.keys(m).forEach(function(id){
    if(!per[id]) return; if(m[id]==='followed'){ per[id].f++; rF++; } else if(m[id]==='slipped'){ per[id].s++; rS++; } else per[id].na++; }); });
  // Situations
  var sits=(typeof situations!=='undefined'?situations:[]).filter(function(s){ return s.dateISO&&s.dateISO>=ws&&s.dateISO<=we; });
  var emo={}; sits.forEach(function(s){ var e=s.emotion||'none'; emo[e]=(emo[e]||0)+1; });
  // Sleep
  var beds=days.map(function(d){ return bedMins(dlGet(d,'sleptAt')); }).filter(function(x){ return x!=null; });
  var avgBed=beds.length?beds.reduce(function(a,b){ return a+b; },0)/beds.length:null;
  var by11=beds.filter(function(m){ return m<=23*60; }).length;

  var badge=document.getElementById('badge-weekly');
  if(badge){ var rp=pct(rF,rF+rS); badge.textContent=rp==null?'':rp+'% rules'; }

  var lastNote=dlGet(weekStart(wkOffset-1),'weekNote');
  var head='<div class="wk-nav"><button type="button" class="feed-step" onclick="setWeek(-1)" aria-label="Previous week">\u2039</button>'+
    '<span class="wk-lbl"><b>'+lbl+'</b> \u00b7 '+feedDate(ws)+' \u2013 '+feedDate(we)+'</span>'+
    '<button type="button" class="feed-step" onclick="setWeek(1)" aria-label="Next week"'+(wkOffset===0?' disabled':'')+'>\u203a</button></div>'+
    (lastNote?'<div class="wk-last"><span>'+(wkOffset===0?'Last week you said':'The week before, you said')+'</span>\u201c'+escH(lastNote)+'\u201d</div>':'');

  var rp2=pct(rD,rT), fp=pct(fY,fY+fN), rlp=pct(rF,rF+rS);
  function stat(v,l,good){ return '<div class="fs-stat"><div class="fs-n'+(good?' good':'')+'">'+(v==null?'\u2013':v)+'</div><div class="fs-l">'+l+'</div></div>'; }
  var stats='<div class="fs-stats wk-stats">'+
    stat(rp2==null?null:rp2+'%','Routine',rp2>=80)+stat(fp==null?null:fp+'%','Food',fp>=80)+
    stat(rlp==null?null:rlp+'%','Rules followed',rlp>=80)+stat(sits.length,'Situations logged')+
    stat(avgBed==null?null:fmtBed(avgBed),'Avg bedtime',avgBed!=null&&avgBed<=23*60)+'</div>';

  var ruleRows=Object.keys(per).map(function(k){ return per[k]; }).filter(function(x){ return x.f||x.s||x.na; })
    .sort(function(a,b){ return b.s-a.s; });
  var rulesHtml='<h3 class="fs-h">Your rules</h3>'+(ruleRows.length?ruleRows.map(function(x,i){
    return '<div class="wk-rule'+(i===0&&x.s?' worst':'')+'">'+ptTile(x.r.when,x.r.do,{size:'sm'})+
      '<span class="wk-rule-t">When '+escH(x.r.when)+'</span>'+
      '<span class="wk-rule-n"><b class="y">'+x.f+'</b> followed \u00b7 <b class="n">'+x.s+'</b> slipped'+(x.na?' \u00b7 '+x.na+' didn\u2019t come up':'')+'</span></div>';
  }).join('')+(ruleRows[0]&&ruleRows[0].s?'<div class="fs-hint">The rule that slipped most is your focus for next week.</div>':'')
  :'<div class="fd-note">No check-ins this week yet. Use the evening check-in above.</div>');

  var sitHtml=sits.length?'<h3 class="fs-h">Situations</h3><div class="fd-note">'+sits.length+' logged: '+
    Object.keys(emo).sort(function(a,b){ return emo[b]-emo[a]; }).map(function(e){ return emo[e]+' '+escH(e); }).join(', ')+'.</div>':'';

  var sleepHtml='<h3 class="fs-h">Sleep</h3><div class="fd-note">'+(beds.length
    ? 'Bedtime logged on '+beds.length+' of '+days.length+' nights. In bed by 11 on '+by11+'.'
    : 'No bedtimes logged this week. Use \u201cLast night\u201d at the top of the page each morning.')+'</div>'+sleepImpactHTML();

  var note=dlGet(ws,'weekNote');
  var reflect='<h3 class="fs-h">What will you do differently next week?</h3>'+
    '<textarea class="sin" id="wk-note" rows="2" placeholder="One change, e.g. phone in the other room at 10:30" '+(ciLoaded?'':'disabled ')+
    'onblur="dlSet(\''+ws+'\',\'weekNote\',this.value)">'+escH(note)+'</textarea>';

  box.innerHTML=(ciUnsupported?'<div class="dr-note" style="margin-bottom:10px">Rules, sleep and notes need the updated <b>Code.gs</b>.</div>':'')+
    head+stats+rulesHtml+sitHtml+sleepHtml+reflect;
}

/* Last 30 days: what your days look like after an early night vs a late one */
function sleepImpactHTML(){
  var today=isoToday(), early=[], late=[];
  for(var i=0;i<30;i++){
    var d=foodShift(today,-i), m=bedMins(dlGet(d,'sleptAt')); if(m==null) continue;
    (m<=23*60?early:late).push(d);
  }
  if(early.length<3||late.length<3){
    return '<div class="fs-hint">After a few more logged nights (3 early, 3 late), this will compare your days after early and late nights.</div>';
  }
  function agg(list){
    var rD=0,rT=0,fY=0,fN=0,sl=0;
    list.forEach(function(d){ var r=dayRoutine(d); if(r){ rD+=r.done; rT+=r.total; } var f=dayFood(d); fY+=f.y; fN+=f.n; sl+=daySlips(d); });
    return {r:pct(rD,rT),f:pct(fY,fY+fN),s:(sl/list.length).toFixed(1)};
  }
  var a=agg(early), b=agg(late);
  function row(l,x,y,suffix){ return '<tr><th scope="row">'+l+'</th><td>'+(x==null?'\u2013':x+suffix)+'</td><td>'+(y==null?'\u2013':y+suffix)+'</td></tr>'; }
  return '<div class="wk-cmp"><div class="fs-hint" style="margin:0 0 6px">Last 30 days: the day after you slept\u2026</div>'+
    '<table><thead><tr><th></th><th>by 11 PM <small>('+early.length+' days)</small></th><th>after 11 PM <small>('+late.length+' days)</small></th></tr></thead><tbody>'+
    row('Routine done',a.r,b.r,'%')+row('Food followed',a.f,b.f,'%')+row('Rule slips per day',a.s,b.s,'')+'</tbody></table></div>';
}

/* ═══════════════════════════════════════════════════
   SITUATIONS FORM — show your matching rule and Guide advice as you type
═══════════════════════════════════════════════════ */
function renderSitMatch(){
  var el=document.getElementById('sit-match'); if(!el) return;
  var t=(document.getElementById('sit-title')||{}).value||'', g=(document.getElementById('sit-trigger')||{}).value||'';
  if((t+g).trim().length<4){ el.innerHTML=''; return; }
  var th=ptTheme(t,g); if(th===PT_DEFAULT){ el.innerHTML=''; return; }
  var rules=dailyRules.filter(function(r){ return ptTheme(r.when,r.do)===th; }).slice(0,2);
  var plans=(typeof sitPlans!=='undefined'?sitPlans:[]).filter(function(p){ return p.status!=='retired' && ptTheme(p.situation,p.approach)===th; }).slice(0,1);
  var gds=guide.filter(function(x){ return ptTheme(x.situation,x.action)===th; }).slice(0,1);
  if(!rules.length&&!plans.length&&!gds.length){ el.innerHTML=''; return; }
  el.innerHTML='<div class="sm-h">'+th[0]+' Sounds like <b>'+th[2].toLowerCase()+'</b>. What you planned for this:</div>'+
    rules.map(function(r){ return '<div class="sm-i"><span class="sm-k">Your rule</span><b>When '+escH(r.when)+'</b> \u2192 '+escH(r.act?r.act+(r.do?' ('+r.do+')':''):r.do)+'</div>'; }).join('')+
    plans.map(function(p){ return '<div class="sm-i"><span class="sm-k">Your plan</span><b>'+escH(p.situation)+'</b> \u2192 '+escH(planSteps(p).join(' \u00b7 '))+'</div>'; }).join('')+
    gds.map(function(x){ return '<div class="sm-i"><span class="sm-k">Guide</span><b>'+escH(x.situation)+'</b> \u2192 '+escH(x.action)+'</div>'; }).join('')+
    (rules.length?'<div class="sm-foot">Mark tonight\u2019s check-in to record whether you used it.</div>':'');
}

/* ═══════════════════════════════════════════════════
   POINT THUMBNAILS — a small emoji tile beside a point, chosen from
   its own words so it's recognisable at a glance. Emoji match the
   style of the tab bar, and never reuse a tab's own emoji.
   Checks the trigger first, then the response. Nothing is stored.
═══════════════════════════════════════════════════ */
/* Order matters: feelings first, so "angry on a call" is anger, not a call */
var PT_THEMES=[
  ['\ud83d\ude20','#E07B7B','Anger',      /\b(ang(er|ry)|irritat|rage|furious|mad\b|sharp|snap|frustrat|temper|reactive|lash)/],
  ['\ud83d\ude1f','#9AA5B8','Worry',      /\b(worr|anxi|overthink|restless|stress|tense|nervous|bad mood|low\b|sad|overwhelm|panic|upset with me|not good enough|doubt|hurt|withdraw|go silent|isolat|fear)/],
  ['\ud83d\udcac','#E0A060','Argument',   /\b(argu|debate|fight|ego|dominan|prove|last word|tit.for.tat|conversation|disagree|gossip|discussion)/],
  ['\ud83d\udee1\ufe0f','#b0a0d6','Criticism', /\b(critici|rude|insult|disrespect|blame[sd]? me|judg|taunt|mock|comment|unethical)/],
  ['\u270b','#b0a0d6','Stepping in',      /\b(complain|step in|intervene|wants me to|asks? me|asked to|request|favou?r|say no|responsib|more work|than i can handle)/],
  ['\ud83d\udd27','#C9A84C','Setback',    /\b(goes wrong|went wrong|mistake|fail|setback|blam|error|broke|messed)/],
  ['\ud83d\udccb','#7fb3d5','Preparation',/\b(meeting|interview|prepar|presentation|presenting|explain|pitch|review|call with|escalat|speak well)/],
  ['\ud83d\udd12','#4ECDC4','Plans',      /\b(plan\b|plans\b|announce|in progress|goal|project|secret|disclos|launch|start something|half.done|options|decide|decision)/],
  ['\ud83c\udf19','#8C9EFF','Sleep',      /\b(sleep|bed|night|\d{1,2}(:\d{2})?\s*pm\b|wake|tired|rest\b)/],
  ['\ud83d\udcb0','#6BBF8E','Money',      /\b(money|pay|salary|buy|spend|invest|price|cost|loan|budget|raise|bonus|offer|lifestyle|wealth|financ)/],
  ['\ud83c\udfe0','#d98cb3','Family',     /\b(family|mother|father|mom|dad|wife|husband|kids?|son|daughter|parent|home)/],
  ['\u23f3','#C9A84C','Waiting',          /\b(delay|traffic|wait|late|slow|stuck|queue|deadline|patien)/],
  ['\ud83d\udc65','#4ECDC4','People',     /\b(friend|invited|social|colleague|team|others|someone|people|relationship)/],
  ['\ud83d\udcaa','#E07B7B','Health',     /\b(health|exercise|workout|walk|gym|body|eat|food|diet|fitness|run)/],
  ['\ud83d\udcde','#7fb3d5','Calls',      /\b(call|phone|ring)/],
  ['\u2709\ufe0f','#7fb3d5','Messages',   /\b(mail|email|message|text|whatsapp|reply)/],
  ['\ud83c\udfc6','#C9A84C','Wins',       /\b(win|won|achiev|success|praise|celebrat|promot)/]
];
var PT_DEFAULT=['\ud83d\udcdd','#C9A84C','Reminder',null];
function ptTheme(trigger,response){
  var t=String(trigger||'').toLowerCase(), r=String(response||'').toLowerCase();
  for(var i=0;i<PT_THEMES.length;i++) if(PT_THEMES[i][3].test(t)) return PT_THEMES[i];
  for(var j=0;j<PT_THEMES.length;j++) if(PT_THEMES[j][3].test(r)) return PT_THEMES[j];
  return PT_DEFAULT;
}
/* opts.clearOnly: return '' when nothing matches, so unclear items get no tile.
   opts.size: 'sm' for inline lists. */
function ptTile(trigger,response,opts){
  opts=opts||{};
  var th=ptTheme(trigger,response);
  if(opts.clearOnly && th===PT_DEFAULT) return '';
  return '<span class="pt-tile'+(opts.size==='sm'?' sm':'')+'" style="--pt:'+th[1]+'" title="'+th[2]+'" aria-hidden="true">'+th[0]+'</span>';
}

/* ═══════════════════════════════════════════════════
   DAILY RULES — the standing "when → do" summary under the quote

   One list, not one per day: it carries forward unchanged until
   it's edited. Saved to the DailyRules sheet as a whole list in a
   single write (action=replace_all), so edits can't land out of order.
═══════════════════════════════════════════════════ */
var dailyRules=[];          // [{sheetId, when, do, show}]  show=false hides it from Morning
var drChoosing=false, drPick={};   // "Choose what to show" mode: sheetId -> true/false
var drShowSupported=true;          // false when an older Code.gs doesn't return the Show column
function drShown(){ return dailyRules.filter(function(r){ return r.show!==false; }); }
var drChangedOn='';         // yyyy-mm-dd the list last changed
var drLoaded=false, drUnsupported=false, drFailed=false, drEditing=false, drSaving=false;
var drDraft=[];             // working copy while editing
var drSnapshot=false;       // showing last visit's rules while the Sheet loads (read-only)

/* Display-only copy of the last rules seen, so the top of the page paints
   instantly. Never edited from: Edit stays hidden until the Sheet answers. */
function drSaveSnap(){ try{ localStorage.setItem('snap_daily_rules',JSON.stringify({rules:dailyRules,changedOn:drChangedOn})); }catch(e){} }
function drLoadSnap(){
  if(drLoaded) return;
  try{
    var sn=JSON.parse(localStorage.getItem('snap_daily_rules')||'null');
    if(sn&&Array.isArray(sn.rules)&&sn.rules.length){ dailyRules=sn.rules; drChangedOn=sn.changedOn||''; drSnapshot=true; }
  }catch(e){}
  renderDailyRules();
}

/* Drawn from the patterns that repeat most across your Situations,
   Situation plans, Daily focus, Motivation and Kundali notes. */
var DR_SUGGESTED=[
  {when:'angry, on a call, mail or in a conversation', act:'Stay quiet, step away', do:'Step away for 10 minutes, then reply.'},
  {when:'an argument starts', act:'Let it go', do:'Ask: does winning this help what I want? If not, let it go.'},
  {when:'preparing for a meeting or interview', act:'Over-prepare', do:'10\u201320 minutes on my points and likely questions.'},
  {when:'someone complains or wants me to step in', act:'Check if needed', do:'Ask: does this really need me? Not everything does.'},
  {when:'something goes wrong', act:'Own my part', do:'Own my part, not the whole. Fix it, don\u2019t blame myself.'},
  {when:'a plan is in progress', act:'Stay quiet till done', do:'Don\u2019t announce it. Stay alert until it\u2019s done.'},
  {when:'it\u2019s 10:30 PM', act:'Phone away', do:'Sleep by 11. Tomorrow\u2019s 6:30 depends on it.'}
];
var DR_ACT_MAX_WORDS=4;
var drOpen={};                // rule id -> details expanded (in memory only)
function drWords(t){ return String(t||'').trim().split(/\s+/).filter(Boolean).length; }
function toggleRule(id){
  drOpen[id]=!drOpen[id]; renderDailyRules();
  var b=document.querySelector('.dr-tog[data-id="'+id+'"]'); if(b) b.focus();
}

function drClean(w){ return String(w||'').trim().replace(/^when\s+/i,'').trim(); }
function drFmtDate(iso){
  if(!/^\d{4}-\d{2}-\d{2}$/.test(iso||'')) return '';
  var d=new Date(iso+'T00:00:00');
  return d.toLocaleDateString('en-IN',{day:'numeric',month:'short'})+(d.getFullYear()!==new Date().getFullYear()?' '+d.getFullYear():'');
}

function replaceDailyRulesFromSheet(rows){
  drLoaded=true; drUnsupported=false; drFailed=false;
  if(drSaving) return;                 // a save in flight wins over a stale read
  drShowSupported = !rows.length || rows.some(function(r){ return 'show' in r; });
  dailyRules=rows.map(function(r){ return {sheetId:r.sheetId||'', when:drClean(r.when), act:String(r.act||'').trim(), do:String(r['do']||'').trim(), show:r.show!==false}; })
    .filter(function(r){ return r.when||r.do; });
  drChangedOn=rows.reduce(function(m,r){ return (r.changedOn||'')>m ? r.changedOn : m; },'');
  drSnapshot=false; drSaveSnap();
  if(!drEditing&&!drChoosing) renderDailyRules();
}
function markDailyRulesUnsupported(){
  if(drLoaded) return;
  drUnsupported=true; renderDailyRules();
}
function markDailyRulesFailed(){
  if(drLoaded||drUnsupported) return;
  drFailed=true; renderDailyRules();
}

function drListHTML(){
  return '<ul class="dr-list">'+drShown().map(function(r){
    var head=r.act||r.do, more=r.act&&r.do&&r.do!==r.act?r.do:'', open=!!(more&&drOpen[r.sheetId]);
    var pair='<span class="dr-pair"><span class="dr-when"><b>When</b> '+escH(r.when)+'</span>'+
      '<span class="dr-do'+(r.act?' dr-act':'')+'">'+escH(head)+(more?'<span class="dr-chev" aria-hidden="true">'+(open?'\u25b4':'\u25be')+'</span>':'')+'</span></span>';
    return '<li class="dr-row'+(open?' open':'')+'">'+ptTile(r.when,head)+
      (more?'<div class="dr-fill"><button type="button" class="dr-tog" data-id="'+r.sheetId+'" aria-expanded="'+open+'" onclick="toggleRule(\''+r.sheetId+'\')">'+pair+'</button>'+
        (open?'<div class="dr-more">'+escH(more)+'</div>':'')+'</div>':pair)+'</li>';
  }).join('')+'</ul>';
}
function renderDailyRules(){
  var body=document.getElementById('dr-body'), btn=document.getElementById('dr-edit-btn');
  if(!body) return;
  if(drEditing){ renderDailyRulesEditor(); return; }
  if(drChoosing){ renderRuleChooser(); return; }
  if(btn) btn.style.display=(drLoaded&&dailyRules.length)?'':'none';
  var cb=document.getElementById('dr-choose-btn'); if(cb) cb.style.display=(drLoaded&&dailyRules.length>1)?'':'none';

  if(!drLoaded && drSnapshot && dailyRules.length){
    body.innerHTML=drListHTML()+'<div class="dr-foot"><span>'+
      (drFailed||drUnsupported?'Couldn\u2019t reach the Sheet, so these are your rules from your last visit.':'Checking your Sheet for changes\u2026')+
      '</span></div>';
    return;
  }
  if(drUnsupported){
    body.innerHTML='<div class="dr-note">This section needs the updated <b>Code.gs</b>. Deploy it in Apps Script (New version), then reload.</div>';
    return;
  }
  if(!drLoaded && drFailed){ body.innerHTML='<div class="dr-note">Couldn\u2019t load your rules from the Sheet. Reload the page to try again.</div>'; return; }
  if(!drLoaded){ body.innerHTML='<div class="dr-note">Loading your rules\u2026</div>'; return; }

  if(!dailyRules.length){
    body.innerHTML='<div class="dr-note">The few rules you want in front of you every morning, like <i>When angry \u2192 stay quiet and step away</i>. They stay here every day until you change them.</div>'+
      '<div class="dr-empty-acts">'+
        '<button class="btn gold" type="button" onclick="useSuggestedRules()">Start with suggested rules</button>'+
        '<button class="btn" type="button" onclick="editDailyRules(true)">Write my own</button>'+
      '</div>';
    return;
  }
  var shown=drShown();
  if(!shown.length){
    body.innerHTML='<div class="dr-note">You\u2019ve hidden all '+dailyRules.length+' rules.</div>'+
      '<div class="dr-empty-acts"><button class="btn gold" type="button" onclick="chooseRules()">Choose what to show</button></div>';
    return;
  }
  var hidden=dailyRules.length-shown.length;
  var noAct=shown.filter(function(r){ return !r.act; }).length;
  body.innerHTML=drListHTML()+
    (noAct?'<div class="dr-tip">'+noAct+' rule'+(noAct!==1?'s don\u2019t':' doesn\u2019t')+' have a short action yet. <button type="button" class="dr-link" onclick="editDailyRules()">Edit</button> to give '+(noAct!==1?'each':'it')+' 2\u20133 words; the rest becomes the details you see when you tap it.</div>':'')+
    '<div class="dr-foot"><span>'+(hidden?'Showing '+shown.length+' of '+dailyRules.length+' rules. ':'')+
      (drChangedOn?'Same since '+drFmtDate(drChangedOn)+'. ':'')+'Carries forward until you edit it.</span>'+
      (hidden?'<button type="button" class="dr-link" onclick="chooseRules()">Change</button>':'')+'</div>';
}

/* ── Choose which rules show on Morning ── */
function chooseRules(){
  if(drUnsupported||!drLoaded||!dailyRules.length) return;
  if(!drShowSupported){ showToast('Choosing rules needs the updated Code.gs. Deploy it first (New version), then reload.','error'); return; }
  drChoosing=true; drPick={};
  dailyRules.forEach(function(r){ drPick[r.sheetId]=r.show!==false; });
  renderRuleChooser();
  var f=document.querySelector('#dr-body .dr-pick'); if(f) f.focus();
}
function togglePick(id){
  drPick[id]=!drPick[id]; renderRuleChooser();
  var b=document.querySelector('.dr-pick[data-id="'+id+'"]'); if(b) b.focus();
}
function pickAllRules(on){ dailyRules.forEach(function(r){ drPick[r.sheetId]=on; }); renderRuleChooser(); }
function cancelChooseRules(){ if(drSaving) return; drChoosing=false; renderDailyRules(); var b=document.getElementById('dr-choose-btn'); if(b) b.focus(); }
function renderRuleChooser(){
  var body=document.getElementById('dr-body'); if(!body) return;
  ['dr-edit-btn','dr-choose-btn'].forEach(function(id){ var b=document.getElementById(id); if(b) b.style.display='none'; });
  var n=dailyRules.filter(function(r){ return drPick[r.sheetId]; }).length;
  body.innerHTML='<div class="dr-pick-h"><span>Tick the rules to see on your Morning page. The rest stay saved.</span>'+
      '<span class="dr-pick-all"><button type="button" class="dr-link" onclick="pickAllRules(true)">All</button>'+
      '<button type="button" class="dr-link" onclick="pickAllRules(false)">None</button></span></div>'+
    '<ul class="dr-list">'+dailyRules.map(function(r){
      var on=!!drPick[r.sheetId];
      return '<li class="dr-row dr-pickrow'+(on?' on':'')+'"><button type="button" class="dr-pick" role="checkbox" aria-checked="'+on+'" data-id="'+r.sheetId+'" onclick="togglePick(\''+r.sheetId+'\')">'+
        '<span class="dr-box" aria-hidden="true">'+(on?'\u2713':'')+'</span>'+ptTile(r.when,r.act||r.do)+
        '<span class="dr-pair"><span class="dr-when"><b>When</b> '+escH(r.when)+'</span><span class="dr-do">'+escH(r.act||r.do)+'</span></span></button></li>';
    }).join('')+'</ul>'+
    '<div class="dr-ed-foot"><span class="dr-pick-n">'+n+' of '+dailyRules.length+' selected</span><span class="acts">'+
      '<button class="btn" type="button" onclick="cancelChooseRules()"'+(drSaving?' disabled':'')+'>Cancel</button>'+
      '<button class="btn gold" type="button" onclick="saveRuleChoice()"'+(drSaving||!n?' disabled':'')+'>'+(drSaving?'Saving\u2026':'Show '+n+' rule'+(n!==1?'s':''))+'</button>'+
    '</span></div>';
}
async function saveRuleChoice(){
  if(drSaving) return;
  var next=dailyRules.map(function(r){ return {sheetId:r.sheetId,when:r.when,act:r.act||'',do:r.do,show:!!drPick[r.sheetId]}; });
  if(next.every(function(r,i){ return r.show===(dailyRules[i].show!==false); })){ drChoosing=false; renderDailyRules(); return; }
  drSaving=true; renderRuleChooser();
  var ok=await postToSheet({sheet:'DailyRules',action:'replace_all',changedOn:drChangedOn||isoToday(),
    rules:JSON.stringify(next.map(function(r){ return {sheetId:r.sheetId,when:r.when,act:r.act,'do':r.do,show:r.show}; }))});
  drSaving=false;
  if(!ok){ renderRuleChooser(); showToast('Couldn\u2019t save your choice to the Sheet. Try again.','error'); return; }
  dailyRules=next; drChoosing=false; drSaveSnap();
  renderDailyRules(); renderCheckin(); updateAllBadges();
  var shown=drShown().length;
  showToast('Showing '+shown+' rule'+(shown!==1?'s':'')+' on your Morning page \u2713','success');
}

/* ── Editing ── */
function editDailyRules(addBlank){
  if(drUnsupported||!drLoaded) return;
  drEditing=true;
  drDraft=dailyRules.map(function(r){ return {sheetId:r.sheetId, when:r.when, act:r.act||'', do:r.do, show:r.show!==false}; });
  if(addBlank||!drDraft.length) drDraft.push({sheetId:'', when:'', do:''});
  renderDailyRulesEditor(true);
}
function useSuggestedRules(){
  if(drUnsupported||!drLoaded) return;
  drEditing=true;
  drDraft=DR_SUGGESTED.map(function(r){ return {sheetId:'', when:r.when, act:r.act, do:r.do}; });
  renderDailyRulesEditor();
  showToast('Suggested rules loaded. Edit anything, then save.','');
}
function drReadInputs(){
  document.querySelectorAll('#dr-body .dr-ed-row').forEach(function(row){
    var i=+row.getAttribute('data-i'); if(!drDraft[i]) return;
    drDraft[i].when=row.querySelector('.dr-in-when').value;
    drDraft[i].act=row.querySelector('.dr-in-act').value;
    drDraft[i].do=row.querySelector('.dr-in-do').value;
  });
}
function renderDailyRulesEditor(focusLast){
  var body=document.getElementById('dr-body'), btn=document.getElementById('dr-edit-btn');
  if(btn) btn.style.display='none';
  var n=drDraft.length;
  body.innerHTML=
    drDraft.map(function(r,i){
      return '<div class="dr-ed-row" data-i="'+i+'">'+
        '<div><label class="dr-ed-lbl" for="dr-w-'+i+'">When\u2026</label>'+
          '<input class="sin dr-in-when" id="dr-w-'+i+'" type="text" value="'+escH(r.when)+'" placeholder="I\u2019m angry" '+
            'onkeydown="drKey(event,'+i+',\'when\')"></div>'+
        '<div><label class="dr-ed-lbl" for="dr-a-'+i+'">I will\u2026 <small>(2\u20133 words)</small></label>'+
          '<input class="sin dr-in-act" id="dr-a-'+i+'" type="text" maxlength="40" value="'+escH(r.act||'')+'" placeholder="Stay quiet, step away" '+
            'oninput="drActHint(this)" onkeydown="drKey(event,'+i+',\'act\')">'+
          '<span class="dr-act-hint" id="dr-ah-'+i+'">'+(drWords(r.act)>DR_ACT_MAX_WORDS?'Keep it to 2\u20133 words':'')+'</span></div>'+
        '<div class="dr-ed-do"><label class="dr-ed-lbl" for="dr-d-'+i+'">Details <small>(shown when you tap it)</small></label>'+
          '<textarea class="sin dr-in-do" id="dr-d-'+i+'" rows="2" placeholder="Step away for 10 minutes, then reply. Don\u2019t take it personally." '+
            'onkeydown="drKey(event,'+i+',\'do\')">'+escH(r.do)+'</textarea></div>'+
        '<div class="dr-ed-tools">'+
          '<button type="button" title="Move up" aria-label="Move rule up" onclick="drMove('+i+',-1)"'+(i===0?' disabled':'')+'>\u2191</button>'+
          '<button type="button" title="Move down" aria-label="Move rule down" onclick="drMove('+i+',1)"'+(i===n-1?' disabled':'')+'>\u2193</button>'+
          '<button type="button" class="del" title="Remove" aria-label="Remove rule" onclick="drRemove('+i+')">\u00d7</button>'+
        '</div>'+
      '</div>';
    }).join('')+
    '<div class="dr-ed-foot">'+
      '<button class="btn" type="button" onclick="drAdd()">+ Add a rule</button>'+
      '<span class="acts">'+
        '<button class="btn" type="button" onclick="cancelDailyRules()"'+(drSaving?' disabled':'')+'>Cancel</button>'+
        '<button class="btn gold" type="button" id="dr-save" onclick="saveDailyRules()"'+(drSaving?' disabled':'')+'>'+(drSaving?'Saving\u2026':'Save rules')+'</button>'+
      '</span>'+
    '</div>';
  if(focusLast){
    var last=document.getElementById('dr-w-'+(n-1));
    if(last && !last.value) last.focus();
  }
}
function drKey(e,i,field){
  if(e.key==='Escape'){ e.preventDefault(); cancelDailyRules(); return; }
  if(e.key!=='Enter') return;
  e.preventDefault();
  if(field==='when'){ var a=document.getElementById('dr-a-'+i); if(a) a.focus(); }
  else if(field==='act'){ var d=document.getElementById('dr-d-'+i); if(d) d.focus(); }
  else if(i===drDraft.length-1) drAdd();
  else { var w=document.getElementById('dr-w-'+(i+1)); if(w) w.focus(); }
}
function drAdd(){ drReadInputs(); drDraft.push({sheetId:'',when:'',act:'',do:''}); renderDailyRulesEditor(true); }
function drActHint(el){
  var h=document.getElementById(el.id.replace('dr-a-','dr-ah-'));
  if(h) h.textContent=drWords(el.value)>DR_ACT_MAX_WORDS?'Keep it to 2\u20133 words; put the rest in Details':'';
}
function drRemove(i){ drReadInputs(); drDraft.splice(i,1); renderDailyRulesEditor(); }
function drMove(i,dir){
  drReadInputs();
  var j=i+dir; if(j<0||j>=drDraft.length) return;
  var t=drDraft[i]; drDraft[i]=drDraft[j]; drDraft[j]=t;
  renderDailyRulesEditor();
  var b=document.querySelector('#dr-body .dr-ed-row[data-i="'+j+'"] .dr-ed-tools button:'+(dir<0?'first-child':'nth-child(2)'));
  if(b && !b.disabled) b.focus();
}
function cancelDailyRules(){ if(drSaving) return; drEditing=false; drDraft=[]; renderDailyRules(); }

async function saveDailyRules(){
  if(drSaving) return;
  drReadInputs();
  var half=drDraft.filter(function(r){ var w=drClean(r.when), d=String(r.act||'').trim()||String(r.do||'').trim(); return (w&&!d)||(!w&&d); });
  if(half.length){ showToast('Each rule needs both a \u201cWhen\u201d and an \u201cI will\u201d. Fill it in or remove it.','error'); return; }
  var long=drDraft.filter(function(r){ return drWords(r.act)>DR_ACT_MAX_WORDS; });
  if(long.length){ showToast('Keep each \u201cI will\u201d to 2\u20133 words. Put the rest in Details.','error'); return; }
  var next=drDraft.map(function(r,i){
    return {sheetId:r.sheetId||('dr'+Date.now()+'_'+i), when:drClean(r.when), act:String(r.act||'').trim(), do:String(r.do||'').trim(), show:r.show!==false};
  }).filter(function(r){ return r.when&&(r.act||r.do); });

  var sameAsBefore = next.length===dailyRules.length && next.every(function(r,i){
    return r.when===dailyRules[i].when && r.act===(dailyRules[i].act||'') && r.do===dailyRules[i].do && r.show===(dailyRules[i].show!==false);
  });
  if(sameAsBefore){ drEditing=false; renderDailyRules(); return; }

  drSaving=true; renderDailyRulesEditor();
  var today=isoToday();
  var ok=await postToSheet({sheet:'DailyRules',action:'replace_all',changedOn:today,
    rules:JSON.stringify(next.map(function(r){ return {sheetId:r.sheetId,when:r.when,act:r.act,'do':r.do,show:r.show}; }))});
  drSaving=false;
  if(!ok){
    renderDailyRulesEditor();   // keep the edits on screen so nothing is lost
    showToast('Couldn\u2019t save your rules to the Sheet. Check your connection and tap Save again.','error');
    return;
  }
  dailyRules=next; drChangedOn=today; drEditing=false; drDraft=[];
  drSaveSnap();
  renderDailyRules();
  showToast('Rules saved. They\u2019ll show here every day \u2713','success');
}

/* ═══════════════════════════════════════════════════
   SITUATION GUIDE — read from the Sheet

   Everything, stars included, lives in the Guide sheet.
   Starred is column J, written by action=star_guide.
═══════════════════════════════════════════════════ */
var guide=[];
var gdCat='All', gdPlanet='';
var gdOpen=new Set();          // ids whose details are expanded
var gdStarBusy=new Set();      // ids with a star write in flight
var gdLoaded=false;            // true once the Sheet has answered at least once
var gdDupes=[];                // [{id, keepId}] extra rows hidden from view
var gdDupeBusy=false;

/* Which emotion groups are open. A display preference, so it lives in
   localStorage like the other section states. Closed by default. */
var gdGrpOpen=new Set();
try{ var _go=localStorage.getItem('gd_groups_open'); if(_go) gdGrpOpen=new Set(JSON.parse(_go)); }catch(e){}
function saveGdGrps(){ try{ localStorage.setItem('gd_groups_open',JSON.stringify([...gdGrpOpen])); }catch(e){} }
var gdGrpShut=new Set();       // groups closed by hand while a search/filter is active
var gdFilterSig='';

var GD_PLANETS={
  Sun:['\u2609','#D9701A'], Moon:['\u263D','#5B7FA6'], Mars:['\u2642','#C8413B'],
  Mercury:['\u263F','#2F8A52'], Jupiter:['\u2643','#B8890F'], Venus:['\u2640','#C0507F'],
  Saturn:['\u2644','#34507F'], Rahu:['\u260A','#5E6670'], Ketu:['\u260B','#8A6A4F']
};
var GD_PLANET_ORDER=['Sun','Moon','Mars','Mercury','Jupiter','Venus','Saturn','Rahu','Ketu'];

function gdGlyph(p){
  var g=GD_PLANETS[p]||['\u2726','#5C5A64'];
  return '<span class="gd-glyph" style="background:'+g[1]+'" title="'+escH(p||'')+'">'+g[0]+'\uFE0E</span>';
}
function gdById(id){ return guide.find(function(x){ return x.sheetId===id; }); }
function gdStarCount(){ return guide.filter(function(g){ return g.starred; }).length; }

function gdCats(){
  var seen=[];
  guide.forEach(function(g){ if(g.category && seen.indexOf(g.category)===-1) seen.push(g.category); });
  return seen;
}

/* ── Search ──
   Every word must appear somewhere in the entry (any order, any field),
   so "boss angry" finds entries that mention both. */
function gdTerms(){
  var el=document.getElementById('gd-search');
  var q=(el&&el.value||'').toLowerCase().trim();
  return q ? q.split(/\s+/).filter(Boolean) : [];
}
function gdHay(g){
  return [g.situation,g.action,g.why,g.astro,g.category,g.planet].join(' \u0001 ').toLowerCase();
}
var gdLoose=false;   // true when no entry has every word, so any word counts
function gdMatches(g,terms){
  if(!terms.length) return true;
  var h=gdHay(g);
  var hit=function(t){ return h.indexOf(t)!==-1; };
  return gdLoose ? terms.some(hit) : terms.every(hit);
}
/* True when a term only shows up in the hidden details, so the entry
   opens itself and the reason it matched is visible. */
function gdMatchHidden(g,terms){
  if(!terms.length) return false;
  var vis=[g.situation,g.action,g.category,g.planet].join(' ').toLowerCase();
  var hid=[g.why,g.astro].join(' ').toLowerCase();
  return terms.some(function(t){ return vis.indexOf(t)===-1 && hid.indexOf(t)!==-1; });
}
function gdRx(terms){
  if(!terms.length) return null;
  var parts=terms.slice().sort(function(a,b){ return b.length-a.length; })
    .map(function(t){ return t.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'); });
  return new RegExp('('+parts.join('|')+')','gi');
}
/* Escape first per piece, then wrap matches — never highlight inside an entity */
function gdHL(text,rx){
  text=String(text||'');
  if(!rx) return escH(text);
  return text.split(rx).map(function(piece,i){
    return i%2 ? '<mark>'+escH(piece)+'</mark>' : escH(piece);
  }).join('');
}

function gdPassesFilters(g,terms,ignoreCat){
  if(!ignoreCat){
    if(gdCat==='Starred'){ if(!g.starred) return false; }
    else if(gdCat!=='All' && g.category!==gdCat) return false;
  }
  if(gdPlanet && g.planet!==gdPlanet) return false;
  return gdMatches(g,terms);
}

function renderGuide(){
  var listEl=document.getElementById('gd-list'); if(!listEl) return;
  var imp=document.getElementById('gd-import');
  // Only offer the import once the Sheet has actually answered — before that
  // an empty list just means "still loading", and importing would duplicate rows.
  if(imp) imp.style.display = (gdLoaded && !guide.length) ? 'block' : 'none';
  renderGdDupes();

  if(!gdLoaded && !guide.length){
    listEl.innerHTML='<div class="gd-empty">Loading your guide from the Sheet\u2026</div>';
    var c0=document.getElementById('gd-count'); if(c0) c0.textContent='';
    var e0=document.getElementById('gd-expand'); if(e0) e0.style.display='none';
    return;
  }

  var terms=gdTerms(), rx=gdRx(terms);
  var sig=terms.join(' ')+'|'+gdCat+'|'+gdPlanet;
  if(sig!==gdFilterSig){ gdFilterSig=sig; gdGrpShut.clear(); }
  var filtering = !!(terms.length || gdCat!=='All' || gdPlanet);
  gdLoose=false;
  if(terms.length>1 && !guide.some(function(g){ return gdPassesFilters(g,terms,false); })) gdLoose=true;
  var clr=document.getElementById('gd-clear'), key=document.getElementById('gd-key');
  if(clr) clr.style.display=terms.length?'':'none';
  if(key) key.style.display=terms.length?'none':'';

  // Chip counts reflect the search and planet filter, so you can see
  // which categories hold the results before clicking.
  var base=guide.filter(function(g){ return gdPassesFilters(g,terms,true); });
  var chipsEl=document.getElementById('gd-chips');
  if(chipsEl){
    var chips=[['All',base.length,'All'],['Starred',base.filter(function(g){return g.starred;}).length,'\u2605 Starred']]
      .concat(gdCats().map(function(k){
        return [k,base.filter(function(g){ return g.category===k; }).length,escH(k)];
      }));
    chipsEl.innerHTML=chips.map(function(c){
      var on=c[0]===gdCat;
      return '<button type="button" class="gd-chip'+(on?' on':'')+(c[1]||on?'':' empty')+'" aria-pressed="'+on+'" '+
        'onclick="setGdCat('+jsArg(c[0])+')">'+c[2]+' <span class="gd-chip-n">'+c[1]+'</span></button>';
    }).join('');
  }

  // Planet filter — only planets that are actually used
  var plEl=document.getElementById('gd-planets');
  if(plEl){
    var used=GD_PLANET_ORDER.filter(function(p){ return guide.some(function(g){ return g.planet===p; }); });
    plEl.style.display=used.length?'':'none';
    plEl.innerHTML='<span class="gd-planets-l">Planet</span>'+used.map(function(p){
      var on=gdPlanet===p;
      return '<button type="button" class="gd-pl'+(on?' on':'')+'" aria-pressed="'+on+'" onclick="setGdPlanet(\''+p+'\')">'+gdGlyph(p)+p+'</button>';
    }).join('');
  }

  // Categories for the add form
  var dl=document.getElementById('gd-cats');
  if(dl) dl.innerHTML=gdCats().map(function(k){ return '<option value="'+escH(k)+'">'; }).join('');

  var items=guide.filter(function(g){ return gdPassesFilters(g,terms,false); });
  var filtered = terms.length || gdCat!=='All' || gdPlanet;

  var cnt=document.getElementById('gd-count');
  if(cnt){
    cnt.innerHTML = filtered
      ? (gdLoose&&items.length?'No entry has all those words. ':'')+'Showing <b>'+items.length+'</b> of '+guide.length+(gdLoose&&items.length?' with any of them':'')+'<button type="button" class="gd-reset" onclick="resetGdFilters()">Show all</button>'
      : '<b>'+guide.length+'</b> situation'+(guide.length!==1?'s':'')+(gdStarCount()?' \u00b7 '+gdStarCount()+' starred':'');
  }

  var expBtn=document.getElementById('gd-expand');
  if(expBtn){ expBtn.textContent=gdAllOpen(items,terms,filtering)?'Collapse all':'Expand all'; expBtn.style.display=items.length?'':'none'; }

  if(!items.length){
    if(!guide.length){
      listEl.innerHTML='<div class="gd-empty">Your guide is empty. Import the starter set above, or add your first situation below.</div>';
    }else if(gdCat==='Starred' && !terms.length && !gdPlanet){
      listEl.innerHTML='<div class="gd-empty">No starred situations yet. Tap \u2606 on any entry to keep it here \u2014 starred entries also feed Today\u2019s reminder.'+
        '<br><button class="btn" type="button" onclick="resetGdFilters()">Browse all situations</button></div>';
    }else{
      listEl.innerHTML='<div class="gd-empty">Nothing matches'+(terms.length?' \u201c'+escH(terms.join(' '))+'\u201d':'')+
        (gdCat!=='All'||gdPlanet?' with these filters':'')+'. Try fewer words, or clear the filters.'+
        '<br><button class="btn" type="button" onclick="resetGdFilters()">Clear search and filters</button></div>';
    }
    renderGdToday();
    return;
  }

  // Group by category, preserving sheet order
  var groups={}, order=[];
  items.forEach(function(g){
    var k=g.category||'Other';
    if(!groups[k]){ groups[k]=[]; order.push(k); }
    groups[k].push(g);
  });

  listEl.innerHTML=order.map(function(k){
    var list=groups[k], open=gdGrpIsOpen(k,filtering);
    var stars=list.filter(function(g){ return g.starred; }).length;
    var planets=[];
    list.forEach(function(g){ if(g.planet && planets.indexOf(g.planet)===-1) planets.push(g.planet); });
    var kq=jsArg(k);
    return '<section class="gd-grp'+(open?' open':'')+'">'+
      '<h3 class="gd-grp-hd"><button type="button" class="gd-grp-h" aria-expanded="'+open+'" onclick="toggleGdGrp('+kq+')">'+
        '<span class="gd-grp-name">'+escH(k)+'</span>'+
        '<span class="gd-grp-n">'+list.length+' situation'+(list.length!==1?'s':'')+'</span>'+
        (stars?'<span class="gd-grp-st">\u2605 '+stars+'</span>':'')+
        '<span class="gd-grp-pl" aria-hidden="true">'+planets.slice(0,5).map(gdGlyph).join('')+'</span>'+
        '<span class="gd-grp-chev" aria-hidden="true">\u25BE</span>'+
      '</button></h3>'+
      (open?'<div class="gd-grp-body">'+list.map(function(g){ return gdItemHTML(g,terms,rx); }).join('')+'</div>':'')+
    '</section>';
  }).join('');

  renderGdToday();
}

function gdItemHTML(g,terms,rx){
  var id=g.sheetId;
  var open=gdOpen.has(id) || gdMatchHidden(g,terms);
  var hasDetail=!!(g.why||g.astro);
  var busy=gdStarBusy.has(id);
  var detail='';
  if(hasDetail){
    detail='<div class="gd-d-grid'+(g.why&&g.astro?'':' one')+'">'+
      (g.why?'<div><div class="gd-d-l">Why it works</div><div class="gd-d-t">'+gdHL(g.why,rx)+'</div></div>':'')+
      (g.astro?'<div><div class="gd-d-l">The reading</div><div class="gd-d-astro">'+gdHL(g.astro,rx)+'</div></div>':'')+
    '</div>';
  }
  return '<article class="gd-item'+(open?' open':'')+(g.starred?' starred':'')+'" id="gd-i-'+id+'">'+
    '<div class="gd-top">'+
      '<button type="button" class="gd-row" aria-expanded="'+open+'" onclick="toggleGd(\''+id+'\')">'+
        ptTile(g.situation,g.action)+
        '<span class="gd-txt">'+
          '<span class="gd-s">'+gdHL(g.situation,rx)+'</span>'+
          '<span class="gd-do"><span class="gd-do-l">Do</span><span class="gd-a">'+gdHL(g.action,rx)+'</span></span>'+
          '<span class="gd-more">'+(open?'Hide':(hasDetail?'Why it works & the reading':'Details'))+' <span class="gd-chev">\u25BE</span></span>'+
        '</span>'+
      '</button>'+
      '<button type="button" class="gd-star'+(g.starred?' on':'')+(busy?' busy':'')+'" onclick="toggleGdStar(\''+id+'\')" '+
        'aria-pressed="'+!!g.starred+'" title="'+(g.starred?'Unstar':'Star')+'" aria-label="'+(g.starred?'Unstar':'Star')+' this situation">'+
        (g.starred?'\u2605':'\u2606')+'</button>'+
    '</div>'+
    '<div class="gd-detail">'+detail+
      '<div class="gd-foot"><span class="gd-tagline">'+escH(g.category||'Other')+(g.planet?', '+escH(g.planet):'')+'</span>'+
        '<span class="gd-acts">'+
          '<button class="rt-mini" onclick="editGuide(\''+id+'\')" title="Edit">\u270e</button>'+
          '<button class="rt-mini del" onclick="delGuide(\''+id+'\')" title="Delete">\u00d7</button>'+
        '</span></div>'+
    '</div>'+
  '</article>';
}

/* One situation surfaced each day, rotating by date so it differs
   day to day but stays the same all of today. Starred first. */
function gdTodayPick(){
  if(!guide.length) return null;
  var st=guide.filter(function(g){ return g.starred; });
  var pool=st.length?st:guide;
  return pool[Math.floor(Date.now()/864e5)%pool.length];
}
function renderGdToday(){
  var el=document.getElementById('gd-today'); if(!el) return;
  var g=gdTodayPick();
  if(!g){ el.style.display='none'; return; }
  el.style.display='block';
  el.onclick=function(){ showGdItem(g.sheetId); };
  el.innerHTML='<div class="gd-today-l">Today\u2019s reminder'+(gdStarCount()?', from your starred':'')+'</div>'+
    '<div class="gd-today-s">'+ptTile(g.situation,g.action,{size:'sm'})+'<span>'+escH(g.situation)+'</span></div>'+
    '<div class="gd-today-a">'+escH(g.action)+'</div>'+
    '<div class="gd-today-go">Open in the guide \u2193</div>';
}

/* Jump to one entry: clear anything that could hide it, open it, scroll. */
function showGdItem(id){
  var s=document.getElementById('gd-search'); if(s) s.value='';
  gdCat='All'; gdPlanet=''; gdOpen.add(id);
  var g=gdById(id); if(g){ gdGrpOpen.add(g.category||'Other'); saveGdGrps(); }
  renderGuide();
  var el=document.getElementById('gd-i-'+id);
  if(el){
    el.scrollIntoView({behavior:'smooth',block:'center'});
    el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash');
  }
}

function setGdCat(k){ gdCat=k; renderGuide(); }
function setGdPlanet(p){ gdPlanet = gdPlanet===p ? '' : p; renderGuide(); }
function clearGdSearch(){ var s=document.getElementById('gd-search'); if(s){ s.value=''; s.focus(); } renderGuide(); }
function resetGdFilters(){ var s=document.getElementById('gd-search'); if(s) s.value=''; gdCat='All'; gdPlanet=''; renderGuide(); }
function toggleGd(id){ if(gdOpen.has(id)) gdOpen.delete(id); else gdOpen.add(id); renderGuide(); }
/* While searching or filtering, every group with results opens on its own
   (you can still close one by hand). Otherwise the saved choice applies. */
function gdGrpIsOpen(k,filtering){
  return filtering ? !gdGrpShut.has(k) : gdGrpOpen.has(k);
}
function gdFiltering(){ return !!(gdTerms().length || gdCat!=='All' || gdPlanet); }
function toggleGdGrp(k){
  if(gdFiltering()){ if(gdGrpShut.has(k)) gdGrpShut.delete(k); else gdGrpShut.add(k); }
  else{ if(gdGrpOpen.has(k)) gdGrpOpen.delete(k); else gdGrpOpen.add(k); saveGdGrps(); }
  renderGuide();
}
function gdAllOpen(items,terms,filtering){
  if(!items.length) return false;
  return items.every(function(g){
    return gdGrpIsOpen(g.category||'Other',filtering) && (gdOpen.has(g.sheetId)||gdMatchHidden(g,terms));
  });
}
/* Expand all: every group and every entry's details. Collapse all: the reverse. */
function toggleGdAll(){
  var terms=gdTerms(), filtering=gdFiltering();
  var items=guide.filter(function(g){ return gdPassesFilters(g,terms,false); });
  var cats=[]; items.forEach(function(g){ var k=g.category||'Other'; if(cats.indexOf(k)===-1) cats.push(k); });
  if(gdAllOpen(items,terms,filtering)){
    items.forEach(function(g){ gdOpen.delete(g.sheetId); });
    cats.forEach(function(k){ if(filtering) gdGrpShut.add(k); else gdGrpOpen.delete(k); });
  }else{
    items.forEach(function(g){ gdOpen.add(g.sheetId); });
    cats.forEach(function(k){ if(filtering) gdGrpShut.delete(k); else gdGrpOpen.add(k); });
  }
  if(!filtering) saveGdGrps();
  renderGuide();
}

/* "/" jumps to the search box while the Guide tab is showing */
document.addEventListener('keydown',function(e){
  if(e.key!=='/' || e.ctrlKey || e.metaKey || e.altKey) return;
  var pg=document.getElementById('pg-guide'); if(!pg || !pg.classList.contains('on')) return;
  var t=e.target, tag=(t&&t.tagName||'').toLowerCase();
  if(tag==='input'||tag==='textarea'||tag==='select'||(t&&t.isContentEditable)) return;
  e.preventDefault();
  var s=document.getElementById('gd-search'); if(s){ s.focus(); s.select(); }
});

/* Star / unstar — saved to the Guide sheet (column J).
   Optimistic: the star flips at once, and flips back if the write fails. */
async function toggleGdStar(id){
  var g=gdById(id); if(!g || gdStarBusy.has(id)) return;
  var next=!g.starred;
  g.starred=next; gdStarBusy.add(id); renderGuide();
  var ok=await postToSheet({sheet:'Guide',action:'star_guide',sheetId:id,starred:next?'yes':'no'});
  gdStarBusy.delete(id);
  var cur=gdById(id);
  if(!ok && cur){
    cur.starred=!next;
    showToast('Couldn\u2019t save the star to the Sheet. Check your connection and try again.','error');
  }
  renderGuide();
}

/* One-time move of stars that were saved on this device before stars
   moved to the Sheet. Runs after the first Sheet load, then deletes
   the old localStorage key so it never runs again. */
var gdLegacyMoving=false;
async function migrateLegacyGdStars(){
  if(gdLegacyMoving) return;
  var raw=null;
  try{ raw=localStorage.getItem('guide_stars'); }catch(e){ return; }
  if(!raw) return;
  var ids=[];
  try{ ids=JSON.parse(raw)||[]; }catch(e){ ids=[]; }
  var todo=ids.map(gdById).filter(function(g){ return g && !g.starred; });
  if(!todo.length){ try{ localStorage.removeItem('guide_stars'); }catch(e){} return; }
  gdLegacyMoving=true;
  var failed=0;
  for(var i=0;i<todo.length;i++){
    todo[i].starred=true;
    var ok=await postToSheet({sheet:'Guide',action:'star_guide',sheetId:todo[i].sheetId,starred:'yes'});
    if(!ok) failed++;
  }
  gdLegacyMoving=false;
  renderGuide();
  if(!failed){
    try{ localStorage.removeItem('guide_stars'); }catch(e){}
    showToast(todo.length+' starred situation'+(todo.length!==1?'s':'')+' moved to your Sheet \u2713','success');
  }else{
    showToast(failed+' star'+(failed!==1?'s':'')+' couldn\u2019t be saved to the Sheet. They\u2019ll retry next time you open the dashboard.','error');
  }
}

async function addGuide(){
  var sit=document.getElementById('gd-sit').value.trim();
  var act=document.getElementById('gd-act').value.trim();
  if(!sit||!act){ showToast('Fill in both \u201cWhen this happens\u201d and \u201cDo this\u201d.','error'); return; }
  var id='g'+Date.now();
  var rec={sheetId:id,
    category:document.getElementById('gd-cat').value.trim()||'Other',
    planet:document.getElementById('gd-planet').value.trim(),
    situation:sit, action:act,
    why:document.getElementById('gd-why').value.trim(),
    astro:document.getElementById('gd-astro').value.trim(),
    order:guide.length, starred:false};
  guide.push(rec);
  ['gd-sit','gd-act','gd-why','gd-astro'].forEach(function(x){ document.getElementById(x).value=''; });
  renderGuide();
  var sy=document.getElementById('gd-sync');
  if(sy){ sy.textContent='Saving\u2026'; sy.className='sync-txt syncing'; }
  var ok=await postToSheet({sheet:'Guide',sheetId:id,category:rec.category,planet:rec.planet,
    situation:rec.situation,action_text:rec.action,why:rec.why,astro:rec.astro,order:rec.order,starred:'no'});
  if(sy){ sy.textContent=ok?'Saved to Sheet \u2713':'Couldn\u2019t save to Sheet'; sy.className='sync-txt '+(ok?'ok':'err'); }
  if(ok) showGdItem(id);
}

function editGuide(id){
  var g=gdById(id); if(!g) return;
  var planets=['','Sun','Moon','Mars','Mercury','Jupiter','Venus','Saturn','Rahu','Ketu'];
  var html='<div style="margin-bottom:9px"><label class="sfl">Category</label>'+
      '<input class="sin" id="eg-cat" type="text" value="'+escH(g.category||'')+'"></div>'+
    '<div style="margin-bottom:9px"><label class="sfl">Planet</label><select class="sin" id="eg-planet">'+
      planets.map(function(p){ return '<option'+(p===g.planet?' selected':'')+'>'+(p||'\u2014')+'</option>'; }).join('')+'</select></div>'+
    '<div style="margin-bottom:9px"><label class="sfl">When this happens</label>'+
      '<input class="sin" id="eg-sit" type="text" value="'+escH(g.situation||'')+'"></div>'+
    '<div style="margin-bottom:9px"><label class="sfl">Do this</label>'+
      '<textarea class="sin" id="eg-act" rows="2">'+escH(g.action||'')+'</textarea></div>'+
    '<div style="margin-bottom:9px"><label class="sfl">Why it works</label>'+
      '<textarea class="sin" id="eg-why" rows="3">'+escH(g.why||'')+'</textarea></div>'+
    '<div><label class="sfl">The reading</label>'+
      '<textarea class="sin" id="eg-astro" rows="3">'+escH(g.astro||'')+'</textarea></div>';
  openEditModal('Edit situation',html,{type:'guide',id:id});
}

async function delGuide(id){
  var g=gdById(id); if(!g) return;
  if(!confirm('Delete "'+g.situation+'"?')) return;
  guide=guide.filter(function(x){ return x.sheetId!==id; });
  gdOpen.delete(id);
  renderGuide();
  await postToSheet({sheet:'Guide',action:'delete_guide',sheetId:id});
  showToast('Deleted.','');
}

function exportGuideCSV(){
  if(!guide.length){ showToast('Nothing to export.','error'); return; }
  var h=['Category','Planet','Situation','Action','Why','Reading','Starred'];
  var rows=guide.map(function(g){
    return [g.category,g.planet,g.situation,g.action,g.why,g.astro,g.starred?'yes':'no']
      .map(function(v){ return '"'+String(v||'').replace(/"/g,'""')+'"'; }).join(',');
  });
  var a=document.createElement('a');
  a.href='data:text/csv;charset=utf-8,'+encodeURIComponent([h.join(',')].concat(rows).join('\n'));
  a.download='guide-'+isoToday()+'.csv'; a.click();
  showToast('CSV exported \u2713','success');
}

function gdKey(sit,act){
  var n=function(x){ return String(x||'').toLowerCase().replace(/[\u2018\u2019]/g,"'").replace(/[\u201c\u201d]/g,'"').replace(/\s+/g,' ').trim(); };
  var a=n(sit), b=n(act);
  return (a||b) ? a+'\u0001'+b : '';
}

/* Banner offering to delete the hidden duplicate rows from the Sheet */
function renderGdDupes(){
  var el=document.getElementById('gd-dupes'); if(!el) return;
  if(!gdDupes.length){ el.style.display='none'; return; }
  el.style.display='flex';
  el.innerHTML='<span>Your Sheet has <b>'+gdDupes.length+'</b> duplicate row'+(gdDupes.length!==1?'s':'')+
    '. '+(gdDupes.length!==1?'They\u2019re':'It\u2019s')+' hidden here, but still in the Sheet.</span>'+
    '<button class="btn gold" type="button" id="gd-dupes-btn" onclick="removeGdDupes()"'+(gdDupeBusy?' disabled':'')+'>'+
      (gdDupeBusy?'Removing\u2026':'Remove duplicates from Sheet')+'</button>';
}

async function removeGdDupes(){
  if(gdDupeBusy || !gdDupes.length) return;
  if(!confirm('Delete '+gdDupes.length+' duplicate row'+(gdDupes.length!==1?'s':'')+' from the Guide sheet? One copy of each situation is kept.')) return;
  gdDupeBusy=true; renderGdDupes();
  var todo=gdDupes.slice(), failed=[];
  for(var i=0;i<todo.length;i++){
    var b=document.getElementById('gd-dupes-btn');
    if(b) b.textContent='Removing '+(i+1)+' of '+todo.length+'\u2026';
    var ok=await postToSheet({sheet:'Guide',action:'delete_guide',sheetId:todo[i].id});
    if(!ok) failed.push(todo[i]);
  }
  // A star that only lived on a deleted copy is written onto the kept row
  var restar=guide.filter(function(g){ return g._starFromDupe; });
  for(var j=0;j<restar.length;j++){
    var ok2=await postToSheet({sheet:'Guide',action:'star_guide',sheetId:restar[j].sheetId,starred:'yes'});
    if(ok2) delete restar[j]._starFromDupe;
  }
  // Rows sharing one Sheet ID: deleting by ID removes either copy, so re-assert the star
  var kept=guide.filter(function(g){ return g.starred && todo.some(function(d){ return d.id===g.sheetId; }); });
  for(var k=0;k<kept.length;k++){
    await postToSheet({sheet:'Guide',action:'star_guide',sheetId:kept[k].sheetId,starred:'yes'});
  }
  gdDupes=failed; gdDupeBusy=false;
  renderGuide();
  if(failed.length) showToast(failed.length+' row'+(failed.length!==1?'s':'')+' couldn\u2019t be deleted. Tap the button again to retry.','error');
  else showToast((todo.length)+' duplicate'+(todo.length!==1?'s':'')+' removed from the Sheet \u2713','success');
}

async function fetchAllGuide(){
  var d=await sheetFetch(WORKER_URL+'?action=getAllGuide');
  if(d&&d.status==='ok'&&Array.isArray(d.guide)) replaceGuideFromSheet(d.guide);
}

function replaceGuideFromSheet(rows){
  gdLoaded=true;
  var all=rows.map(function(r){
    var sid=r.sheetId||'';
    var st=(r.starred===true||String(r.starred).toLowerCase()==='yes');
    // A star write still in flight wins over a stale read
    var prev=gdStarBusy.has(sid)?gdById(sid):null;
    return {sheetId:sid,category:r.category||'Other',planet:r.planet||'',
      situation:r.situation||'',action:r.action||'',why:r.why||'',astro:r.astro||'',
      order:(r.order===null||r.order===undefined)?9999:Number(r.order),
      starred: prev ? prev.starred : st};
  });
  // Same situation + same action = the same entry. Show it once; keep the
  // earliest row, and keep the star if any copy was starred.
  var seen={}; gdDupes=[]; guide=[];
  all.forEach(function(g){
    var k=gdKey(g.situation,g.action);
    if(!k){ guide.push(g); return; }
    var keep=seen[k];
    if(!keep){ seen[k]=g; guide.push(g); return; }
    if(g.starred && !keep.starred){ keep.starred=true; keep._starFromDupe=true; }
    gdDupes.push({id:g.sheetId, keepId:keep.sheetId});
  });
  renderGuide();
  if(guide.length) migrateLegacyGdStars();
}

/* The full guide, written to the Sheet once. After the import this
   array is never read again — the Sheet is the source of truth. */
var GUIDE_SEED=[
["Anger","Mars","A call comes in and the name itself makes me angry","Don't pick up. Call back after 5 minutes.","The first surge of anger peaks and fades within minutes. Calling back lets you choose your tone instead of reacting.","Mars sits in your 2nd house of speech, so words are where anger escapes first. A short gap turns Mars's heat into composure."],
["Anger","Mars","I read a mail and feel anger rising","Don't reply now. Draft it if you need to, and send only after 5 minutes, or the next morning if it's serious.","Written words are permanent and get forwarded. A cooled reply is shorter, clearer and gets better results.","Mars in the 2nd house plus a weak Mercury (written communication) make heated emails your biggest risk."],
["Anger","Mars","Anger rises mid-conversation","Stay silent. Excuse yourself and step away for 5 minutes.","Silence can't be quoted back. Physically moving away resets your nervous system faster than trying to calm down in place.","Mars in its own sign reacts fast and strong. Space is the simplest way to cool it."],
["Anger","Moon","I notice I'm angry or in a bad mood","Change your surroundings, breathe in 4, hold 4, out 6, and create some distance.","Mood follows body state. A change of place and slower breathing break the loop.","Your Scorpio Moon is debilitated, so moods swing intensely. Movement and breath steady the Moon."],
["Anger","Mars","I want to say something sharp to family","Say it tomorrow, about the situation, not the person.","A night's sleep softens the wording, and criticizing the situation keeps the relationship safe.","Mars in your 2nd house governs both speech and family, so sharp words hurt the people closest to you most."],
["Anger","Moon","Someone criticises me","Say \u201cLet me think about it,\u201d and respond the next day.","A delay lets you separate useful feedback from the hurt, and you come across as composed.","Your report notes you take what others say to heart. That's your Scorpio Moon, and it needs a night to settle."],
["Anger","Sun","Someone is rude to me in public","Stay calm and polite. Deal with it privately later, or not at all.","Whoever stays calm keeps the respect of everyone watching.","The Sun, your strongest planet, rules reputation. Protecting your standing matters more than winning the moment."],
["Anger","Saturn","I'm stuck in traffic or delays and feel irritated","Use the time: an audio, a call to a parent, or slow breathing.","You can't change the delay, only how you spend it.","Saturn transiting your ascendant makes delays this period's lesson. Resisting them makes them heavier."],
["Anger","Mars","An argument keeps escalating","Pause it: \u201cLet's continue this in an hour.\u201d","Arguments escalate when both people are flooded with emotion. A pause lets reason come back.","Mars gives you a strong fighting instinct. Choosing when to fight is how you master it."],
["Overthinking","Saturn","Something goes wrong and I start blaming myself","Ask three questions: what part was mine, what wasn't, what's next.","Psychology calls this personalization. Owning only your part frees energy for solving the problem.","Your Pisces ascendant absorbs others' problems, and Saturn's aspect on your ascendant adds self-criticism. Own your part, not the whole."],
["Overthinking","Moon","I keep replaying a conversation","Write it down, then close the notebook.","Writing moves the thought out of your head, so your mind stops rehearsing it.","Your Scorpio Moon loops on emotional events. Mercury, the writing planet, helps break the loop."],
["Overthinking","Moon","Someone's comment keeps hurting","Speak to them within 48 hours, or consciously let it go.","Unspoken hurt grows. Either clearing it or releasing it ends the cycle.","A Scorpio Moon remembers hurts for a long time. Holding on costs you more than them."],
["Overthinking","Rahu","Worries hit me at night","Write each worry and one next step. Deal with them in the morning.","Problems look bigger when you're tired. Morning-you will handle them better.","Rahu is linked with your 12th house (sleep), which amplifies night-time thoughts."],
["Overthinking","Moon","I feel someone is upset with me","Ask them directly and kindly instead of guessing.","Guesses are usually worse than reality, and asking shows maturity.","A Pisces ascendant senses moods but often misreads the cause, and a Scorpio Moon assumes the worst."],
["Overthinking","Jupiter","I made a mistake at work","Own it quickly, offer a fix, and move on.","Fast ownership builds more trust than a perfect record.","Jupiter, your ascendant lord, rewards honesty. Saturn rewards accountability, not self-punishment."],
["Overthinking","Rahu","I compare myself with others' success","Compare yourself only with who you were a year ago.","Other people's highlights aren't a fair benchmark for your full life.","Rahu in your 10th house breeds comparison. Saturn in your 11th means your gains come steadily and later, which is different timing, not less worth."],
["Overthinking","Saturn","I feel I'm not good enough","List three things you handled well this year.","Evidence beats feelings. Your track record is more reliable than your mood.","Saturn on your ascendant right now heightens self-doubt. It's a transit that eases by around mid-2027, not a verdict."],
["Anxiety & mood","Moon","I feel low for no clear reason","Walk for 20 minutes before judging anything.","Movement lifts mood reliably, and many low moods pass on their own.","Your Moon fluctuates by nature. Not every dip means something is wrong."],
["Anxiety & mood","Rahu","I'm anxious about the future","Write the worst case, the likely case, and one action for today.","Anxiety feeds on vagueness. A concrete action shrinks it.","Rahu creates fear of the unknown, and Saturn loves a plan. Planning satisfies both."],
["Anxiety & mood","Rahu","I'm scrolling my phone at night","Put it away and keep the phone outside the bedroom.","Screens delay sleep and feed comparison and worry.","Rahu rules screens and obsessive loops. Cutting the trigger weakens Rahu's grip."],
["Anxiety & mood","Moon","I've felt drained for weeks","Plan a 2\u20133 day trip.","A change of scene genuinely restores energy and perspective.","Your 3rd and 9th houses of travel are strongly activated, and the Moon in the 9th recharges through travel, temples and water."],
["Anxiety & mood","Ketu","I'm restless and want to change everything at once","Change one thing this week. The rest waits.","One change you can sustain beats five you abandon.","Rahu\u2013Ketu restlessness and your Jyeshtha tendency to take on too much push you toward big sweeps."],
["Anxiety & mood","Saturn","I feel stuck","Help someone today.","Helping others restores a sense of agency and often opens unexpected doors.","Saturn and Jupiter, your two career planets, both respond to service."],
["Anxiety & mood","Mercury","I feel overwhelmed by tasks","Write every task, pick the top 3, and ignore the rest for today.","A list turns a fog of pressure into a clear sequence.","Mercury is your weakest planet, so keeping everything in your head is costly. Saturn rewards order."],
["Work & boss","Sun","I disagree with my boss","Raise it privately, never in a meeting.","Bosses accept disagreement in private far more easily than in public.","Your Sun rules the 6th house of conflict, so clashes with authority come easily. Privacy keeps your strength without the fight."],
["Work & boss","Sun","My boss takes credit for my work","Send a short weekly email summarizing what you delivered.","It creates a visible record without confrontation.","The Sun needs recognition, and writing it down covers weak Mercury. Let results do the talking."],
["Work & boss","Rahu","Office gossip starts","Listen, add nothing, and change the topic.","Gossip always travels back, and staying neutral keeps you trusted by everyone.","Rahu in your career house and Jupiter in the 6th attract hidden rivals. Staying out keeps you safe."],
["Work & boss","Jupiter","A colleague undermines me","Stay factual, document everything, and escalate only with evidence.","Facts and records win workplace disputes; emotions lose them.","Jupiter in your 6th house classically defeats rivals through patience and fairness."],
["Work & boss","Jupiter","I'm asked to do something unethical","Decline politely and offer a correct alternative.","One shortcut can cost years of reputation.","Jupiter sits with Rahu in your career chart. That's a lifelong test of choosing the clean path."],
["Work & boss","Saturn","I'm given more work than I can handle","Ask, \u201cWhich of these should come first?\u201d instead of saying yes to everything.","Prioritizing out loud protects quality and shows judgment.","Saturn loads you with responsibility, and Pisces finds it hard to say no."],
["Work & boss","Moon","Someone asks for a favour I don't want to do","Say \u201cLet me check and get back to you,\u201d then decide calmly.","A pause turns a pressured yes into a real choice.","A Pisces ascendant tends to people-please. The delay protects your time."],
["Work & boss","Sun","I feel undervalued at work","Keep a running list of achievements and bring it to reviews.","Recognition goes to people who make their value visible.","The Sun, your strongest planet, needs recognition to thrive. Feed it with evidence, not complaints."],
["Work & boss","Mars","I'm starting a new job","For 90 days: listen more, promise less, and deliver early wins.","First impressions set your reputation for years.","The Mars sub-period right after your likely 2027 joining warns against overconfidence."],
["Career moves","Ketu","I feel like quitting","Wait 30 days, and quit only with an offer in hand.","Urges to quit often pass, and leaving without a plan weakens your position.","Ketu brings sudden urges to walk away, and your Varshaphal warns against abrupt moves."],
["Career moves","Moon","I want to tell people about my plan","Share the need with one trusted person, not the plan.","Early announcements invite opinions, pressure and jealousy, and can dull your drive.","A Scorpio Moon in Jyeshtha works best in private, and your Venus Mahadasha favors behind-the-scenes moves."],
["Career moves","Sun","Before an interview or big meeting","Walk, breathe 4-4-6, and review three achievement stories.","Calm body plus prepared stories equals confident delivery.","The Sun and Jupiter carry your career, and Thursdays and Sundays favor them."],
["Career moves","Mercury","Before explaining something important","Practise out loud first.","Rehearsal turns ideas into clear sentences.","Mercury is your weakest planet and Mars sharpens your delivery. Practice balances both."],
["Career moves","Saturn","I get rejected after an interview","Ask for feedback, note one lesson, and apply to two more that day.","Momentum is the best cure for rejection.","Saturn's signature in your chart is delay, not denial. Persistence is how Saturn pays out."],
["Career moves","Mercury","An offer arrives","Don't accept on the spot. Ask for it in writing and take 24\u201348 hours.","Offers rarely vanish in a day, and the pause lets you negotiate.","Weak Mercury means details slip under excitement. Read everything twice."],
["Career moves","Mars","I'm negotiating salary","State your number with reasons, then stay silent.","Silence after an ask is powerful; filling it weakens your position.","Mars in your 2nd house gives you courage in money talks. Use it calmly."],
["Career moves","Rahu","Something is going really well","Stay alert till it's done, then celebrate fully.","Mistakes happen when attention drops near the finish line.","Rahu in your 10th house brings sudden reversals, and your report notes you hurry. Focus is your protection."],
["Money","Mars","I want to buy something big","Wait 24 hours.","Impulse fades within a day; real needs remain.","Mars in your house of money brings impulsive spending, and the Venus Mahadasha loves comfort."],
["Money","Mercury","A quick-money tip arrives","Ignore it.","If it sounds fast and easy, the risk is hidden.","Mercury and Venus in your 5th house of speculation, with Mercury weak, make trading and betting your blind spot."],
["Money","Ketu","A friend asks for a loan","Lend only what you could give as a gift.","Then neither the money nor the friendship is at risk.","Ketu and your report both warn that some friends will disappoint you."],
["Money","Saturn","A raise or bonus arrives","Move a fixed share to savings the same day.","Lifestyle quietly expands to match income unless you save first.","Saturn in your 11th house builds wealth through steady accumulation, not windfalls."],
["Money","Venus","Festival or social spending pressure","Set a budget before the season starts.","Decisions made in advance hold up better than ones made in the moment.","Venus, your current Mahadasha lord, loves celebration and comfort."],
["Money","Rahu","I feel I must keep up with others' lifestyles","Ask, \u201cIs this for me or for them?\u201d","Spending for appearances rarely brings lasting satisfaction.","Rahu amplifies status hunger, and Venus amplifies comfort. Together they inflate spending."],
["Decisions","Mercury","Someone makes me a verbal promise","Confirm it by mail or message.","Memories differ; written records don't.","Mercury, your weakest planet, governs agreements."],
["Decisions","Mercury","I'm about to sign something","Read it twice and sleep on it.","Most contract regrets come from rushing.","Weak Mercury means details slip unless you slow down."],
["Decisions","Ketu","I want to start something new while another thing is half-done","Finish or consciously drop the old one first.","Two finished things are worth more than five half-done ones.","Your Jyeshtha reading notes you take on many things, and Ketu adds restlessness."],
["Decisions","Moon","I need to make a big decision while excited or upset","Decide only when calm, ideally after a night's sleep.","Strong emotions distort judgment in both directions.","A fluctuating Scorpio Moon plus quick Mars make in-the-moment decisions risky."],
["Decisions","Mercury","I have too many options and can't decide","Write pros and cons and set a decision date.","A deadline turns endless thinking into a choice.","Your report notes Pisces finds it hard to make up its mind, and Mercury needs structure."],
["Family","Moon","I disagree with my parents","Hear them out fully before replying.","People soften once they feel heard.","The Sun in your 4th house brings ego friction with parents. Listening first defuses it."],
["Family","Venus","My wife seems upset","Ask, listen, and don't rush to fix it.","Often the need is to be heard, not solved.","Mercury rules both your 4th (home) and 7th (spouse) houses, so harmony with her shapes your whole home life."],
["Family","Moon","I haven't called Mom or Dad in days","Call today.","Small regular contact keeps relationships close across distance.","The Moon (mother) in your 9th house (father) makes parents central to your peace."],
["Family","Moon","I want to withdraw and go silent","Say \u201cI need an hour,\u201d then come back.","Naming the pause prevents your silence from being misread as anger.","A Scorpio Moon retreats when hurt. A clear time limit keeps retreat from becoming distance."],
["Family","Mars","My child is acting up and I'm tired","Pause before reacting. Respond, don't react.","Children learn calm from watching it.","Mars gives a quick temper, and Ketu transiting your 5th house of children from December makes patience extra important."],
["Family","Mercury","A family decision about living together comes up","Discuss it with your wife first, then your parents.","Aligning as a couple first prevents conflict later.","Mercury rules both your home and spouse houses, so her comfort is central to joint living."],
["Family","Moon","A family member's health worries me","Act practically: book an appointment, check in. Worry less, do more.","Action reduces worry; worry alone changes nothing.","Your report flags family health in coming periods, and the Moon turns care into anxiety unless it's channeled."],
["Friends & social","Ketu","A friend lets me down","Lower your expectations, but don't cut them off. Keep it light.","Most friendships survive disappointment if expectations are adjusted.","Ketu and your report indicate some friends won't deliver. Choose who to rely on, not who to drop."],
["Friends & social","Moon","I'm invited out but feel like isolating","Go for one hour.","Connection reliably lifts mood, even when you don't feel like it.","A Scorpio Moon withdraws, but a good social life is one of your stated goals."],
["Friends & social","Rahu","I want to vent about someone to friends","Vent to your journal or your wife, not the group.","Group venting spreads and comes back to you.","Your Scorpio nature thrives in privacy, and Rahu makes reputation sensitive."],
["Friends & social","Mercury","A friend proposes a business together","Put terms in writing and keep money separate.","Clear terms protect both the deal and the friendship.","Your 7th house of partnerships is weak, so structure matters more for you."],
["Wins & setbacks","Sun","I receive praise","Say thank you, credit the team, and keep it to yourself beyond that.","Gracious success builds goodwill; boasting builds rivals.","The Sun loves praise, but your own rule warns that celebrating early backfires."],
["Wins & setbacks","Saturn","A big setback hits","Give yourself one day to feel it, then write the next step.","Feelings need room, but a time limit keeps them from taking over.","Your chart gives slowly but surely. Saturn tests, then rewards persistence."],
["Wins & setbacks","Jupiter","I achieve a goal","Celebrate fully, then share credit and give something back.","Celebrating finished wins builds motivation for the next one.","Jupiter rewards gratitude, and your Moon in the 9th house loves giving back."]
];

async function importGuide(){
  if(!gdLoaded){ showToast('Still loading your guide from the Sheet. Try again in a moment.','error'); return; }
  // Never add a situation that is already in the guide
  var have={}; guide.forEach(function(g){ have[gdKey(g.situation,g.action)]=1; });
  var seeds=GUIDE_SEED.map(function(r,i){ return {r:r,i:i}; })
    .filter(function(x){ return !have[gdKey(x.r[2],x.r[3])]; });
  if(!seeds.length){ showToast('All '+GUIDE_SEED.length+' situations are already in your guide.',''); return; }
  if(guide.length && !confirm('Add the '+seeds.length+' starter situations that aren\u2019t in your guide yet?')) return;
  var btn=document.getElementById('gd-sync');
  var total=seeds.length, added=0;
  for(var si=0;si<total;si++){
    var r=seeds[si].r, i=seeds[si].i;
    var id='g'+(Date.now()+i);
    guide.push({sheetId:id,category:r[0],planet:r[1],situation:r[2],action:r[3],why:r[4],astro:r[5],order:i,starred:false});
    var ok=await postToSheet({sheet:'Guide',sheetId:id,category:r[0],planet:r[1],
      situation:r[2],action_text:r[3],why:r[4],astro:r[5],order:i});
    if(ok) added++;
    if(btn){ btn.textContent='Importing '+(si+1)+' of '+total+'\u2026'; btn.className='sync-txt syncing'; }
    if(si%10===0) renderGuide();
  }
  renderGuide();
  if(btn){ btn.textContent=added+' of '+total+' imported'+(added===total?' \u2713':''); btn.className='sync-txt '+(added===total?'ok':'err'); }
  showToast(added+' situations imported \u2713','success');
}

/* ── Collapsible sections ─────────────────────────────────
   Open/closed state is a display preference, so it lives in
   localStorage — no dashboard data is stored there.
──────────────────────────────────────────────────────── */
var SEC_KEYS=['links','sitlib','goals','agoals','mlist','tyag','master','routine','htrend','food','sleepw','weekly','library','rtstats','habitperf','checklist','pillars','anchors'];

function secOpen(key){
  var v=localStorage.getItem('sec_'+key);
  // Reference material starts closed; the things you act on daily
  // start open. Badges on the headers mean nothing is truly hidden.
  if(v===null) return ['checklist','anchors','master','pillars','habitperf','sitlib','foodsum','library','links'].indexOf(key)===-1;
  return v==='1';
}

function applySection(key){
  var body=document.getElementById('sec-'+key);
  var caret=document.getElementById('caret-'+key);
  var hd=document.getElementById('hd-'+key);
  if(!body) return;
  var open=secOpen(key);
  body.classList.toggle('closed',!open);
  if(caret) caret.classList.toggle('open',open);
  if(hd) hd.classList.toggle('open',open);
}

function toggleSection(key){
  localStorage.setItem('sec_'+key, secOpen(key)?'0':'1');
  applySection(key);
  updateSectionBadges();
}

function initSections(){ SEC_KEYS.forEach(applySection); updateSectionBadges(); }

/* Badges keep a collapsed section informative */
function updateSectionBadges(){
  function set(key,txt,done){
    var el=document.getElementById('badge-'+key); if(!el) return;
    el.textContent=txt||'';
    el.classList.toggle('done',!!done);
    el.style.display=txt?'':'none';
  }
  var d=selDate||isoToday();
  var items=itemsFor(activeRoutine);
  var ids=items.map(function(i){ return i.habitId; });
  var rdone=doneFor(activeRoutine,d).filter(function(x){ return ids.indexOf(x)>-1; }).length;
  set('routine', items.length? rdone+'/'+items.length : '', items.length&&rdone===items.length);
  set('rtstats','');
  set('master', habitMaster.length? String(habitMaster.length) : '');

  var hDone=(habitDone[isoToday()]||[]).length;
  set('habits', habitList.length? hDone+'/'+habitList.length : '', habitList.length&&hDone===habitList.length);

  var cDone=CHECKLIST.filter(function(i){return checked[i.k];}).length;
  set('checklist', cDone+'/'+CHECKLIST.length, cDone===CHECKLIST.length);

  set('links',''); set('pillars',''); set('anchors','');
  set('sitlib', sitPlans.filter(function(p){return p.status==='active';}).length||'');

  renderGlance();
}

/* ── Today at a glance ─────────────────────────────────── */
function renderGlance(){
  var el=document.getElementById('glance'); if(!el) return;
  var d=selDate||isoToday();
  var items=itemsFor(activeRoutine);
  var ids=items.map(function(i){ return i.habitId; });
  var rdone=doneFor(activeRoutine,d).filter(function(x){ return ids.indexOf(x)>-1; }).length;
  var hDone=(habitDone[isoToday()]||[]).length;
  var cDone=CHECKLIST.filter(function(i){return checked[i.k];}).length;

  function card(n,total,label,key){
    var pct=total?Math.round(n/total*100):0;
    var full=total>0&&n===total;
    return '<div class="gl-card" onclick="jumpToSection(\''+key+'\')">'+
      '<div class="gl-n'+(full?' done':'')+'">'+n+'<span style="font-size:.7em;color:var(--text-3)">/'+total+'</span></div>'+
      '<div class="gl-l">'+label+'</div>'+
      '<div class="gl-bar"><div class="gl-fill" style="width:'+pct+'%"></div></div></div>';
  }
  var fList=fgHeads, fDone=fgHeads.filter(function(c){ return !fgSlip(isoToday(),c); }).length;
  el.innerHTML=card(rdone,items.length,'Routine','routine')+
    card(fDone,fList.length,'Food','food')+
    card(hDone,habitList.length,'Habits','habits')+
    card(cDone,CHECKLIST.length,'Checklist','checklist');
}

/* Sections now live on two tabs, so a glance card may need to
   switch tab before scrolling to its section. */
var ROUTINE_TAB_SECTIONS=['goals','tyag','master','routine','food','sleepw','rtstats','habitperf'];   // sitlib lives on Home

function jumpToSection(key){
  if(!secOpen(key)){ localStorage.setItem('sec_'+key,'1'); applySection(key); }
  var sec=document.getElementById('sec-'+key), pg=sec&&sec.closest('.pg');
  if(pg && !pg.classList.contains('on')) switchTab(pg.id.replace('pg-',''));
  setTimeout(function(){
    var hd=document.getElementById('hd-'+key);
    if(hd) hd.scrollIntoView({behavior:'smooth',block:'start'});
  },60);
}

/* ═══════════════════════════════════════════════════
   ROUTINES — master library + dated membership

   habitMaster  : [{sheetId, time, habit}]         the library
   routineItems : [{sheetId, routine, habitId,     membership,
                    order, addedOn, removedOn}]    date-ranged
   routineDay   : {dateISO: routineName}           which ran that day
   routineLog   : {dateISO: {routine: [habitId]}}  what got done

   Membership carries addedOn/removedOn, so a habit added today is
   never counted against last month. Every figure resolves the
   routine's contents AS OF the day being measured.
═══════════════════════════════════════════════════ */
var habitMaster=[];
var routineItems=[];
var routineLog={};
var routineDay={};
var extraRoutines=[];
var activeRoutine='';
var selDate='';

var CAL_BACK=7, CAL_FWD=21;
var _calNeedsScroll=true;   // recentre the strip only on load / date change

function calDates(){
  var out=[], d=new Date(); d.setDate(d.getDate()-CAL_BACK);
  for(var i=0;i<CAL_BACK+1+CAL_FWD;i++){ out.push(isoDate(d)); d.setDate(d.getDate()+1); }
  return out;
}

/* Sheets may hand back a full Date string for a time cell.
   Reduce anything like "Sat Dec 30 1899 06:00:00 GMT+0521" to "6:00 AM". */
function cleanTime(t){
  if(!t) return '';
  var s=String(t).trim();
  var m=s.match(/\b(\d{1,2}):(\d{2})(?::\d{2})?\b/);
  if(s.length>12 && m){
    var h=parseInt(m[1],10), mn=m[2];
    var ap=h<12?'AM':'PM'; var h12=h%12; if(h12===0) h12=12;
    return h12+':'+mn+' '+ap;
  }
  return s;
}

function masterById(id){ return habitMaster.find(function(h){ return h.sheetId===id; }); }

function routineNames(){
  var names=[];
  routineItems.forEach(function(m){ if(m.routine && names.indexOf(m.routine)===-1) names.push(m.routine); });
  Object.keys(routineDay).forEach(function(d){
    var r=routineDay[d]; if(r && names.indexOf(r)===-1) names.push(r);
  });
  extraRoutines.forEach(function(r){ if(r && names.indexOf(r)===-1) names.push(r); });
  if(activeRoutine && names.indexOf(activeRoutine)===-1) names.push(activeRoutine);
  if(!names.length) names=['Routine 1'];
  return names.sort();
}

/* THE KEY FUNCTION — which habits were in this routine on this date:
   added on or before it, and not yet removed as of it. */
function itemsOn(routine,iso){
  return routineItems.filter(function(m){
    if(m.routine!==routine) return false;
    if(m.addedOn && m.addedOn>iso) return false;
    if(m.removedOn && m.removedOn<=iso) return false;
    return true;
  }).sort(function(a,b){ return a.order-b.order; })
    .map(function(m){
      var h=masterById(m.habitId)||{};
      return {memberId:m.sheetId,habitId:m.habitId,time:h.time||'',
        habit:h.habit||'(not in library)',order:m.order};
    });
}

function itemsFor(name){ return itemsOn(name, selDate||isoToday()); }

/* Minutes since midnight. Deliberately forgiving: the meridiem is
   searched for anywhere in the string rather than required in
   sequence, so "4:00 PM", "4.00pm", "4 PM" and a stray non-breaking
   space all resolve the same. Blank or unparseable sorts last. */
function timeToMin(t){
  if(!t) return 99999;
  // Normalise every flavour of unicode space down to a plain one
  var s=cleanTime(t).toUpperCase().replace(/[\s\u00a0\u202f\u2000-\u200a]+/g,' ').trim();
  if(!s) return 99999;

  var isPM=/\bP\.?M\.?\b|PM/.test(s);
  var isAM=/\bA\.?M\.?\b|AM/.test(s);

  var m=s.match(/(\d{1,2})\s*[:.\s]?\s*(\d{2})?/);
  if(!m) return 99999;

  var h=parseInt(m[1],10);
  var min=m[2]?parseInt(m[2],10):0;
  if(isNaN(h)||h>23||min>59) return 99999;

  if(isPM && h<12) h+=12;     // 4 PM  -> 16
  if(isAM && h===12) h=0;     // 12 AM -> 00
  return h*60+min;
}

function doneFor(name,iso){ return (routineLog[iso]&&routineLog[iso][name])||[]; }

function routineForDate(iso){
  if(routineDay[iso]) return routineDay[iso];
  var prior=Object.keys(routineDay).filter(function(k){ return k<iso; }).sort();
  if(prior.length) return routineDay[prior[prior.length-1]];
  return routineNames()[0];
}

function fmtDayLabel(iso){
  var p=iso.split('-'), d=new Date(+p[0],+p[1]-1,+p[2]);
  return (iso===isoToday()?'Today \u00b7 ':'')+d.toLocaleDateString('en-IN',{weekday:'long',day:'numeric',month:'long'});
}

/* ── Master library ─────────────────────────────────────── */
function renderMaster(){
  var el=document.getElementById('mstr-list'); if(!el) return;
  if(!habitMaster.length){
    el.innerHTML='<div class="rt-empty">No habits yet. Add one below, then pick from here when building a routine.</div>';
    return;
  }
  var sorted=habitMaster.slice().sort(function(a,b){
    var d=timeToMin(a.time)-timeToMin(b.time);
    if(d!==0) return d;
    return (a.habit||'').localeCompare(b.habit||'');   // same time -> alphabetical
  });
  el.innerHTML=sorted.map(function(h){
    var used=routineItems.filter(function(m){ return m.habitId===h.sheetId && !m.removedOn; })
      .map(function(m){ return m.routine.replace(/routine\s*/i,'R'); });
    var tag=used.length?'<span class="mstr-in">'+escH(used.join(' \u00b7 '))+'</span>'
                       :'<span class="mstr-in unused">unused</span>';
    return '<div class="mstr-row">'+
      '<div class="mstr-time">'+escH(cleanTime(h.time)||'\u2014')+'</div>'+
      '<div class="mstr-name">'+escH(h.habit)+'</div>'+tag+
      '<div class="mstr-acts">'+
        '<button class="rt-mini" onclick="editMaster(\''+h.sheetId+'\')" title="Edit">\u270e</button>'+
        '<button class="rt-mini del" onclick="delMaster(\''+h.sheetId+'\')" title="Delete">\u00d7</button>'+
      '</div></div>';
  }).join('');
}

function addMaster(){
  var t=document.getElementById('mstr-time').value.trim();
  var h=document.getElementById('mstr-habit').value.trim();
  if(!h){ showToast('Name the habit first.','error'); return; }
  var id='m'+Date.now();
  habitMaster.push({sheetId:id,time:t,habit:h});
  document.getElementById('mstr-time').value='';
  document.getElementById('mstr-habit').value='';
  renderMaster(); renderRoutine();
  rtSync(postToSheet({sheet:'HabitMaster',sheetId:id,time:t,habit:h}));
}

function editMaster(id){
  var h=masterById(id); if(!h) return;
  var html='<div style="margin-bottom:10px"><label class="sfl">Time</label>'+
    '<input class="sin" id="edit-m-time" type="text" value="'+escH(h.time||'')+'" placeholder="6:30 AM"></div>'+
    '<div><label class="sfl">Habit</label>'+
    '<textarea class="sin" id="edit-m-habit" rows="3">'+escH(h.habit||'')+'</textarea></div>'+
    '<div style="font-size:11px;color:var(--text-3);margin-top:8px;line-height:1.6">Editing here updates this habit in every routine that uses it.</div>';
  openEditModal('Edit habit',html,{type:'master',id:id});
}

async function delMaster(id){
  var h=masterById(id); if(!h) return;
  var inUse=routineItems.filter(function(m){ return m.habitId===id && !m.removedOn; });
  var warn=inUse.length?'\n\nIt is in '+inUse.length+' routine'+(inUse.length>1?'s':'')+'. Past history is kept.':'';
  if(!confirm('Delete "'+h.habit+'" from the master list?'+warn)) return;
  habitMaster=habitMaster.filter(function(x){ return x.sheetId!==id; });
  renderMaster(); renderRoutine();
  await postToSheet({sheet:'HabitMaster',action:'delete_master',sheetId:id});
  showToast('Deleted from library.','');
}

/* ── Routine + calendar ─────────────────────────────────── */
function selectRoutine(name){
  activeRoutine=name;
  if(!selDate) selDate=isoToday();
  routineDay[selDate]=name;
  renderRoutine();
  var p=selDate.split('-'), dd=new Date(+p[0],+p[1]-1,+p[2]);
  rtSync(postToSheet({sheet:'RoutineDay',
    date:dd.toLocaleDateString('en-IN',{day:'2-digit',month:'short',year:'numeric'}),
    dateISO:selDate,routine:name}));
}

function selectDate(iso){ selDate=iso; activeRoutine=routineForDate(iso); _calNeedsScroll=true; renderRoutine(); renderFood(); }

function newRoutine(){
  var n=prompt('Name the new routine:','Routine '+(routineNames().length+1));
  if(!n||!n.trim()) return;
  n=n.trim();
  if(routineNames().indexOf(n)>-1){ showToast('That routine already exists.','error'); return; }
  extraRoutines.push(n); activeRoutine=n; renderRoutine();
  showToast('Now add habits from your master list.','');
}

/* Renaming rewrites the name in all three routine sheets, so every
   past day, its completion record and every future assignment follow
   the new name. Nothing is orphaned under the old one. */
/* Read today's row straight back from the Sheet and compare it to
   what the page is showing. Settles "did it save?" against "did it
   load?" without guesswork. */
async function verifyRoutineLog(){
  var d=selDate||isoToday();
  var el=document.getElementById('rt-sync');
  if(el){ el.textContent='Checking the Sheet\u2026'; el.className='sync-txt syncing'; }

  // Force any pending write out first
  if(_rlTimer){ clearTimeout(_rlTimer); await flushRoutineLog(); }

  var res=await sheetFetch(WORKER_URL+'?action=getAllRoutineLogs');
  if(!res||res.status!=='ok'||!Array.isArray(res.routineLog)){
    if(el){ el.textContent='Could not read the Sheet'; el.className='sync-txt err'; }
    showToast('Sheet unreachable \u2014 nothing was verified.','error');
    return;
  }

  var row=res.routineLog.filter(function(r){
    return r.dateISO===d && r.routine===activeRoutine; })[0];

  var items=itemsOn(activeRoutine,d);
  var byId={}; items.forEach(function(i){ byId[i.habitId]=i.habit; });

  var sheetYes=row?String(row.done||'').split(',').map(function(s){return s.trim();}).filter(Boolean):[];
  var sheetMiss={};
  if(row) String(row.missed||'').split('||').forEach(function(p){
    if(!p.trim())return; var b=p.split('~~');
    if(b[0]&&b[0].trim()) sheetMiss[b[0].trim()]=(b[1]||'').trim();
  });

  var pageYes=doneFor(activeRoutine,d);
  var pageMiss=missFor(activeRoutine,d);

  var lines=[
    'Day: '+d+'   Routine: '+activeRoutine,
    row ? 'Row found in RoutineLog \u2713' : 'NO ROW in RoutineLog for this day \u2717',
    '',
    'In the Sheet   \u2014 yes: '+sheetYes.length+', no: '+Object.keys(sheetMiss).length,
    'On this page   \u2014 yes: '+pageYes.length+', no: '+Object.keys(pageMiss).length,
    ''
  ];

  items.forEach(function(i){
    var sState = sheetYes.indexOf(i.habitId)>-1 ? 'YES'
               : (Object.prototype.hasOwnProperty.call(sheetMiss,i.habitId) ? 'NO' : '\u2013');
    var pState = pageYes.indexOf(i.habitId)>-1 ? 'YES'
               : (Object.prototype.hasOwnProperty.call(pageMiss,i.habitId) ? 'NO' : '\u2013');
    var why = sheetMiss[i.habitId] ? '  ("'+sheetMiss[i.habitId]+'")' : '';
    var flag = sState===pState ? '' : '   <-- MISMATCH';
    lines.push('  sheet '+sState.padEnd(4)+' | page '+pState.padEnd(4)+'  '+i.habit+why+flag);
  });

  var mismatch = items.some(function(i){
    var s = sheetYes.indexOf(i.habitId)>-1?'YES':(Object.prototype.hasOwnProperty.call(sheetMiss,i.habitId)?'NO':'-');
    var p = pageYes.indexOf(i.habitId)>-1?'YES':(Object.prototype.hasOwnProperty.call(pageMiss,i.habitId)?'NO':'-');
    return s!==p;
  });

  lines.push('');
  lines.push(mismatch
    ? 'Sheet and page disagree \u2014 the load path is dropping data.'
    : 'Sheet matches the page \u2014 saving is working. If it vanishes after refresh, the load path is at fault.');

  openEditModal('Sheet check',
    '<pre style="font-family:var(--fm);font-size:11px;color:var(--text-2);white-space:pre-wrap;line-height:1.7;margin:0">'+
    escH(lines.join('\n'))+'</pre>', {type:'diag'});

  if(el){ el.textContent=mismatch?'Mismatch \u2014 see the report':'Sheet matches \u2713';
          el.className='sync-txt '+(mismatch?'err':'ok'); }
}

async function renameRoutine(){
  if(!activeRoutine) return;
  var n=prompt('Rename this routine:\n\nApplies to every past and future day.',activeRoutine);
  if(!n||!n.trim()||n.trim()===activeRoutine) return;
  n=n.trim();
  if(routineNames().indexOf(n)>-1){ showToast('That name is already used.','error'); return; }
  var oldName=activeRoutine;

  // Count what will move, so the toast can be specific
  var dayCount=Object.keys(routineDay).filter(function(d){ return routineDay[d]===oldName; }).length;
  var logCount=Object.keys(routineLog).filter(function(d){ return routineLog[d][oldName]; }).length;

  // Local state first, so the UI responds immediately
  extraRoutines=extraRoutines.map(function(r){ return r===oldName?n:r; });
  routineItems.forEach(function(m){ if(m.routine===oldName) m.routine=n; });
  Object.keys(routineDay).forEach(function(d){ if(routineDay[d]===oldName) routineDay[d]=n; });
  Object.keys(routineLog).forEach(function(d){
    if(routineLog[d][oldName]){ routineLog[d][n]=routineLog[d][oldName]; delete routineLog[d][oldName]; }
  });
  activeRoutine=n;
  _calNeedsScroll=false;
  renderRoutine();

  // Then all three sheets
  var el=document.getElementById('rt-sync');
  if(el){ el.textContent='Renaming everywhere\u2026'; el.className='sync-txt syncing'; }
  var r1=await postToSheet({sheet:'RoutineItems',action:'rename_routine_items',oldName:oldName,newName:n});
  var r2=await postToSheet({sheet:'RoutineDay', action:'rename_routine_days', oldName:oldName,newName:n});
  var r3=await postToSheet({sheet:'RoutineLog', action:'rename_routine_log',  oldName:oldName,newName:n});
  var ok=r1&&r2&&r3;

  if(el){ el.textContent=ok?'Renamed everywhere \u2713':'Renamed locally \u2014 sync incomplete';
          el.className='sync-txt '+(ok?'ok':'err'); }
  showToast(ok
    ? 'Renamed to "'+n+'" \u00b7 '+dayCount+' day'+(dayCount!==1?'s':'')+', '+logCount+' logged'
    : 'Renamed locally \u2014 Sheet sync failed.', ok?'success':'error');
}

async function deleteRoutine(){
  if(!activeRoutine) return;
  if(routineNames().length<=1){ showToast('Keep at least one routine.','error'); return; }
  var gone=activeRoutine, today=selDate||isoToday();
  var n=itemsOn(gone,today).length;
  if(!confirm('Delete "'+gone+'"'+(n?' and its '+n+' habit'+(n>1?'s':''):'')+'?\n\nCompletion history is kept.')) return;
  routineItems.filter(function(m){ return m.routine===gone && !m.removedOn; })
    .forEach(function(m){ m.removedOn=today;
      postToSheet({sheet:'RoutineItems',action:'remove_item',sheetId:m.sheetId,removedOn:today}); });
  extraRoutines=extraRoutines.filter(function(r){ return r!==gone; });
  activeRoutine=''; renderRoutine();
  showToast('Deleted "'+gone+'".','');
}

function renderCalendar(){
  var el=document.getElementById('rt-cal'); if(!el) return;
  var today=isoToday();
  if(!selDate) selDate=today;
  el.innerHTML=calDates().map(function(iso){
    var p=iso.split('-'), d=new Date(+p[0],+p[1]-1,+p[2]);
    var rt=routineForDate(iso);
    var items=itemsOn(rt,iso);
    var ids=items.map(function(i){ return i.habitId; });
    var hit=doneFor(rt,iso).filter(function(x){ return ids.indexOf(x)>-1; }).length;
    var total=items.length, pct=total?hit/total:0;
    var col=(total&&hit===total)?'var(--green)':(hit>0?'var(--gold)':'rgba(255,255,255,0.12)');
    var R=9, CIRC=2*Math.PI*R, dash=(pct*CIRC).toFixed(1)+' '+CIRC.toFixed(1);
    return '<div class="rt-cal-day'+(iso===selDate?' sel':'')+(iso===today?' today':'')+'" onclick="selectDate(\''+iso+'\')">'+
      '<div class="rt-cal-dow">'+d.toLocaleDateString('en-IN',{weekday:'short'}).slice(0,3)+'</div>'+
      '<div class="rt-cal-num">'+d.getDate()+'</div>'+
      '<div class="rt-cal-tag">'+escH((rt||'').replace(/routine\s*/i,'R'))+'</div>'+
      '<div class="rt-cal-ring"><svg width="22" height="22" viewBox="0 0 22 22">'+
        '<circle class="rt-cal-ring-bg" cx="11" cy="11" r="'+R+'" fill="none" stroke-width="2.5"/>'+
        '<circle class="rt-cal-ring-fg" cx="11" cy="11" r="'+R+'" fill="none" stroke="'+col+'" stroke-width="2.5" stroke-linecap="round" stroke-dasharray="'+dash+'"/>'+
      '</svg><div class="rt-cal-cnt">'+(total?hit+'/'+total:'\u2013')+'</div></div></div>';
  }).join('');
  /* Centre the selected day by moving the strip's own scrollLeft.
     scrollIntoView() would scroll the PAGE too, which yanked the
     view to the top every time a habit was ticked. */
  if(_calNeedsScroll){
    var sel=el.querySelector('.rt-cal-day.sel');
    if(sel){
      var target=sel.offsetLeft-(el.clientWidth/2)+(sel.offsetWidth/2);
      el.scrollLeft=Math.max(0,target);
    }
    _calNeedsScroll=false;
  }
  var lbl=document.getElementById('rt-daylbl');
  if(lbl) lbl.textContent=fmtDayLabel(selDate);
  // Offer a way back when looking at another day
  var tb=document.getElementById('rt-today-btn');
  if(tb) tb.style.display = (selDate===today) ? 'none' : '';
}

function renderRoutineSelector(){
  var el=document.getElementById('rt-selector'); if(!el) return;
  var names=routineNames();
  if(!activeRoutine||names.indexOf(activeRoutine)===-1) activeRoutine=names[0];
  el.innerHTML=names.map(function(n){
    return '<button class="rt-pill'+(n===activeRoutine?' on':'')+'" onclick="selectRoutine('+jsArg(n)+')">'+escH(n)+'</button>';
  }).join('')+'<button class="rt-pill add" onclick="newRoutine()">+ New routine</button>';
}

function renderRoutine(){
  if(!selDate) selDate=isoToday();
  try{ renderRoutineTyag(); }catch(e){}
  if(!activeRoutine) activeRoutine=routineForDate(selDate);
  renderCalendar(); renderRoutineSelector(); renderMasterPicker();
  var box=document.getElementById('rt-items'); if(!box) return;
  var items=itemsFor(activeRoutine);
  var done=doneFor(activeRoutine,selDate);

  if(!items.length){
    box.innerHTML='<div class="rt-empty">No habits in <strong>'+escH(activeRoutine)+'</strong> for this day.<br>Add some from your master list below.</div>';
    var pr=document.getElementById('rt-progress'); if(pr) pr.innerHTML='';
    renderRoutineHistory();
    if(window.updateSectionBadges) updateSectionBadges();
    return;
  }

  box.innerHTML=items.map(function(it,idx){
    var state=habitState(it.habitId,selDate);
    return '<div class="rt-row'+(state==='yes'?' done':'')+(state==='no'?' missed':'')+'" data-idx="'+idx+'">'+
      '<span class="rt-grip" onpointerdown="startRtDrag(event,'+idx+')" title="Drag to reorder">\u2630</span>'+
      '<div class="rt-time">'+escH(cleanTime(it.time)||'\u2014')+'</div>'+
      '<div class="rt-hab">'+escH(it.habit)+'</div>'+
      '<div class="rt-acts">'+
        '<button class="rt-mini del" onclick="removeFromRoutine(\''+it.memberId+'\')" title="Remove from this routine">\u00d7</button>'+
        '<div class="yn">'+
          '<button class="yn-b yes'+(state==='yes'?' on':'')+'" onclick="setHabitState(\''+it.habitId+'\',\'yes\')">Yes</button>'+
          '<button class="yn-b no'+(state==='no'?' on':'')+'" onclick="setHabitState(\''+it.habitId+'\',\'no\')">No</button>'+
        '</div>'+
      '</div>'+
      (state==='no' ? reasonRowHTML(it.habitId) : '')+
    '</div>';
  }).join('');

  var hit=done.filter(function(x){ return items.some(function(i){ return i.habitId===x; }); }).length;
  var pct=Math.round(hit/items.length*100);
  var dayWord=selDate===isoToday()?'today':fmtDayLabel(selDate).replace(/^Today \u00b7 /,'');
  document.getElementById('rt-progress').innerHTML=
    '<div class="prog-meta"><span>'+escH(activeRoutine)+' \u00b7 '+escH(dayWord)+'</span>'+
    '<span class="prog-ct">'+hit+'/'+items.length+'</span></div>'+
    '<div class="prog-track"><div class="prog-fill" style="width:'+pct+'%"></div></div>';

  renderRoutineHistory();
  renderHabitPerf();
  if(window.updateSectionBadges) updateSectionBadges();
}

function renderMasterPicker(){
  var el=document.getElementById('rt-picker'); if(!el) return;
  var inR=itemsFor(activeRoutine).map(function(i){ return i.habitId; });
  var avail=habitMaster.filter(function(h){ return inR.indexOf(h.sheetId)===-1; })
    .sort(function(a,b){
      var d=timeToMin(a.time)-timeToMin(b.time);
      if(d!==0) return d;
      return (a.habit||'').localeCompare(b.habit||'');
    });
  if(!avail.length){
    el.innerHTML='<div style="font-size:11px;color:var(--text-3);padding:4px 0">'+
      (habitMaster.length?'Every habit in your library is already in this routine.':'Your master list is empty \u2014 add habits below.')+'</div>';
    return;
  }
  var from=selDate||isoToday();
  var lbl = from===isoToday() ? 'Add from master list'
          : 'Add from master list \u2014 starts '+fmtDayLabel(from).replace(/^Today \u00b7 /,'');
  el.innerHTML='<div class="rt-pick-lbl">'+escH(lbl)+'</div><div class="rt-pick-chips">'+
    avail.map(function(h){
      return '<button class="rt-chip" onclick="addToRoutine(\''+h.sheetId+'\')">+ '+
        (h.time?'<span class="rt-chip-t">'+escH(cleanTime(h.time))+'</span> ':'')+escH(h.habit)+'</button>';
    }).join('')+'</div>';
}

/* Adding stamps the day you are VIEWING, not today. Add a habit
   while looking at 7 Sep and it joins on the 7th — the 6th and
   everything before it keep their original denominator. */
function addToRoutine(habitId){
  var from=selDate||isoToday(), id='ri'+Date.now();
  var order=itemsFor(activeRoutine).length;
  routineItems.push({sheetId:id,routine:activeRoutine,habitId:habitId,order:order,addedOn:from,removedOn:''});
  renderRoutine();
  var h=masterById(habitId)||{};
  if(from!==isoToday()){
    showToast('"'+(h.habit||'Habit')+'" added from '+fmtDayLabel(from).replace(/^Today \u00b7 /,'')+' onward.','success');
  }
  rtSync(postToSheet({sheet:'RoutineItems',sheetId:id,routine:activeRoutine,
    habitId:habitId,order:order,addedOn:from}));
}

/* Removing stamps a leave date rather than deleting the link */
function removeFromRoutine(memberId){
  var m=routineItems.find(function(x){ return x.sheetId===memberId; }); if(!m) return;
  var h=masterById(m.habitId)||{};
  var from=selDate||isoToday();
  var when = from===isoToday() ? 'today' : fmtDayLabel(from).replace(/^Today \u00b7 /,'');
  if(!confirm('Remove "'+(h.habit||'this habit')+'" from '+activeRoutine+' from '+when+' onward?\n\nEarlier days keep it in their record.')) return;
  // If it never ran before this day, drop the link entirely
  if(m.addedOn && m.addedOn>=from){
    routineItems=routineItems.filter(function(x){ return x.sheetId!==memberId; });
    renderRoutine();
    rtSync(postToSheet({sheet:'RoutineItems',action:'remove_item',sheetId:memberId,removedOn:m.addedOn}));
    return;
  }
  m.removedOn=from;
  renderRoutine();
  rtSync(postToSheet({sheet:'RoutineItems',action:'remove_item',sheetId:memberId,removedOn:from}));
}

/* ── Yes / No / untouched ────────────────────────────────
   Three states, not two. "No" is an explicit miss with a
   reason attached; untouched simply hasn't been answered.
   Only "yes" counts toward completion.

   routineLog  [iso][routine] = [habitId...]        answered yes
   routineMiss [iso][routine] = {habitId: reason}   answered no
──────────────────────────────────────────────────────── */
var routineMiss={};
var habitReasons=[];   // [{sheetId, habitId, reason}]

function missFor(routine,iso){ return (routineMiss[iso]&&routineMiss[iso][routine])||{}; }

function habitState(habitId,iso){
  var d=iso||selDate||isoToday();
  if(doneFor(activeRoutine,d).indexOf(habitId)>-1) return 'yes';
  if(Object.prototype.hasOwnProperty.call(missFor(activeRoutine,d),habitId)) return 'no';
  return '';
}

function reasonsFor(habitId){
  return habitReasons.filter(function(r){ return r.habitId===habitId; })
    .map(function(r){ return r.reason; });
}

/* The reason line shown beneath a habit answered "No" */
function reasonRowHTML(habitId){
  var d=selDate||isoToday();
  var cur=missFor(activeRoutine,d)[habitId]||'';
  var opts=reasonsFor(habitId);
  if(opts.indexOf(cur)===-1 && cur) opts=[cur].concat(opts);
  var sel='<select class="rsn-sel" onchange="pickReason(\''+habitId+'\',this)">'+
    '<option value=""'+(cur?'':' selected')+'>Why not?</option>'+
    opts.map(function(o){
      return '<option value="'+escH(o)+'"'+(o===cur?' selected':'')+'>'+escH(o)+'</option>';
    }).join('')+
    '<option value="__new">+ Add a new reason\u2026</option></select>';
  return '<div class="rsn"><span class="rsn-lbl">Reason</span>'+sel+'</div>';
}

function setHabitState(habitId,want){
  var d=selDate||isoToday();
  if(!routineLog[d]) routineLog[d]={};
  if(!routineLog[d][activeRoutine]) routineLog[d][activeRoutine]=[];
  if(!routineMiss[d]) routineMiss[d]={};
  if(!routineMiss[d][activeRoutine]) routineMiss[d][activeRoutine]={};

  var yesArr=routineLog[d][activeRoutine];
  var missMap=routineMiss[d][activeRoutine];
  var cur=habitState(habitId,d);

  // Tapping the active answer clears it back to unanswered
  var next = (cur===want) ? '' : want;

  var ix=yesArr.indexOf(habitId);
  if(ix>-1) yesArr.splice(ix,1);
  delete missMap[habitId];

  if(next==='yes') yesArr.push(habitId);
  if(next==='no')  missMap[habitId]='';

  renderRoutineRows();
  saveRoutineLog();
}

function pickReason(habitId,sel){
  var d=selDate||isoToday();
  var val=sel.value;

  if(val==='__new'){
    var r=prompt('New reason for this habit:');
    if(!r||!r.trim()){ renderRoutineRows(); return; }
    r=r.trim();
    if(reasonsFor(habitId).indexOf(r)===-1){
      var id='rs'+Date.now();
      habitReasons.push({sheetId:id,habitId:habitId,reason:r});
      postToSheet({sheet:'HabitReasons',sheetId:id,habitId:habitId,reason:r});
    }
    val=r;
  }

  if(!routineMiss[d]) routineMiss[d]={};
  if(!routineMiss[d][activeRoutine]) routineMiss[d][activeRoutine]={};
  routineMiss[d][activeRoutine][habitId]=val;
  renderRoutineRows();
  saveRoutineLog();
}

/* Redraw only the habit rows, leaving scroll position alone */
function renderRoutineRows(){
  try{ renderRoutineTyag(); }catch(e){}
  var box=document.getElementById('rt-items'); if(!box) return;
  var items=itemsFor(activeRoutine);
  if(!items.length){ renderRoutine(); return; }
  box.innerHTML=items.map(function(it,idx){
    var state=habitState(it.habitId,selDate);
    return '<div class="rt-row'+(state==='yes'?' done':'')+(state==='no'?' missed':'')+'" data-idx="'+idx+'">'+
      '<span class="rt-grip" onpointerdown="startRtDrag(event,'+idx+')" title="Drag to reorder">\u2630</span>'+
      '<div class="rt-time">'+escH(cleanTime(it.time)||'\u2014')+'</div>'+
      '<div class="rt-hab">'+escH(it.habit)+'</div>'+
      '<div class="rt-acts">'+
        '<button class="rt-mini del" onclick="removeFromRoutine(\''+it.memberId+'\')" title="Remove from this routine">\u00d7</button>'+
        '<div class="yn">'+
          '<button class="yn-b yes'+(state==='yes'?' on':'')+'" onclick="setHabitState(\''+it.habitId+'\',\'yes\')">Yes</button>'+
          '<button class="yn-b no'+(state==='no'?' on':'')+'" onclick="setHabitState(\''+it.habitId+'\',\'no\')">No</button>'+
        '</div>'+
      '</div>'+
      (state==='no' ? reasonRowHTML(it.habitId) : '')+
    '</div>';
  }).join('');
  refreshRoutineCounts();
}

/* Update the numbers around the list without rebuilding the list */
function refreshRoutineCounts(){
  var d=selDate||isoToday();
  var items=itemsFor(activeRoutine);
  var done=doneFor(activeRoutine,d);
  var hit=done.filter(function(x){ return items.some(function(i){ return i.habitId===x; }); }).length;

  var pr=document.getElementById('rt-progress');
  if(pr && items.length){
    var pct=Math.round(hit/items.length*100);
    var dayWord=d===isoToday()?'today':fmtDayLabel(d).replace(/^Today \u00b7 /,'');
    pr.innerHTML='<div class="prog-meta"><span>'+escH(activeRoutine)+' \u00b7 '+escH(dayWord)+'</span>'+
      '<span class="prog-ct">'+hit+'/'+items.length+'</span></div>'+
      '<div class="prog-track"><div class="prog-fill" style="width:'+pct+'%"></div></div>';
  }

  renderCalendar();          // rings only; scroll is gated by the flag
  renderRoutineHistory();
  renderHabitPerf();
  renderHabitPerf();
  if(window.updateSectionBadges) updateSectionBadges();
}

/* ── Routine log writes ──────────────────────────────────
   Each answer used to fire its own request carrying the whole
   day. Those complete out of order, so an earlier write could
   land after a later one and overwrite it — which is how a
   "Yes" or a reason went missing on refresh.

   Writes are now coalesced: rapid taps collapse into a single
   request holding the final state, and only one request per
   (date, routine) is ever in flight. If more answers arrive
   while one is flying, another write follows it rather than
   racing it.
──────────────────────────────────────────────────────── */
var _rlTimer=null, _rlInFlight=false, _rlAgain=false;

function saveRoutineLog(){
  clearTimeout(_rlTimer);
  var el=document.getElementById('rt-sync');
  if(el){ el.textContent='Saving\u2026'; el.className='sync-txt syncing'; }
  _rlTimer=setTimeout(flushRoutineLog,450);
}

async function flushRoutineLog(){
  if(_rlInFlight){ _rlAgain=true; return; }   // queue, never race
  _rlInFlight=true;

  var d=selDate||isoToday();
  var rt=activeRoutine;
  var p=d.split('-'), dd=new Date(+p[0],+p[1]-1,+p[2]);
  var mm=missFor(rt,d);
  var missStr=Object.keys(mm).map(function(k){ return k+'~~'+(mm[k]||''); }).join('||');

  var ok=await postToSheet({sheet:'RoutineLog',
    date:dd.toLocaleDateString('en-IN',{day:'2-digit',month:'short',year:'numeric'}),
    dateISO:d, routine:rt,
    done:doneFor(rt,d).join(','), missed:missStr});

  _rlInFlight=false;
  DIAG.rtSync = ok?'OK':'FAILED';

  var el=document.getElementById('rt-sync');
  if(el){ el.textContent=ok?'Saved to Sheet \u2713':'Sheet sync failed \u2014 tap a habit to retry';
          el.className='sync-txt '+(ok?'ok':'err'); }

  if(_rlAgain){ _rlAgain=false; flushRoutineLog(); }   // newer state pending
}

/* Don't let a pending write die with the page */
window.addEventListener('beforeunload',function(){
  if(_rlTimer){ clearTimeout(_rlTimer); flushRoutineLog(); }
});

function untickRoutine(){
  var d=selDate||isoToday();
  if(!doneFor(activeRoutine,d).length) return;
  var when=d===isoToday()?'today':fmtDayLabel(d).replace(/^Today \u00b7 /,'');
  if(!confirm('Untick every habit in '+activeRoutine+' for '+when+'?')) return;
  if(routineLog[d]) routineLog[d][activeRoutine]=[];
  renderRoutine(); saveRoutineLog();
}

/* Each day scored against the habits present ON THAT DAY */
/* ── Per-habit completion ────────────────────────────────
   Counts the days a habit was actually SCHEDULED — the day ran
   this routine, the habit had joined by then and had not yet
   left — and how many of those it was marked Yes on. Days before
   a habit joined never enter its denominator.
──────────────────────────────────────────────────────── */
function habitStats(habitId, windowDays){
  var today=isoToday(), sched=0, done=0, first='';
  var span = windowDays || 400;
  for(var i=0;i<span;i++){
    var d=new Date(); d.setDate(d.getDate()-i);
    var iso=isoDate(d);
    if(iso>today) continue;
    if(routineForDate(iso)!==activeRoutine) continue;
    var inRoutine=itemsOn(activeRoutine,iso).some(function(x){ return x.habitId===habitId; });
    if(!inRoutine) continue;
    sched++;
    if(!first||iso<first) first=iso;
    if(doneFor(activeRoutine,iso).indexOf(habitId)>-1) done++;
  }
  return {sched:sched, done:done, pct: sched?Math.round(done/sched*100):null, since:first};
}

function hpColor(pct){
  if(pct===null) return 'var(--text-3)';
  if(pct>=80) return 'var(--green)';
  if(pct>=50) return 'var(--teal)';
  if(pct>=25) return 'var(--gold)';
  return 'var(--rose)';
}

/* ═══════════════════════════════════════════════════
   HABIT TREND — one row per habit in the active routine:
   Today · Yesterday · a cell for each of the last 30 days · 30-day %.
   Same rules as Habit performance: a day counts only if the habit was in
   the routine that ran that day; an unanswered past day counts as not done.
   Tap Today / Yesterday to cycle Yes → No → blank.
═══════════════════════════════════════════════════ */
var HT_DAYS=30;
function htState(hid,iso){
  if(routineForDate(iso)!==activeRoutine) return 'off';
  if(!itemsOn(activeRoutine,iso).some(function(x){ return x.habitId===hid; })) return 'off';
  if(doneFor(activeRoutine,iso).indexOf(hid)>-1) return 'yes';
  if(Object.prototype.hasOwnProperty.call(missFor(activeRoutine,iso),hid)) return 'no';
  return iso<isoToday()?'skip':'open';
}
function htCycle(hid,iso){
  var cur=htState(hid,iso); if(cur==='off') return;
  var keep=selDate; selDate=iso;
  try{ setHabitState(hid, cur==='yes'?'no':cur==='no'?'no':'yes'); } finally { selDate=keep; }
  renderRoutineRows(); renderHabitPerf();
}
function htBtn(hid,iso,lbl){
  var s=htState(hid,iso), sym={yes:'✓',no:'✗',skip:'–',open:'',off:'·'}[s];
  var nice={yes:'done',no:'not done',skip:'not answered',open:'not answered yet',off:'not scheduled'}[s];
  if(s==='off') return '<span class="ht-tb off" title="Not in the routine that day">'+sym+'</span>';
  return '<button type="button" class="ht-tb '+s+'" onclick="htCycle(\''+hid+'\',\''+iso+'\')" aria-label="'+escH(lbl)+': '+nice+'. Tap to change.">'+sym+'</button>';
}
function renderHabitTrend(){
  var el=document.getElementById('ht-body'); if(!el) return;
  var t=isoToday(), y=foodShift(t,-1);
  var items=itemsOn(activeRoutine,t).slice().sort(function(a,b){ return timeToMin(a.time)-timeToMin(b.time)||a.order-b.order; });
  var badge=document.getElementById('badge-htrend');
  if(!items.length){ el.innerHTML='<div class="rt-empty">No habits in '+escH(activeRoutine||'this routine')+' yet.</div>'; if(badge) badge.textContent=''; return; }
  var days=[]; for(var i=HT_DAYS-1;i>=0;i--) days.push(foodShift(t,-i));
  var totD=0,totS=0;
  var rows=items.map(function(it){
    var st=days.map(function(d){ return htState(it.habitId,d); });
    var sched=st.filter(function(s){ return s!=='off'&&s!=='open'; }).length, done=st.filter(function(s){ return s==='yes'; }).length;
    totD+=done; totS+=sched;
    var pct=sched?Math.round(done/sched*100):null;
    var streak=0; for(var k=st.length-1;k>=0;k--){ if(st[k]==='yes') streak++; else if(st[k]==='off'||st[k]==='open') continue; else break; }
    var strip=st.map(function(s,k){
      return '<i class="ht-c '+s+(mrDow(days[k])===1?' mon':'')+'" title="'+fgFmt(days[k],{weekday:'short',day:'numeric',month:'short'})+': '+({yes:'done',no:'not done',skip:'not answered',open:'not answered yet',off:'not scheduled'})[s]+'"></i>';
    }).join('');
    return '<div class="ht-row">'+
      '<div class="ht-name">'+(it.time?'<span class="ht-t">'+escH(cleanTime(it.time))+'</span>':'')+'<span class="ht-h">'+escH(it.habit)+'</span>'+
        (streak>=2?'<span class="ht-streak" title="Current streak">🔥'+streak+'</span>':'')+'</div>'+
      '<div class="ht-td">'+htBtn(it.habitId,t,it.habit+' today')+'</div>'+
      '<div class="ht-yd">'+htBtn(it.habitId,y,it.habit+' yesterday')+'</div>'+
      '<div class="ht-strip" role="img" aria-label="'+escH(it.habit)+': done '+done+' of '+sched+' scheduled days in the last '+HT_DAYS+' days">'+strip+'</div>'+
      '<div class="ht-pct" style="color:'+hpColor(pct)+'">'+(pct==null?'–':pct+'%')+'</div></div>';
  }).join('');
  if(badge) badge.textContent=totS?Math.round(totD/totS*100)+'% · 30d':'';
  el.innerHTML='<div class="ht-row ht-head"><div>Habit</div><div class="ht-td">Today</div><div class="ht-yd">Yest.</div>'+
      '<div class="ht-strip-h"><span>'+fgFmt(days[0])+'</span><span>Last '+HT_DAYS+' days</span><span>Today</span></div><div class="ht-pct">30d</div></div>'+
    rows+
    '<div class="ht-key"><span><i class="ht-c yes"></i>Done</span><span><i class="ht-c no"></i>Not done</span><span><i class="ht-c skip"></i>Not answered</span><span><i class="ht-c off"></i>Not scheduled</span></div>';
}

function renderHabitPerf(){
  try{ renderHabitTrend(); }catch(e){}
  var el=document.getElementById('hp-list'); if(!el) return;
  var rn=document.getElementById('hp-routine');
  if(rn) rn.textContent=activeRoutine||'';

  var items=itemsOn(activeRoutine,isoToday());
  var noteEl=document.getElementById('hp-note');

  if(!items.length){
    el.innerHTML='<div class="rt-empty">No habits in '+escH(activeRoutine||'this routine')+' today.</div>';
    if(noteEl) noteEl.textContent='';
    return;
  }

  var rows=items.map(function(it){
    return {it:it, w:habitStats(it.habitId,7), a:habitStats(it.habitId)};
  });
  // Weakest over 7 days first — what needs attention surfaces at the top
  rows.sort(function(x,y){
    var a=x.w.pct===null?101:x.w.pct, b=y.w.pct===null?101:y.w.pct;
    if(a!==b) return a-b;
    return timeToMin(x.it.time)-timeToMin(y.it.time);
  });

  function cell(s){
    if(s.pct===null) return '<div class="hp-cell"><div class="hp-none">\u2013</div></div>';
    return '<div class="hp-cell">'+
      '<div class="hp-pct" style="color:'+hpColor(s.pct)+'">'+s.pct+'%</div>'+
      '<div class="hp-frac">'+s.done+'/'+s.sched+'</div></div>';
  }

  el.innerHTML=rows.map(function(r){
    var pct=r.a.pct===null?0:r.a.pct;
    return '<div class="hp-row">'+
      '<div class="hp-name">'+
        (r.it.time?'<div class="hp-t">'+escH(cleanTime(r.it.time))+'</div>':'')+
        '<div class="hp-h">'+escH(r.it.habit)+'</div>'+
        '<div class="hp-bar"><div class="hp-fill" style="width:'+pct+'%;background:'+hpColor(r.a.pct)+'"></div></div>'+
      '</div>'+
      cell(r.w)+cell(r.a)+
    '</div>';
  }).join('');

  var totD=0, totS=0;
  rows.forEach(function(r){ totD+=r.a.done; totS+=r.a.sched; });
  var worst=rows.filter(function(r){ return r.a.pct!==null; })[0];
  if(noteEl){
    noteEl.innerHTML = totS
      ? 'Across all habits: <strong style="color:var(--text-1)">'+Math.round(totD/totS*100)+'%</strong> ('+totD+'/'+totS+' scheduled). '+
        (worst&&worst.a.pct<60 ? 'Weakest right now: <strong style="color:var(--text-1)">'+escH(worst.it.habit)+'</strong>.' : '')
      : 'Nothing scheduled yet \u2014 stats appear once this routine has run for a day.';
  }

  var badge=document.getElementById('badge-habitperf');
  if(badge && totS){ badge.textContent=Math.round(totD/totS*100)+'%'; badge.style.display=''; }
}

function renderRoutineHistory(){
  var statsEl=document.getElementById('rt-stats');
  if(!statsEl) return;

  // 14-day rolling figures, each day scored against the habits
  // that were actually in the routine on that day
  var sum=0, fullDays=0, counted=0;
  for(var i=13;i>=0;i--){
    var dd=new Date(); dd.setDate(dd.getDate()-i);
    var iso=isoDate(dd);
    if(routineForDate(iso)!==activeRoutine) continue;
    var items=itemsOn(activeRoutine,iso);
    if(!items.length) continue;
    var ids=items.map(function(x){ return x.habitId; });
    var hit=doneFor(activeRoutine,iso).filter(function(x){ return ids.indexOf(x)>-1; }).length;
    sum+=Math.round(hit/items.length*100); counted++;
    if(hit===items.length) fullDays++;
  }

  var streak=0;
  for(var k=0;k<365;k++){
    var d2=new Date(); d2.setDate(d2.getDate()-k);
    var iso2=isoDate(d2);
    if(routineForDate(iso2)!==activeRoutine) continue;
    var it2=itemsOn(activeRoutine,iso2);
    if(!it2.length) continue;
    var ids2=it2.map(function(x){ return x.habitId; });
    var dn=doneFor(activeRoutine,iso2).filter(function(x){ return ids2.indexOf(x)>-1; });
    if(dn.length===it2.length) streak++;
    else if(k>0) break;
  }

  statsEl.innerHTML=
    '<div class="rt-stat"><div class="rt-stat-n" style="color:var(--green)">'+streak+'</div><div class="rt-stat-l">\ud83d\udd25 Day streak</div></div>'+
    '<div class="rt-stat"><div class="rt-stat-n">'+(counted?Math.round(sum/counted):0)+'%</div><div class="rt-stat-l">14-day average</div></div>'+
    '<div class="rt-stat"><div class="rt-stat-n" style="color:var(--teal)">'+fullDays+'</div><div class="rt-stat-l">Full days</div></div>';
}

/* ── Drag to reorder ────────────────────────────────────── */
var _rtDrag=null;

function startRtDrag(ev,idx){
  ev.preventDefault();
  var row=ev.target.closest('.rt-row'); if(!row) return;
  _rtDrag={from:idx,to:idx,moved:false};
  row.classList.add('dragging');
  try{ ev.target.setPointerCapture(ev.pointerId); }catch(e){}
  document.addEventListener('pointermove',onRtDragMove);
  document.addEventListener('pointerup',endRtDrag);
  document.addEventListener('pointercancel',endRtDrag);
}

function onRtDragMove(ev){
  if(!_rtDrag) return;
  var box=document.getElementById('rt-items'); if(!box) return;
  var rows=Array.prototype.slice.call(box.querySelectorAll('.rt-row'));
  rows.forEach(function(r){ r.classList.remove('drag-over','drag-over-below'); });
  var target=null, below=false;
  for(var i=0;i<rows.length;i++){
    var b=rows[i].getBoundingClientRect();
    if(ev.clientY>=b.top&&ev.clientY<=b.bottom){ target=i; below=ev.clientY>b.top+b.height/2; break; }
    if(i===rows.length-1&&ev.clientY>b.bottom){ target=i; below=true; }
    if(i===0&&ev.clientY<b.top){ target=0; below=false; }
  }
  if(target===null) return;
  var dest=below?target+1:target;
  if(dest>_rtDrag.from) dest--;
  dest=Math.max(0,Math.min(itemsFor(activeRoutine).length-1,dest));
  _rtDrag.to=dest; _rtDrag.moved=true;
  if(rows[target]&&target!==_rtDrag.from) rows[target].classList.add(below?'drag-over-below':'drag-over');
}

function endRtDrag(){
  document.removeEventListener('pointermove',onRtDragMove);
  document.removeEventListener('pointerup',endRtDrag);
  document.removeEventListener('pointercancel',endRtDrag);
  if(!_rtDrag) return;
  var d=_rtDrag; _rtDrag=null;
  var box=document.getElementById('rt-items');
  if(box) box.querySelectorAll('.rt-row').forEach(function(r){
    r.classList.remove('dragging','drag-over','drag-over-below'); });
  if(!d.moved||d.to===d.from){ renderRoutine(); return; }
  var list=itemsFor(activeRoutine);
  var moved=list.splice(d.from,1)[0];
  list.splice(d.to,0,moved);
  list.forEach(function(it,i){
    var m=routineItems.find(function(x){ return x.sheetId===it.memberId; });
    if(m) m.order=i;
  });
  renderRoutine();
  rtSync(postToSheet({sheet:'RoutineItems',action:'reorder',
    order:list.map(function(i){ return i.memberId; }).join(',')}))
    .then(function(ok){ if(ok) showToast('Order updated \u2713','success'); });
}

function rtSync(promise){
  var el=document.getElementById('rt-sync');
  if(el){ el.textContent='Syncing\u2026'; el.className='sync-txt syncing'; }
  return promise.then(function(ok){
    DIAG.rtSync=ok?'OK':'FAILED';
    if(el){ el.textContent=ok?'Saved to Sheet \u2713':'Sheet sync failed'; el.className='sync-txt '+(ok?'ok':'err'); }
    return ok;
  });
}

/* ── Sheet loaders ──────────────────────────────────────── */
function replaceHabitMasterFromSheet(rows){
  setTimeout(function(){ if(typeof renderTyag==='function'&&tyLoaded) renderTyag(); },0);
  habitMaster=rows.map(function(r){
    return {sheetId:r.sheetId||'',time:cleanTime(r.time||''),habit:r.habit||''};
  });
  renderMaster(); renderRoutine();
  if(typeof renderTimeGrid==='function') renderTimeGrid();
}

function replaceRoutineItemsFromSheet(rows){
  routineItems=rows.map(function(r){
    return {sheetId:r.sheetId||'',routine:r.routine||'',habitId:r.habitId||'',
      order:(r.order===null||r.order===undefined)?9999:Number(r.order),
      addedOn:r.addedOn||'',removedOn:r.removedOn||''};
  });
  renderRoutine();
}

function replaceRoutineDayFromSheet(rows){
  routineDay={};
  rows.forEach(function(r){ if(r.dateISO&&r.routine) routineDay[r.dateISO]=r.routine; });
  if(!selDate) selDate=isoToday();
  activeRoutine=routineForDate(selDate);
  _calNeedsScroll=true;
  renderRoutine();
}

function replaceRoutineLogFromSheet(rows){
  routineLog={}; routineMiss={};
  rows.forEach(function(r){
    if(!r.dateISO||!r.routine) return;

    var yes=String(r.done||'').split(',').map(function(s){ return s.trim(); }).filter(Boolean);
    var m={};
    String(r.missed||'').split('||').forEach(function(pair){
      if(!pair.trim()) return;
      var bits=pair.split('~~');
      if(bits[0]&&bits[0].trim()) m[bits[0].trim()]=(bits[1]||'').trim();
    });

    if(!routineLog[r.dateISO])  routineLog[r.dateISO]={};
    if(!routineMiss[r.dateISO]) routineMiss[r.dateISO]={};

    /* If the sheet holds more than one row for this day+routine
       (older versions could create duplicates), take the richer
       one rather than letting the last row blindly win — that is
       how answered habits disappeared on reload. */
    var prevYes=routineLog[r.dateISO][r.routine];
    var prevMiss=routineMiss[r.dateISO][r.routine];
    if(prevYes || prevMiss){
      var prevCount=(prevYes?prevYes.length:0)+(prevMiss?Object.keys(prevMiss).length:0);
      var newCount=yes.length+Object.keys(m).length;
      if(newCount<prevCount) return;   // keep the fuller record
    }

    routineLog[r.dateISO][r.routine]=yes;
    routineMiss[r.dateISO][r.routine]=m;
  });
}

function replaceHabitReasonsFromSheet(rows){
  habitReasons=rows.map(function(r){
    return {sheetId:r.sheetId||'',habitId:r.habitId||'',reason:r.reason||''};
  });
  renderRoutineRows();
}

async function fetchAllRoutines(){
  var d=await sheetFetch(WORKER_URL+'?action=getAllRoutineItems');
  if(d&&d.status==='ok'&&Array.isArray(d.routineItems)) replaceRoutineItemsFromSheet(d.routineItems);
}

/* Show the back-to-top control once the page is genuinely long */
window.addEventListener('scroll',function(){
  var b=document.getElementById('totop');
  if(b) b.classList.toggle('on', window.scrollY>600);
},{passive:true});

/* START */
init();
setInterval(function(){document.getElementById('time-now').textContent=new Date().toLocaleTimeString('en-IN',{hour:'2-digit',minute:'2-digit',hour12:true});},60000);


/* ═══════════════════════════════════════════════════
   TAB BADGES — a count on every tab, like Thoughts and Posts.
   List tabs show their total. Morning shows your rules; Routine shows
   what's still left to do today (0 when everything is done).
   Recounted whenever one of these sections redraws.
═══════════════════════════════════════════════════ */
function updateAllBadges(){
  try{
    setBadge('mor-badge',drShown().length);
    setBadge('mot-badge',motEntries.length);
    setBadge('grat-badge',gratEntries.length);
    setBadge('kun-badge',kunEntries.length);
    setBadge('gd-badge',guide.length);
    var today=isoToday(), rname=routineForDate(today), left=0;
    if(rname){
      var items=itemsOn(rname,today), done=doneFor(rname,today);
      left=items.filter(function(i){ return done.indexOf(i.habitId)===-1; }).length;
    }
    setBadge('rt-badge',left);
  }catch(e){ console.warn('[badges]',e); }
}
['renderMotivation','renderGratitude','renderKundali','renderGuide','renderDailyRules','renderRoutineRows','renderGlance']
  .forEach(function(n){
    var f=window[n]; if(typeof f!=='function') return;
    window[n]=function(){ var r=f.apply(this,arguments); updateAllBadges(); return r; };
  });


/* Keep the check-in and weekly review in step with what they read */
(function(){
  function after(n,fn){ var f=window[n]; if(typeof f!=='function') return; window[n]=function(){ var r=f.apply(this,arguments); try{ fn(); }catch(e){ console.warn(e); } return r; }; }
  after('renderDailyRules',function(){ renderCheckin(); });
  after('renderGlance',function(){ renderWeekly(); });
  after('replaceSituationsFromSheet',function(){ renderWeekly(); });
  after('replaceGuideFromSheet',function(){ renderSitMatch(); });
  document.addEventListener('keydown',function(e){ if(e.key==='Escape'){ var m=document.getElementById('set-modal'); if(m&&!m.hidden) closeSettings(); } });
})();


/* ═══════════════════════════════════════════════════
   ANNUAL GOALS (Thoughts page). Saved as JSON in Settings → annualGoals:
   [{id,n:name,cat,tgt:target,sd,ed:YYYY-MM-DD,st:status,pg:0-100,nt:notes}]
   S.no = position in the list. No personal data in this file: goals live
   only in the sheet.
   ═══════════════════════════════════════════════════ */
var AG_STATUS=[['ns','Not started','#8A8794'],['ip','In progress','#5B9BD5'],['dn','Done','#6BBF8E'],['pt','Partly done','#C9A84C'],['ms','Missed','#D9735B'],['dr','Dropped','#5C5A64']];
var AG_CATS=['Books','Hobbies','Discipline','Health','Finance','Travel','Study','Personal','Spiritual'];
var agEdit=null, agDraft=null, agFilter='all';
var agView=(function(){ try{ return localStorage.getItem('ag_view')==='month'?'month':'goals'; }catch(e){ return 'goals'; } })(), agMOpen=null, agMonthSel=null;
function agSeed(){ return []; }
function agGet(){
  var raw=appSettings.annualGoals;
  if(raw==null){ if(!stLoaded){ try{ raw=localStorage.getItem('ag_goals'); }catch(e){} } }
  if(raw==null) return stLoaded?agSeed():null;
  try{ var v=JSON.parse(raw); return Array.isArray(v)?v.filter(function(x){ return x&&x.n; }):[]; }catch(e){ return []; }
}
async function agStore(list,quiet){
  var old=appSettings.annualGoals, val=JSON.stringify(list);
  if(val.length>45000){ showToast('Too much text to save. Shorten some notes.','error'); return false; }
  appSettings.annualGoals=val; try{ localStorage.setItem('ag_goals',val); }catch(e){}
  if(quiet) agSoftRender(); else renderAGoals();
  var ok=await postToSheet({sheet:'Settings',name:'annualGoals',value:val});
  if(!ok){ appSettings.annualGoals=old; try{ if(old==null) localStorage.removeItem('ag_goals'); else localStorage.setItem('ag_goals',old); }catch(e){}
    renderAGoals(); showToast(LAST_SHEET_ERROR||'Couldn\u2019t save. Try again.','error'); }
  return ok;
}
function agSt(k){ return AG_STATUS.filter(function(s){ return s[0]===k; })[0]||AG_STATUS[0]; }
function agCats(v){ var c=AG_CATS.slice(); (v||[]).forEach(function(g){ if(g.cat&&c.indexOf(g.cat)===-1) c.push(g.cat); }); return c; }
function agTimeGone(g){
  var s=Date.parse(g.sd), e=Date.parse(g.ed), n=Date.now(); if(!(s&&e)||e<=s) return null;
  return Math.max(0,Math.min(100,Math.round((n-s)/(e-s)*100)));
}
function agFmt(d){ if(!d) return ''; var p=d.split('-'); if(p.length<3) return d; var M=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec']; return (+p[2])+' '+M[+p[1]-1]+' '+p[0].slice(2); }
function renderAGoals(){
  var box=document.getElementById('ag-body'); if(!box) return;
  var badge=document.getElementById('badge-agoals');
  var v=agGet();
  if(v==null){ box.innerHTML='<div class="fd-note">Loading\u2026</div>'; return; }
  var live=v.filter(function(g){ return g.st!=='dr'; });
  var done=v.filter(function(g){ return g.st==='dn'; }).length;
  var avg=live.length?Math.round(live.reduce(function(a,g){ return a+(+g.pg||0); },0)/live.length):0;
  if(badge) badge.textContent=v.length?(done+'/'+v.length+' done \u00b7 '+avg+'%'):'';
  var cats=[]; v.forEach(function(g){ if(g.cat&&cats.indexOf(g.cat)===-1) cats.push(g.cat); });
  if(agFilter!=='all'&&cats.indexOf(agFilter)===-1) agFilter='all';
  var vt='<div class="ag-vw" role="group" aria-label="View"><button type="button" class="'+(agView==='goals'?'on':'')+'" aria-pressed="'+(agView==='goals')+'" onclick="agSetView(\'goals\')">\uD83C\uDFAF Goals</button><button type="button" class="'+(agView==='month'?'on':'')+'" aria-pressed="'+(agView==='month')+'" onclick="agSetView(\'month\')">\uD83D\uDCC6 By month</button></div>';
  var head='<div class="ag-sum"><div class="ag-sum-n"><b>'+avg+'%</b><span>overall</span></div><div class="ag-sum-n"><b>'+done+'/'+v.length+'</b><span>done</span></div>'+
    '<button type="button" class="btn gold ag-add" onclick="agOpen(-1)">+ Add goal</button></div>';
  var chips=cats.length>1?'<div class="ag-chips" role="group" aria-label="Filter by category">'+['all'].concat(cats).map(function(c){
      return '<button type="button" class="ag-chip'+(agFilter===c?' on':'')+'" aria-pressed="'+(agFilter===c)+'" onclick="agFilter=\''+escH(c).replace(/'/g,"\\'")+'\';renderAGoals()">'+(c==='all'?'All':escH(c))+'</button>'; }).join('')+'</div>':'';
  var form=(agEdit===-1)?agFormHTML(v):'';
  var rows=v.map(function(g,i){
    if(agFilter!=='all'&&g.cat!==agFilter) return '';
    if(agEdit===i) return agFormHTML(v);
    var st=agSt(g.st), pg=Math.max(0,Math.min(100,+g.pg||0)), tg=agTimeGone(g);
    var dates=(g.sd||g.ed)?'<span>\uD83D\uDCC5 '+agFmt(g.sd)+(g.ed?' \u2013 '+agFmt(g.ed):'')+'</span>':'';
    return '<li class="ag-card'+(g.st==='dr'?' ag-dropped':'')+'" style="--sc:'+st[2]+'">'+
      '<div class="ag-row1"><span class="ag-no">'+(i+1)+'</span><div class="ag-main"><div class="ag-name">'+escH(g.n)+'</div>'+
        '<div class="ag-meta">'+(g.cat?'<span class="ag-cat">'+escH(g.cat)+'</span>':'')+'<span class="ag-st">'+st[1]+'</span></div></div></div>'+
      ((g.tgt||dates)?'<div class="ag-info">'+(g.tgt?'<span>\uD83C\uDFAF '+escH(g.tgt)+'</span>':'')+dates+'</div>':'')+
      '<div class="ag-bar" role="progressbar" aria-label="Progress" aria-valuemin="0" aria-valuemax="100" aria-valuenow="'+pg+'"><i style="width:'+pg+'%"></i>'+(tg!=null&&g.st!=='dn'&&g.st!=='dr'?'<b class="ag-tick" style="left:'+tg+'%" title="Time gone: '+tg+'%"></b>':'')+'</div>'+
      '<div class="ag-bar-l"><span>'+pg+'% done</span>'+(tg!=null&&g.st!=='dn'&&g.st!=='dr'?'<span>'+tg+'% of time gone</span>':'')+'</div>'+
      agStripHTML(g,i)+
      (g.nt?'<div class="ag-note">'+escH(g.nt).replace(/\n/g,'<br>')+'</div>':'')+
      '<div class="ag-acts"><button type="button" class="btn ag-pb" onclick="agBump('+i+',-10)" aria-label="Progress minus 10">\u221210%</button><button type="button" class="btn ag-pb" onclick="agBump('+i+',10)" aria-label="Progress plus 10">+10%</button>'+
        '<span class="ag-sp"></span><button type="button" class="btn" onclick="agOpen('+i+')">\u270e Edit</button><button type="button" class="btn ag-del" onclick="agDelete('+i+')" aria-label="Delete goal">\uD83D\uDDD1</button></div></li>';
  }).join('');
  var empty=!v.length?'<div class="fd-note">No goals yet. Tap <b>+ Add goal</b> to start.</div>':'';
  if(agView==='month'&&agEdit==null){ box.innerHTML=vt+head+chips+agMonthViewHTML(v); return; }
  box.innerHTML=vt+head+chips+form+(rows.replace(/\s/g,'')?'<ol class="ag-list">'+rows+'</ol>':'')+empty+
    (v.length?'<div class="ag-legend">The thin line on each bar shows how much of the goal\u2019s time has passed. If your progress is to the left of it, you\u2019re behind.</div>':'');
}
function agFormHTML(v){
  var g=agDraft||{}, cats=agCats(v), isNew=agEdit===-1, pg=+g.pg||0;
  var catOpts=cats.map(function(c){ return '<option'+(g.cat===c?' selected':'')+'>'+escH(c)+'</option>'; }).join('');
  return '<div class="ag-form" id="ag-form">'+
    '<div class="ag-ft">'+(isNew?'New goal':'Edit goal '+(agEdit+1))+'</div>'+
    '<label class="sfl" for="ag-n">Goal</label><input class="sin" id="ag-n" maxlength="200" value="'+escH(g.n||'')+'" placeholder="e.g. Read 12 books">'+
    '<label class="sfl" for="ag-cat">Category</label><select class="sin" id="ag-cat" onchange="agCatPick(this)">'+(g.cat?'':'<option value="" selected disabled>Choose\u2026</option>')+catOpts+'<option value="__new">+ New category\u2026</option></select>'+
    '<input class="sin" id="ag-cat-new" maxlength="40" placeholder="New category name" hidden>'+
    '<label class="sfl" for="ag-tgt">Target</label><input class="sin" id="ag-tgt" maxlength="200" value="'+escH(g.tgt||'')+'" placeholder="e.g. 12 books, 75% of days, 5 km">'+
    '<div class="ag-2"><div><label class="sfl" for="ag-sd">Start date</label><input class="sin" type="date" id="ag-sd" value="'+escH(g.sd||'')+'"></div>'+
      '<div><label class="sfl" for="ag-ed">End date</label><input class="sin" type="date" id="ag-ed" value="'+escH(g.ed||'')+'"></div></div>'+
    '<label class="sfl" for="ag-pg">Progress: <b id="ag-pg-v">'+pg+'%</b></label><input type="range" id="ag-pg" class="ag-range" min="0" max="100" step="5" value="'+pg+'" oninput="document.getElementById(\'ag-pg-v\').textContent=this.value+\'%\'">'+
    '<label class="sfl" for="ag-st">Final status</label><select class="sin" id="ag-st">'+AG_STATUS.map(function(s){ return '<option value="'+s[0]+'"'+((g.st||'ns')===s[0]?' selected':'')+'>'+s[1]+'</option>'; }).join('')+'</select>'+
    '<label class="sfl" for="ag-nt">Notes <span style="color:var(--text-3);font-weight:400">(optional)</span></label><textarea class="sin" id="ag-nt" rows="2" maxlength="1000" placeholder="Steps, conditions, how you\u2019ll measure it\u2026">'+escH(g.nt||'')+'</textarea>'+
    '<div class="sit-foot"><button type="button" class="btn" onclick="agCancel()">Cancel</button><button type="button" class="btn gold" onclick="agSave()">Save goal</button></div></div>';
}
function agCatPick(sel){ var n=document.getElementById('ag-cat-new'); if(!n) return; n.hidden=sel.value!=='__new'; if(!n.hidden) n.focus(); }
function agOpen(i){
  var v=agGet()||[]; agEdit=i;
  agDraft=i===-1?{n:'',cat:agFilter!=='all'?agFilter:'',tgt:'',sd:new Date().getFullYear()+'-01-01',ed:new Date().getFullYear()+'-12-31',st:'ns',pg:0,nt:''}:JSON.parse(JSON.stringify(v[i]));
  if(i===-1){ var y=new Date(); if(y.getMonth()===11){ agDraft.sd=(y.getFullYear()+1)+'-01-01'; agDraft.ed=(y.getFullYear()+1)+'-12-31'; } }
  renderAGoals(); var f=document.getElementById('ag-form'); if(f){ f.scrollIntoView({block:'nearest',behavior:'smooth'}); var n=document.getElementById('ag-n'); if(n) n.focus({preventScroll:true}); }
}
function agCancel(){ agEdit=null; agDraft=null; renderAGoals(); }
async function agSave(){
  function val(id){ var e=document.getElementById(id); return e?e.value.trim():''; }
  var n=val('ag-n'); if(!n){ showToast('Add a goal name.','error'); document.getElementById('ag-n').focus(); return; }
  var cat=val('ag-cat'); if(cat==='__new'){ cat=val('ag-cat-new'); if(!cat){ showToast('Type the new category name.','error'); document.getElementById('ag-cat-new').focus(); return; } }
  var sd=val('ag-sd'), ed=val('ag-ed'); if(sd&&ed&&ed<sd){ showToast('End date is before the start date.','error'); return; }
  var g={id:(agDraft&&agDraft.id)||('ag'+Date.now()),n:n,cat:cat,tgt:val('ag-tgt'),sd:sd,ed:ed,st:val('ag-st')||'ns',pg:Math.max(0,Math.min(100,parseInt(val('ag-pg'),10)||0)),nt:val('ag-nt')};
  if(g.st==='dn'&&g.pg<100) g.pg=100;
  if(agDraft&&agDraft.mm) g.mm=agDraft.mm;
  var v=(agGet()||[]).slice(); if(agEdit===-1) v.push(g); else v[agEdit]=g;
  agEdit=null; agDraft=null;
  if(await agStore(v)) showToast('Goal saved','success');
}
async function agBump(i,d){
  var v=(agGet()||[]).slice(), g=Object.assign({},v[i]); if(!g) return;
  g.pg=Math.max(0,Math.min(100,(+g.pg||0)+d));
  if(g.pg>0&&g.st==='ns') g.st='ip';
  if(g.pg===100&&g.st==='ip') g.st='dn';
  if(g.pg<100&&g.st==='dn') g.st='ip';
  v[i]=g; await agStore(v);
}
async function agDelete(i){
  var v=(agGet()||[]).slice(); if(!v[i]) return;
  if(!confirm('Delete the goal \u201c'+v[i].n+'\u201d?')) return;
  v.splice(i,1); if(agEdit!=null) { agEdit=null; agDraft=null; }
  if(await agStore(v)) showToast('Goal deleted','success');
}


/* My 5 themes (Morning). Text lives in Settings → myThemes, never in this file:
   {m:motto, t:[{e:emoji,t:title,s:motto,b:[bullets; **bold** allowed]}]} */
function renderThemes(){
  var box=document.getElementById('thm-box'); if(!box) return;
  var raw=appSettings.myThemes; if(raw==null&&!stLoaded){ try{ raw=localStorage.getItem('my_themes'); }catch(e){} }
  var d=null; try{ d=raw?JSON.parse(raw):null; }catch(e){}
  if(!d||!Array.isArray(d.t)||!d.t.length){ box.hidden=true; return; }
  function rich(s){ return escH(s||'').replace(/\*\*(.+?)\*\*/g,'<b>$1</b>'); }
  var open={}; box.querySelectorAll('.thm-i').forEach(function(x,i){ if(x.open) open[i]=1; });
  document.getElementById('thm-motto').innerHTML=rich(d.m);
  document.getElementById('thm-title').innerHTML='\uD83C\uDFAF My '+d.t.length+' themes';
  document.getElementById('thm-list').innerHTML=d.t.map(function(x,i){
    return '<details class="thm-i"'+(open[i]?' open':'')+'><summary><span class="thm-n">'+(i+1)+'</span><span class="thm-e" aria-hidden="true">'+escH(x.e||'')+'</span><span class="thm-t">'+escH(x.t||'')+(x.s?'<small>'+escH(x.s)+'</small>':'')+'</span></summary>'+
      '<ul>'+(x.b||[]).map(function(b){ return '<li>'+rich(b)+'</li>'; }).join('')+'</ul></details>'; }).join('');
  box.hidden=false;
}
try{ renderThemes(); }catch(e){}

/* ── Annual goals: month-by-month tracker. Each goal keeps g.mm = {"2027-03":{s:'y'|'p'|'n', n:'note'}} ── */
var AG_MS={y:['On track','#6BBF8E','\u2713'],p:['Partly','#C9A84C','\u00BD'],n:['Missed','#D9735B','\u2717']};
var AG_MN=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
function agYM(d){ return d.getFullYear()+'-'+('0'+(d.getMonth()+1)).slice(-2); }
function agMonths(g){
  var y=new Date().getFullYear(), s=(g.sd||y+'-01-01').slice(0,7), e=(g.ed||y+'-12-31').slice(0,7), out=[];
  if(e<s) e=s; var Y=+s.slice(0,4), M=+s.slice(5,7);
  while(out.length<24){ var k=Y+'-'+('0'+M).slice(-2); out.push(k); if(k>=e) break; M++; if(M>12){ M=1; Y++; } }
  return out;
}
function agMLabel(ym){ return AG_MN[+ym.slice(5,7)-1]+' '+ym.slice(0,4); }
function agStripHTML(g,i){
  var ms=agMonths(g), now=agYM(new Date()), mm=g.mm||{};
  var past=ms.filter(function(k){ return k<=now; }).length, ok=ms.filter(function(k){ return mm[k]&&mm[k].s==='y'; }).length;
  var cols=Math.min(ms.length,12);
  var cells=ms.map(function(k){ var r=mm[k]||{}, st=AG_MS[r.s], fut=k>now, on=agMOpen&&agMOpen.i===i&&agMOpen.ym===k;
    return '<button type="button" class="ag-m'+(st?' ag-m-'+r.s:'')+(fut?' ag-m-fut':'')+(k===now?' ag-m-now':'')+(on?' ag-m-on':'')+(r.n?' ag-m-nt':'')+'" aria-label="'+agMLabel(k)+': '+(st?st[0]:'not marked')+(r.t||r.a?', '+escH((r.a||'0')+' of '+(r.t||'?')):'')+(r.n?', has a note':'')+'" aria-expanded="'+on+'" onclick="agMToggle('+i+',\''+k+'\')"><span>'+AG_MN[+k.slice(5,7)-1].charAt(0)+'</span></button>'; }).join('');
  var ed='';
  if(agMOpen&&agMOpen.i===i){ var k=agMOpen.ym, r=mm[k]||{};
    ed='<div class="ag-me"><div class="ag-me-t">'+agMLabel(k)+'</div><div class="ag-me-b">'+['y','p','n'].map(function(s){ return '<button type="button" class="btn ag-ms ag-ms-'+s+(r.s===s?' on':'')+'" aria-pressed="'+(r.s===s)+'" onclick="agMSet('+i+',\''+k+'\',\''+s+'\')">'+AG_MS[s][2]+' '+AG_MS[s][0]+'</button>'; }).join('')+
      (r.s||r.n?'<button type="button" class="btn ag-ms" onclick="agMSet('+i+',\''+k+'\',\'\',1)">Clear</button>':'')+'</div>'+
      agMTAHTML(i,k,r,false)+
      '<div class="ag-me-n"><input class="sin" id="ag-mn-'+i+'" maxlength="300" value="'+escH(r.n||'')+'" placeholder="What happened this month? (optional)" onkeydown="if(event.key===\'Enter\')agMNote('+i+',\''+k+'\')"><button type="button" class="btn gold" onclick="agMNote('+i+',\''+k+'\')">Save</button></div>'+
      '<button type="button" class="ag-me-x" onclick="agMOpen=null;renderAGoals()">Close</button></div>';
  }
  return '<div class="ag-mm"><div class="ag-mm-l"><span>\uD83D\uDCC6 Monthly</span><span>'+ok+'/'+past+' months on track</span></div>'+
    '<div class="ag-mm-g" style="grid-template-columns:repeat('+cols+',1fr)">'+cells+'</div>'+ed+'</div>';
}
function agMToggle(i,ym){ agMOpen=(agMOpen&&agMOpen.i===i&&agMOpen.ym===ym)?null:{i:i,ym:ym}; renderAGoals(); }
async function agMWrite(i,ym,fn,quiet){
  var v=(agGet()||[]).slice(); if(!v[i]) return; var g=Object.assign({},v[i]); g.mm=Object.assign({},g.mm||{});
  var r=Object.assign({},g.mm[ym]||{}); fn(r); if(!r.s&&!r.n&&!r.t&&!r.a) delete g.mm[ym]; else g.mm[ym]=r;
  if(!Object.keys(g.mm).length) delete g.mm;
  if(g.st==='ns'&&r.s) g.st='ip';
  v[i]=g; return agStore(v,quiet);
}
function agMSet(i,ym,s,clear){
  var inp=document.getElementById('ag-mn-'+i), note=inp?inp.value.trim():null, ta=agMReadTA(i);
  agMWrite(i,ym,function(r){ if(clear){ delete r.s; delete r.n; delete r.t; delete r.a; return; } if(r.s===s) delete r.s; else r.s=s;
    if(note!=null){ if(note) r.n=note; else delete r.n; } if(ta){ agMPutTA(r,ta,false); } });
}
async function agMNote(i,ym){
  var inp=document.getElementById('ag-mn-'+i); if(!inp) return; var note=inp.value.trim(), ta=agMReadTA(i);
  if(await agMWrite(i,ym,function(r){ if(note) r.n=note; else delete r.n; if(ta) agMPutTA(r,ta,true); })) showToast('Saved','success');
}
function agSetView(x){ agView=x; agMOpen=null; try{ localStorage.setItem('ag_view',x); }catch(e){} renderAGoals(); }
function agMonthViewHTML(v){
  var now=agYM(new Date()), all=[];
  v.forEach(function(g){ agMonths(g).forEach(function(k){ if(all.indexOf(k)===-1) all.push(k); }); }); all.sort();
  if(!all.length) return '<div class="fd-note">No goals yet.</div>';
  if(!agMonthSel||all.indexOf(agMonthSel)===-1) agMonthSel=all.indexOf(now)>-1?now:(now<all[0]?all[0]:all[all.length-1]);
  var ix=all.indexOf(agMonthSel), k=agMonthSel;
  var nav='<div class="ag-mnav"><button type="button" class="btn" '+(ix<=0?'disabled':'')+' onclick="agMonthSel=\''+(all[ix-1]||'')+'\';renderAGoals()" aria-label="Previous month">\u2039</button>'+
    '<div class="ag-mnav-t">'+agMLabel(k)+(k===now?' <span>this month</span>':'')+'</div>'+
    '<button type="button" class="btn" '+(ix>=all.length-1?'disabled':'')+' onclick="agMonthSel=\''+(all[ix+1]||'')+'\';renderAGoals()" aria-label="Next month">\u203A</button></div>';
  var cnt={y:0,p:0,n:0}, tot=0;
  var rows=v.map(function(g,i){
    if(agFilter!=='all'&&g.cat!==agFilter) return '';
    if(agMonths(g).indexOf(k)===-1||g.st==='dr') return '';
    tot++; var r=(g.mm||{})[k]||{}; if(r.s) cnt[r.s]++;
    return '<li class="ag-mr"><div class="ag-mr-h"><span class="ag-no">'+(i+1)+'</span><div class="ag-mr-n">'+escH(g.n)+(g.tgt?'<small>\uD83C\uDFAF '+escH(g.tgt)+'</small>':'')+'</div></div>'+agMTAHTML(i,k,r,true)+
      '<div class="ag-me-b">'+['y','p','n'].map(function(s){ return '<button type="button" class="btn ag-ms ag-ms-'+s+(r.s===s?' on':'')+'" aria-pressed="'+(r.s===s)+'" onclick="agMTap('+i+',\''+k+'\',\''+s+'\')">'+AG_MS[s][2]+' '+AG_MS[s][0]+'</button>'; }).join('')+'</div>'+
      '<input class="sin ag-mr-in" maxlength="300" value="'+escH(r.n||'')+'" placeholder="Note for '+AG_MN[+k.slice(5,7)-1]+' (optional)" aria-label="Note for '+escH(g.n)+'" onchange="var t=this.value.trim();agMWrite('+i+',\''+k+'\',function(x){ if(t) x.n=t; else delete x.n; },true)"></li>';
  }).join('');
  var sum='<div class="ag-msum"><span class="ag-ms-y">\u2713 '+cnt.y+' on track</span><span class="ag-ms-p">\u00BD '+cnt.p+' partly</span><span class="ag-ms-n">\u2717 '+cnt.n+' missed</span><span>'+(tot-cnt.y-cnt.p-cnt.n)+' not marked</span></div>';
  return nav+sum+(rows?'<ol class="ag-list">'+rows+'</ol>':'<div class="fd-note">No goals run in this month.</div>');
}

/* ── Monthly target + actual (mm[ym].t / .a, free text). If both start with a number,
   show % and set the month's status by itself: actual ≥ target → on track, some → partly, 0 → missed. ── */
function agNum(s){ var m=String(s==null?'':s).replace(/,/g,'').match(/-?\d+(\.\d+)?/); return m?parseFloat(m[0]):null; }
function agMPct(r){ var t=agNum(r.t), a=agNum(r.a); if(t==null||a==null||t<=0) return null; return Math.round(a/t*100); }
function agMReadTA(i){ var t=document.getElementById('ag-mt-'+i), a=document.getElementById('ag-ma-'+i); return (t&&a)?{t:t.value.trim(),a:a.value.trim()}:null; }
function agMPutTA(r,ta,auto){
  if(ta.t) r.t=ta.t; else delete r.t; if(ta.a) r.a=ta.a; else delete r.a;
  if(auto){ var p=agMPct(r); if(p!=null) r.s=p>=100?'y':(p>0?'p':'n'); }
}
var agLastAuto=null;
function agMSaveTA(i,ym){ var ta=agMReadTA(i); if(!ta) return; agMWrite(i,ym,function(r){ agMPutTA(r,ta,true); if(r.s) agLastAuto={i:i,ym:ym,s:r.s,at:Date.now()}; },true); }
function agMTap(i,ym,s){
  /* a tap right after typing may land just after the auto status was set: then keep it on instead of switching it off */
  var fresh=agLastAuto&&agLastAuto.i===i&&agLastAuto.ym===ym&&agLastAuto.s===s&&Date.now()-agLastAuto.at<1500; agLastAuto=null;
  var ta=agMReadTA(i);
  agMWrite(i,ym,function(x){ if(ta) agMPutTA(x,ta,false); if(x.s===s&&!fresh) delete x.s; else x.s=s; });
}
function agMTAHTML(i,k,r,live){
  var p=agMPct(r), mon=AG_MN[+k.slice(5,7)-1];
  var ch=live?' onchange="agMSaveTA('+i+',\''+k+'\')"':'';
  var bar=(r.t||r.a)?'<div class="ag-ta-p">'+(p!=null?'<div class="ag-ta-bar"><i style="width:'+Math.min(100,p)+'%;background:'+(p>=100?'#6BBF8E':p>0?'#C9A84C':'#D9735B')+'"></i></div><span>'+p+'%</span>':'<span>Actual: '+escH(r.a||'\u2013')+' \u00b7 Target: '+escH(r.t||'\u2013')+'</span>')+'</div>':'';
  return '<div class="ag-ta"><div><label class="sfl" for="ag-mt-'+i+'">'+mon+' target</label><input class="sin" id="ag-mt-'+i+'" maxlength="120" value="'+escH(r.t||'')+'" placeholder="e.g. 4"'+ch+'></div>'+
    '<div><label class="sfl" for="ag-ma-'+i+'">Actual</label><input class="sin" id="ag-ma-'+i+'" maxlength="120" value="'+escH(r.a||'')+'" placeholder="e.g. 3"'+ch+'></div></div>'+bar;
}
var agSoftT=null;
function agSoftRender(ev){
  clearTimeout(agSoftT);
  /* wait while typing in the goals box; after leaving a box, wait a moment so a tap on a button still lands */
  agSoftT=setTimeout(function(){
    var box=document.getElementById('ag-body'), a=document.activeElement;
    if(box&&a&&box.contains(a)&&(a.tagName==='INPUT'||a.tagName==='TEXTAREA')){ a.addEventListener('blur',agSoftRender,{once:true}); return; }
    renderAGoals();
  },ev&&ev.type==='blur'?350:0);
}
