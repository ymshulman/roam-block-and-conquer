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

Press ▶ on a task in a time block to start a timer, and ■ to stop it. Timers use the format of the Time Tracker extension from Roam Depot, so the two extensions agree. Shift-click ▶ if you started earlier: enter "20" (minutes ago), "1h15m", or a time like "9:40". While the planner is closed, a running timer floats in the corner of Roam.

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
