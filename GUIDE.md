# Block & Conquer: the guide

Everything Block & Conquer does, and where it keeps things in your graph. For the short version, see the [README](README.md).

## How it works

Any `{{[[TODO]]}}` block in your graph is a task, wherever you wrote it. Due dates aren't do dates: instead of waiting for deadlines, you decide when you'll work on things, from big to small. You organize projects on one page, then plan in stages:

1. **Months.** What will you work on each month? Drag project milestones or tasks into a month.
2. **Weeks.** Each month's plan, including the open tasks of its projects, is in the sidebar and beside its weeks. Drag them into the weeks you'll work on them.
3. **Schedule.** Build your week's timeblocks first, to fit the way your brain works: deep work when you're sharpest, email and meetings bundled together, since getting back into a task after switching takes 8 to 20 minutes. Draw blocks by dragging in the grid ("9:00–12:00 Deep work"), or apply a saved template. Give a block a color and every block with that name gets the same one.
4. **Days.** Slot the week's tasks into those timeblocks on specific days.
5. **Today.** Conquer the day: start and stop timers, check things off, and pick up what was left behind from earlier days.

A task can be planned for a month, a week and a day at the same time. Planning more specifically adds to what's there. Planning more generally (say, back to just the month) asks before removing the more specific plans. In each view's sidebar, anything already planned for that stage is greyed out, so you can see what's left.

### The views

- **Master list.** Every open task in Finder-style columns (category › project › milestone › task), or as a board grouped by due date. Select a task to see its details, or delete it. Click **Planned** to plan it for a day, a week or a month in one click. Use the arrow keys to move around; press T to add a task, P a project, M a milestone or C a category to whatever you're looking at. Use a project's **⋯** menu (or right-click) to make it a category, project or milestone, give it a color, an icon, a time goal or a due date, or mark it done. Projects without a color of their own use their category's. A time goal is at least (or, as a limit, at most) so much time a day, week or month; Stats shows your progress.
- **Months.** Twelve months at a glance, each with its plan and a mini calendar.
- **Weeks.** Weeks laid out as a calendar, grouped by month (a week goes with the month that has most of its days). Each month's plan sits in a column beside its weeks, so you can plan the month right there. The small icon in the column's header hides it; the plan for the month you've scrolled to is then pinned at the top instead, with the same icon to bring the column back (on a phone it's always pinned at the top). Each month's days have a stepped border around them, months alternate tint, and the current month is light blue.
- **Schedule.** The week's timeblocks. Had a great week? Save it as a template. A strip above the grid totals the week's hours in each kind of block (Deep work, Admin…). Click a total to give that kind of block a weekly minimum or maximum, and the strip shows how far off you are while you lay out the week.
- **Days.** The days of the week side by side, with their time blocks. The **3 · 5 · 7** switch next to the arrows shows three days from the one you're on, the week's weekdays, or the whole week.

