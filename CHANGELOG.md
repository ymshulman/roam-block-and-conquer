# Changelog

Versions are written 0.MINOR.PATCH, with a two-digit patch (0.7.00, 0.7.01 … 0.7.99), until 1.0, the Roam Depot release. Before Dec 7, 2026 versions counted up as 0.30, 0.31 … 0.41; that run is now 0.5.0. Until v0.7.00, experimental add-ons lived on a separate `labs` branch with a `-labs.N` suffix; now they're Labs in Settings.

## v0.7.18 (Dec 22, 2026), current
- Collaboration, Everyone: pick whose plan you see beside the title, in Months, Weeks, Schedule and Days too, not just Today. Choose your team to have them come first; everyone else is behind "+N". Your calendar, default day blocks and block goals no longer show on other people's plans. The totals count only that person's tasks, even when a whole project is planned.
- Collaboration, Everyone: **Team** shows you and your team together, a row each, with what's planned for each day of the week: projects and milestones, with how many tasks and their estimate (or "Whole project" when all of it is planned), or every task. No time blocks, just each day's estimate if there is one. Click a day to open it.
- Collaboration: the person or Team you pick stays picked as you change views. Team works in Months, Weeks and Today too. In the Master list, it shows that person's (or your team's) tasks, or **All**; a task you add there for someone is tagged with their name. With one person picked, planning a task from the Master list puts it on their plan; with All or Team, a task tagged with someone else asks whose plan. Stats is always yours, and so is the timer at the top, whoever you're looking at.
- Collaboration: drag your team into the order you like (Edit team). It's their order beside the title, in Team and in the Master list.
- Master list, with everyone's or your team's tasks: **Group by person** puts each project's tasks under whose they are, still by due date within each person.
- Collaboration: you can add a task to someone else's plan (the new-task box was missing there, and + Task did nothing). It's tagged with their name unless you name someone.
- Collaboration: the window changes color whenever you're not looking at just your own work (someone's plan, your team, or everyone's tasks in the Master list), and says whose it is above the title.
- Collaboration: choose what teammates see of your plan, at the top of Schedule or in Settings: your time blocks, or only your tasks. Then Block & Conquer shows them what's planned for each day, not your blocks or tracked time. It's a line on the People page; if there's more than one, the one you wrote yourself counts.
- Collaboration: your schedule templates and weekly goals for time blocks are your own, under your name on the same templates page. Ones that aren't under anyone's name are shared, and marked so in the Templates menu. Your list of goals starts as a copy of the shared one, the first time you change a goal.
- Turning Collaboration off no longer hides what you planned while it was on: plans, templates and goals saved under your name are still read (even with no name in Settings, if they can only be yours).
- Collaboration: people are recognized by their page in Roam too, not just their display name, and tasks Roam's AI writes for you count as yours.
- Collaboration: a `Roam user::` line on the People page is read now (it was ignored), so tasks someone wrote count as theirs when their Roam name differs.
- Collaboration, Everyone: while you're the only one on the People page, it says why no one else is there and links to the page to add them.
- Welcome: in a graph other people use too, a step offers to turn Collaboration on, with your name filled in from Roam. Someone new in a graph teammates already set up gets it as well.
- Welcome: in a short window the page scrolls instead of its steps overlapping, and it fits phones.
- Sidebar, This week and This month: the plan's heading says what's on it ("• 1 project, 2 milestones, 5 tasks"; tasks are the ones planned on their own). Each project or milestone shows the estimated time of its tasks there, and the plan's total stays at the bottom of the sidebar. A plus (~1h30+) means some tasks have no estimate (hover to see how many), and nothing shows when none has one. Hours set aside for a project still stand for all of its tasks.
- Sidebar, This week and This month: tasks are always grouped under their project, even with breadcrumbs off (Full path still shows the whole path).
- Breadcrumbs show the project by default now (Settings → Tasks → Show where each task lives). If you've picked Off yourself, it stays off.
- Today: the day's estimate moved from the top to the bottom right, in line with the sidebar's total, with the same plus.
- Days: each day's estimate is at the bottom of its column ("Estimated Monday"), always in view, with the same plus. The estimate on each time block, in Days and Today, has the plus too.
- Days: a time block's estimate shares the line with its time, so blocks take less room.
- Days on phones: a day with a lot planned no longer runs into the next one.
- Weeks: a week's estimate sits at the bottom of its week, has the same plus, and a task planned both through its project and its milestone counts once.
- Triage's Timeline: tasks on pages other than daily notes can go by **their page** (each page once, with all its tasks) or by **each task** (each task in its own week or month, so a long page, like a year of meeting notes, shows up in several weeks with just those weeks' tasks). Switch it in the explanation line, like last edited / created; it remembers your choice, and hovering either switch explains it.

