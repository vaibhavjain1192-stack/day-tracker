/* Morning Dashboard app. Linked from index.html; bump ?v= there when this changes. */
'use strict';
window.APP_VER='20261218';   // must match the ?v= in index.html (checked there)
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
  if(tab==='personal'){ renderMyThoughts(); renderMasterList(); }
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
    sheet:'Gratitud