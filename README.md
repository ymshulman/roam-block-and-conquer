# Block & Conquer

**Plan your month. Shape your week. Own your day.** All inside Roam Research.

Block & Conquer turns the tasks scattered across your notes into a plan. Decide what matters this month, break it into weeks, then lay each day out in time blocks. Your tasks never move. They stay right where you wrote them, with all their context.

## Plan from big to small
Drag projects into months. Drag their tasks into weeks, then into the time blocks of a day. A task can belong to a month, a week and a day at once, so nothing falls through the cracks. Anything not yet planned is easy to spot.

![Weeks: each week's plan on a calendar, with due dates marked](https://raw.githubusercontent.com/ymshulman/roam-block-and-conquer/main/docs/screenshots/weeks.png)

## Time-block your week
Give every part of your week a job. Build it out of blocks of time like "Deep work" or "Admin": draw them in, or start from a template. Deadlines for tasks, projects and milestones show up right on the calendar.

![Schedule: a week of color-coded time blocks, with deadlines](https://raw.githubusercontent.com/ymshulman/roam-block-and-conquer/main/docs/screenshots/schedule.png)

## Focus on today
Today shows just the day's blocks and tasks. One click starts a timer. Anything you didn't get to yesterday waits under **Left behind**.

![Today: the day's time blocks, with a timer running](https://raw.githubusercontent.com/ymshulman/roam-block-and-conquer/main/docs/screenshots/today.png)

## See where your time went
Stats adds up your timers by category, project and milestone, and compares this week with the same point last week. See how much of your planned time blocks you actually used, track goals and limits for projects and kinds of blocks, and see by how much each kind of task tends to beat or blow its estimate.

![Stats: tracked time by category and project, planned vs tracked time blocks](https://raw.githubusercontent.com/ymshulman/roam-block-and-conquer/main/docs/screenshots/stats.png)

## Never lose the why
The power of keeping tasks in Roam is that each one remembers where it came from: the meeting, the notes around it, the thinking behind it. Block & Conquer keeps that within reach. Click a task's note badge to see it in context, right from your plan.

![Context: a task shown where it was written, with the notes around it](https://raw.githubusercontent.com/ymshulman/roam-block-and-conquer/main/docs/screenshots/context.png)

## Everything in one place
Every open task, organized by category, project and milestone. Plan any task with a single click.

![Master list: categories, projects and tasks in columns](https://raw.githubusercontent.com/ymshulman/roam-block-and-conquer/main/docs/screenshots/master.png)

## It's still just Roam
Every plan is ordinary Roam blocks and pages, readable and editable without the extension. Timers and project categories work with the Time Tracker extension, and due dates work with Better Tasks.

---

## Install
Block & Conquer is in early development and isn't on Roam Depot yet. To try it:

1. In Roam, open **Settings → Roam Depot** and turn on **Developer mode**.
2. Choose **Load Developer Extensions from URL** and enter
   `https://raw.githubusercontent.com/ymshulman/roam-block-and-conquer/main/`
3. Click the checklist button in the top bar.

Learn more in the [guide](GUIDE.md). See what's new in the [changelog](CHANGELOG.md), and what's coming in the [roadmap](ROADMAP.md).

## How it was made
Block & Conquer was designed by [ymshulman](https://github.com/ymshulman) and built with Claude, Anthropic's AI. ymshulman decided what it should do and how it should feel, tested every version in a real graph and steered each change; Claude wrote the code.

## Development
The code is in `src/`. `./build.sh` builds `extension.js`, the file Roam loads.

**Branches.** `main` is the stable extension. `labs` is main plus experimental add-ons (currently Roadmaps), each with its own on/off switch in Settings. Every push to main is merged into labs automatically (`.github/workflows/sync-labs.yml`); an add-on moves to main once it's solid. To try labs, load `https://raw.githubusercontent.com/ymshulman/roam-block-and-conquer/labs/` in developer mode instead of the main address (not both at once).

**Versions** are 0.MINOR.PATCH until 1.0, the Roam Depot release; labs builds add `-labs.N`.
