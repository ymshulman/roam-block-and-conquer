# Changelog

What's new in Block & Conquer, newest first.

## Unreleased

**Put tasks in your own order.** In the Master list, drag a project's tasks up or down into the order you'll do them, like the steps of a recipe. It works in the Inbox and Someday too.

**Add several tasks in a row.** Anywhere you add tasks, type one, press Enter and go straight on to the next: the box stays open, and nothing waits for the last one to save.

**Add notes to a task.** Type `--` after a task and what follows becomes a note under it: `Call the plumber --555-1234 --ask about the boiler`. It works for new tasks and when you edit one, and a task's details now list its notes: click one to edit it, or add more.

**Start timers right from Roam.** Turn on **Timer buttons in Roam** in Settings, and today's tasks get a ▶ on Roam's own pages. Point at any other open task to get one there too: it adds the task to today and starts the timer.

**Stats are easier to read, and more useful.**
- See when you worked: a new heat map shows which hours of the week you tracked, in the colors of your categories.
- See how long tasks really take next to your estimates: "2.3×" means they took 2.3 times as long. Point at the number to see how it's worked out from your own tasks; an *i* marks an average that one or two short tasks throw off.
- Compare your days at a glance, as bars on one scale.
- Change a category's or project's color right there: click it.

**Learn from your estimates.** When you give a task an estimate, Block & Conquer tells you if that kind of task usually takes longer or shorter: "#calls usually 1.4× the estimate". It waits until you've finished enough tasks with the same tag lately.

**Other improvements**
- A running timer shows the task's estimate, if it has one: "25m of ~1h".
- In Stats, a kind of timeblock you didn't time at all (lunch, family) no longer counts against how much of your planned time you used. It's listed instead.
- Goals no longer show as behind first thing in the morning: today counts by your Schedule hours. A day's Stats show only daily goals.
- With Collaboration on, Block & Conquer always opens on **Mine + progress**: your own work, plus how the projects you're on or watching are going. Switch to Everyone to see the rest of the team.
- With Collaboration on, Today's column on the right shows every milestone you own or watch, not just those in projects you're on. Under Everyone, pick a person to see what they own.
- Adding someone to a project now makes them an owner by default. Click their role to switch them to watching.
- Remove someone from a task: open its details and click the × by their name.
- Under Everyone, a new task is tagged with whoever you've picked, including you.
- Checking off a task stops its timer if it's running.
- In the Master list, press Delete or Backspace to delete the selected task.
- A task's details and Context window also show what you've written about it elsewhere: under it in a day's plan, or on any page that references it, newest first.
- In Today, add tasks with **+ Task** at the bottom, or press N. It replaces the box at the top.
- Tasks you plan for a day go to its **Anytime** list, not whichever time block is on now. To put one in a block, add it there, drag it in, or start its timer during that block.
- On a phone, a task's details have a close button.
- Boxes for new tasks use the full width and wrap as you type, so you always see the whole task.

**Fixes**
- Stats for a past week now say "vs the week before", not "vs last week".
- With Collaboration on, a task on your plan shows its project even when the project is someone else's.
- Tasks with formatting around the whole line, checkbox included (like a highlighted task), are no longer missing from Block & Conquer.
- Long tags always show in full, in Stats and in a task's details too.
- Days shows all seven days again. The last ones could run off the edge of the window.
- Undo no longer removes anything you wrote yourself. If you plan a task for tomorrow, add notes to that day's page and then undo, the page and your notes stay.
- Notes you write under a project on the Projects page stay plain notes. If you add a line of plain text there, Block & Conquer asks once, the next time you open it, whether it's a new project or milestone or just a note.
- Notes written under a task or project in a plan now move with it when you plan it for another day, week or month. In a day plan, they no longer count as tracked time.

## v0.7.18 (Dec 22, 2026), current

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
