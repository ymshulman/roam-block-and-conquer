# Changelog

What's new in Block & Conquer, newest first.

## Unreleased

**Keep your daily notes tidy.** The **Day plan** and **Tasks added today** headings on your daily notes are now links to pages, so you can hide them with Roam's filters. Block & Conquer still shows everything.

**In Roadmaps, when you'll work on something is separate from when it's due.** Roadmaps (an optional feature in Settings → Labs) puts a long project's milestones on a timeline.
- Drag a milestone's bar to say when you'll work on it. Its due date never changes, and shows as a red ◆.
- See when work would run past its due date: that part of the bar turns red.
- Make a milestone's last day its due date too, with one click as you place it, and move both together later. Or have it done for every milestone: Settings → Labs. You can change or clear a due date in the milestone's details.
- Put a milestone on the timeline in one motion: drag from its start to its end, or the other way. Clicking a week starts it that week.
- See what your roadmaps need from you as you plan: the **Roadmaps** tab beside Weeks is now beside Months too. A number on it shows how many of your milestones that month still have tasks to plan.
- Catch plans that don't add up: if you've planned a milestone for May but its dates are in June, Block & Conquer asks which one is right. A red **!** stays beside its name until you decide.

**Spend time on a project without choosing a task.** Some work belongs to a project but isn't a task on your list. Now you can:
- Track it: point at a project, milestone or category beside Today and press ▶, or start from its **⋯** menu.
- Set time aside: drag a project into a time block, or pick 30m, 1h or 2h for today in the same menu.
- See it in Stats, under the project.

**Forgot to start a timer? Add the time afterwards.** Block & Conquer tracks time on your tasks with timers. Now you can also fill in and fix it by hand:
- Shift-click ▶ and type when you worked, like "8:30-9:05".
- Click a task's tracked time (⏱) to change its times, add more or remove some, on any day. For a finished task, or one with no time yet, it's in the task's **⋮** menu.
- Type times under a task in your day plan in Roam, even just "8:30 - 9:05", and they count.

**Works with the Time Tracker extension both ways.** Time you log with Time Tracker on your daily notes now counts here: in Stats, under the project it names, and on the task itself if it's for one. Time Tracker could already read the time you track here.

**Other improvements**
- Drag categories, projects and milestones up or down in the Master list to put them in your own order.
- When you delete a project or milestone, you can delete it everywhere: its page, its open tasks and its place in your plans.
- Triage is faster: marking a whole group (All done, None needed anymore, All → Someday) happens right away, with an Undo button instead of a question first.
- In the Master list, a short message confirms when you add a task to today or this week.
- Your Google Calendar events show in Days too, at the top of each day.
- Roadmaps is readable on a phone: the timeline fits the screen, with its months always in view, and you tap a stage for its details.
- Turn your phone sideways for a wider view: the buttons at the top shrink to make room.
- In Weeks, a month's plan shows each project's milestones, so you can drag each one onto its own week.
- Weeks reads more like a calendar: every other month is shaded blue, and no line cuts through your tasks where a new month starts. Months matches, and months are easier to tell apart in dark mode.
- In Stats, long category and project names show in full.
- Settings are a little shorter: with Collaboration on, you choose what teammates see of your plan in one place, at the top of Schedule.
- Move the mouse onto the popup behind an estimate's "2.3×" to read the full names of its tasks.

**Fixes**
- Checking off a task in Roam stops its timer, as it does in Block & Conquer.
- Dragging a bar in Roadmaps starts right away, even in a big graph.

## v0.7.19 (Dec 24, 2026), current

**Stats show you more, and are easier to read.** Stats adds up the time you track with timers. Now you can also:
- See which hours of the week you worked, in the colors of your categories.
- Compare your days at a glance, as bars on one scale.
- See how long each kind of task really takes: "2.3×" means it took 2.3 times your estimate. Point at the number to see how it's worked out from your own tasks.
- Get a heads-up as you estimate a new task, if that kind of task usually takes you longer or shorter.
- Change a category's or project's color by clicking it.

**Tasks are quicker to add and arrange.**
- Add several in a row: type one, press Enter and go straight on to the next.
- Add notes as you type: `Call the plumber --ask about the boiler` puts a note under the task. You can also add and edit notes in a task's details.
- Drag a project's tasks into the order you'll do them, in the Master list.

**Start timers right from Roam.** Turn on **Timer buttons in Roam** in Settings, and tasks get a ▶ on Roam's own pages. You don't need to open Block & Conquer first.

