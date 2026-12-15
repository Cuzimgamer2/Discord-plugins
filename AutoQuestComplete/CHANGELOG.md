## 0.13.1 — GitHub profile link and updater test

### Added
- Added an **Open GitHub** link to the plugin settings, pointing to the developer profile.

### Fixed
- Corrected the Quests-route trailing-slash regular expression.
- Corrected the metadata-header parser regular expression so the updater can read the remote plugin version and name.

### Verification
- Published as a newer version so installations on 0.13.0 can detect it through the automatic updater.
- Automatic download, file replacement, and BetterDiscord reload must still be confirmed in the live client.

## 0.13.0 — Quests-tab-only UI and upstream attribution

### Added
- Queue panel and quest-card checkboxes are visible only while Discord's Quests tab is open.
- Added SPA route detection plus URL polling fallback to keep visibility synchronized with Discord navigation.
- Automatic update checks continue regardless of the active Discord tab.

### Changed
- Original project maintainer attribution now uses the GitHub handle [@xenoncolt](https://github.com/xenoncolt).

### Verification
- Source checks passed for version consistency, route guards, and retained updater timers.
- Live BetterDiscord visibility and update-install behavior still need testing inside Discord.

## 0.12.1 — Automatic updater fix

### Fixed
- Fixed metadata parsing so the updater reads only the leading BetterDiscord header.
- Prevented updater validation strings elsewhere in the source from overwriting the parsed plugin name and version.
- Verified that the published plugin header resolves to `AutoQuestComplete_WithQueue` and version `0.12.1` using the same header-only parsing rule.

## 0.12.0 — Queue management and movable panel

### Added
- Added an × control to remove individual quests from the queue, including completed quests.
- Added a **Delete all** button to clear the selected queue in one action.
- Made the Quest Queue panel draggable using its header.
- Added a compact/minimized mode that keeps the title and selected count visible; use the chevron to expand it.
- Persisted the panel position and minimized state across plugin restarts.

### Changed
- Updated the plugin author metadata to **Cuzimgamer2**.
- Updated author, website, source, and GitHub links to the **Cuzimgamer2/Discord-plugins** repository.
- Preserved original upstream credits and license notices in the documentation.

### Verification
- JavaScript syntax checked before release.
- Removing an item changes the local queue selection; it does not cancel a task that has already started.

## 0.11.0 — Automatic updates

### Added
- Added automatic update checks against the queue plugin file in this GitHub repository.
- The plugin checks 15 seconds after startup and then every 24 hours while enabled.
- New versions are downloaded automatically, validated, and installed over the existing plugin file.
- Added a temporary backup and rollback path for safer file replacement.
- Added automatic BetterDiscord plugin reload after a successful update.
- Added user notifications if BetterDiscord cannot reload the plugin automatically.

### Fixed
- Corrected the semantic-version comparison so an update is installed only when the remote version is newer.
- Changed the update source from the original upstream plugin to this repository's queue-modified plugin, preventing the updater from replacing the modified version with the original.
- The updater now writes to the currently installed plugin filename instead of an unrelated hard-coded filename.

# Changelog

All notable changes to the files in this folder are documented here.

## Queue-modified version — based on AutoQuestComplete 0.10.0

### Added
- Added a quest queue with checkboxes on eligible quest cards.
- Added a persistent queue panel showing selected quests, their status, and progress bars.
- Added an **Open Queue** action to the plugin settings.
- Added live queue editing: quests checked while a queue is running are picked up later; unchecked quests that have not started are skipped.
- Added sequential processing so only one selected quest is handled at a time.
- Added automatic enrollment for selected quests that have not already been accepted.
- Added per-quest enrollment metadata handling by reading `trafficMetadataSealed` from the corresponding QuestStore record.
- Added enrollment confirmation polling and completion polling against QuestStore.
- Added persistence for queue selection across plugin restarts.
- Added cooperative queue stopping and error handling that stops the queue if enrollment or completion cannot be confirmed.

### Changed
- Updated plugin startup so a saved queue selection prevents the original automatic quest handler from starting a separate quest in parallel.
- Updated shutdown to remove the queue panel, quest-card checkboxes, observer, and refresh timer.
- Extended the settings UI with queue controls while retaining the original notification settings.
- Kept the original quest task execution logic and integrated it with the queue worker.

### Reliability notes
- Queue advancement waits for Discord's `userStatus.completedAt`; reaching the numeric progress target alone does not release the next quest.
- The enrollment payload uses the observed desktop-client request shape. Discord's quest endpoints and internal stores are undocumented and may change.

## File roles

- `AutoQuestComplete-old.plugin.js` — original upstream plugin snapshot, unchanged.
- `AutoQuestComplete-Queue.plugin.js` — current queue-modified version.
- `README.original.md` — original upstream README snapshot.
- `README.md` — documentation for this modified version.
- `LICENSE` — upstream license text.
