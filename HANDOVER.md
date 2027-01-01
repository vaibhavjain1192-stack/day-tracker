# Morning Dashboard — handover

Paste this file plus `index.html`, `app.js`, `styles.css` and `Code.gs` into a new chat to continue.

---

## Deployment

| Piece | Where |
|---|---|
| Frontend | GitHub Pages at `vaibhavjain1192-stack.github.io/day-tracker/`: `index.html` (markup), `app.js` (logic), `styles.css`, plus `manifest.webmanifest`, `sw.js`, `icon-192.png`, `icon-512.png`, `icon-maskable.png` |
| Backend | Google Apps Script web app, URL unchanged across deploys |
| CORS proxy | Cloudflare Worker `muddy-shadow-1aa7.vaibhavjain-1192.workers.dev` |
| Data | One Google Sheet, id `1m3PzwLcxgxUOdlt7QODzSKciLDocs5QvGSp24VGw0yo` |

**Files are versioned:** `index.html` loads `app.js?v=…` and `styles.css?v=…`. **Bump the `?v=` in index.html whenever app.js or styles.css changes**, so browsers fetch the new copy.

**Deploy order matters: Apps Script first, then the HTML.** The page calls actions that must already exist server-side. Apps Script: paste `Code.gs` → Save → Deploy → Manage deployments → ✏️ → New version → Deploy.

---

## Guide — done (stars in Sheet + new UI)

**Stars live in the Sheet.** `toggleGdStar(id)` flips `g.starred` at once and POSTs
`{sheet:'Guide', action:'star_guide', sheetId, starred:'yes'|'no'}`; if the write fails the star flips back and a toast says so.
`replaceGuideFromSheet` carries `starred` through (a star write still in flight wins over a stale read).

**One-time migration.** `migrateLegacyGdStars()` runs after the first Sheet load: any ids in the old
`localStorage.guide_stars` key are starred in the Sheet, then the key is deleted. If any write fails the key is kept and it retries next load.

**Guide UI.** Sticky search bar (`/` focuses it, Esc clears). Every word must match, in any field; if no entry has all words it falls back to any word and says so.
Matches are highlighted, and entries whose match is only in Why/Reading open themselves. Category chips show counts for the current search; a planet filter row;
Expand all / Collapse all; empty states with a reset button; Today's reminder opens its entry.

**Emotion groups collapse.** Each category is a clickable header (name, count, stars, planets). Closed by default;
open state saved in localStorage `gd_groups_open` (display preference). While searching/filtering, groups with results open automatically.
Expand all / Collapse all now covers groups and entry details.

**Duplicates.** Cause found: the Import button showed while the Guide was still loading (empty list), so an import could re-run
and add copies — the Sheet gained 7 extra copies of the first 7 Anger rows. Now: `gdLoaded` hides Import until the Sheet answers;
`importGuide` skips any situation already present; `replaceGuideFromSheet` hides rows with the same situation + action
(keeping the earliest, carrying over a star) and a banner offers "Remove duplicates from Sheet" (delete_guide per extra row). Open state is `gdOpen` (a Set). Add form is a collapsible `<details>`. CSV export includes Starred.

---

## Access key (security)

Script Property `DASH_KEY` (Apps Script → Project Settings → Script Properties). When set, `doGet` (any `action`) and
`doPost` refuse requests without it → `{status:'locked'}`; the bare health check still answers. The key is stored per
device in localStorage `dash_key`; `withKey()` appends it to every Worker GET and `postToSheet` puts it in the payload
(Code.gs deletes it before writing). A `locked` reply opens Settings in key-entry mode and skips the fallback loader.
`getCore` returns `keySet` (false → red warning on Morning until a key is set) and `lastBackup`.
Locked replies carry `reason`: **missing** (no key reached Apps Script, i.e. the Cloudflare Worker isn't forwarding
`url.search` / the POST body) or **mismatch**. Keys are compared after `normKey` (trim, strip wrapping quotes, collapse
spaces); capitals still matter. Settings → Save tests the key with `getAllDayLog` first and only stores + reloads on
`ok`, so a wrong key can't cause a reload loop; otherwise it explains which case it is (with Worker fix steps).

## Settings (⚙ in the header)

Key entry/forget + setup steps; Reminders (downloads an .ics with three daily repeating events + alerts: open dashboard,
evening check-in, phone away; times kept in localStorage `rem_times`); Install on phone (manifest + `sw.js`,
network-first so updates show immediately; Sheet requests never cached); Backups status.

## Backups (Code.gs)

`setupMonthlyBackup()` — run once from the editor; creates a monthly trigger for `backupNow()` (copies the Sheet into
Drive folder "Morning Dashboard backups", keeps 12) and saves the first copy. Needs Drive permission when first run.

## Tyag (Routine tab, under Habit focus)

Loaded in `getCore` as `tyag` (older Code.gs → deploy note). Status is never stored by hand: `tyStatus` =
Broken (Broken On set) · Yet to start (no start, or start in the future) · Completed (End Date < today) · WIP.
The Sheet's Status column (H) is the same rule as an R1C1 formula (`TYAG_STATUS_R1C1`), set on every add/update.
`tyEnd` is inclusive: 30 days from 1 Oct ends 30 Oct; 1 month from 1 Oct ends 31 Oct; 31 Jan + 1 month ends 28 Feb;
Lifelong has no end. Rows: Mark broken (date, default today, ≥ start, ≤ today), Start today (Yet to start),
↺ Start again (Broken → a new row from today; the broken attempt stays as a record), inline edit of every field incl.
Broken On (clear it to un-break), delete. Filter chips by status; sorted WIP, Yet to start, Broken, Completed.
"From your routine" chips = master-list habits whose time is "Tyag" not yet on the list.

## Habit focus (Morning card + Routine tab section, first on Routine)

One habit **Building** at a time; **Keeping** = graduated/already automatic; **Waiting** = queue for later.
`fcStats` judges the last 30 complete days since `startedOn` (today counts once marked; unmarked = miss):
graduation unlocks at ≥30 days judged, ≥90% Yes, and no two misses in a row, then a confirm ("feels automatic?").
Morning card: Done today / Not today, "never miss twice" warning when yesterday wasn't done, progress + criteria,
Next up. Routine section: the Waiting list is collapsible (closed by default, localStorage `fc_wait_open`; forced open
while nothing is Building so "Start building" stays reachable), 30-day strip, Graduate (locked until ready), Make it smaller (rename), Set aside (back to
top of waiting), waiting list with ↑↓ and Start building (only when nothing is building), Keeping with "Slipping?"
(back to top of waiting). First run: `startFocusSetup` sorts candidates from Habits I'm following, the routine
master list and food habits, plus the suggested first habit, into the three lists (`bulk_add`).
**Keeping is tracked too** (section order: Building → Keeping → Waiting). Each kept habit has Done / Not today
(`setFocusMark`, same HabitFocusLog sheet), a 7-day strip and "x of last 7 days"; `fcKeepStats` flags it as slipping
when it has ever been tracked and was done on < 60% of the last ≥5 complete days. The Morning card shows kept habits
as tap-to-tick chips (`tickKeeping`), with a red outline when slipping.
**Start fresh / earlier days.** `fcStartOf(x)` = when tracking counts from (Building: `startedOn`; Keeping: later of
`graduatedOn` and `startedOn`). "↺ Restart from today" (per habit) and "↺ Start all fresh from today" set `startedOn`
to today; older HabitFocusLog rows stay but no longer count (stats, streaks, slipping all start at `fcStartOf`).
The section has a day picker (`fcDay`, ‹ › and Back to today; earliest = the oldest tracking start, max 90 days back):
Done / Not done there apply to that day (`markOnDay` → `setFocusMark(id, ans, sel, day)`), and every square in a
habit's strip is a button that jumps to its day. Days before a habit's start can't be marked. Morning card = today only.
`fcNudge`: adding to Habits I'm following or food habits while something is Building offers the waiting list instead.

