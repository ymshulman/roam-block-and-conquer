# Block & Conquer: the guide

If you use Roam, your tasks are probably everywhere: a `TODO` in yesterday's meeting notes, three on a project page, one buried under a book you were reading in March. Roam is great at capturing them where the thinking happens. It has never had a good place to see them all, decide what to do when, and actually do it.

That's what Block & Conquer adds. Three ideas run through it:

- **Your tasks stay where you wrote them.** Nothing is moved or copied. The planner shows them, with their context one click away.
- **You plan from the big picture down.** Due dates aren't do dates. Decide what matters this month, then which week, then which day and timeblock.
- **It's all still Roam.** Every plan is ordinary blocks and pages you can read and edit without the extension.

This guide follows the way you'd use it: get your tasks in order once, then a planning rhythm (month, week, day), then a look back at where the time went. The details are at the end, under [Reference](#reference).

---

## Start here: get your tasks in one place

Open Block & Conquer with the checklist button in Roam's top bar (or its link in the left sidebar, or **Block & Conquer: Open** in the command palette).

Start in the **Master list**. It's every open `{{[[TODO]]}}` in your graph, in columns like a file browser: category › project › milestone › task.

![Master list: categories, projects and tasks in columns, with a task's details](https://raw.githubusercontent.com/ymshulman/roam-block-and-conquer/main/docs/screenshots/master.png)

**Set up your projects.** They live on one page, `Block & Conquer/Projects`: categories at the top level (Work, Home…), projects under them, milestones under those. Add them on that page or right in the Master list (press **C**, **P** or **I**). A task belongs to a project when it links to it (`#[[Website redesign]]`) or is written on or under that project's page. You can also drag a task onto a project in the Master list.

**Put projects in your own order.** Drag a category, project or milestone up or down in its column. The order is the one on `Block & Conquer/Projects`, so you can also change it there.

**Put tasks in your own order.** Tasks are listed by due date, then newest first. To choose the order yourself, drag a task up or down in its column (a project, a milestone, the Inbox or Someday). Tasks you add there afterwards go at the end, and the sidebar lists them in the same order. **Sort by due date**, at the top of the column, goes back. In a shared graph, everyone sees the same order.

**Add several tasks in a row:** press **N** (here or in Today), type a task and press Enter, and the box is ready for the next one. Escape, or Enter on an empty box, closes it.

**Everything else lands in the Inbox,** so nothing is lost. Tasks older than 90 days with no due date and no plan move to **Triage**. Planning one takes it off Triage only until the day, week or month you planned it for is over: if it still isn't done, it's back. **Process Triage & Inbox** walks you through them, a group at a time (by page; by the pages they mention; or on a Timeline, newest first by week or month, with daily notes by the day they were written and other pages by when they, or each of their tasks, were last edited or created; a filter bar, which you can hide, narrows them to daily notes or to tasks that mention a page, or hides those; tick a task's box to mark it done, or mark a whole group at once, with an Undo button right after) or one by one with single keys: done, no longer needed, someday, plan it for today, this week or this month, file it in a project, or give it a due date.

![Triage in groups: old tasks by the page they were written on, with a filter](https://raw.githubusercontent.com/ymshulman/roam-block-and-conquer/main/docs/screenshots/triage.png)

![Triage, one by one: single-key decisions with the task's context](https://raw.githubusercontent.com/ymshulman/roam-block-and-conquer/main/docs/screenshots/triage-one.png)

---

**Add a task anywhere** (in the Master list, Today, or a week or month) and the grey hint shows what you can type along with it. Each symbol opens a menu, worked with the arrows and Enter or the mouse:

- `/` puts it in a project or milestone: categories, projects and milestones as columns (→ opens, ← goes back), or type a few letters to search.
- `#` a tag, and `@` a person (with Collaboration on).
- `~` an estimate (15m to 2h; the one you give most often is marked). If the task has a tag, like `#calls`, and that kind of task usually takes longer or shorter than you estimate, it says so and shows how long each choice is likely to take. That needs at least 5 finished tasks with that tag and an estimate, worked on in the past 3 months.
- `due ` a deadline: today, the days ahead, next week, end of month, or Pick a date.
- `+` a plan, in the Master list and Today: today, tomorrow, this or next week, this or next month, or Pick a date (type `+cal` to jump there). In its calendar, arrows move, Enter plans the day, W the week and M the month; pointing at a week number highlights the week. In Today, a + plan replaces planning it for today.

What you pick shows as colored pills under your text, with the hints you haven't used yet; hover a pill for its × to take it off. You can also type them out: any estimate (`~20m`, `~1h25`), and for `due` and `+` a day in words (`3d`, `2w`, `fri`, `next wed`, `tomorrow`, `12/23`, `dec 23`) or, for `+`, `week`, `next-week`, `month`. They turn into pills when you type a space or press Enter after them. A month, a week and a day can all be picked at once.

**Add notes as you type.** `--` starts a note, and each further `--` starts another: `Call the plumber --555-1234 --ask about the boiler` makes a task with two notes under it, as ordinary blocks in Roam. Spaces around it don't matter. What you type in a note stays plain text, so dates, tags and estimates go before the first `--`. It works when you edit a task's text too. A `--` in a web address, a `[[link]]` or `` `code` `` is left alone, and so is a long dash you paste in.

## Plan your month

**Months** shows twelve months at a glance, each with a small calendar and the due dates that fall in it. Drag projects, milestones or single tasks from the sidebar into the months you'll work on them. Finished tasks don't show; a switch under the sidebar hides finished projects and milestones too. That's your month plan: what you're taking on, not yet when.

![Months: twelve months, each with its plan, due dates and a small calendar](https://raw.githubusercontent.com/ymshulman/roam-block-and-conquer/main/docs/screenshots/months.png)

## Plan your weeks

**Weeks** lays the weeks out as a calendar, grouped by month, with each month's plan in a column beside its weeks. Drag from the month plan (or the sidebar) into the week you'll do it. Both list a planned project's milestones too (open the project in the month plan to see them), so you can give each one its own week. Drop a whole milestone on a week to mean "all of this, that week".

![Weeks: each week's plan on a calendar, with the month's plan beside its weeks](https://raw.githubusercontent.com/ymshulman/roam-block-and-conquer/main/docs/screenshots/weeks.png)

Plans stack: a task can be in a month, a week and a day at once. Whatever you've already placed is greyed out in the sidebar, so you can see what's left to plan.

## Build your week before you fill it

This is the step most planners skip. In **Schedule**, lay out your week's timeblocks first, to fit the way your brain works: deep work when you're sharpest, email and meetings bundled together, since getting back into a task after switching takes 8 to 20 minutes. Drag in the grid to draw a block; drag it to move it, or its bottom edge to resize. Hold ⌥ Option (Alt on Windows) while dragging a block to copy it to another day. Save a week you like as a template and **Make default**: every day you haven't planned yet gets those blocks, so you build your schedule once instead of every week. In the **Templates** menu, pointing at Apply to week or Add to week shows the template on the week, in a dashed outline, before you click. Deleting a block keeps its tasks planned for the day.

![Schedule: a week of color-coded timeblocks with Google Calendar events, and the week's hours for each kind of block](https://raw.githubusercontent.com/ymshulman/roam-block-and-conquer/main/docs/screenshots/schedule.png)

- **Had a great week? Save it as a template,** and apply it to the next one in a click. If some of its days only show your default template's blocks, you choose whether to include those.
- **The strip on top totals your hours** for each kind of block. Click one to set a weekly minimum or maximum ("at least 15h of deep work").
- Give a block a color, and every block with that name gets it.

### Calendar: your meetings on your schedule

Your Google Calendar events on **Schedule**, **Days** and **Today**, so you can build your timeblocks around them. It reads them through the **Google** extension by RoamJS (install it from Roam Depot and sign in there). Events are only shown, never written to your graph. **↻ Calendar** on Schedule, **↻ Refresh** on Today and **⟳** at the top of Days get them again. To hide them, turn off **Show Google Calendar events** in Settings.

## Fill your days

**Days** puts the week's days side by side, with their timeblocks. Drag the week's tasks into the block where you'll do them. The **3 · 5 · 7** switch shows three days, the weekdays, or the whole week.

![Days: the week's days side by side, with their Google Calendar events and timeblocks](https://raw.githubusercontent.com/ymshulman/roam-block-and-conquer/main/docs/screenshots/days.png)

Each block shows the estimated time of its tasks against its length ("~3h30 of 3h"), in red when it won't fit. Estimates are optional: write `~45m`, `~1h30` or `~1h30m` on a task, here or anywhere in Roam.

In the sidebar, **This week** and **This month** add up the estimates too: beside each project or milestone, and for the whole plan at the bottom. **Today** and **Days** have each day's total at the bottom too. A plus ("~1h30+") means some tasks have no estimate yet, so it's at least that much.

## Conquer the day

**Today** is just today's timeblocks and tasks. **+ Task** (or **N**) adds one to **Anytime**, the day's list of tasks that aren't in a timeblock; to put it in a block, type it there. Click ▶ to start a timer and ■ to stop it; checking off the task stops it too, here or in Roam. Only one timer runs at a time: starting another stops the first, and a message says so. If the task has an estimate, the running timer at the top shows all its time so far against it ("1h10 of ~1h30"). Start one on an Anytime task during a timeblock, and the task moves into that block. If you forgot to start it, Shift-click ▶ and say when you began ("20" minutes ago, or "9:40"), or, if you're done, from when to when ("9:40-10:15"). To change, add or remove time on any day, click the task's ⏱ time, or **Tracked** in its details (**⋮**). Tasks you check off stay on the day, with their project and tracked time. Anything you planned and didn't get to waits under **Left behind** in the sidebar, once its day, week or month is over. Plan it again, or make it Someday, and it's off that list.

**Time on a project itself.** For work that isn't one of your tasks, point at a category, project or milestone in Today's sidebar and press ▶, or choose **Start now** in its **⋯** menu. It gets its own line on today, with its icon where a task has a checkbox: in the timeblock you're in, or in **Anytime** if you're between blocks. Start it again during another block, and it gets a line there too. To set time aside instead, drag it into a block, or open its **⋯** menu and pick an amount under **Today**. When you stop the timer, you can add a note about what you did. The time counts toward the project in Stats, never toward one of its tasks. If you don't get to it, it stays on that day and doesn't show under Left behind. To change its times, click its ⏱ time, or **Tracked** in its **⋯** menu.

![Today: the day's Google Calendar events above its timeblocks, with a timer running](https://raw.githubusercontent.com/ymshulman/roam-block-and-conquer/main/docs/screenshots/today.png)

To add a note to a task later, click its text and type `--` and the note, or open its details (**⋮** or right-click) and click **+ Add note**: Enter saves it and is ready for the next. Click a note there to edit it; clear it and press Enter to delete it. The details show the first few lines of notes, nested ones included; **Show more** shows the rest. Below them is what you've written about the task elsewhere (under it in a day's plan, or wherever you referenced it), newest first; click a note to edit it where it is, or its date to open it in Roam. **Context** shows all of these in place. When a task has notes or subtasks, a small badge shows it. Click it to see the task where you wrote it, with everything around it, and open it in Roam's sidebar if you want to keep working there.

![Context: a task shown where it was written, with the notes around it](https://raw.githubusercontent.com/ymshulman/roam-block-and-conquer/main/docs/screenshots/context.png)

You don't even need the planner open. With the cursor in any block in Roam, the command palette (or right-click) offers *Plan for today*, *Add to this week* and the rest (each can be undone in the planner like anything else), and **Alt-Shift-T** starts or stops a timer on it. Prefer a button? Turn on **Timer buttons in Roam** in Settings: ▶ appears after every task on today's plan, wherever it's written or referenced, and after any other open task when you point at it. Pressing that one adds the task to today too.

## Look back

**Stats** adds up your timers for a day, week, month or quarter. Everything follows the period you pick, and compares with the same point last time.

- **Where your time went:** by category, project and milestone. Click a row to open it, or its color to change it.
- **Day by day** (or week by week, or month by month): how much you tracked, all on one scale. Outlined bars are what's still scheduled.
- **When you worked:** the hours of the week you tracked, in your categories' colors. The stronger the color, the more of that hour; an hour with two categories is split.
- **Planned vs tracked:** how much of each kind of timeblock you used. It goes by the block a task is in, whenever you ran its timer. A kind of block you didn't time at all in this period isn't counted, just listed with its hours. **Not in a time block** is time on tasks in Anytime.
- **Goals & limits:** whether you're on pace. Today counts by your Schedule hours: with 7 – 22, at 11am about a quarter of the day has gone. A day shows only daily goals.

![Stats: tracked time by category and project, planned vs tracked timeblocks](https://raw.githubusercontent.com/ymshulman/roam-block-and-conquer/main/docs/screenshots/stats.png)

Further down, **Estimates vs actual** shows how long finished tasks took next to your estimate, by tag: 1.0× is as estimated, 1.5× took half again as long, 0.5× took half the time. So you can see that your #calls run long while #coding goes faster than you think.

Point at a number (or tap it) to see how it's worked out from your own tasks. It's an average of the tasks, so a 5-minute task counts as much as a 5-hour one; **All together** adds up their time instead. An *i* appears when the average needs a second look: a few short tasks throw it off, or the two numbers are far apart. It tells you what the average would be without them.

![Stats: estimates vs actual by tag, goals and limits, and time by tag](https://raw.githubusercontent.com/ymshulman/roam-block-and-conquer/main/docs/screenshots/stats-more.png)

---

## Labs

Optional, experimental features that come with the extension. Each is off until you turn it on in **Settings → Block & Conquer → Labs**. A lab that's off doesn't run at all, and if one ever runs into an error it turns itself off until Roam reloads, without affecting anything else.

### Roadmaps: long projects on a Gantt chart

For projects with a deadline that run for months: a thesis, a grant, a book. A roadmap is a project tagged `#roadmap`; its milestones are the stages and its due date is the deadline. Open **Roadmaps** in the toolbar and **+ New roadmap** to start one.

![A roadmap: its stages on a timeline, with the selected stage's details](https://raw.githubusercontent.com/ymshulman/roam-block-and-conquer/main/docs/screenshots/roadmap.png)

- **When you'll work on a stage isn't when it's due.** Its bar is when you'll work on it. Its due date is optional and shows as a red ◆; dragging never changes it. Set or clear it in the stage's details on the right. If the work would run past the due date, that part of the bar turns red.
- **Drag across a stage's empty row** to put it on the timeline, from its start to its end or the other way. Clicking a week starts it at the beginning of that week, for a length based on its estimate (two weeks without one), but not past its due date.
- **Due dates as you place stages:** when you put a stage without a due date on the timeline, a small message offers to make its last day the due date too. Ignore it and it goes away. If most of your stages are due the day they end, turn on **Give stages a due date when you place them** in Settings → Labs: the due date is set for you, and the message offers to remove it. When you change the end of a stage that was due the day it ended, the message offers to move the due date too.
- **Drag a stage's bar** to move it, or its ends to change when it starts or ends. Stages can overlap, or start when another is 75% done. A stage with a due date and no end of its own ends when it's due. To take a stage off the timeline, click its bar and press Delete; it keeps its due date.
- **Pace, not guesswork.** Each stage compares tasks done with days gone. When one falls behind, its bar grows a red tail to where it's heading, and you choose: keep the dates, or move its end (and what follows).
- **One buffer** between the forecast finish and the deadline, instead of padding every stage.
- **Optional estimates** (just the hours, in a stage's details) feed the hours a week.
- **Weeks** (beside Timeline) is where you plan a stage's tasks: drag each one onto the week you plan to do it. If a stage is small enough for one week, drag the whole stage there by its button. The roadmap's work shows in cream and amber, and the rest of each week's plan fades back, so you always know you're in the roadmap and not the regular Weeks.

**When dates and plans don't match.** A stage has its dates here, and you can also put it on a month or a week. If a month or week you've planned it for falls completely outside its dates, a red **!** shows beside its name in Months, Weeks and Roadmaps. The same goes for the whole project. When a drag or a new plan causes it, you're asked what to do: move the plan, move the dates, take back what you just did, or keep both. Each choice says what you'd end up with, and due dates never change. If you choose **Decide later**, the **!** stays red; click it when you're ready. After **Keep both** it turns gray, until the dates or the plan change again. In a shared graph, it's only ever about your own plan: a teammate moving the dates shows you the **!**, and never changes your plan.

**The Roadmaps tab**, in the sidebar of Months and Weeks, lists each roadmap with the stages you'll be working on that month, their dates, and their tasks that aren't planned yet. Nothing goes on your plan until you drag it there. The number on the tab is how many of those stages still have tasks to plan. A whole stage or project you've planned counts only for the month it's on. With Collaboration on, Mine and Mine + progress list only stages you own, that nobody owns, or with a task that names you; Everyone lists them all, but the number still counts only yours.

**All roadmaps** puts every roadmap on one timeline, with your hours a week underneath. Use it to plan the stages themselves and make sure there's time for them: when one project has an intense two weeks coming, you can see it and keep the others from clamoring for attention at the same time.

![Roadmaps: all roadmaps on one timeline, with hours a week underneath](https://raw.githubusercontent.com/ymshulman/roam-block-and-conquer/main/docs/screenshots/roadmaps.png)

### Collaboration: shared graphs

For a team working in one graph. Tag people on tasks, own or watch projects and milestones, keep your own plans, and switch between **Mine**, **Mine + progress** (your work, plus how the milestones you care about are going) and **Everyone** (pick a person beside the title to see their plan in any planning view; **+N** has everyone else, and lets you choose the team that comes first; **Team** shows all of them day by day, as projects or tasks). To take someone off a task, click the × by their name in its details (⋮). In the Master list, **Group by person** sorts each project's tasks by whose they are. In Today, a column on the right shows the projects and milestones you own (person with a check) or watch (eye), and how far along they are; under Everyone, it shows what the person you've picked owns. With one person picked there, you included, a new task is tagged with them. The window changes color when it isn't just your own work. At the top of **Schedule**, choose whether teammates see your time blocks or only your tasks. To start, click **Turn on as (your name)** on the welcome page, which offers it when other people use the graph too, or turn Collaboration on in Settings and tell it who you are there. Block & Conquer always opens on Mine + progress.

Everyone is listed on the **People** page (Settings → Labs → Collaboration → **Open the People page**). The page explains itself at the top: add `Photo::` under someone and drag in a picture to show their face instead of initials.

![Collaboration: Today in Mine + progress, with the milestones of projects you're on](https://raw.githubusercontent.com/ymshulman/roam-block-and-conquer/main/docs/screenshots/collab.png)

![Collaboration: Team in Days, with a row for you and each teammate showing what's planned each day](https://raw.githubusercontent.com/ymshulman/roam-block-and-conquer/main/docs/screenshots/team.png)

---

## Reference

### Handy to know

- **Hover a task** for its buttons (point at one for its name). Everywhere: **context** (the outline icon: where it's written, with its notes), **⋮** (edit it, plan it, set a due date, move it to a project or delete it) and **×** last, which takes it off that plan or day (the task stays). Today adds **tomorrow** and **sidebar**; the Master list adds **today** and **this week** (and **tomorrow**, by due date). Click a task's text to edit in place.
- **Categories, projects and milestones:** their **⋯** menu starts with **Due**, **Planned** (a week or month, from the same calendar as a task's) and, with Collaboration, **People**; below that, type, color, icon, goal and days, and can **Delete…** them. For a project or milestone, that's either **Only from Projects**, which keeps its page and tasks, or **Everywhere**, which also deletes its page and its open tasks, wherever they're written. Both take it off your plans, keep tracked time as a record, and can be undone. To rename one, click its name, at the top of that menu or on a selected one in the Master list, and type. If it has its own page, you're asked first, since renaming the page changes every link and tag to it.
- **Tags** you type on a task (`#calls`, `#writing`) show as colored chips after its name. Click one, on a card, in a task's ⋮ details or in Stats, to pick its color and an icon (an emoji). Tags that are a category, project or milestone stay hidden as before. Type **#** while adding or editing a task to pick a tag, category, project or milestone from a list (with Collaboration on, **@** offers people).
- **Undo:** ↶ Undo or ⌘Z, up to 50 steps, including whole drags and templates. It never deletes something you've added since, such as notes on a page Block & Conquer made. If a step can't be undone, it says so, and you can try once more.
- **Due dates:** the **◆ Due dates** button marks them on Weeks, Months, Schedule and Days. The sidebar's **Due** tab lists overdue, today, this week and later.
- **Project colors, icons and goals:** a project's **⋯** menu in the Master list. A goal is at least (or a limit, at most) so much time a day, week or month. Goals and pace count weekdays unless you choose **Every day** in the menu (so a weekdays-only goal doesn't show on a weekend day in Stats); a project or milestone inherits from what it's in, and Roadmaps use the same choice. The default is in Settings.
- **Timer start times:** "20" or "1h15m" ago, or a time like "9:40", "9:40pm" or "21:40". Without am/pm it's the most recent one that has passed, even before midnight. "9:40-10:15" or "1-2pm" logs time that's over, and leaves a running timer alone.
- **Open it:** **⌘⇧P** on a Mac (**Ctrl-Shift-P** on Windows) opens Block & Conquer where you left it, and closes it again. Change it under Hotkeys in Roam's settings (*Block & Conquer: Open*).
- **Keyboard:** **L** Master list, **M** Months, **W** Weeks, **S** Schedule, **D** Days, **T** Today (point at the tabs to see the keys). In the Master list, arrow keys move, **Delete** or **Backspace** deletes the selected task (the block itself, with its notes; Undo brings it back), and **N** adds a task, **P** a project, **I** a milestone and **C** a category where you are. In Today, **N** adds a task too. Triage's one-by-one keys win while you're triaging.
- **On a phone:** open it from the link in Roam's left sidebar, or from an icon on your home screen that goes straight to Today: **Settings → Block & Conquer → Open from your phone's home screen** makes a page with the steps and an icon to use. Tabs sit at the bottom, and each task's **⋮** has everything. In the Master list, tap a category or project to open it; press and hold it (or tap its **⋯**) for its menu. Roadmaps is for looking: each stage's dates sit above its bar, and tapping one opens its details. Move bars, and choose what teammates see of your Schedule, on a computer.

### Where things live in your graph

Block & Conquer's pages all start with `Block & Conquer/`.

| What | Where |
|---|---|
| Categories, projects, milestones | `Block & Conquer/Projects`, by level, tagged `#project` and `#milestone` (edit the tag to change the type). Under a category, write a new one as a link (`[[Website]]`) or with a checkbox; for other text, Block & Conquer asks once, the next time it opens, whether it's a project or milestone or your own note. Lines like `Color:: violet`, `Icon:: book`, `Goal:: 5h / week` go under them. |
| A task's project, due date, estimate | On the task line: `#[[Writing]]`, `due [[December 15th, 2026]]`, `~45m`, `#someday`. |
| Your own order of tasks | `Block & Conquer/Task order`: a link to each project you've put in order, with its `((task))` references under it, the one you arranged last first. It cleans up after itself: tasks finished more than 90 days ago come off, and so do lists with nothing left. |
| Month and week plans | One page per year (`Block & Conquer/2026`), with `December` and `Week 49 · Nov 29 – Dec 5` holding `((task))` references and `[[Project]]` links. |
| Day plans and timeblocks | A `[[Day plan]]` heading on the daily note, timeblocks under it (`9:00-11:00 Deep work`), `((task))` references under those, and `[[Website redesign]] ~1h` for time on a project itself. |
| Time logs | Under the task's or project's line in a day plan: `` `10:05` - `10:40` (**35'**) `` (the Time Tracker format). Ones you type yourself count too, even just `9:40 - 10:15`. |
| Tasks typed into the planner | Under `[[Tasks added today]]` at the end of that day's daily note. |
| Tag colors and icons | `Block & Conquer/Tags`: one block per tag (`#calls`), with `Color:: violet` and `Icon:: 📞` under it. |
| Schedule templates and block goals | `Block & Conquer/Schedule templates`. With Collaboration, yours are under `Templates #[[Plans/Your Name]]`; ones under no one are shared. |
| Roadmaps | `#roadmap` on the project; on each stage `~10h` and `due [[…]]` (both optional), with `Starts:: [[date]]` or `Starts:: after [[Stage]] at 75%`, and `Ends:: [[date]]`, under it (`Starts:: not planned` keeps one off the timeline); a collapsed `Changes::` log at the end. |
| People (Collaboration) | `Owner::` and `Watching::` under projects and milestones; people on the task line; the roster on `Block & Conquer/People` (with `Photo::`, `Roam user::` and `Status:: former` under each person); your plans tagged `#[[Plans/Your Name]]`. |

Don't want to see these on your daily notes? `[[Day plan]]` and `[[Tasks added today]]` are links to pages, so you can hide them with Roam's filters. Block & Conquer still shows everything.

### Settings

In Roam's **Settings → Block & Conquer**, in groups:

- **General:** week starts on Sunday or Monday (if you change it, the weeks you've already planned move to the closest new week); a link in Roam's left sidebar.
- **Schedule:** Schedule hours (like `7 – 22`), also used for goal pace in Stats; narrower weekends in Days and Schedule; the sections a day starts with when it has no timeblocks.
- **Tasks:** Better Tasks compatibility; mirroring projects to Time Tracker; the Triage threshold (90 days); Show where each task lives (breadcrumbs above planned tasks in Months, Weeks, Days and Today: Off, Project (the default), or Full path; the sidebar's This week and This month always group tasks under their project).
- **Stats:** whether goals and pace count weekdays or every day; tags hidden from Stats.
- **Labs:** each lab's switch, and its own settings while it's on (Roadmaps: whether placing a stage gives it a due date, when to check in, your hours a week for roadmaps; Collaboration: who you are, how people are written, what tagging means, whether to hide teammates' plans).

### Works with

- **Time Tracker:** timers use its format, and your categories, projects and milestones are kept as its categories (under yours, which are never touched). Time you log with it anywhere on a daily note counts in **Stats**, under the project, milestone or task named on the line, or on a line above it. The rest is under **No project**. Time tied to a task (on the task's line, under it, or on a line with its `((reference))`) also shows on the task, counts against its estimate, and can be edited in the task's tracked time. It needs Time Tracker's usual format, `10:05 - 10:40 (**35'**)`. In a shared graph, only your own logs count.
- **Better Tasks:** due dates, start dates, projects and Someday go through Better Tasks, using your attribute names, and planning a task for a day sets its start date. On automatically when Better Tasks is installed.
- **Google (by RoamJS):** the calendar reads your events through it.
