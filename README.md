# Block & Conquer

**Plan your month. Timeblock your week. Conquer your day.** All inside Roam Research.

Block & Conquer pulls the tasks scattered across your notes into one place. 
Don't just Do something the day it's Due! Block & Conquer helps you plan proactively: decide what matters each month, then funnel things into weeks and days. Create a schedule for your week first that fits the way your brain works, then slot tasks into those timeblocks. Your tasks stay where they are, and you can view them with all their context.

Block & Conquer was created by an organizational psychologist to keep the best parts of tasks' context in Roam, and layer on workflows from the best of planning apps.

## Everything in one place
Every open task from across your graph, organized by category, project, and milestone, with a triage workflow to process old tasks.

![Master list: categories, projects and tasks in columns](https://raw.githubusercontent.com/ymshulman/roam-block-and-conquer/main/docs/screenshots/master.png)

## Plan from the big picture down
What will you work on each month? Drag project milestones or tasks into a month, and from there choose the specific weeks and days when you will work on them. Anything not yet planned is easy to spot.

![Weeks: each week's plan on a calendar, with each month's plan beside its weeks](https://raw.githubusercontent.com/ymshulman/roam-block-and-conquer/main/docs/screenshots/weeks.png)

## Timeblock your week
Your brain might be best first thing in the morning, or perhaps from 11AM to 1PM. So why do you find yourself answering emails during that time? Create a schedule for your week that fits your brain first; only then fit tasks into your days, into those timeblocks. Bundle similar tasks together to avoid task switching, since research finds it takes between 8 and 20 minutes to get back into a task.

Had a great week? Save your schedule as a template. See how many hours across the week you have scheduled for each kind of timeblock, and optionally set minimum or maximum targets for each.

![Schedule: a week of color-coded timeblocks with Google Calendar events, and the week's hours for each kind of block](https://raw.githubusercontent.com/ymshulman/roam-block-and-conquer/main/docs/screenshots/schedule.png)

## Your calendar on your schedule
See your Google Calendar events right on Schedule, Days and Today, so you can build your timeblocks around your meetings. (Through the Google extension by RoamJS.)

## Conquer each day
Today shows just the day's timeblocks and tasks. Anything you didn't get to yesterday waits under **Left behind**. One click starts a timer, which gets compared to any time estimates you set. Later, you can see stats about your work and look for patterns where specific types of tasks (e.g., #planning, #drafting, #coding) might take you longer than expected.

![Today in Mine + progress: the day's Google Calendar events above its timeblocks, with a timer running, and the milestones of projects you're on beside them](https://raw.githubusercontent.com/ymshulman/roam-block-and-conquer/main/docs/screenshots/collab.png)

## See where your time went
Stats adds up your timers by category, project, and milestone, and compares this week with the same point last week. See how much of your planned timeblocks you actually used, track goals and limits for projects and kinds of blocks, and see by how much each #tagged kind of task tends to beat or blow its estimate.

![Stats: tracked time by category and project, planned vs tracked timeblocks, goals, estimates vs actual by tag, and time by tag](https://raw.githubusercontent.com/ymshulman/roam-block-and-conquer/main/docs/screenshots/stats.png)

## Never lose the why
The power of keeping tasks in Roam is that each one remembers where it came from: the team meeting, the notes around it, the thinking behind it. Block & Conquer keeps that with each task. Click a task's note badge to see it in context, right from your plan.

![Context: a task shown where it was written, with the notes around it](https://raw.githubusercontent.com/ymshulman/roam-block-and-conquer/main/docs/screenshots/context.png)

## It's still just Roam
Every plan is ordinary Roam blocks and pages, readable and editable without the extension. Time Tracker can read the time you track here, and what you log with it on your daily notes counts in Stats and on your tasks. Due dates work with Better Tasks.

## Labs
Experimental features are optional, and add levels of project planning and collaboration. Currently, these are Roadmaps and Collaboration. They come with the extension; turn each one on in Settings → Labs.

(They are labeled experimental partly because everything above is something the author has personally used for years in a mashup of platforms, and has now built into Roam for his own use. Labs are features he has not been using and may not personally find use for.)

### Gantt charts for project roadmapping
Plan your project milestones on a clear Gantt chart, dragging bars to adjust when you'll work on things. View a combined overview of all your Gantt chart projects, to balance the hours you have available for each project.

![Roadmaps: all roadmaps on one timeline, with hours a week underneath](https://raw.githubusercontent.com/ymshulman/roam-block-and-conquer/main/docs/screenshots/roadmaps.png)

![A roadmap: its stages on a timeline, with the selected stage's details](https://raw.githubusercontent.com/ymshulman/roam-block-and-conquer/main/docs/screenshots/roadmap.png)

### Collaborate
Use a shared graph to collaborate on projects with others. View only your own tasks, also watch the progress of milestones you care about, or view everything as a project manager.

![Collaboration: Everyone, with Team selected in Days: a row for you and each teammate, showing what's planned each day](https://raw.githubusercontent.com/ymshulman/roam-block-and-conquer/main/docs/screenshots/team.png)

More about each one in the [guide](GUIDE.md#labs).

---
## See it in action
https://github.com/user-attachments/assets/2f477c45-a3c7-41a4-b5ec-aff0ae3c9d99

---
## Install
Block & Conquer is in early development and isn't on Roam Depot yet. To try it:

1. In Roam, open **Settings → Roam Depot** and turn on **Developer mode**.
2. Choose **Load Developer Extensions from URL** and enter
   `https://raw.githubusercontent.com/ymshulman/roam-block-and-conquer/main/`
3. Click the checklist button in the top bar.

Learn more in the [guide](GUIDE.md). See what's new in the [changelog](CHANGELOG.md).

## How it was made
Block & Conquer was created and designed by Michael Shulman, PhD (Industrial-Organizational Psychology). Michael decided what it should do and how it should feel. Claude wrote the code.

Then it wrote it again. And again. This extension was developed through many dozens of iterations and tweaks, not a one-shot vibe code.

## Development
The code is in `src/`. `./build.sh` builds `extension.js`, the file Roam loads.

**Labs** are one file each (`src/x_<name>.js`), built after the core parts. Each registers its hooks with `labHooks()`; they only run while its switch in Settings is on.

**Versions** are numbered below 1.0 until the Roam Depot release.

## License
MIT (see [LICENSE](LICENSE)). The bundled fonts, Big Shoulders Display and Instrument Sans, are under the SIL Open Font License (in `fonts/`).