## Small learnings — real-life example

Optional **Example** field (Motivation sheet column H, added to old sheets automatically) in the add form and edit
pop-up; shown as "From my life" on cards and in the feed's learning card; searchable. `edit_motivation` only changes
column H when the request includes `example`, so pinning (which doesn't send it) never erases an example.

## Evening check-in + sleep (Morning)

Sleep row under the quote: "Last night slept at / woke at" → `DayLog` (date = the morning). Check-in under the rules:
each rule → Followed / Slipped / Didn't come up (`RuleCheck`; tap again clears) + one-line note. Before 6 PM it's a
one-line prompt ("Open now", "Check in for yesterday" before 2 PM if yesterday is empty). Writes go through
`queueSave(key,payload)`: one write per key in flight, newest state last. Sleep/wake are **shown only as the Sheet holds them**: `slSave` marks the typed time pending, saves, then re-reads
`getAllDayLog`; "Saved to Sheet ✓" only if the Sheet copy matches, otherwise the box reverts and says "Not saved".
**Cross-device:** on `visibilitychange` (tab shown again, >60s since last sync, or the date changed) `refreshDayData`
re-reads `getAllDayLog` + `getAllRuleChecks`, skipping the update if you're typing in a sleep/note field.

## Weekly review (Morning, after the glance tiles)

Mon–Sun with ‹ ›. Last week's "do differently" answer at the top; Routine %, Food %, Rules followed %, situations
logged, average bedtime; rules sorted by most slipped; sleep summary; **last-30-days comparison of days after
bedtime ≤ 11 PM vs later** (routine %, food %, rule slips/day; shown once there are ≥3 of each); the week's answer
saved to `DayLog.weekNote` on the Monday. Re-renders after renderGlance, situations load, and check-in changes.

## Morning layout

Header (⚙) → key warning → quote → sleep → rules → evening check-in → feed (all six cards always shown, full text,
no clamping) → calm → Situations box → glance → Weekly review → Habits → Checklist → **Library**
(My trackers, Situation plans, Five pillars, Anchor intentions; closed by default).
Situations tab: as you type "What happened?", `renderSitMatch` shows your matching rule, plan and Guide entry (via `ptTheme`).

## Daily rules: choosing what shows

`DailyRules` column **F = Show** (yes/no; blank reads yes, added to older sheets automatically). "Choose" opens a
checkbox list (`chooseRules` / `saveRuleChoice`, saved with the normal `replace_all`); the Morning list, the evening
check-in and the Morning tab badge use `drShown()` only. Edit keeps each rule's Show flag; new rules show. Hidden rules
still feed the Situations "matching rule" hint and past weekly-review counts. Older Code.gs (no `show` in rows) →
Choose says to deploy first.

## Daily rules (under the quote)

A standing list, not per-day: it carries forward until edited. Loaded in `getCore` as `dailyRules`.
Saving sends the whole list once: `{sheet:'DailyRules', action:'replace_all', changedOn, rules:JSON}`.
If `getCore` lacks `dailyRules` (old Code.gs), the section shows a deploy note and offers no save — an old
backend would route an unknown sheet into Morning Reflections. "Start with suggested rules" seeds `DR_SUGGESTED`.

---

## Food habits (Routine tab, under Today's routine)

Loaded in `getCore` as `foodHabits`, `foodTrack` (+ legacy `foodLog`). Each habit gets **Yes / No** per day
(`foodMarks[date][id] = {s, r}`); tapping the chosen answer again clears it. A **No** shows "What did you have?":
a dropdown of *that habit's own* past reasons (`foodReasons`, most used first) plus "+ Add a new reason…".
A first No with no past reasons opens the text box directly; a typed reason that matches an old one reuses its spelling.
Each change writes one `FoodTracker` row (`action` none, `status` yes/no/'' to clear). `foodSave` keeps one write per
habit-day in flight and sends only the newest state. Follows the routine calendar (`selectDate` → `renderFood`).
Habits apply from `addedOn` until `archivedOn` ("×" archives; "Stopped tracking" restores). Streak = days in a row
of Yes; an unmarked *today* doesn't break it. Morning glance "Food" tile = Yes count.
Older Code.gs (no `foodTrack` in core) → deploy note, no saves (unknown sheets would land in Morning Reflections).
Code.gs note: `findRowByKey` returns **-1** when not found, so always test `row > 0`, never `if (row)`.

---

## Food summary (Routine tab, under Food habits; starts closed)

Computed in the browser from `foodHabits` + `foodMarks`, so no Code.gs involvement. Ranges: last 7 / 30 days, this
month, last month, all time, or custom from–to (reversed dates are swapped). Shows follow % (Yes ÷ marked days;
unmarked days are counted separately, not as failures), Yes, No, perfect days; per habit bars with top miss reasons;
"What you ate when you missed" (reason counts across habits, with the habits each one broke); a day-by-day grid for
ranges ≤ 62 days; every No by date (15 shown, then "Show all"); CSV export of the range. Archived habits appear for
the days they were active, labelled "(stopped)". Header badge = follow % for the chosen range.

---

## Point thumbnails (all pages) and tab badges

`ptTile(trigger, response, {clearOnly, size})` draws a tinted tile with an **emoji** (same style as the tab bar,
never reusing a tab's own emoji). `ptTheme` checks `PT_THEMES` regexes against the trigger first (feelings before
contexts), then the response. Points (rules, Situations box, Situation plans, Guide) always get a tile (📝 if no
match); content cards use `clearOnly` so unclear items get none: Situation logs, Thoughts, Posts, Small learnings,
Kundali (size md), Gratitude items and today's habits (size sm; gratitude keeps 🙏 when unclear).
Guide cards use the theme tile instead of the planet glyph; the planet stays in the card footer and filter row.

**Badges on every tab:** `updateAllBadges()` sets Morning = rules, Routine = items left today, Learnings, Gratitude,
Kundali, Guide = totals (Situations/Thoughts/Posts keep their own). It runs after renderMotivation, renderGratitude,
renderKundali, renderGuide, renderDailyRules, renderRoutineRows and renderGlance (wrapped at the end of the script).
`.badge.zero` is hidden.

---

## Calm player — REMOVED (Oct 21, 2026)
The "Feeling tense" sound section and renderCalm() are gone from Morning, markup, JS and CSS.

## Nov 17
- Morning read "Quick | Full" toggle (localStorage mr_view, Quick by default). Quick shows title + Principles col N
  "Quick line" (blank → first sentence of Details); chart lines and situation tags only in Full and in the popup.
  Col N added + filled once for the 17 every-day principles (PR_QUICK, Script Property PR_SET4). Editor has a Quick line field.
- Food tracker: "✓ Followed" option (value "Followed" in the Food sheet). Green, never a slip (fgSlip / fgIsOk);
  a day with every column Followed counts as clean even today (fgAllOk). Blank still counts as followed once the day is over.

## Nov 15 (evening)
- Feed cards work like the Morning read sections: "✓ Done reading" at the bottom (rdFootBtn), card folds to its title
  row once done (CSS .rd-collapsed hides .feed-body), "Read again" (rdAgainBtn) reopens. Cards carry data-rd=<key>;
  rdPaint toggles .rd-on/.rd-collapsed. My pick card is static in index.html with the same markup.
- Monthly goals: one month at a time (‹ › / "This month"), card per category. Status per month (done/partly/missed, shown for
  this and past months) → sheet MonthlyGoalStatus (Category ID | Month | Status | Saved At). "📋 Goal list" per category →
  sheet GoalMaster (Goal ID | Category ID | Category | Goal | Added On), with "Use for <month>". Badge "x/n done in <month>".
- Time tracker removed from Routine (markup gone; JS dormant, null-safe; HabitTimes sheet kept).
- Two more every-day principles (PR_V3, applied once, Script Property PR_SET3): "Step out of the comparison trap" after
  Stay secure, "Note it down and move on" after Emotional discipline; every-day list renumbered (17 total).
- Mobile: audited every tab at 360/390px (no horizontal overflow). On touch screens (pointer:coarse) small buttons get a
  ≥32px tap area.

## Nov 15 — Monthly goals (moved the same day to the top of the Routine tab, above Tyag)
- Sheet MonthlyGoals: A Sheet ID | B Category | C Order | D.. one column per month, header text "Nov 2026" (mgKey also reads
  a header Sheets turned into a date). Seeded with Books, Health, Spiritual, Professional, God's habits, Social (mg1..mg6).
- writeMonthlyGoals: cat (add/rename), delcat, reorder (col C), goal {sheetId, month "YYYY-MM", value} (adds the month column).
  readMonthlyGoals → core.monthlyGoals {cats, goals:{id:{month:text}}}; getMonthlyGoals fallback.
- UI #mg-body: grid Category | this month | next month; ‹ › shifts the window (mgOffset). Goals save on blur via
  queueSave('mg:id:month'); tap a category name to rename; ↑ ↓ ×; "Add a category". Badge "x/n set for <month>".

## Nov 13 (later) — per-section Done tracking; inline thought editing
- DayLog col G "Read" now holds a list of what was read that day: everyday, reflect, pick, post, learn, kun, guide, grat
  (RD_KEYS). Old "yes" = everyday + reflect. rdList / rdHas / rdToggle / rdBtn / rdPaint. Streak = days with "everyday".
- Morning read: each section (Every day, Today's reflections) has its own Done; a done section collapses to one line
  with "Read again". Feed cards get a Done pill in the label row (feedCard via FEED_RD_KEY; My pick is static in index.html).
  Feed header shows "x of 8 read today" (#rd-prog).
- My thoughts: "✎ Edit" opens the thought in place (mt-e-thought / mt-e-example; mtSave(true)); the top form only adds.

## Nov 13 — Personal Thoughts tab; Plans folded into the Morning read
- New tab pg-personal "Personal Thoughts" (nav after Improvement, badge pt-badge): section 1 "My thoughts" (#mt-body), section 2
  Master list (hd-mlist/sec-mlist moved here from Routine). Sheet MyThoughts: A ID | B Date | C Thought | D Real-life example | E Saved At.
  writeMyThought (add/update by ID, action delete), readMyThoughts → core.myThoughts, getMyThoughts fallback.
- Plans tab removed. Its content (#sit-rows "Today" box + sitlib library/editor) now sits inside #mr-box in a collapsible
  "🧠 My plans for situations" block (#mr-plans-hd / #mr-plans-body, state in localStorage 'mr_plans', closed by default).
  openPlanLibrary() switches to Morning and opens the block. The steps editor renders on load.

## Nov 11 — new Morning read set + astrology
- Principles col M "Astro". Shown as a ✨ italic line under each principle (mr-astro), a "From my chart" box in the popup
  (pr-astro) and a field in the editor (pe-astro). writePrinciples saves cols H..M.
- applyPrinciplesV2(sh) runs once (Script Property PR_SET = v2, under a lock) from readAllPrinciples: the 15 PR_V2 entries become
  Core = yes in the user's order (Pause, Control anger, Control emotions, Patience, Don't need to win, Speak clearly, Grudges,
  Prepare, No shortcuts, Count what is present, Stay secure, Quality over quantity, Be present, Emotional discipline,
  Peace comes from inside). Existing rows are updated only in the fields given (astro only if empty); missing ones are added.
  Every other principle becomes non-core (rotating), order 100+. New IDs: prv2_emo, prv2_pat, prv2_qual, prv2_pres, prv2_emod, prv2_peace.
- Offline test mock for Code.gs: gs_mock.js (recreated Nov 11, in the work folder, not shipped).

## Nov 10
- Principles col L "Situations" (comma-separated). Starter rows pr1..pr31 filled once (PR_SIT) when the column is added.
  PR_SITS (app.js) = preset names + emoji. Morning read shows a "When I'm…" chip row (mrSitBar, only situations in use);
  tapping one (mrPickSit) lists every principle tagged with it, core or not; the row stays visible after "Done reading".
  Each principle shows its situation tags (mrSitTags). Editor has toggle chips + "add your own" (peSitChips/peAddSit).
- Master list: Now/Next/Later/Someday replaced by two tabs, Personal and Others (ML_PRIS; mlNewPri = current tab).
  Stored in MasterList col C as "Personal"/"Others"; older Now/Next/Later/Someday rows read as Personal (mlPriOk / mlPri)
  and are rewritten on the next reorder. The row dropdown moves an item to the other tab.
- Habits I'm changing (later on Nov 10): compact rows (impCardHTML → .imp-row): name, Instead line, then one line with
  "N logged · 👍 · 👎 · last" (tap to expand) and + Log ✎ 🏁 ×. 7-day strip, stats and "No slip today" removed from the UI
  (impToggleClean etc. still exist; old "clean" entries are ignored in the counts).
- (earlier) Habits I'm changing: entries collapse behind "N logged · 👍 · 👎 · last date" (impShowAll[id] = open), like Habits I'm following.

## Nov 9 — Morning read editor + Improvement tracker
- "✎ Edit" in the Morning read header opens #pe-modal (openPrEditor): edit every Principles field, ↑↓ reorder (queueSave 'pr-order' →
  action 'reorder', rewrites col F), delete, "+ Add a principle", and "When it shows": Every day (Core=yes) / On set days / Rotates.
  Live keyword preview counts matches across tabs. "See the week ahead" shows the next 7 days of Today's reflections.
- Principles col K "Days" ("Mon, Thu", also "weekdays"/"weekends"/"daily"). mrToday(d): Core = every day; Today's reflections =
  non-core set for that weekday, topped up to MR_ROTATE from the rotating pool (blank Days). writePrinciples(): save / delete / reorder.
- New tab pg-improve "Improvement" (nav after Routine). Sheets ImproveHabits (A ID|B Habit|C Instead|D Order|E Added On|F Status|G Saved)
  and ImproveInstances (A ID|B Habit ID|C Habit|D Date|E Instance|F How I responded|G Outcome handled/slipped/clean|H Saved).
  writeImprove(kind habit|instance, action save/delete/reorder), readImprove → core.improve, getImprove fallback.
  Card: 7-day strip (tap a day = log for that date), days since last slip, week counts, "No slip today" (clean entry, toggle),
  log form (date, what happened, how I responded, handled/slipped), entries list (3 + Show all, edit/delete), 🏁 "Changed for good".
- "Habits I'm following" moved from the Morning read into the Improvement tab (same ids).
- Each followed habit has "+ Log" (impOpenLog(hfId(text))). Entries go to ImproveInstances with habitId "hf"+hash(wording)
  (hfId); impTarget() resolves tracker habits and followed habits alike. Editing the wording calls hfRelink() to move entries.
  Rows wrap: actions (.th-habit-acts) drop to their own line on mobile, tile hidden, so text gets the full width.

## Nov 8 — Thoughts merged into My Learnings
- Tab "Small learnings" renamed "My Learnings" (still pg-motivation / Motivation sheet). Thoughts tab + nav button removed.
- mergeThoughtsIntoLearnings(ss) (Code.gs, called from readAllMotivation and getAllMotivation) copies every Thoughts row once into
  Motivation as category "thought" (text = heading \n\n thought \n\n Source: url; original Sheet ID + dates kept), under a script lock,
  then renames the tab to "Thoughts (merged into My Learnings)" so it never runs again. Nothing is deleted.
- New category "thought" (💡, #B39DDB) in filters, add pills and edit modal; the first line of a thought card is bold (motTextHTML).
- Old Thoughts JS is dormant and null-safe (renderThoughts returns early; replaceThoughtsFromSheet checks pg-thoughts).

## Nov 8 changes — freshness + popup summary
- onEdit(e) simple trigger in Code.gs → clearDashCache(): any hand edit in the Sheet clears the 15-min core/everything cache
  (yesterday/today/tomorrow keys). Works from the SAVED script; no redeploy needed for the trigger itself.
- Always-new UI: app.js checkForNewVersion() fetches index.html with cache:'no-store' on load, on pageshow (bfcache) and when the
  tab becomes visible after 5+ min; if its app.js?v= differs from window.APP_VER → refetch files and reload once per version
  (sessionStorage 'ver_reload'). sw.js v2: network fetch uses cache:'no-cache' (revalidate with GitHub every time);
  registered with updateViaCache:'none' + r.update().
- Principles cols I "Key points" (one per line) + J "Easy habit": shown as "In short" + "One easy habit" at the top of the popup.
  Existing tabs get both columns added and filled once for the starter rows (pr1..pr31).
- Principles col G "From" is only a label in the popup footer; matching uses col H Keywords.

## Nov 7 (evening) changes
- Removed from Morning: "My rules for every day" (dr-box) and "Evening check-in" (ci-box). DailyRules data still loads (used by principle popups, weekly review).
- "Habits I'm following" now lives inside the Morning read card (#mr-box .mr-hab, ids hd-habits / sec-habits / today-habits-list kept).
  'habits' removed from SEC_KEYS (no collapse). The Done-reading footer renders into #mr-foot below the habits.
- Tyag: tyGroups() shows one row per name (case-insensitive): the live (WIP / yet to start) or latest attempt. "Broken N times · M attempts"
  expands a dated history (tyHistOpen); older attempts can be deleted from there. Filter chips count groups, not rows.
- Feed "From your saved posts" now cycles every post (it used to skip posts without a link and the one matching My pick); no-link posts show 📌 and no Watch button.

## Morning read (Morning page, below the sleep row — added Nov 7, 2026)
- Sheet `Principles` (A Sheet ID | B Group | C Principle | D Details | E Core | F Order | G From). Created and seeded (31 rows, 7 Core=yes)
  by readAllPrinciples the first time it's read; the user edits it directly in the Sheet. core.principles / getAllPrinciples.
- Shows all Core principles every day + MR_ROTATE (4) non-core in rotation by day number (whole list cycles in about a week).
- "Done reading" → DayLog field 'read' = yes (new column G "Read"; header written on first use). Streak = consecutive read days.
  Once read, the card collapses to a one-line summary with "Read again".
- Tapping a principle opens a popup (#pr-modal, openPrinciple/closePrinciple; Esc/backdrop closes, focus returns) listing
  entries from Rules, Plans, Situations, Kundali, Small learnings, Guide, Thoughts and Posts that match the principle's
  Keywords (Principles col H, comma-separated; phrase = substring, single word = word-start match). Ranked by number of
  keyword hits, 3 per section + "Show all". Old Principles tabs get col H added and the starter keywords filled once.

## Time tracker (Routine, section key 'times' — added Oct 30, 2026)
- Logs the actual time of timed habits next to their target (target = HabitMaster Time, else a time in the habit name).
- Columns = chosen habits: Script Property TIME_HABITS (JSON IDs) via "Choose habits". Until chosen, defaults to habits with a time in their NAME,
  keeping one Get up and one Sleep (prefers the one in today's routine).
- Get up ↔ DayLog wokeAt of the same day; Sleep on day D ↔ DayLog sleptAt of D+1 (the Morning sleep row). Never stored in HabitTimes.
- Everything else: sheet `HabitTimes` (A Date | one column per habit name, value like "7:05 AM"); column created on first value.
- writeTimeGrid actions: cell {date,habit,value} · pick {ids} · start {start} (TIME_START). core.timeGrid / getTimeGrid.
- On time = at/before target; ≤15 min late = amber (TG_GRACE); diffs wrap around midnight. Cards: 7-day avg, on-time count,
  14-day sparkline vs dashed target (lower = later), change vs previous 7 days. Weeks from start date, current week open.

## Food tracker (Routine, section key 'food' — rebuilt Oct 27, 2026)
- Replaces the old "Food habits" (Yes/No + reason) and "Food summary" sections. Old sheets FoodHabits/FoodTracker/FoodLog are untouched; old JS is dormant (its elements are gone).
- Sheet `Food`, the user's own layout: A = Date (real date, format d mmm yyyy) | B.. one column per food type (header = name). Cell = what was eaten; blank = avoided.
- writeFoodGrid: action 'cell' {date,cat,value} (creates the date row in date order; column found by header, case-insensitive) · 'addcat' {cat} · 'start' {start} → Script Property FOOD_START.
- core.foodGrid = {headers, rows:[{date, v:{cat:value}}], start}; getFoodGrid for fallback. Renaming a header in the Sheet just renames the column.
- UI: start date (defaults to first slip date) + "Start fresh" (start = today, history kept). Weeks counted from the start date, newest first, current week open.
  Week row: % clean days + per-type slip counts. A day counts once it's over; today counts early only if something was eaten.
  Each cell is a dropdown of that column's past entries (most used first) + "+ Add new…". "+ Food type" adds a column.

## Master list (Routine, first section — added Oct 25, 2026)
- Sheet `MasterList` (9 cols): A Sheet ID | B Item | C Priority (Now/Next/Later/Someday) | D Order | E Notes | F Status (Open/Done) | G Added On | H Done On | I Saved At.
- writeMasterList: add (idempotent) · update · delete · reorder (items = JSON [[id, priority, order], ...], rewrites C:D in one go).
- core.masterList + getAllMasterList. If core lacks it (old/cached Code.gs), the page asks getAllMasterList directly before showing "needs updated Code.gs".
- UI: section key 'mlist', #ml-body. Groups by priority; ↑ ↓ reorder within a group; priority dropdown moves to bottom of new group; checkbox = done (Done list collapsible, tick again to reopen); ✎ edits item + notes.

## Habit focus — REMOVED from UI (Oct 25, 2026)
The Habit focus section (sec-focus, Building/Keeping/Waiting) is gone from Routine; 'focus' dropped from SEC_KEYS and ROUTINE_TAB_SECTIONS.
The HabitFocus/HabitFocusLog sheets and the JS functions remain (render functions no-op without their elements), so data is kept.

## Plans tab (pg-plans, added Oct 21, 2026)
- Situations & how I'll handle them now live in their own tab (🧠 Plans, badge = active plans), not on Morning.
- Each plan's steps are separate numbered points. Stored newline-separated in SituationPlans col C (Approach).
- PLAN_MAX_STEPS = 5 (user's number was missing from the request; change the constant to adjust).
- Older paragraph plans are split by planSteps(): newlines first, else sentences when that gives 2–5 parts.
- Editor: renderStepsEditor(prefix) / stepsValue(prefix); prefixes 'spl' (add form) and 'edit-spl' (edit modal).
- "Building now" (fc-card) removed from Morning; it stays on Routine only.

## My rules for every day — short action + details
- DailyRules col G = Action (2–3 words, hard limit 4 via DR_ACT_MAX_WORDS). Col C (Do) = details shown on tap.
- Rules without an action show the details as the headline plus a tip to add one via Edit.

## My feed for today (Morning, under the rules)

Video 1 = the carried-forward daily video (DailyFocus, ids vid-*). Video 2 + one card each from Small learnings
(Motivation sheet), Kundali, Guide and Gratitude are daily picks: `feedPick` scores hash(date|list|id) and takes the
lowest, so picks hold all day and adding an entry rarely reshuffles. Rendered after archives load (`feedReady`).
The Motivation tab is shown as **Small learnings**; the sheet and code names stay `Motivation`.
**Browsing:** each feed card (except video 1) shows ‹ "n / total" › (`feedPrev`/`feedNext` → `feedStep`, wrapping both ways).
"↺ Today's picks" (`feedReset`) in the feed header appears once any card has moved and puts every card back to 1. `feedOrder` sorts the whole list by
the same daily hash, so position 1 is always today's pick; `feedNext(key)` steps `feedPos[key]` and wraps after the
last. Positions live only in memory, so a refresh returns to today's picks, and `snap_feed` is never written once
you've browsed or when every list is empty. The fallback loader only marks the feed loaded if some feed data arrived.

---

## Tabs (9)

`morning · routine · situations · thoughts · posts · motivation · gratitude · kundali · guide`

**Morning** — greeting, quote, My rules for every day (DailyRules), Calm player, My feed for today, Situations & how I'll handle them (5 plans with outcome marks), Video to watch, glance cards, My trackers, Situation plans library, Habits I'm following, Daily checklist, Five pillars, Anchor intentions.

**Routine** — Master habit list, Today's routine (date strip + Yes/No per habit), Routine completion, Habit performance.

Sections collapse; state is in localStorage (a display preference, deliberately not Sheet data). Closed by default: checklist, anchors, master, pillars, habitperf, sitlib.

---

## Sheets

| Sheet | Holds | Key |
|---|---|---|
| `HabitMaster` | habit library for routines | sheetId |
| `RoutineItems` | habit↔routine links **with addedOn / removedOn** | sheetId |
| `RoutineLog` | per-day completion: `Done IDs`, `Missed` as `habitId~~reason` | date+routine |
| `RoutineDay` | which routine each day runs | date |
| `HabitReasons` | per-habit "why not" library | sheetId |
| `TodayHabits` | the simple habit list, `[✓] a \| [ ] b` | date |
| `DailyFocus` | focus, video URL/note, situations JSON | date |
| `SituationPlans` | when→do library, active/retired | sheetId |
| `SituationLog` | `{planId:{c:1,f:0}}` — came up / followed | date |
| `Guide` | 66 situations: category, planet, action, why, astro, **starred (J)** | sheetId |
| `RuleCheck` | evening check-in: one row per rule per day: Date ISO, Rule ID, Rule, Result (Followed / Slipped / Didn't come up) | Date ISO + Rule ID |
| `DayLog` | one row per day: Slept At (night before), Woke At, Note, Week Note (on the Monday) | Date ISO |
| `Tyag` | Tyag, Start Date, Duration, Unit (Days/Months/Years/Lifelong), End Date, Broken On, **Status = live formula** | Sheet ID |
| `HabitFocus` | Building / Keeping / Waiting lists: Habit, List, Order, Started On, Graduated On | Sheet ID |
| `HabitFocusLog` | one row per habit per day: Done (Yes/No) | Date ISO + Habit ID |
| `DailyRules` | standing when→do list under the quote; whole list rewritten by `replace_all` | sheetId |
| `FoodHabits` | food habit list: habit, order, Added On, Archived On (never deleted) | sheetId |
| `FoodTracker` | one row per habit per day: Date ISO, Habit ID, Habit, Followed (Yes/No), Reason | Date ISO + Habit ID |
| `FoodLog` | older: done IDs per day. Read only (counts as Yes), no longer written | Date ISO |
| `Situations` `Thoughts` `Posts` `Motivation` `Gratitude` `Kundali` | tab archives | sheetId |

---

## Design decisions worth preserving

**Sheet is the source of truth.** localStorage is wiped on load for all data keys. Only display preferences live there (section open/closed),
plus two **display-only snapshots** for instant first paint: `snap_daily_rules` (rules shown read-only, Edit hidden until the
Sheet answers) and `snap_feed` (today's rendered feed cards, used only when its date is today). Neither is ever written back.

**Columns are appended, never inserted.** An earlier migration inserted a column into `RoutineLog` and shifted already-written reason data into the wrong place. Pinned is Posts J, Images K, Starred is Guide J — all appended after `Logged At` so existing rows are untouched.

**Dated membership drives honest history.** `RoutineItems` carries `addedOn`/`removedOn`, so a habit added on day 31 is not counted against days 1–30, and removing stamps a leave date rather than deleting. Every stat resolves the routine's contents *as of* the day measured, via `itemsOn(routine, iso)`.

**Writes are coalesced, not parallel.** Rapid taps used to fire one request each; they completed out of order and overwrote each other, losing answers. `flushRoutineLog` debounces 450ms and allows one request in flight, queueing the next.

**Parallel load.** `getCore` (Home + Routine, incl. dailyRules) and `getArchives` (7 collections) are requested
**at the same time**; each is applied as it arrives. Timeouts: core 30s, archives 40s, single sections 20s, writes 45s.
If core fails, `fallback(skipArchives)` fetches the remaining sections **4 at a time**; if only archives fail, just those 7.
Server cache: `cachePutBig/cacheGetBig` split values into ≤90 KB pieces (Apps Script rejects >100 KB, and archives is
about that size), TTL 15 min, cleared by any write through doPost. Direct edits in the Sheet show within 15 min.
`doGet` wraps `doGetInner` so any uncaught error returns JSON `{status:'error', message}` instead of Google's HTML page.
`sheetFetch` resets `LAST_SHEET_ERROR` per call, reports timeouts as timeouts, and quotes the text of any HTML error page.

**Writes read one column, not the sheet.** `findRowByKey` / `findRowByDate` read only the key column. Full-sheet reads in writers were the main reason saving felt slow; the hot paths are converted, ~53 remain in colder paths.

---

## Known traps
- Never put user text inside onclick="fn('...')" by hand: a line break or quote breaks it ("Invalid or unexpected token" on click).
  Use jsArg(text) → onclick="fn('+jsArg(t)+')" (JSON string literal, HTML-escaped). Fixed Nov 9 for habits, food chips, tyag chips, routines, guide.
- Version guard: app.js sets window.APP_VER; index.html checks it right after loading app.js and, on mismatch, refetches with cache:'reload' and reloads once per session. When bumping ?v= in index.html, bump APP_VER in app.js to the SAME value.

**Never `appendRow` an all-empty row.** Sheets ignores empty rows in `getLastRow()`, so the "new" row isn't found and
the next write lands on the heading row. (This broke DayLog; `repairDayLogHeader` restores the heading and keeps the
day that was written there.) For a new row, write the key straight into `getLastRow() + 1`.


**Block edits silently drop functions.** Several bugs came from replacing a JS block that happened to contain an unrelated function — `cleanTime`, `renderHabitPerf`, `renderVideoPreview` were each lost this way, and five functions ended up defined twice. **After any large edit, run this:**

```python
import re
from collections import Counter
js = open('app.js').read()
names = re.findall(r'(?:^|\n)\s*(?:async\s+)?function\s+(\w+)\s*\(', js)
print("duplicates:", {k:v for k,v in Counter(names).items() if v>1})
# plus: every onclick in the HTML must resolve to a defined function
```

Note the `async function` part — an earlier version of this check missed those and reported false clean.

**Undeclared variables fail silently under strict mode.** `motView` was used in five places and declared in none, which stopped Motivation rendering after the counts. Check assignments resolve to a `var`.

**Old Code.gs → new pages.** Every new section checks that `getCore` returned its data and otherwise shows a
"deploy Code.gs" note instead of saving — an unknown sheet name in doPost falls through to Morning Reflections.

**Performance will degrade again.** The archives grow without bound. When loads slow down, the next lever is moving rows older than a year to an `Archive` tab — raising timeouts further is not the answer.

---

## Credentials in the file

ImgBB API key `eb426f1db804774ed1a4a3926acf2a2d` is hardcoded for screenshot upload, matching the Inner Compass page. Public repo, so it is visible — accepted deliberately.

## Nov 26 — Sleep & get-up tracker (v20261126)
- Routine tab, below Food tracker: section `sleepw` (#sw-body), rendered by renderSleepTracker() in app.js.
- Columns: Date · Slept (night before) · Got up · Why not on time · Adhered.
- Data lives in DayLog: B Slept At / C Woke At (shared with the Morning sleep row; sleptAt on date D = night before D), new H "Why late" (wakeWhy), I "Adhered" (blank = auto, or yes/no override).
- Auto adhered = got up by 7:00 AM and asleep by 11:00 PM (SW_WAKE / SW_SLEEP, midnight-safe).
- Starts SW_START = 2026-11-26. Week 1 = 26–29 Nov, then Mon–Sun weeks, newest first; ended weeks start collapsed, any week can be toggled. Week row shows x/y adhered + average get-up time.

## Nov 26b — one line per day on phones (v20261126b)
- ≤640px: Food tracker and Sleep tracker rows are a single line each (date stacked as "Thu / 26", compact selects with no arrow, short column headers kept visible).
- Food: "✓ Followed" shows as "✓" on phones (FG_NARROW, re-renders when crossing the breakpoint). Sleep: Adhered shows ✓ / ✗; a dashed border means auto, a solid border means set by hand.

## Nov 27 — Flashcards + new principles (v20261127)
- Morning read toolbar: "🃏 Cards" opens #fc-modal (fcOpen/fcRender/fcGo/fcClose). Deck = Every day + Today's reflections, or the selected situation's list. Each card: title, quick line, ✅ What to do (Easy habit), 💡 Why (Details + Key points), ✨ From my chart. Swipe / ←→ / buttons; Back/Next pinned at the bottom. Last card offers "Mark today's read as done" (sets everyday + reflect).
- Code.gs applyPrinciplesV5 (Script Property PR_SET5, runs once): pr27 rewritten as "Count my blessings first"; new every-day rows prv5_resp "Same respect for everyone" (after pr11), prv5_doer "I am not the doer" (after pr27), prv5_quiet "Do good quietly" (after prv5_doer). Every-day list is now 20.

## Nov 27b — a saved post on every card (v20261127b)
- fcAssignPosts(): each flashcard gets one post from the Posts tab, different each day (rotation by mrDayNo). Pass 1: posts matching the principle's Keywords (heading counts double), rotating among the best few. Pass 2: cards with no match get any unused post, labelled "something to reflect on". No post repeats in a day's deck while unused ones remain.
- Shown as "📌 Today's post" with heading, description (cut at 260 chars) and Open post ↗.

## Nov 27c — flashcards fit one screen (v20261127c)
- Card is a flex column capped at the viewport height (100dvh); content sits in .fc-body, Back/More/Next at the bottom.
- Key points moved off the card (still in the "More" popup). Post shows heading (linked ↗) + 2-line description.
- fcFit(): shrinks text via --fcs (1 → 0.8), then hides the post description (.fc-drop2), then the chart note (.fc-drop1), then shrinks to 0.7; scrolls only as a last resort. Re-runs on resize/rotation.

## Nov 28 — Habit trend (v20261128)
- Routine tab, below Today's routine: section `htrend` (#ht-body), renderHabitTrend() — called from renderHabitPerf(), so it refreshes whenever the routine changes.
- One row per habit in the active routine (by time): Today · Yesterday (tap to cycle Yes → No → blank, via setHabitState with selDate swapped temporarily) · 30 cells oldest → today · 30-day % · 🔥 streak.
- Cell states (htState): yes / no / skip (past, unanswered = counts as not done) / open (today, unanswered) / off (habit not in the routine that ran that day; not counted). Same rules as habitStats.

## Nov 30 — "How I feel → how I think" (v20261130)
- Code.gs applyPrinciplesV6 (PR_SET6, once): adds column O "Feel good" (reframe) and fills it for all existing rows; adds 7 every-day rows in group "How I feel today" (pf_cmp, pf_want, pf_sleep, pf_job, pf_choice, pf_resp, pf_worry; title = feeling with emoji, Quick line = how to think). All other previously every-day rows → rotation (Core blank, Order 50+old). V5 now works on 14 columns.
- readAllPrinciples returns `reframe`; writePrinciples save writes H..O.
- Morning read: top section "💭 How I feel → how I think" (feeling + gold → think line), then 4 rotating reflections (MR_ROTATE) — all 42 others cycle in ~11 days.
- Popup (prSummaryHTML) and cards show "🌱 Think differently" (reframe). Editor has a "Feel good" field. fcFit adds a 3rd step (.fc-hide3) that clamps "Why" to 3 lines.

## Nov 30b — daily principles back under the feelings (v20261130b)
- Code.gs applyPrinciplesV7 (PR_SET7, once): new row prv7_trust "Trust God" (8 practices from the Gita notes as Key points); Core=yes + Order 10–16 for pr1, pr6, pr2, pr16, pr27, prv2_peace, prv7_trust. Daily list = 7 feelings + 7 principles; 36 rotate.
- Morning read: one section "How I feel → how I think" with two lists (mrIsFeel = group starts "How I feel"), sub-heading "🌅 Every day". Every list (incl. reflections + situation view) uses the same title + gold "→ think line" format (.mr-feel).
- Cards: tag "How I feel today" or "Every day".

## Dec 2 — random reflections, search, feed in the cards, To be planned (v20261202)
- Reflections: no day scheduling any more. mrShuffled() shuffles every non-every-day principle once per visit; MR_PAGE=3 shown, ‹ › (mrPage) pages through. Section is "More to reflect on". Every-day ones are still set in ✎ Edit (Days column is now ignored).
- Search: #mr-q above the Morning read; mrSearch() matches all words across title, quick, keywords, group, details, key points, habit, reframe, situations (title weighted most); results replace the read until cleared.
- Code.gs applyPrinciplesV8 (PR_SET8): 3 new every-day feelings — pf_others (what others think), pf_detach (carrying work home), pf_overthink. Daily list now 10 feelings + 7 principles.
- My feed: section #feed is hidden. Its six cards (feed-pick, feed-post, feed-learning, feed-kundali, feed-guide, feed-gratitude) are appended to the 🃏 Cards deck (FC_FEED); the real elements are moved into the card while shown and put back by fcRestore(), so inputs, ‹ › and Done keep working. Last card: "Mark all as read today".
- Master list: third tab "To be planned" (ML_PRIS 'plan'; sheet value "To be planned"; Code.gs mlPri updated).

## Dec 2b — just 3 at a time + duplicates combined (v20261202b)
- Morning read is one section, "Today's 3": every principle in one list (every-day ones first, each group shuffled once per visit — mrShuffled(list,key)), 3 per page, ‹ › wraps. Done button = 'everyday' read key (streak). Cards = the 3 on screen + the 6 feed cards.
- Code.gs applyPrinciplesV9 (PR_SET9): 15 rows folded into the one they repeat (keywords/situations merged, new wording where set), originals moved to a "Principles merged" tab with "Merged into" + date. 53 → 38.
  pf_cmp ← prv3_cmp, pr29 · pf_resp ← prv2_emo · pr2 ← pr13 · pr6 ← pr7 · prv2_emod ← pr15 · pr16 ← pr11 ("Prepare, then speak clearly") · prv2_qual ← pr17 · pr12 ← pr9 · pr19 ← pr18 ("Keep it quiet until it's done") · pr23 ← pr24 ("No shortcuts; compound, don't leap") · prv7_trust ← pr26 · pf_worry ← pr28 · pf_detach ← pr31 · pf_others ← prv3_note.

## Dec 4 — simple words, Post for today, Thought → how to avoid (v20261204)
- Code.gs applyPrinciplesV10 (PR_SET10): all 38 principles rewritten short and simple (title, details, key points, habit, chart note, quick line, feel good). Only listed rows change; runs once.
- Morning tab, above the Morning read: #pd-box "Post for today" (renderPostOfDay): one post from Posts picked by the date (dayNo*37 mod n), ‹ › browses (pdOff), heading + description + Open post. Saved post removed from the Cards feed.
- Morning tab, below the Morning read: #tf-box "Thought → how to avoid" (renderThoughtFixes): add / edit / delete. Sheet ThoughtFixes (Sheet ID, Date, Thought, How to avoid, Saved At); core.thoughtFixes, action getThoughtFixes, doPost 'ThoughtFixes'.

## Dec 4b — My 3 thoughts, Grateful to God, paged thoughts (v20261204b)
- Morning tab top: #pin-box "My 3 thoughts" (renderPins). Saved in a new Settings sheet (Key, Value, Saved At) as pinThoughts = JSON list; POST {sheet:'Settings', name, value} ("key" is reserved for the dashboard key). core.settings / action getSettings. Local copy in localStorage pin_thoughts so it shows instantly.
- Below the Morning read: #gg-box "Grateful to God today" (renderGodGrat). Writes today's row in the Gratitude sheet (new row, or edit_gratitude of item 1 if today already has an entry). Redrawn from renderGratitude() and on load.
- Thought → how to avoid: header button collapses/expands (localStorage tf_open); 5 per page with ‹ › (tfPg/TF_PAGE) instead of "Show all".

## Dec 7 — My thoughts: + / − and a linked post (v20261207)
- #pin-box renamed "My thoughts". pinThoughts is now a JSON list of {t: text, p: post id} (old plain-string lists still load). Edit mode: one row per thought (text + "Link a saved post" select + − button), "+ Add thought" (max 12), Save/Cancel. View: numbered list; a linked post shows as a 📌 chip that opens its description + Open post ↗.
- pinAuto: the empty form shown before settings load switches to the saved list when they arrive.
- No Code.gs change.

## Dec 7b — several posts per thought (v20261207b)
- pinThoughts items are now {t, ps:[post ids]} (older {t,p} and plain strings still load). Edit: each thought has its own post rows (select + −) and "+ 📌 Link a post / Another post" (up to 5 per thought; duplicates dropped on save). View: one 📌 chip per post, each opening its own description + Open post ↗.
- No Code.gs change.

## Dec 7c — linked posts show at once (v20261207c)
- Cause: posts come with getArchives (the large second load, several seconds after getCore), so 📌 links waited for it; opening Edit before then showed empty selects and a save dropped the links.
- Fix: each linked post is saved with a small copy {id, h (heading), d (description, 280 chars), u (url)} inside pinThoughts, so links render from the core load; live posts replace the copy when they arrive. Edit keeps not-yet-loaded links (option from the copy / "Linked post (loading…)") and shows "Loading your saved posts…" instead of the add button. pinUpgrade() quietly re-saves older id-only links once posts arrive.
- Code.gs: Settings value limit raised 5000 → 45000 characters.

## Dec 8 — thought cards + pictures in linked posts (v20261208)
- My thoughts view: each thought is its own card (.pin-card, numbered badge) with its 📌 posts inside; edit rows are cards too.
- Image posts (Posts column K "images", parsed by parseImgs) now show up to 4 thumbnails in the linked-post panel (tap → openLightbox) plus "Open picture(s) ↗"; chips mark them with 🖼. The saved copy keeps the images (field i), so pictures show before posts load; pinUpgrade() also re-saves copies that are missing images.
- Lightbox closes with Escape as well as a tap. No Code.gs change.

## Dec 9 — reorder thoughts, Post for today removed (v20261209)
- #pd-box removed from index.html (renderPostOfDay() now finds no box and does nothing; Saved post is still in the Posts tab, not back in Cards).
- My thoughts edit mode: ↑ / ↓ per thought (pinMove) next to its number; first ↑ and last ↓ disabled; focus follows the moved thought. Order is saved with Save. No Code.gs change.

## Dec 13 — My thoughts: examples + Details, page merged; post tags; Tyag weekdays (v20261213)
- My thoughts (home, #pin-box): items are now {t, ps, ex, dt}. ex = "Examples from my life" (optional; edit mode "+ 📝 Example from my life", shown on the card as "📝 From my life"). dt = details, written in the new ℹ️ Details card (pinDetOpen/pinDetSave; also edits examples, lists linked posts). PIN_MAX 12 → 40; thought field is a textarea (400 chars). All saves go through pinStore(), which keeps ex/dt (the old background link-upgrade dropped extra fields — fixed).
- My thoughts page removed from the Personal Thoughts tab (Master list stays). Code.gs migrateMyThoughtsToPins() (Script Property PIN_MT, once, from readSettings): every MyThoughts row not already in pinThoughts is appended as {t, ps:[], ex}. MyThoughts sheet left untouched as a backup.
- Posts tab: postCardHTML shows "💭 In My thoughts #n: <thought>" for every thought linking that post (pinThoughtsFor); the Posts tab re-renders when My thoughts change.
- Tyag: new column J "Days" (e.g. "Fri,Sat"; blank = every day; all 7 ticked saves as blank). Form has a weekday picker (tyFormHTML 'dw0..6'); counts use tyCount() (only chosen weekdays) for day N of M, days left, kept-for and history; row shows "📅 Fri, Sat only" and "Today is a tyag day" / "Free day today". Start again copies the days.

## Dec 14 — My thoughts in two groups (v20261214)
- Each thought has c = 't' (🧠 Thoughts control) or 'b' (🙋 Behaviour control); blank = "Not tagged yet" (shown as a third group only when something is untagged). Tag with the two buttons under each thought in ✎ Edit.
- Home view: one section per group, numbered within the group; Details card label and Posts-tab tag use the group name + number (pinNums).
- Fix: Save now redraws My thoughts straight away (pinStore calls renderPins); before, a reorder/tag only showed after a reload.
- No Code.gs change.

## Dec 17 — edit one thought at a time; drag to reorder (v20261217)
- The single "✎ Edit" for all thoughts is gone; header has "+ Add" (pinOpenOne(-1)). Each card has ✎ Edit (pinOpenOne(i)) → inline form for that thought only (text, group, posts, example; Save / Cancel / Delete). pinDraft holds just that thought (index 0). Opening another edit with unsaved changes asks first.
- Drag to reorder: ⠿ handle on each card (pointer events, so finger and mouse; touch-action:none). The card lifts, a dashed placeholder shows the drop spot, the page scrolls near screen edges; dropping in the other group re-tags it (pinMoveTo). Keyboard: focus the handle, ↑/↓ moves one place and crosses into the next group at the ends. Every move saves at once.
- No Code.gs change.

## Dec 18 — line breaks + List view (v20261218)
- Thought text keeps line breaks everywhere (cards, list, Details title, Posts-tab tag): white-space:pre-line.
- My thoughts header: ▦ Cards / ☰ List switch (localStorage pin_view). List = compact numbered lines, both groups on one screen, small 📌/📝/ℹ️ markers; tapping a line opens the Details card. Edit and drag stay in Cards view.
- No Code.gs change.

## Dec 18 — deploying straight from Claude
- The repo is connected to Claude (Claude GitHub App on day-tracker). Page files (index.html, app.js, styles.css, sw.js) are now committed and pushed to main by Claude after the user says "deploy"; GitHub Pages serves main.
- Code.gs is NOT in this repo; Apps Script is still pasted and deployed by hand, first, whenever a change touches it.
- Fixed: the earlier manual upload had cut app.js (line 1464 of 8816) and styles.css (line 1209 of 2214) short; full files restored in commit 9f68010.

## Dec 19 — Code.gs deploys automatically too
- Code.gs lives in the PRIVATE repo vaibhavjain1192-stack/day-tracker-script (kept out of this public repo: it holds personal text).
- Pushing Code.gs there runs .github/workflows/deploy.yml (clasp 2.4.2): pull live project → back up live Code.gs to backups/ if it differs → push → `clasp deploy -i DEPLOYMENT_ID` (same /exec URL) → ping → write deploy-status.json.
- Secrets in that repo: CLASPRC_JSON (from `npx @google/clasp@2.4.2 login`, all permissions ticked), SCRIPT_ID, DEPLOYMENT_ID. Auth error later → log in again and update CLASPRC_JSON.
- Deploy order when both change: push Code.gs to day-tracker-script, wait for deploy-status.json = success, then push page files here.
- First automated deploy: 2026-12-19, Apps Script version 82; live code matched the repo.

## Dec 20 — My thoughts tabs (v20261220)
- My thoughts shows one group at a time via tabs (🧠 Thoughts · n | 🙋 Behaviour · n | Untagged · n only when some are untagged); tab remembered in localStorage pin_tab; ←/→ keys move between tabs. Works in Cards and List view.
- + Add puts the new thought in the current tab; saving a thought switches to its group's tab. Drag and ↑/↓ reorder stay within the tab (move between groups with ✎ Edit).
- With three tabs on a narrow phone the tab emoji are hidden so the names fit.

## Dec 26 — My 5 themes card (v20261226)
- New static card #thm-box on the Morning page, above My thoughts: motto line plus 5 collapsible themes (<details>, all closed by default). The themes come from a summary of all sheet data (anger/pausing, ego and respect, trusting God, present and gratitude, steady discipline). To change the text, edit index.html directly. Styles are under ".thm" in styles.css.

## Dec 27 — Annual goals (v20261227)
- New collapsible section "Annual goals" on the Thoughts page (pg-personal), above Master list. Section key 'agoals'.
- Saved as JSON in Settings → annualGoals: [{id,n,cat,tgt,sd,ed,st,pg,nt}]. st: ns/ip/dn/pt/ms/dr. S.no = list position. No Code.gs change.
- Goals live only in the Settings sheet (no personal data in the public app.js). The FY'27 goals from the diary were written straight into the sheet.
- Category dropdown = defaults + categories already used + "+ New category…". Cards show target, dates, a progress bar with a time-gone tick, ±10% buttons, Edit, Delete. Category filter chips.

## Dec 28 — Themes text moved to the sheet (v20261228)
- "My 5 themes" text now lives in Settings → myThemes ({m, t:[{e,t,s,b[]}]}, **bold** allowed in bullets). index.html holds only an empty, hidden #thm-box; renderThemes() fills it. The card stays hidden if the key is missing.
- Rule: no personal text in the public repo. Personal content goes in the sheet.

## Dec 29 — Monthly tracker for annual goals (v20261229)
- Each goal keeps g.mm = {"YYYY-MM":{s:'y'|'p'|'n', n:note}} inside the same Settings → annualGoals JSON. Months run from the goal's start to end month (max 24).
- Goal cards show a month strip (J F M…): green = on track, gold = partly, red = missed, dot = has a note, gold outline = this month. Tap a month to mark it and add a note.
- New "By month" view (toggle at top, remembered in localStorage ag_view): pick a month with ‹ ›, mark every goal and add notes in one place, with a count summary.
- Editing a goal keeps its monthly data. Marking a month moves a "Not started" goal to "In progress".

## Dec 30 — Tab renamed (v20261230)
- The "Personal Thoughts" tab (pg-personal) is now called "Goals" (icon 🎯). Same page and code; only the labels changed.

## Dec 31 — Monthly target and actual (v20261231)
- Each month of a goal can hold a target (mm[ym].t) and an actual (mm[ym].a), as free text. They're entered in the By month view (saves when you leave the box) and in the month editor on a goal card (Save button).
- If both start with a number, the page shows a % bar and sets the month's status by itself (≥100% on track, >0 partly, 0 missed). The user can still change it.
- While typing in a box, the goals list doesn't redraw (agSoftRender), so focus isn't lost. A tap on a status button right after typing keeps that status on (agMTap).

## Jan 1 — My thoughts: third group, Professional (v20270101)
- PIN_CATS now has 'p' = 💼 Professional ("How I work and lead"), shown as a third tab and a third option in ✎ Edit. pinCat accepts 't'/'b'/'p'. Green accent.
- Tabs: with 3 tabs on a phone, the emoji hide and the tabs size to their text so "Professional" fits. With 4 (Untagged showing), they sit in a 2×2 grid with emoji.
