# AutoQuestComplete

A BetterDiscord plugin based on the original AutoQuestComplete project by **[@xenoncolt](https://github.com/xenoncolt)**, with additional quest queue and progress UI features.

> **Important:** This is an unofficial, community-maintained modification. Discord's internal quest endpoints and client stores are undocumented and may change at any time. Use it at your own discretion and check Discord's current rules before using automation features.

## Features

- Detects available Discord quests and can show notifications for new quests.
- Displays quest details such as task type, publisher, reward, and expiration time.
- Provides a quest queue with checkboxes on supported quest cards.
- Shows a persistent queue panel with per-quest progress bars and status.
- Supports adding quests to a running queue. Newly checked quests are picked up when the current quest finishes.
- Allows removing quests that have not started yet by unchecking them.
- Processes selected quests sequentially: the next queue item is not started until the current quest reports completion.
- Can enroll a selected quest automatically when it has not already been accepted.
- Saves queue selection and plugin settings using BetterDiscord's data API.

## Supported quest task types

The queue recognizes these task types:

- `WATCH_VIDEO`
- `WATCH_VIDEO_ON_MOBILE`
- `PLAY_ON_DESKTOP`
- `STREAM_ON_DESKTOP`
- `PLAY_ACTIVITY`

Quest availability and actual completion behavior depend on the task implementation in the plugin and on Discord's current client/API behavior. Achievement-based quests and console-specific quests are not included in the queue's supported task list.

## Installation

1. Install BetterDiscord.
2. Download `AutoQuestComplete-Queue.plugin.js` from this repository.
3. Place the file in your BetterDiscord plugins folder.
4. Open Discord's **User Settings → BetterDiscord → Plugins**.
5. Enable **AutoQuestComplete**.

To update manually, replace the existing plugin file with the newer version and restart or reload Discord.

## Automatic updates

The plugin checks this repository for a newer version 15 seconds after it starts and then every 24 hours while enabled. When a higher version is published, it automatically downloads the queue plugin from this repository, validates the plugin metadata, replaces the installed file, and asks BetterDiscord to reload it. No manual download is normally required.

Updates are installed into the same filename the user already has in the BetterDiscord plugins folder. The updater keeps a temporary backup during replacement and restores it if the file replacement fails. If BetterDiscord cannot reload the plugin automatically, the new file is still installed and a notification asks the user to reload it manually.

**Maintainer workflow:** whenever you publish a plugin change, increase both the header `@version` and `config.info.version` in `AutoQuestComplete-Queue.plugin.js`, then commit the updated file to `main`. The updater compares semantic versions and only installs a strictly newer version. Do not change the original plugin file when releasing queue-plugin updates.

## Using the quest queue

1. Open Discord's Quest page.
2. Find an active quest supported by the queue.
3. Use the checkbox displayed on the quest card to add it to the queue.
4. Open the plugin settings and choose **Open Queue**, or use the visible queue panel if it is already displayed.
5. Review the selected quests and click **Start queue**.
6. The queue handles one selected quest at a time and waits for Discord's quest status to report completion before moving to the next item.

### Live queue behavior

- Check a new quest while the queue is running: it is added to the pending selection and will be considered after the current quest.
- Uncheck a quest that has not started: it is removed from the pending selection.
- The currently running quest is not interrupted by unchecking it.
- A quest already processed in the current run is not run a second time during that same run.
- Use **Stop** to request that the queue stop. The active task may not be instantly cancellable; the queue checks the stop request in its wait loop.

### Progress and completion

The queue panel reads progress from Discord's QuestStore and displays the current value against the task target. The queue uses the quest's `userStatus.completedAt` field as its completion confirmation before advancing. Reaching the numeric progress target alone is not treated as sufficient confirmation.

If enrollment fails, required quest metadata is missing, a quest becomes unavailable, or completion cannot be confirmed before the timeout, the queue reports an error and stops rather than blindly starting the next item.

## Settings and notifications

The plugin retains the original notification settings:

- **New Quest Notification** — show notifications when a new quest is detected.
- **Notify For Unsupported Quests** — optionally notify about quest types the plugin cannot process.
- **Notification Reward Types** — filter notifications by reward category (Orbs, redeemable codes, in-game rewards, collectibles, and Nitro trials).

Queue selection is stored separately from the settings and persists across plugin restarts.

---

# Developer documentation

This section describes the implementation and the Discord client interfaces used by this plugin. These are implementation notes, not a guarantee of a stable public API.

## Project structure

- `AutoQuestComplete-Queue.plugin.js` — current queue-modified BetterDiscord plugin.
- `AutoQuestComplete-old.plugin.js` — unchanged original upstream plugin snapshot.
- `README.original.md` — upstream documentation snapshot, if included.
- `LICENSE` — upstream license text.

The modified plugin keeps the upstream plugin's main class and quest-handling logic, and adds queue UI, queue state, enrollment, and completion polling.

## Runtime dependencies

The plugin runs inside the Discord desktop client with BetterDiscord's plugin API:

- `BdApi.Webpack` — access to Discord's internal modules and stores.
- `BdApi.UI` — toasts, notifications, settings panels, and changelog UI.
- `BdApi.Logger` — plugin logging.
- `BdApi.Data` — persistent plugin settings and queue selection.
- `BdApi.React` — settings UI rendering.
- Browser DOM APIs — quest-card decoration, MutationObserver, timers, and progress panel.

Important internal modules/stores used by the source include:

- `Webpack.Stores.QuestStore` — quest records and user status.
- `Webpack.Stores.ApplicationStreamingStore` — streaming state used by the original task handler.
- `Webpack.Stores.RunningGameStore` — running game state used by the original task handler.
- A Webpack module exposing `Bo.get` / `Bo.post` — Discord's internal HTTP API wrapper.
- A dispatcher module exposing `dispatch`, `subscribe`, and `register` — used by the original quest task implementation.

These names and module shapes are internal Discord implementation details and can change between client releases.

## Quest data model

The queue reads quest records from `QuestStore`. A quest record commonly exposes:

- `id` — quest identifier.
- `config.taskConfigV2.tasks` — task definitions and targets.
- `config.expiresAt` — expiration timestamp.
- `config.messages.questName` / `gameTitle` — display name.
- `userStatus.enrolledAt` — whether the user has enrolled.
- `userStatus.completedAt` — server-reported completion timestamp.
- `userStatus.progress[taskName].value` — current task progress.
- `trafficMetadataSealed` — per-quest sealed traffic metadata used in the observed enrollment request.

The QuestStore accessor used by the queue is:

```js
const quest = BdApi.Webpack.Stores.QuestStore.getQuest(questId);
```

The implementation also has fallbacks to the store's `quests` map when needed.

## Enrollment request

When a selected quest is not yet enrolled, `enrollQueueQuest()` uses the internal HTTP module and sends a POST request to:

```text
POST /api/v9/quests/{questId}/enroll
```

The request body currently follows the manually observed Discord desktop client request:

```json
{
  "location": 11,
  "is_targeted": false,
  "metadata_sealed": null,
  "traffic_metadata_sealed": "<value from this quest's QuestStore record>"
}
```

Important implementation details:

- `location: 11` was observed in the desktop client's Quest page enrollment request. It is an internal value, not a documented stable contract.
- `is_targeted` is sent as `false`, matching the observed request.
- `metadata_sealed` is sent as `null`, matching the observed request for the tested quest.
- `traffic_metadata_sealed` is read dynamically from the matching quest record. It must not be copied from another quest or hardcoded.
- The code waits for `userStatus.enrolledAt` to appear in QuestStore. It also checks the enrollment response's `enrolled_at` field as a fallback.

A successful enrollment response observed during development included `quest_id`, `enrolled_at`, `completed_at`, `claimed_at`, `progress`, and stream-progress fields. Response shape may change.

**Do not log, commit, or publish Authorization headers, cookies, session identifiers, or other account credentials.** The README intentionally documents the request shape without any personal request headers or sealed values.

## Queue architecture

Relevant instance state:

- `_queueSelected` — Set of quest IDs selected by checkboxes; persisted through `BdApi.Data`.
- `_queueProcessed` — IDs already considered during the current queue run.
- `_queueRunning` — prevents multiple queue workers from running simultaneously.
- `_queueStopRequested` — cooperative stop flag.
- `_queueCurrentQuestId` — quest currently being processed.
- `_queuePanel` — persistent DOM panel.
- `_queueObserver` and `_queueRefreshTimer` — re-decorate quest cards and refresh UI.

Main methods:

| Method | Responsibility |
| --- | --- |
| `installQuestQueueUI()` | Creates the fixed progress panel, MutationObserver, and refresh timer. |
| `decorateQuestCards()` | Adds checkboxes to supported, active quest cards. |
| `toggleQueueQuest(id, checked)` | Updates and persists the selected quest ID set. |
| `refreshQueueUI()` | Renders selection count, progress bars, statuses, Start and Stop controls. |
| `getQueueTask(quest)` | Finds the first task type supported by the queue. |
| `getQueueQuest(id)` | Retrieves the current quest record from QuestStore. |
| `enrollQueueQuest(quest)` | Enrolls a quest using its own sealed metadata. |
| `waitForQuestEnrollment(id)` | Polls QuestStore for `userStatus.enrolledAt`. |
| `waitForQuestCompletion(id, task, timeout)` | Polls for server-reported `userStatus.completedAt`. |
| `processQuestQueue(ids)` | Runs the selected queue sequentially and handles failures/stops. |
| `runQuest(quest)` | Existing upstream task execution/progress logic. |

### Sequential processing and live selection

`processQuestQueue()` uses a single worker loop. Before each item, it finds the next ID in `_queueSelected` that is not in `_queueProcessed`. This is why newly checked items can be picked up while a quest is running. An unchecked pending item is no longer present in the selected Set and will not be picked up. The current item is marked processed before execution to avoid duplicate execution during the same run.

After calling the existing `runQuest(quest)`, the queue polls QuestStore. It advances only when `userStatus.completedAt` becomes truthy. A timeout, missing quest record, enrollment error, or stop request ends the worker instead of starting the next quest prematurely.

## Progress UI

The progress panel reads the task target from:

```js
quest.config.taskConfigV2.tasks[taskName].target
```

and current progress from:

```js
quest.userStatus.progress[taskName].value
```

The displayed percentage is calculated as `progress / target * 100`, clamped to 0–100. Completion color/status is based on `userStatus.completedAt`. The queue's authoritative advance condition remains `completedAt`, not merely a full progress bar.

## Notifications and persistence

- `Data.load(pluginName, "settings")` / `Data.save(pluginName, "settings", settings)` persist settings.
- `Data.load(pluginName, "queueSelection")` / `Data.save(pluginName, "queueSelection", [...selected])` persist the selected queue.
- `Data.load(pluginName, "unsupportedQuests")` stores unsupported quest IDs with expiration timestamps.
- QuestStore change listeners drive quest status and new-quest notification handling.
- The queue UI uses a MutationObserver because Discord can re-render quest cards dynamically.

## Development notes and limitations

1. Discord's QuestStore, Webpack module exports, and `/quests/{id}/enroll` endpoint are private client implementation details. Re-check them after Discord updates.
2. The `location` value and enrollment payload are based on a captured desktop client request, not official public API documentation.
3. Sealed metadata is per quest and time/context dependent. Always read it from the current QuestStore record; never publish captured values.
4. `runQuest()` is inherited task-execution logic. Keep changes to queue scheduling separate from task execution unless deliberately changing that behavior.
5. The queue currently treats `userStatus.completedAt` as the completion signal. A full numeric progress value without `completedAt` does not release the next queue item.
6. A timeout is a safety stop, not proof that Discord failed the quest. Inspect the current QuestStore status before retrying.
7. Test against a disposable/test account where possible and avoid sharing raw cURL requests containing credentials.

## Credits and license

- Original BetterDiscord plugin packaging and maintenance: **[@xenoncolt](https://github.com/xenoncolt)** — [xenoncolt/AutoQuestComplete](https://github.com/xenoncolt/AutoQuestComplete).
- Original quest-completion implementation credit noted in upstream source: **@aamiaa**.
- Queue, live-selection, progress-panel, and enrollment integration changes are additional modifications in this repository.

The upstream project identifies itself as **GNU GPL-3.0**. Keep the upstream license and copyright notices with redistributed derivative versions, and mark this fork as modified. See [LICENSE](./LICENSE) and [README.original.md](./README.original.md) when those files are present.


## Release 0.12.0

- **Author:** Cuzimgamer2
- **Repository:** https://github.com/Cuzimgamer2/Discord-plugins
- Added × buttons to remove individual queued quests, including completed quests.
- Added **Delete all** to clear the queue.
- The queue panel is draggable and can be minimized to a compact title/count bar.
- The panel position and minimized state are saved between plugin restarts.
- Plugin metadata and project links now point to this repository. Original upstream credit to [@xenoncolt](https://github.com/xenoncolt) and @aamiaa remains in the credits and license documentation.


## Release 0.12.1

Fixed a bug in automatic update detection. The updater now parses the BetterDiscord metadata only from the leading plugin header, so validation strings elsewhere in the source cannot overwrite the plugin name or version.


## Release 0.13.0

- Queue panel and quest-card checkboxes appear only on Discord's Quests tab.
- Visibility follows Discord SPA route changes, with URL polling as a fallback.
- Automatic update checks continue on all tabs.
- Original project maintainer credited as [@xenoncolt](https://github.com/xenoncolt).