![Days: the week's days side by side, with their time blocks](https://raw.githubusercontent.com/ymshulman/roam-block-and-conquer/main/docs/screenshots/days.png)

- **Today.** Just the day's timeblocks and tasks, with timers. Timers are compared with any estimates you set, and Stats later shows which kinds of tasks (#planning, #drafting…) tend to take longer than expected. Type into a block's "+ Add a task" line to add a task straight into it. (On Weeks and Months, the same quiet "+ Add a task" line adds to that week's or month's plan.)

Each view has a sidebar with tabs:

- **This week** or **This month**: the period you're planning from.
- **Left behind** (Today and Days): tasks planned for an earlier day that aren't done.
- **Projects**: your projects as a collapsible tree.
- **Due**: overdue, today, the next 7 days, and later.

The **◆ Due dates** button on Weeks, Months, Schedule and Days marks when tasks, projects and milestones are due.

### Stats

The **Stats** button on the right of the toolbar shows where your tracked time went, for a day, a week, a month, a quarter or a custom range. Time comes from the timers in your day plans.

- **Where your time went:** each category's total, stacked by project. Click a category to see its projects and milestones. Time rolls up from milestones to projects to categories, so every minute counts once; time on tasks without a project shows as "No project". Each figure is compared with the same point in the previous period.
- **The split:** the share of each category, and small donuts per day (or per week in a month, per month in a quarter). Days still to come show their planned time.
- **Estimates vs actual, by kind of task:** for finished tasks with an estimate, grouped by their own tags, how much over or under you went on average.
- **Planned vs tracked:** how much of each kind of time block you filled with tracked time, and how much you tracked outside any block.
- **Goals & limits:** project goals (from the Master list) and weekly goals for kinds of blocks (from Schedule), scaled to the period, and whether you're on pace.
- **Tags:** time by tag. Tags overlap, so they never add up to the total. Only a task's own tags count, unless you tick the box to include tags from the blocks and projects around it. A tag's hide button takes it out of Stats; bring it back from the Hidden list underneath, or edit the list in Settings.

![Stats: tracked time by category and project, planned vs tracked time blocks](https://raw.githubusercontent.com/ymshulman/roam-block-and-conquer/main/docs/screenshots/stats.png)

### Editing tasks

Hover a task and click **⋮** for its details: edit its text, plan it, set its due date, move it to a project, or delete it. You can also click a task's text to edit it in place (Enter saves, Esc cancels), or right-click a task for its details.

On a week or month plan, a task or milestone shows three buttons on hover: **Context**, **⋮** (plan it elsewhere, due date and the rest) and **×**, which takes it off that plan (the task itself stays).

### Time estimates

Write an estimate on the task line: `~15m`, `~1h`, `~1h30m` (or set it from the task's details: ⋮ → Estimate). Cards show it, and it turns red once you've tracked more than that. Each time block shows the estimated time of its open tasks against the block's length ("~3h30 of 3h"), red when it doesn't fit. Today totals the day against the time in its blocks, Days shows the same under each day, and Weeks totals each week's plan.

### Timers

Press ▶ on a task in a time block to start a timer, and ■ to stop it. Timers use the format of the Time Tracker extension from Roam Depot, so the two extensions agree. Shift-click ▶ if you started earlier: enter "20" (minutes ago), "1h15m", or a time like "9:40", "9:40pm" or "21:40". A time without am/pm means the most recent one that has passed, and it can be before midnight. While the planner is closed, a running timer floats in the corner of Roam.

### Also

- **Context.** A badge on a task shows its notes and subtasks. Click it to see where the task was written, and open it in Roam's right sidebar. The planner moves aside so both stay usable.
- **Undo.** ↶ Undo (or ⌘Z) reverses the last change, whether it's a checkbox, a drag or a whole template. It goes back up to 50 steps.
- **Inbox and Triage.** Tasks that aren't filed under a project are in the **Inbox**. Ones older than 90 days, with no due date and never planned, move to **Triage**. *Process Triage & Inbox* (experimental) lets you clear them a page at a time, or one by one with single keys.

![Triage, grouped by page: clear a whole page at once](https://raw.githubusercontent.com/ymshulman/roam-block-and-conquer/main/docs/screenshots/triage.png)

![Triage, one by one: single-key decisions with the task's context](https://raw.githubusercontent.com/ymshulman/roam-block-and-conquer/main/docs/screenshots/triage-one.png)

- **From anywhere in Roam.** With the cursor in a block, use the command palette or the block's right-click menu: *Plan for today*, *Plan for tomorrow*, *Plan for a day…*, *Add to this week*, *Add to this month*, *Set due date…*.
- **Time tracking from Roam.** In any block (a task, or its entry in a day plan), *Block & Conquer: Start or stop the timer* (hotkey **Alt-Shift-T**, which you can change in Roam's hotkey settings) starts its timer, planning it for today first if needed, or stops it if it's running. With the cursor in no block, it stops whatever's running. It's in the block's right-click menu too.

### On a phone

In Roam's mobile app, open Block & Conquer from its link in the left sidebar. The tabs sit in a bar at the bottom of the screen. The Master list opens one level at a time (tap to go in, Back to go out), and each task's **⋮** opens its details, where you can plan, edit or delete it.

## Where things live in your graph

Everything is plain Roam blocks and pages, so your plans are readable and editable without the extension. Block & Conquer's pages all start with `Block & Conquer/`.

| What | Where |
|---|---|
| Categories, projects and milestones | `Block & Conquer/Projects`. Top-level blocks are categories, the blocks under them are projects (`#project`), and the blocks under those are milestones (`#milestone`). Tags are added automatically by level; edit a tag to change the type. Projects and milestones have a checkbox and can carry `due [[date]]`. |
| Colors, icons and time goals | Lines under the category, project or milestone on the Projects page: `Color:: violet`, `Icon:: book`, `Goal:: 5h / week`, `Limit:: 4h / week`. |
| Time estimates | On the task line: `~45m`, `~1h30m`. |
| Which project a task belongs to | A tag or link to the project's page (`#[[Writing]]`), or being written on or under that page. |
| Month and week plans | One page per year, such as `Block & Conquer/2026`, with blocks like `December` and `Week 49 · Nov 29 – Dec 5` holding `((task))` references and `[[Project]]` links. |
| Day plans and time blocks | A "Day plan" heading (H2) on the daily note, with time blocks under it as H3 headings (`9:00-11:00 Deep work`) and `((task))` references under those. |
| New tasks typed into the planner | Under a "Tasks added today" block at the end of that day's daily note. |
| Schedule templates | `Block & Conquer/Schedule templates`: template › weekday (or Weekdays / Weekend / Default) › time blocks. Weekly goals for kinds of blocks are on the same page, under "Goals for time blocks" (`Deep work: at least 15h a week`). |
| Time logs | Under the task's entry in a day plan: `` `10:05` - `10:40` (**35'**) ``. |
| Due date, Someday, project | On the task line in plain English: `due [[December 15th, 2026]]`, `#someday`, `#[[Writing]]`. |

### Better Tasks

If you use [Better Tasks](https://github.com/mlava/better-tasks), Block & Conquer reads and writes its attributes (due, start, project, Someday) through Better Tasks itself, using your attribute names. Planning a task for a day also sets its start date, so Better Tasks' Today view matches your plan. This switches on automatically when Better Tasks is installed. You can also set it in Settings ("Better Tasks user?").

### Time Tracker categories

If you use the Time Tracker extension, Block & Conquer keeps your categories, projects and milestones listed as Time Tracker categories, in plain text and in the same hierarchy. They go under the **Categories** block on `[[roam/depot/time tracker]]`, after any categories you added yourself, which are never touched. The list stays current whether you change projects in the planner or directly on the Projects page. Completed projects stay on the list, so Time Tracker's stats for them keep working.

## Labs

Optional, experimental features, in the same install. Each is off until you turn it on in **Settings → Block & Conquer → Labs**, and its own settings show while it's on. A lab that's off doesn't run at all, and if one ever runs into an error it turns itself off until Roam reloads, without affecting anything else.

### Roadmaps

For long projects with a deadline: a thesis, a grant, a book.

- **A roadmap is a project tagged `#roadmap`.** Make one with **Roadmaps → + New roadmap**: name a new project, or pick an existing one. Its **milestones are the stages**, and its **due date is the deadline**.
- **All roadmaps** shows every roadmap on one timeline, with a **Hours a week** strip underneath: what your stages' estimates add up to each week. The dashed line is the room you have: type it in (**Room for … h a week**, also in Settings), or leave it empty to use what you usually track in a week. Weeks over it turn red. Stages with no time estimated say so, since they aren't in the hours. Click a stage (its name or its bar) to see its details on the right; click anywhere else to close them. Stages without dates wait on the right until you click their row to place them.
- **The timeline** has a line for each week and a tiny calendar for each month, so you can see which dates a week line stands for.
- **Drag a bar** to move a stage, or drag its ends to change its dates. While you drag, a tip shows the dates with their weekdays (Mon Dec 7 → Thu Dec 17) and the hours a week it comes to.
- **Estimates are optional.** Type a stage's hours in its details (just the number), or leave it empty and it adds up its tasks' estimates. It's written as `~10h` on the stage's line. Estimates only feed the Hours a week strip; the forecast doesn't need them.
- **Stages can overlap**: a stage follows the one above it, starts on its own date, or starts when another stage is 25/50/75% done.
- **The pace** is tasks done against days gone, within each stage (weighted by estimates when the tasks have them). Weekdays count by default; switch a roadmap to every day in its ⋯ menu. When a stage is behind, its bar grows a red dashed tail to where it's heading, and you choose: **Keep the dates** (you'll give it more time) or **Move its end** to the forecast, along with the stages that follow.
- **One buffer** sits between the forecast finish and the deadline, instead of padding every stage.
- **Changes** you make (moving a stage, its estimate, keeping its dates) are logged under the roadmap's project, nested in a collapsed `Changes::` block at the end, with plain dates (nothing lands on your daily notes). The roadmap's Timeline shows the latest ones.
- **Check-ins**: when a stage runs behind (by a week, by default; change it in Settings), a dot appears on the Roadmaps button and a note at the top of Weeks.
- **Archive** a finished or paused roadmap from its ⋯ menu. That only swaps the tag to `#roadmap-archived`; nothing is deleted. Archived roadmaps are under **Archived** in the band. **Make it a plain project** (same menu) takes the tag off: it leaves Roadmaps and stays an ordinary project in your Master list.
- **Two screens per roadmap**: **Timeline** (the stages, numbers at the top, the selected stage's details) and **Weeks** (drag a whole stage or its tasks onto weeks). **View tasks in Master list** (in a stage's details, and under its tasks on the Weeks screen) opens the stage in the Master list.
- In the regular **Weeks** view, the sidebar has a **Roadmaps** tab with this month's stages and their unplanned tasks.

What it writes in your graph (all of it plain text you can edit by hand):

```
[[Grant proposal]] due [[March 31st, 2027]] #roadmap #project
    {{[[TODO]]}} [[Aims page]] ~10h due [[December 18th, 2026]] #milestone
        Starts:: after [[Lit review]] at 75%
    {{[[TODO]]}} [[Methods]] ~30h due [[January 22nd, 2027]] #milestone
        Starts:: [[December 14th, 2026]]
    Changes::                       (collapsed)
        Dec 7, 2026 · Aims page moved its end to Mon, Jan 4 (its pace)
```

A stage with no `Starts::` follows the one above it. `Days:: every day` under the project counts weekends.

### Calendar

Your Google Calendar events on **Schedule** and **Today**, so you can lay out your timeblocks around meetings.

- It reads your events through the **Google** extension by RoamJS (Roam Depot). Install it, sign in to Google in its settings and link your calendars there; its filters (like skipping free events) apply here too. Then turn on **Labs: Calendar**.
- **Schedule** shows each event at its time, on the right side of its day (time blocks keep the rest), and all-day events in the No time row. **↻ Calendar** gets the week's events again.
- **Today** lists the day's events above its time blocks, with **↻ Refresh**.
- Events are fetched the first time you look at a week or day. If you start drawing new blocks and the week's events are an hour old or more, a note suggests a refresh.
- Click an event to open it in Google Calendar. Nothing is written to your graph.

### Collaboration

For shared graphs, like a research lab's. Turn on **Labs: Collaboration**, then fill in **Collaboration: you are** (your name as it's written in the graph). Until then nothing changes, and a solo graph never needs it.

- **People are written your lab's way.** Set the pattern in Settings: `[[{name}]]`, `[[People/{name}]]`, `#{name}`… With plain `[[{name}]]`, only people on the roster count (otherwise every page link would be a person).
- **The roster** is the page `Block & Conquer/People`: one block per person, with an optional `Photo::` (a pasted image) for their avatar and `Status:: former` for people who've left. Former members drop out of the Everyone view and the People menu, but keep their name on old work.
- **Tag people on a task** by writing them on the task line (or **Tag someone** in the task's detail). **On a project or milestone**, use its ⋯ menu → People: each person **Owns** or is **Watching**. By default, people added to a milestone own it (its tasks are theirs unless a task is tagged to someone else) and people added to a project watch it. Both defaults are in Settings; flip anyone in the menu.
- **Your own plans.** Your day, week and month plans carry one tag, `#[[Plans/Your Name]]`. **Show only my plans in Roam** (on by default) hides teammates' plans on daily notes and the year pages, so nobody needs Roam's filters. Plans without a tag (from before) count as yours.
- **One switch for whose work you see**, at the top right: **Mine** (only your tasks), **Mine + progress** (yours, plus a column on Today with how the milestones are going in projects you're on), and **Everyone** (all tasks; on Today, pick whose day to look at). A task nobody is tagged on, in a milestone or project nobody owns, is yours if you wrote it.
- **With Roadmaps:** stages and roadmaps show their owners, Mine lists only the roadmaps you're on, and a stage's pace counts everyone's finished tasks.

What it writes:

```
[[Grant proposal]] #project
    Owner:: [[Michael]]
    Watching:: [[Ana Ruiz]] [[Dana Levi]]
{{[[TODO]]}} Pilot the survey with [[Ben Okafor]]
Day plan #[[Plans/Michael]]        (on the daily note; Week plan / Month plan on the year page)
```

## Settings

In Roam's **Settings → Block & Conquer**, in groups you open and close (General, Schedule, Tasks, Stats, and Labs on the labs build):

- **Week starts on:** Sunday or Monday.
- **Schedule hours:** when the Schedule grid starts and ends, like `7 – 22`.
- **Weekends in Days and Schedule:** Narrower (the default) or the same as weekdays.
- **Default day sections:** what a day with no time blocks starts with (default: Anytime).
- **Better Tasks user?:** Automatic, Yes or No.
- **Triage threshold:** how many days old an unfiled task must be to count as Triage (default: 90).
- **Tags hidden from Stats:** a comma-separated list; tags you hide in Stats are added here.
- **Link in Roam's left sidebar:** on or off.
- **Mirror projects to Time Tracker:** on or off (see below).