## v0.7.17 (Dec 21, 2026)
- Process Triage & Inbox, reworked: three groupings, each answering one question. **Page** (where tasks are written), **Pages mentioned** (what they're about) and **Timeline** (when), which takes the place of Week, Month and Year. The Timeline runs newest first, by week (under month headings) or by month; in each, one card for that period's daily notes and one for each other page, placed by when it was last edited or, with one click on the explanation, created.
- Triage's filter: **Daily notes** always comes first. The filter sits on one line ("+ N more" opens the rest), and can be hidden for the visit; a filter button at the top brings it back.
- Triage's groups: each task has a checkbox to mark it done (it shows struck through for a moment, then leaves the list), and a click anywhere on a card also goes through its tasks. The controls sit on two lines that hold still whatever you pick; on phones the explanation gives way to just the Timeline's sort switch.
- The Master list always opens in columns, even if you last left it on the due-date board.

## v0.7.16 (Dec 21, 2026)
- Process Triage & Inbox: group tasks by page, by the week, month or year they were written, or by the pages they mention, and filter by page (click a page to keep only tasks that mention it, Shift-click to hide them). From alaincr's pull request #2: thanks, alaincr!
- Master list, By due date: a task's checkbox stays clear of its hover buttons (they used to cover it), so you can check it off there. The hover buttons are down to one row: today, tomorrow, this week, context and ⋮, which has the rest (a day, month, due date, Someday, sidebar). Its tasks no longer show a dragging hand, since there's nowhere to drag them.
- Projects, milestones and tags whose page title has brackets in it (a common Roam habit, like `[p] Website` or `[meso] Teams`) work now: their tasks file under them instead of landing in the Inbox, and they show their name without extra brackets. The same goes for due dates, people and roadmap links. Thanks to lexilexikon for the report and the fix.
- Master list: the "N of your open tasks aren't in a project yet" notice is part of getting started now: it shows while a new graph has setup steps left, then goes for good (a graph that was already set up never sees it).
- Phones: one tap opens a category, project or milestone in the Master list (it used to take two: the first only showed its ⋯). Press and hold it for its menu; on touch screens its ⋯ always shows, like a card's ⋮.
- Fonts come with the extension: Big Shoulders Display and Instrument Sans (SIL Open Font License, in `fonts/`) are built into extension.js, so Block & Conquer no longer loads anything from Google Fonts, and looks the same offline.
- License: MIT (the LICENSE file), so others may use and build on Block & Conquer as long as the copyright line stays.

## v0.7.15 (Dec 14, 2026)
Fixes from a code review. To go back to before them, use v0.7.14.
- Year's end: in the first days of January, while the week still started in December, tasks planned for this week show as planned, can be unplanned, and moving them to another week no longer leaves a copy behind.
- Two quick clicks (say, checking off two tasks) are done one after the other, so each gets its own Undo step. If a change can't be finished, a message says so, and Undo takes back whatever part of it was done.
- Planning, due dates and projects set from a Roam block (command palette or right-click) can be undone, and update the planner and the Time Tracker mirror like anything else. So can creating the day plan when you open it from Today.
- Undo after deleting a time block or a task brings it back as a heading, and collapsed, if it was one.
- Deleting a task (or Keep block, remove to-do): a day entry with time written on its own line keeps it as a record.
- Deleting a time block when the default day sections all have times (9:00-12:00 Morning…) no longer stops halfway; its tasks go to an untimed section.
- Applying a template that leaves some days empty (weekends, in Focused week) no longer adds an empty Day plan and daily note to those days.
- Editing a task written with the short {{TODO}} no longer adds a second checkbox. Renaming a project or milestone written as plain text can't change its checkbox, and a name with $ in it stays as typed.
- A task that refers to itself (or two that refer to each other) no longer breaks the planner.
- Stats: a weekdays-only goal or limit is left out on a weekend day, instead of showing 6000% or "met" with nothing done.
- A time block written backwards or across midnight (14:00-13:00, 23:00-01:00) no longer takes time off the day's and week's totals.
- Stats, same point last period: a session still running at that point counts only up to it. A timer running past midnight still counts in today's Stats.
- due 2/30 or due 13/5 isn't taken as a date (it used to roll over into another month).
- A lone ~ in a project or stage name stays; only estimates like ~45m come off.
- Roadmaps: a done task tagged with a project and its milestone counts for the milestone; dragging only a stage's end keeps how it starts (after another stage, or its date); blocks that just mention [[DONE]] don't count as done tasks (in Collaboration either).
- Calendar event links and people's photos open only web addresses; graph text in Roadmaps' and Collaboration's styles is escaped.
- Faster in a big graph: day plans are read once per change instead of several times each; project tags come off task text with two patterns instead of two per project; the floating timer reads only today's and yesterday's plans; Collaboration's Mine + progress counts only done tasks in projects.
- Time Tracker mirror: no extra moves after each sync, and blocks with longer uids are recognised.
- Turning Block & Conquer off also removes Start or stop the timer from Roam's block menu, and its timers. Left open past midnight, it watches the new day's note for timers. The top-bar button appears even when Roam draws its top bar late.
- Switches in the planner (due dates, default template, hidden tags, the budget) take effect on the first click.
- Labs: Collaboration reads Owner and Watching lines only while it's on, and how people are written falls back to [[{name}]] while the setting has no {name}; an error in Roadmaps' or Calendar's dragging turns that lab off cleanly; Calendar no longer gives up fetching a week while another is loading.
- `test/unit.mjs`: tests for dates, parsing and Stats arithmetic (`node --test test/unit.mjs` after `./build.sh`; no dependencies).

## v0.7.14 (Dec 14, 2026)
- Dark mode reads better on ordinary external monitors, keeping its glassy look: muted text (dates, estimates, breadcrumbs, hints) goes from 3.9:1 to 5.6:1 contrast and secondary text to 9:1, borders and day lines are a hair stronger, and faded cards fade less. The autocomplete menu and the due pill in the new-task box now follow dark mode too.
- Breadcrumbs: planned projects and milestones get one too, not only tasks. With Full path a project shows its category and a milestone its category › project; with Project, a milestone shows its project.
- Projects and milestones on plans: the ⋯ menu and context buttons work again when you click their icon (they read the project from the icon, which doesn't carry it, so nothing opened).
- Breadcrumbs: a task filed straight under a category, with no project, shows its category instead of no breadcrumb at all.
- Deleting a task: the confirm adds Keep block, remove to-do, which takes the {{[[TODO]]}} off and the task off its plans (tracked time stays as a record) but leaves the block, its text and anything under it where they are. Delete is still the default (Enter picks it).
- Schedule: Templates is a menu. Each template has Apply to week, Add to week, Make default and Delete… beside it. Pointing at Apply or Add draws the template over the week as a faint dashed watercolor wash in each block's colors (Apply also hides the blocks it would replace; blocks holding tasks stay), and moving off takes it away; scrolling over the menu scrolls the week under it. Clicking applies at once (undo brings the week back). Delete asks first; weeks it was applied to keep their blocks.
- Schedule: deleting a time block keeps its tasks planned for that day, in the day's untimed section (Anytime, or your first default section), instead of unplanning them.
- Schedule: hold ⌥ Option (Alt) and drag a time block to duplicate it on another day or time; the original stays put. Hovering a block says so.
- Schedule: the toolbar is one line; under it, one line says what days without blocks show (until a template is the default) and the drag tips: drag to add, move or resize a block, ⌥ drag to duplicate. Apply and Add say you can scroll to see the rest of the week. Make default's tooltip says what a default template does: every day you haven't planned yet gets its blocks, so you build your week once.
- Settings: Welcome page › Show it next time, which says the welcome opens on Today the next time you open the planner.

## v0.7.13 (Dec 14, 2026)
- New-task box: the line under the due, + and ~ lists reads as one action: choose with the arrows, then Enter, Tab or Space to set it. Space picks once you've moved with the arrows, or when what you typed (3d, next wed, 20m) is the highlighted choice; otherwise it's just a space.
- First run: the welcome and the Getting started pill are for new graphs only. A graph that already has projects and plans when it's first opened with this version counts as set up; Settings › Show the welcome still brings the welcome back.
- New-task box: the +plan hint goes once anything is planned (you can still add a week or month alongside a day; the hint just stops asking).
- New-task box: the due and + lists keep matching through a space, so next wed, this fri and in 3 days show their date as you type. A line at the bottom of the due, + and ~ lists says Enter or Tab sets it, and Space does too for one typed out. Tab works like Enter after a typed-out one.
- New-task box: a task being typed survives the once-a-minute refresh (its text, pills and cursor stay put); before, the box could empty itself mid-sentence.
- New-task box: any estimate works, not just the suggested ones (~20m, ~1h25, ~1.5h, or ~20 for minutes): it's offered first in the list, and Enter right after a typed-out one (also due 3d, +next fri) makes it a pill and keeps you in the box instead of adding the task.
- New-task box: a month, a week and a day picked together are all kept, as plans stack elsewhere.
- New-task box: due and + understand relative days and weekdays: 3d, 2w, fri (the next one, or today), this fri, next wed (in next week), tomorrow, 12/23, dec 23.
- New-task box: the #tag and @person hints stay after you pick one, since a task can have several.
- New-task box: picks become colored pills on a line under your text (a project with its color and icon, a tag or person in their own colors and icons, the estimate, due date and plan), followed by the grey hints you haven't used yet; the "New task" lead goes once you type. Typed-out ones (~45m, due fri, +tomorrow) turn into pills when you type the space after them. Hover a pill for its ×, or Backspace at the start of the box to take off the last one.
- due offers its dates as soon as you type it, before the space, with nothing chosen, so Enter still just adds the task and any other letter closes the list. Pick a date… says "calendar" beside it, the word that jumps to it.
- Header: buttons never squeeze or overlap. When the row runs out of room, labels give way in steps (words beside icons, then longer names, then spacing), and only a narrow window gets a second row; Getting started sits up by the title.
- Welcome: the Skip button keeps its size beside the note.
- Getting started: after skipping the welcome, a Getting started pill in the header (while steps are left) or Settings › Show the welcome brings it back.
- Tags for # suggestions: pick which tags on your open tasks to offer (or add them all), from the welcome, Settings, or the # list itself.
- Today: + Task and + Time block side by side at the bottom, and N jumps to adding a task.
- Cards: the notes/subtasks button sits on the detail line, so hover buttons never cover it.
- Master list by due date: hover buttons stay inside the card (they wrap on narrow cards).
- First run: a new graph opens on a welcome with four steps that tick themselves off (find your tasks, set up projects, plan this week, block out your days), what Block & Conquer writes and where, and Skip.
- Setup: the Projects page starts from a neutral set (Work and life, Student, Freelance, or empty), can bring in the pages your open tasks mention most (or are written on) as projects, dragged onto the category each belongs to, and shows the outline it will make; its categories can be renamed, added or removed right there, and starter projects left out. After setup, the Master list says how many open tasks aren't in a project and points old ones to Triage.
- Schedule: an empty Schedule offers a starter week (Focused, Simple) or no time blocks at all: parts of the day (Morning, Afternoon, Evening, or your own) replace Anytime as the default sections.
- Calendar is out of Labs: a Calendar button on Schedule and Today, which explains how to get the Google extension when it isn't installed (or hides itself); a switch in Settings › Schedule.
- Better Tasks: Automatic, Always or Never, side by side, saying whether it found Better Tasks.
- A ? button (and the ? key) shows every shortcut, with a link to the Guide. Empty lists say what to do next.

## v0.7.12 (Dec 14, 2026)
- New-task box: a grey hint says what you can type, (/project #tag @person ~time due +plan), shortened to the symbols where space is tight. Each symbol opens a menu, worked with the arrows and Enter or the mouse: / puts the task in a project or milestone (categories, projects and milestones as cascading columns, or a search once you type), ~ an estimate (with your usual one marked), due a deadline, and + a plan in the Master list and Today (today, tomorrow, this or next week, this or next month, or Pick a date: a calendar worked with the keyboard, where W picks the week and M the month, and pointing at a week number highlights it; type +cal to get there). In Today, a + plan replaces planning it for today. Typed-out forms work too: due fri, due 12/23, +tomorrow, +next-week.
- Categories, projects and milestones: their ⋯ menu stays open while you change things in it (type, color, icon, days, people's roles), saving each change; it closes on Close or a click outside. Changes show at once and the menu updates in place, without redrawing. Due, Planned, a goal, adding someone and renaming open their dialog on top of it, as on a task. People come first, then Due and Planned, as on a task. Days that count shows what it follows now with a dashed outline instead of "(now weekdays)", with a gap before the buttons below.
- Breadcrumbs: a group's breadcrumb sits a little closer to its first task.
- Categories, projects and milestones: their ⋯ menu starts with Due, Planned and People rows that work like a task's. Planned opens the same little calendar: click a week or the month to put it there, or a highlighted one to take it off. People shows who owns or watches it (click the role to switch it, × to remove) and Tag someone.
- Weeks, Days and Today: a project or milestone whose tasks are also planned there on their own starts opened, so those tasks stay in view (you can still close it).
- Autocomplete: # offers only the tags on the Block & Conquer/Tags page, drawn properly as chips. New tags get their starting color written there (Color::), so the page shows it and you can change it.
- Tags: type in the icon box to search the emoji by name, or use your system's emoji picker (⌃⌘Space on a Mac, Windows + . on Windows). Emoji draw in Roam's own font.
- Breadcrumbs: a group's breadcrumb sits closer to its tasks, with more room after the group, so each group reads as one bundle.
- Plans: a task planned for a week or month whose project or milestone is planned there too shows once, inside that project's card, and isn't counted twice in the week's estimate.
- Breadcrumbs: tasks on a plan that live in the same place share one breadcrumb, written once above them and lined up with the checkboxes.
- Tags: the icon choices are 60 emoji for the usual kinds of to-dos (calls, email, writing, bills, errands, health, travel…), named when you point at them.
- Typing # in a task (adding one anywhere in Block & Conquer, or editing its text) offers your tags, categories, projects and milestones; with Collaboration on, @ offers people. Arrows move, Enter or Tab picks, Escape closes. New tags on tasks you add or edit are saved to the Block & Conquer/Tags page, so they're offered next time.
- Tags: picking an icon is an emoji grid (or type any emoji), with No icon to remove it.
- Settings: Show where each task lives shows its three choices side by side instead of a dropdown.

## v0.7.11 (Dec 9, 2026)
- Tags: tags you type on a task show as colored chips after its name instead of sitting in its text. Click a chip (on a card, in the task's details or in Stats) to pick its color and an emoji icon; they're kept on a new Block & Conquer/Tags page.
- Breadcrumbs: a new setting, Show where each task lives (Settings → Tasks), puts a small line above each planned task in Months, Weeks, Days and Today with where it lives: its project and milestone, or the full path with its category. Off by default.
- Stats: the bar beside each tag now matches its percentage (each half spans 100 points, so 32% fills about two thirds of the left half).
- Stats: estimates read as the share of the estimate a task took (100% = right on, 232% = more than twice as long, 50% = half the time), instead of +/− how far off, both in the Estimates figure and by tag.
- Roadmaps: click a stage's bar (it gets an amber ring) and press Delete or Backspace to take it off the timeline, after a confirm. Its tasks stay, and undo brings the dates back.
- Tasks, projects, milestones and Master list items tilt a little while you drag them, like a card lifted off the table.
- Roadmaps: in a roadmap's Weeks, its tasks and milestones show in the roadmap's cream and amber (also in the month plan), the rest of each week's plan fades back until you point at it, and this week is marked in amber, so it never looks like the regular Weeks.
- Roadmaps: "+ New roadmap" lists all your projects again, not just the ones the Mine switch shows. A new roadmap no one is on yet, or one you just made from someone else's project, now shows up right away instead of looking like it wasn't saved. In Mine, Roadmaps shows the ones you're on plus the ones nobody has claimed yet.
- Collaboration: people tagged on a task show as little photos or initials beside it (hover for names), and their names no longer repeat in the task's text. This works for people on the People page, and for anyone written in your own people format.
- Today and Days: dragging a task that has tracked time into another block on the same day moves it, with its tracked time, instead of making a copy.
- Stats: the overall Estimates figure is the average of each task's own percentage, like the by-tag rows. "Days that count for goals and pace" moved to the Stats group in Settings.
- Stats: "Planned timeblocks usage" (was "In blocks") reads "1h20 used of 2h scheduled".
- Stats: estimates cover finished tasks last tracked within the chosen period, using their full time; by-tag rows average each task's own percentage; 0% now reads "right on target".
- Stats: tags ignore capitals (#Drafting and #drafting are one tag). A shorter previous month now counts in full for "same point last period" at month end.
- Goals and pace count weekdays by default. Set `Days:: every day` (or weekdays) on any category, project or milestone from its ⋯ menu; it passes down to what's inside it. Roadmaps use the same setting, and Settings has one default, "Days that count for goals and pace", replacing Roadmaps' own. A monthly goal spanning months uses their average length.
- Months and Weeks: finished tasks no longer appear. Finished projects and milestones do, with a "Hide finished projects and milestones" switch at the bottom of the left sidebar.
- Collaboration: a finished task counts toward its milestone and every project above it.
- Weeks: the lines between months are thinner and grey instead of near-black, so they don't fight the text.
- A finished task still showing on a plan now has a menu: uncheck it, see its context, open it in the sidebar, or delete it.
- Master list: long category, project and milestone names wrap instead of being cut off, and read a touch heavier than tasks.
- Categories, projects and milestones can be renamed by clicking their name (at the top of their menu, or on a selected one in the Master list) and deleted (Delete… in their menu). Renaming one that has its own page asks first, then renames the page so every link and tag follows.
- Confirmation dialogs are a readable width instead of stretching across the screen.

## v0.7.10 (Dec 8, 2026)
- ⌘⇧P on a Mac (Ctrl-Shift-P on Windows) opens Block & Conquer where you left it, and closes it. Change it under Hotkeys in Roam's settings.
- Settings: switches that start on (the left-sidebar link, the Time Tracker mirror, Collaboration's hiding of teammates' plans) now show as on in a fresh install.
- Weeks: in the month plan column, a project's due date sits under its name, so long names aren't cut to a few letters.
- Weeks is easier to read: tasks are plain text rows (a card only on hover) with just their due date and estimate underneath, planned projects are bold rows instead of bars, and months alternate white and light grey instead of the current month in blue. Month lines and both month-plan layouts (column or floating bar) are unchanged.
- Month plan in the sidebar: tasks no longer list which weeks they're placed in (they still show faded once placed).

## v0.7.01 (Dec 8, 2026)
- Timers: Shift-click ▶ to say when you started reads more ways: minutes or hours ago (20, 1h15m, 1.5h) or a time (9:40, 9:40pm, 21:40). A time without am/pm is the latest one that's already passed, so "12:20" just after midnight means 12:20am, and a timer can start before midnight (up to a day back) and still add up when you stop it.
- Toolbar: the people filter (Collaboration) sits in the middle again, with Roadmaps to its right beside Stats.
- Hover buttons are icons, the same set everywhere, with × always last: Context, menu and × on plans, Days and projects; Today adds Tomorrow and Sidebar; Master list tasks get Today and This week.
- Keyboard: L, M, W, S, D and T open Master list, Months, Weeks, Schedule, Days and Today from anywhere (Triage's keys come first while you triage). Point at the tabs to see each one's key. In the Master list, N adds a task and I a milestone (P and C as before), so no key does two things.
- Collaboration: the People page explains itself (photos, Roam user, former teammates), and Settings has a button to open it.

## v0.7.00 (Dec 8, 2026)
- **Labs come with the extension.** Roadmaps, Calendar and Collaboration are now part of the one install, each off until you turn it on in Settings → Labs. A lab that's off doesn't run at all, and one that runs into an error turns itself off until Roam reloads instead of breaking the planner.
  - **Roadmaps:** long projects with a deadline. Drag each stage (milestone) on a timeline, see whether each is on pace, and all your roadmaps' hours a week together.
  - **Calendar:** your Google Calendar events on Schedule and Today, through the Google extension by RoamJS.
  - **Collaboration:** for shared graphs. People on projects, milestones and tasks, each person's own plans, and Mine · Mine + progress · Everyone.
- "+ Add a task" lines have no box at all (Roam's own input styling no longer adds one), and stay short.
- Weeks: the lines between days are dotted, and a little clearer; task bubbles have the same rounded corners as the Master list's cards.
- Master list: a task's title in its details uses the normal text font.
- Behind the scenes: add-on hooks for the Schedule (its toolbar, and things drawn on each day) and Today (above the time blocks).

## v0.6.91 (Dec 7, 2026)
- Faster: graph reads are shared until something changes (instead of being read again by each part of the page), and opening the planner draws it once instead of twice.
- "+ Add a task" lines everywhere use Today's quiet look; tasks on Weeks sit on light bubbles so they read over any month's tint.
- Weeks: weeks are grouped by month (a week goes with the month that has most of its days), with each month's plan in a column beside its weeks. A small icon in the column's header hides it; then the plan for the month you've scrolled to is pinned at the top (always so on phones), with the same icon to bring the column back. Each month's days keep their stepped border and alternating tint, and the current month is tinted light blue.
- Days and Schedule: weekends are narrower (Settings → Schedule → Weekends in Days and Schedule).

## v0.6.9 (Dec 7, 2026)
- Start or stop a task's timer from Roam itself, without opening the planner: the command *Block & Conquer: Start or stop the timer* (hotkey Alt-Shift-T) or the block's right-click menu. It plans the task for today first if needed.
- Settings: one tidy panel with groups you open and close (like Roam Studio's), and changes show at once. Fewer settings: times follow your computer's clock, the pages always start with Block & Conquer/, and the Schedule's start and end are one setting, Schedule hours (e.g. 7 – 22).
- Weeks and Months: a project or milestone placed on a plan covers its tasks, so they grey out in the sidebar ("this whole milestone, that week"), and a task's Planned shows that week.
- Weeks and Months: a task or milestone on a plan shows three buttons on hover: Context, ⋮ (everything else) and × (remove from the plan, always rightmost).
- Days: a 3 · 5 · 7 switch next to the arrows: three days from the one you're on, the week's weekdays, or the whole week.
- Weeks: clearer lines between weeks and months; fainter day numbers behind the weeks.
- Sidebar tabs stay on one line.
- Schedule: a fuller tip on why to build the week's time blocks first, and three example names for a new block.
- Behind the scenes: a project or milestone can carry an estimate on its line (~24h), and add-ons can keep their own tags there.

## v0.6.8 (Dec 7, 2026)
- Sidebar tabs (This week, Left behind…) no longer run over the divider on narrower screens.

## v0.6.7 (Dec 7, 2026)
- Behind the scenes: in a shared graph, plans without a person's tag count as yours only, not as those of a teammate you're looking at.

## v0.6.6 (Dec 7, 2026)
- Behind the scenes: more add-on hooks (task labels, Master list items, the task detail, a node's menu, the Today view, which tasks to show). No changes in behaviour.

## v0.6.5 (Dec 7, 2026)
- Behind the scenes: day, week and month plans can belong to a person, for shared graphs (used by the collaboration add-on on the labs branch). Nothing changes in a solo graph.

## v0.6.4 (Dec 7, 2026)
- Days: tasks in a time block with an estimate total no longer squeeze into one letter per line.

## v0.6.3 (Dec 7, 2026)
- Date picker: a calendar you click once, with the current due date highlighted (no more date field and Set button). Today, Tomorrow and In a week stay as shortcuts.
- Settings shows the installed version, with a link to what's new.

## v0.6.2 (Dec 7, 2026)
- Left behind (sidebar in Weeks and Days): the hover buttons no longer include Today and Tomorrow, so they don't cover the checkbox.
- Due date: picking a date from the calendar sets it at once (typing one still waits for Enter or Set).
- Plan calendar: hovering a week number highlights the whole week.

## v0.6.1 (Dec 7, 2026)
- Behind the scenes: more add-on hooks (changes in inputs, key presses, styles).

## v0.6.0 (Dec 7, 2026)
- A project on a month or week plan can carry hours set aside for it: `[[Project]] ~5h`. It shows as a chip on the project, and counts toward the week's estimate.
- Behind the scenes: hooks that let add-ons (on the labs branch) add a toolbar button, a view, a sidebar tab and settings without changing core code.

## v0.5.0 (Dec 7, 2026)
- New version numbering (above). No changes in behaviour.

## v0.41 (Dec 3, 2026)
- **Stats**, a new button on the right of the toolbar: where your tracked time went, for a day, week, month, quarter or any custom range.
  - Totals by category, stacked by project (click a category for its projects and milestones). Time rolls up, so every minute counts once; tasks without a project show as "No project".
  - Compared with the same point in the previous period.
  - A donut of the split, plus small donuts per day (or per week, or per month), with days still to come showing their planned time.
  - Planned vs tracked: how much of each kind of time block you filled, plus time tracked outside any block, by category.
  - Goals and limits, for projects and kinds of blocks, scaled to the period and marked on pace or behind.
  - Tags, as a separate lens (they overlap, so they don't add to the total). Only a task's own tags by default; a checkbox includes the tags around it. Hide a tag that doesn't belong with its button; hidden tags can be brought back right there or edited in Settings.
  - Estimates vs actual by tag: for finished tasks with an estimate, how much over or under you go on each kind of task.
- The toolbar is in two groups: views and navigation on the left, Stats, Undo, Refresh and Close on the right.

## v0.40 (Dec 3, 2026)
- Schedule: a strip above the grid adds up the week's time in each kind of block (Deep work 15h, Admin 3h…), updating as you add, move and resize blocks. Click a total to give that kind of block a weekly goal (at least) or limit (at most); the strip then shows how far off you are ("5h short of 20h", "1h over the 2h limit"). Hide it with its Hide button.
- Block goals are saved on the Schedule templates page, under "Goals for time blocks" (`Deep work: at least 15h a week`).

## v0.39 (Dec 3, 2026)
- Categories, projects and milestones can have a color, an icon and a time goal, from their ⋯ menu in the Master list (one click each). Projects without a color of their own use their category's. Icons replace the plain folder and flag wherever the node shows up.
- Time goals: at least so much time per day, week or month, and/or at most so much (a limit). Stats (coming next) shows progress.
- They're saved in Roam as lines under the entry on the Projects page: `Color:: violet`, `Icon:: book`, `Goal:: 5h / week`, `Limit:: 4h / week`.
- ⌘Z works even when a dialog has just closed.

## v0.38 (Dec 3, 2026)
- Time estimates. Write `~15m`, `~1h` or `~1h30m` on a task line, or set one from a task's details (⋮ → Estimate, one click). Cards show it as a chip (red once the tracked time passes it).
- Each time block shows the estimated time of its open tasks against its length ("~3h30 of 3h", red when it doesn't fit). Today shows the day's total against the time in its blocks; Days shows it under each day; Weeks shows each week plan's total.

## v0.37 (Dec 3, 2026)
- Phones: Schedule shows one day at a time, picked from a strip of the week's seven days (today by default).
- Touch screens of any size (tablets, unfolded foldables): each task's ⋮ is always visible, since there's no hover to reveal it. Tooltips stay off.
- Phones: Triage fits. Page groups put their buttons under the page name; one-by-one shows the choices in two columns, without keyboard hints.

## v0.36 (Dec 3, 2026)
- A phone layout: tabs in a bottom bar, a slim top bar (arrows, Today, Undo, close), one column at a time. The Master list drills in one level at a time with a Back button; Schedule keeps its week grid and scrolls sideways; tasks show just ⋮. No tooltips on touch screens.

## v0.35 (Dec 2, 2026)
- Fixed: in narrow windows the planner didn't open (or opened only over the left sidebar). It was making room for Roam's right sidebar, which in narrow layouts spans the screen even when closed. Now it only moves aside for a sidebar that's really open and leaves room. Likely the same reason it didn't open in the phone app.

## v0.34 (Dec 2, 2026)
- Tab tooltips: once one has appeared, moving to another tab shows its tooltip right away.
- Undid v0.33's mobile changes; they didn't make it open in the phone app. Mobile stays on the roadmap.

## v0.33 (Dec 2, 2026)
- Tab tooltips are now a small card (tab name, then what it's for) that fades in only after you've rested on a tab for about a second and a half, so they stay out of the way once you know the tabs.
- Opens on phones: the planner now sits above Roam's mobile menus, opens on a tap, and shows an error on screen if anything goes wrong. A first phone layout: full screen, tabs scroll sideways, one column.

## v0.32 (Dec 2, 2026)
- Today: each time block has its own "+ Add a task" line. Type and press Enter to add a task straight into that block; the cursor stays there for the next one.
- Tab tooltips are drawn by Block & Conquer itself (Roam wasn't showing the browser's own).
- Removed the one-time Day plan conversion from v0.31; it has done its job.

## v0.31 (Dec 2, 2026)
- Day plans on the daily note are formatted as headings: "Day plan" (H2) with each time block as an H3. Existing "**Day plan**" blocks are converted once when the extension loads.
- New tasks typed into the planner go under one "Tasks added today" block at the end of the daily note, instead of loose on the page.
- Hover a view tab for a short explanation of what it's for.
- Schedule: the "No time" row no longer squashes its chips into blobs.

## v0.30 (Dec 2, 2026)
- Time format setting: 12-hour ("9–11:30am"), 24-hour ("9:00–11:30"), or Automatic, which follows your computer's clock. Blocks are still written in 24-hour time in your graph.
- README and guide images use full GitHub addresses, so they also show inside Roam Depot.

## v0.29 (Dec 2, 2026)
- Every task's hover buttons end with ⋮, which opens its details (edit, plan, due, project, delete). The details panel has an Edit button for the task's text.

## v0.28 (Dec 2, 2026)
- Right-click now opens the task popup in Roam itself (Roam's own menu was taking the click first).
- Master list keyboard: arrows work straight away, no mouse needed. T adds a task, P a project, M a milestone and C a category, in whatever you're looking at. The add buttons show their key.
- Keyboard focus stays in the planner after clicking around, so Esc and the arrows keep working.

## v0.27 (Dec 2, 2026)
- Edit any task in place: click its text, type, Enter to save (Esc cancels). In the Master list columns, click the selected task's text. Due dates and tags stay editable as plain text.
- Right-click any task, anywhere, for its details: the same panel as in the Master list (plan, due, project, delete…). Esc or a click outside closes it.

## v0.26 (Dec 2, 2026)
- The Today / This week / This month button is dark only while you're on the current period (in Weeks, while the current week is in view); otherwise it's a light button that takes you back.
- Days: all seven days fit again. Long words and due-date labels had been forcing the columns wider than the window (a side effect of v0.24's hyphenation change).

## v0.25 (Dec 2, 2026)
- Days view gets the ◆ Due dates toggle too: what's due shows under each day's header.

## v0.24 (Dec 2, 2026)
- Task due dates on the calendars stand out more (a red edge), alongside project and milestone deadlines.
- Long words in narrow columns (Days view) no longer split mid-word without a hyphen.
- Guide screenshots for Days and the Triage workflow.

## v0.23 (Dec 2, 2026)
- Delete tasks from the Master list detail ("Delete…"). It asks first, then removes the block (with its notes and subtasks) and its month, week and day plans. Tracked time stays on its days as a record. Undo brings it all back.

## v0.22 (Dec 2, 2026)
- Demo week for the screenshots has a different schedule each day.

## v0.21 (Dec 2, 2026)
- Time Tracker mirror keeps completed projects, so their time stats keep working.
- "Mirror projects to Time Tracker" and "Link in Roam's left sidebar" now show as on in Settings by default (they were already on, the switches just didn't say so).
- README screenshots (from demo data).

## v0.20 (Dec 2, 2026)
- Time Tracker categories: your categories, projects and milestones are mirrored as plain text, in the same hierarchy, under the Categories block on [[roam/depot/time tracker]], after anything you put there yourself (which is never touched). Kept up to date whether you edit in the planner or on the Projects page directly; completed projects drop off (changed in v0.21). Setting: "Mirror projects to Time Tracker".
- README rewritten as a short introduction; the full reference moved to GUIDE.md.

## v0.19 (Dec 2, 2026)
- When a broader plan no longer fits and gets dropped, a toast says so: "This task was planned for December, but since you chose week 2 (Jan 3–9), the month plan has been dropped." (Undo brings it back.) Longer toasts stay up longer.

## v0.18 (Dec 2, 2026)
- Plans stack. A task can be planned for a month, a week in it and a day in that week at once; the Planned value shows them all ("December · Week 51 · Thu, Dec 17").
- One click in the plan calendar plans it and closes. Picking something more specific than what's there adds to it, no questions. Picking the same level moves it (one month, one week, one day at a time).
- Picking something more general than an existing plan asks: "This is already planned for … Do you want to remove that and just plan it for …?" with Just …, Keep both, or Cancel.
- A general plan that no longer contains the new one is dropped (planning a January week drops a December month plan).

## v0.17 (Dec 2, 2026)
- Planning from the Master list detail is one interaction: click the Planned value, then click a day, a week number or the month. It closes and replaces the task's other upcoming plans (days with tracked time stay as a record). A planned day also lights up its week and month. "Unplan" clears it.
- The view tabs (Master list … Today) sit in exactly the same spot on every screen: the header is now two fixed rows, title and timer on top, tabs first on the second row.
- Much faster: data is read once and reused while you move around, and re-read only after a change, an undo, Refresh, or an edit in Roam itself.
- Today and Days get a "Left behind" sidebar tab: tasks planned for an earlier day and not done (and not planned again), newest first, with "All → today".

## v0.16 (Dec 2, 2026)
- Projects and milestones take a due date from their ⋯ / right-click menu (written as `due [[date]]` on the Projects page).
- "◆ Due dates" toggle on Weeks, Months and Schedule marks due dates of tasks, projects and milestones on the calendar: a row of chips per week, underlined days in the week strips and month mini-calendars plus a list of project and milestone deadlines per month, and chips in Schedule's No-time row.
- Hover buttons on task cards float over the text instead of pushing it around.
- Today's task cards are leaner: Tomorrow, remove, open and Context (no Due or Pick-a-day).
- Task detail in the Master list: "Set" next to Planned opens a mini calendar. Click a day to plan the day, a week number for the week, the month name for the month. What's already planned is highlighted.
- Shift-click the ▶ timer button to start it in the past: minutes ago ("20", "1h15m") or a clock time ("9:40"). A timer already running stops at that time.
- Master-list rows show short due dates ("Dec 17") so names don't get squeezed.

## v0.15 (Dec 2, 2026)
- Change a master-list entry between category, project and milestone without leaving Block & Conquer: the ⋯ button on its row, or right-click it (also works in the sidebar's Projects tab). The tag and checkbox on the Projects page update to match; undoable.
- Checking off a project or milestone asks first.
- The running timer floats in the bottom-right corner of Roam while the planner is closed. Click it to open Today, or Stop it right there.

## v0.14 (Dec 2, 2026)
- Time-block colors: pick one of eight in a block's Edit dialog. The color goes with the name, so every "Deep work" block (Schedule, Days, Today, templates) shares it. Dark mode uses darker versions automatically.
- Timer button stays fixed on the far right of a task card, hovered or not.
- Optional "Block & Conquer" link in Roam's left sidebar, under All Pages (Settings → "Link in Roam's left sidebar", on by default).

## v0.13 (Dec 2, 2026)
- Today: "+ Add time block" (with or without times), and an Edit button on each block to rename, retime or delete it. All undoable.
- Days with no time blocks and no default template now start with one section, "Anytime" (Settings → "Default day sections" to change).

## v0.12 (Dec 2, 2026)
- Projects and milestones: checkboxes on the Projects page are projects and milestones, not tasks. Check one off to mark it done and hide it; add `due [[date]]` for a due date.
- Type tags (`#project`, `#milestone`) are the source of truth. New entries are tagged automatically by level (2 = project, 3+ = milestone); edit the tag to override. Top-level entries are categories.
- Milestones get a diamond icon, due chips, and a "+ Milestone" button under projects. Projects and milestones can be planned into months and weeks.
- An explanation block at the top of the Projects page.
- Process mode (still experimental): Today / This week / This month in one row; "Not a task" renamed "No longer needed"; skip with → or Tab, and keys now work even when Roam would grab them.

## v0.11 (Dec 2, 2026), experimental
- Process mode for Triage and Inbox (Master list → "Process Triage & Inbox →"): tasks grouped by the page they were written on, with one-click decisions for a whole page (Someday / not tasks / all done), then one task at a time with its context and single-key decisions (D done, N not a task, S Someday, P project, T/W/M today/week/month, U due date, → skip). Every decision undoes with ⌘Z.
- Trial feature: to drop it, restore `versions/v0.10/`.

## v0.10 (Dec 2, 2026)
- **Undo**: ↶ button and ⌘Z reverse the last change as one step (checkbox, move, reschedule, removal with time logs, template, Better Tasks edits). Up to 50 steps.
- Inline due dates read and write in plain English: `due [[December 20th, 2026]]` (also `due: [[…]]` and the older `📅 [[…]]`). Only date links count, so "due [[Steve]]" stays as written.

## v0.9 (Dec 2, 2026)
- "Better Tasks user?" setting (Automatic / Yes / No). With Better Tasks installed, changes go through its own `bt_modify` tool and use your configured attribute names.
- Better Tasks users: planning a task for a day sets its start date to that day, so Better Tasks' Today view agrees with Block & Conquer.
- Without Better Tasks: due, Someday and project are written on the task line (`📅 [[date]]`, `#someday`, `#[[Project]]`).

## v0.8 (Dec 2, 2026)
- Renamed to **Block & Conquer**; default namespace `Block & Conquer/`.
- Changing the namespace setting now offers to rename existing pages.
- A task is planned for one day at a time: planning it again moves it (entries with logged time stay as a record). Option-drag adds an extra day.
- Fixed: the ▶ timer button was covered by the hover menu.

## v0.7 (Dec 2, 2026)
- Context view: see a task where it was written (page, parent, surrounding blocks, its notes and subtasks), and open it, alone or with its surroundings, in Roam's right sidebar.
- The planner now stays open beside the right sidebar instead of closing.
- Badges show a task's notes and subtasks (☑ done/total).
- Removed the one-time migration from old `plan/…` pages.

## v0.6 (Dec 2, 2026)
- All pages under one `Planner/` namespace: `Planner/Projects`, `Planner/Schedule templates`, and one page per year (`Planner/2026`).
- Month and week plans are blocks on the year page instead of separate pages, so breadcrumbs read "Planner/2026 › Week 49 · Nov 29 – Dec 5".
- Day plans use a plain `**Day plan**` block (no `#[[plan/day]]` tag).
- One-click cleanup banner moves old `plan/…` pages into the new layout and deletes them.

## v0.5 (Dec 2, 2026)
- Planning down a level keeps the item on the level above: a task or project can be on a month, a week and a day at once.
- Weeks view month rows show only items not yet in a week.
- Sidebars grey out what's already planned at the current stage. Day-scheduled tasks are grey everywhere, the master list included.
- Month cards grow to fit their contents, so the add field is always reachable.
- Fixed: the ✕, refresh, Stop and "Create the page" buttons did nothing.
- Header tabs now run left to right in planning order: Master list, Months, Weeks, Schedule, Days, Today.

## v0.4 (Dec 2, 2026)
- New **Months** view (12 months from last month) and **Schedule** view (time-grid editor with click-and-drag blocks and week templates).
- Projects can be planned into months and weeks. Planned projects bring their open tasks along in the sidebar.
- Sidebar tabs in every planning view: Planned / Projects (collapsible tree) / Due.
- Due date, Someday and project are stored as Better Tasks attributes. Inline `📅` and `#someday` are still read.
- New top-bar icon in Roam's line style. Softer alternate-month shading in Weeks.
- The week scheduler page is replaced by templates (`plan/schedule templates`).

## v0.3 (Dec 2, 2026)
- Master list as Finder-style columns. Styling from the Week Planner mockup. See `versions/v0.3/`.