**Other improvements**
- A running timer shows the task's estimate, if it has one, and stops when you check the task off.
- A task's details also show what you've written about it elsewhere in Roam.
- Tasks you add to a day go to its **Anytime** list. Start a timer during a time block, and the task moves into that block.
- Goals take the time of day into account, so they don't show as behind first thing in the morning.
- Time blocks you never timed in a period (like lunch) no longer lower how much of your planned time you used.
- Press Delete in the Master list to delete the selected task.
- With Collaboration on, you see your own work first, along with every milestone you own or watch. Pick a teammate to see what they own, and take people off a task in its details.

**Fixes**
- Undo never removes notes you've written since.
- Notes under a task or project in a plan move with it when you plan it for another time, and notes on the Projects page aren't mistaken for projects.
- Highlighted or otherwise formatted tasks are no longer missing.
- Days fits all seven days again, and long tags show in full.

## v0.7.18 (Dec 22, 2026)

**Time estimates add up.** Give tasks a time estimate, and you can see how much you've planned for each project, time block, day and week. A plus (~3h+) means some tasks don't have an estimate yet.

**Collaboration is much more useful** (for shared graphs; an optional feature in Settings → Labs).
- See any teammate's plan, or your whole team's week side by side.
- Add tasks to a teammate's plan. The window changes color when you're not looking at just your own work.
- Choose whether teammates see your full schedule or only your tasks.
- Keep your own schedule templates and weekly goals, alongside shared ones.
- Group the Master list by person.
- Turn it on in one click: the welcome page offers it when other people use your graph.

**Easier to read.** Tasks in the sidebar are grouped by project, and each task shows which project it belongs to unless you've turned that off.

**Triage: more ways to go through old tasks.** The Timeline can place tasks by the page they're on or by each task's own date, which helps with long pages like a year of meeting notes.

**Fixes**
- The welcome page and Days display properly on phones, and the welcome page in short windows.
- Turning Collaboration off no longer hides plans you made while it was on.

## v0.7.17 (Dec 21, 2026)

**Triage is simpler to work through.** Go through old tasks by the page they're on, the pages they mention, or when they're from. Check tasks off right in the list, and filter it by page.

The Master list always opens in columns.

## v0.7.16 (Dec 21, 2026)

**Triage in groups.** Go through tasks a page or a week at a time, and filter by the pages they mention. Thanks to alaincr for building this!

**Other improvements**
- The Master list has fewer buttons on each task when sorted by due date, and they no longer cover the checkbox.
- On phones, one tap opens a project in the Master list. Press and hold for its menu.
- Fonts are built in, so nothing loads from outside Roam and it looks the same offline.
- Block & Conquer is now open source under the MIT license.

**Fixes**
- Projects, milestones and tags with brackets in their page name (like `[p] Website`) work. Thanks to lexilexikon for the report and the fix!

## v0.7.15 (Dec 14, 2026)

**A round of fixes, and faster in big graphs.**
- Undo is more reliable: quick clicks each get their own step, and changes made from Roam's own menus can be undone too.
- Weeks that cross into a new year plan correctly.
- Deleting a task or a time block no longer loses tracked time or leaves tasks behind.
- Stats handles weekday-only goals and running timers correctly.
- Impossible dates (like due 2/30) are no longer accepted.
- Many smaller fixes in Roadmaps, Calendar, Collaboration and the Time Tracker sync.

## v0.7.14 (Dec 14, 2026)

**Templates are easier to use.** Point at a schedule template to preview it on your week, then click to apply it, or add it to what's there. Make one your default, and every unplanned day starts with its blocks.

**Other improvements**
- Hold Option (Alt) and drag a time block to duplicate it.
- Deleting a time block keeps its tasks planned for that day.
- When deleting a task, you can keep the text and just remove the checkbox.
- Projects and milestones on your plans show where they belong, as tasks do.
- Dark mode is easier to read.

## v0.7.13 (Dec 14, 2026)

**A welcome for new users.** The first time you open Block & Conquer, it walks you through setting up projects, planning your week and blocking out your days. You can start from ready-made categories, turn pages you already use into projects, or try a starter week.

**Adding tasks is faster.** Type dates and estimates the way you'd say them (due next wed, 3d, ~20m), and they turn into labels you can remove with a click.

**Other improvements**
- See your Google Calendar on Schedule and Today, now a regular feature instead of a Lab. It needs the Google extension.
- Prefer not to plan by the hour? Use morning, afternoon and evening instead of time blocks.
- Press ? to see every keyboard shortcut.

## v0.7.12 (Dec 14, 2026)

**Add everything about a task in one line.** In the new-task box, type / for a project, # for a tag, @ for a person, ~ for an estimate, + for when to do it, or "due" for a deadline. Each opens a menu.

**Other improvements**
- Set a project's due date, plan and people from its menu, the same way as a task's.
- Tags are suggested as you type, and can have an emoji.
- Tasks from the same project share one heading on your plans.
- A task planned both by itself and through its project shows only once.

## v0.7.11 (Dec 9, 2026)

**Tags stand out.** They show as colored labels after a task's name. Click one to choose its color and icon.

**See where a task belongs.** Turn on a small line above each planned task with its project, or its full path.

**Other improvements**
- Rename or delete categories, projects and milestones right in the planner. Renaming updates every link.
- Goals count weekdays by default. You can change this for any project.
- Stats shows more clearly how your estimates compare with the time tasks really took.
- Finished tasks leave Months and Weeks, and you can hide finished projects too.
- With Collaboration on, people tagged on a task show as photos or initials.
- Roadmaps are easier to tell apart from your regular weeks.

## v0.7.10 (Dec 8, 2026)

- Open and close Block & Conquer from anywhere with ⌘⇧P (Ctrl+Shift+P on Windows).
- Weeks is cleaner and easier to read.

## v0.7.01 (Dec 8, 2026)

- Switch views with one key: L, M, W, S, D or T.
- Forgot to start a timer? Shift-click ▶ and say when you started, like "20" minutes ago or "9:40".
- Buttons on tasks are now the same icons everywhere.

## v0.7.00 (Dec 8, 2026)

**Labs: optional features you can turn on in Settings.**
- **Roadmaps:** plan long projects with a deadline by dragging their stages on a timeline, and see whether you're on pace.
- **Calendar:** see your Google Calendar events beside your plan.
- **Collaboration:** plan together in a shared graph, with people on projects and tasks and a plan for each person.

## v0.6.9 and v0.6.91 (Dec 7, 2026)

- Start or stop a timer from Roam itself, without opening the planner.
- Weeks shows each month's plan beside its weeks.
- Days can show three, five or seven days.
- Settings are in one simpler panel.
- Opens and responds faster.

## v0.6.0 to v0.6.8 (Dec 7, 2026)

- Set aside hours for a project in a week or month.
- Pick due dates from a calendar with one click.
- Groundwork for shared graphs and optional features.
- Layout fixes on narrow screens.

## v0.5.0 (Dec 7, 2026)

New version numbers only.

## v0.41 (Dec 3, 2026)

**Stats: see where your time went.** Pick a day, week, month, quarter or any dates to see your tracked time by category, project and tag. Compare it with the period before, with what you planned, and with your goals and estimates.

## v0.39 and v0.40 (Dec 3, 2026)

**Goals and limits for your time.** Aim for at least 15 hours of deep work a week, or at most 3 of admin. Schedule adds up each kind of block as you plan, and shows how far off you are.

Categories, projects and milestones can have a color, an icon and a time goal too.

## v0.38 (Dec 3, 2026)

**Time estimates.** Give a task an estimate, like ~45m, and see whether your day fits the time you have.

## v0.35 to v0.37 (Dec 2–3, 2026)

**Works on phones and tablets,** with a layout made for small screens.

## v0.30 to v0.34 (Dec 2, 2026)

- Add tasks straight into a time block in Today.
- Choose 12-hour or 24-hour time.
- Hover over a tab to see what it's for.

## v0.23 to v0.29 (Dec 2, 2026)

- Click a task's text to edit it, or right-click it for everything else.
- Move around the Master list with the arrow keys.
- Delete tasks from the planner. Time you've tracked is kept.
- Due dates show in Days.

## v0.20 to v0.22 (Dec 2, 2026)

**Works with Time Tracker.** Your projects appear in the Time Tracker extension automatically.

## v0.16 to v0.19 (Dec 2, 2026)

**Plan at every level.** A task can be planned for a month, a week and a day at once, each with one click on a small calendar.

- Give projects and milestones due dates, and see all your deadlines on the calendar.
- "Left behind" collects tasks you planned for an earlier day but didn't finish.
- Much faster.

## v0.12 to v0.15 (Dec 2, 2026)

- Break projects into milestones, and check them off when they're done.
- Give your time blocks colors.
- Add and edit time blocks right in Today.
- The running timer stays in view while the planner is closed.

## v0.11 (Dec 2, 2026)

**Triage: clear out old tasks quickly.** Go through them a page at a time or one by one, and decide each with a single key: done, someday, plan it, or no longer needed.

## v0.8 to v0.10 (Dec 2, 2026)

**The planner is now called Block & Conquer.**

- Undo any change with ⌘Z.
- Works with Better Tasks if you use it.

## v0.3 to v0.7 (Dec 2, 2026)

**The first versions.** Organize tasks in a Master list by category and project. Plan them by month, week and day, draw time blocks on Schedule, and see any task where you wrote it.
