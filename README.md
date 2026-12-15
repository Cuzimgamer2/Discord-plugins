# Discord Plugins

A collection of Discord client plugins and related projects maintained in this repository.

This repository is intended to keep each plugin in its own folder, with its source files, documentation, changelog, and license where applicable. The root README serves as an overview and can be extended whenever new plugins or projects are added.

## Plugins

### [AutoQuestComplete](./AutoQuestComplete/README.md)

An unofficial BetterDiscord plugin based on the original AutoQuestComplete project. This modified version adds a quest queue, automatic enrollment for selected quests, live queue editing, a persistent progress panel, and automatic updates from this repository.

- **Current modified plugin:** [AutoQuestComplete-Queue.plugin.js](./AutoQuestComplete/AutoQuestComplete-Queue.plugin.js)
- **Original plugin snapshot:** [AutoQuestComplete-old.plugin.js](./AutoQuestComplete/AutoQuestComplete-old.plugin.js)
- **Documentation:** [Plugin README](./AutoQuestComplete/README.md)
- **Changes:** [Changelog](./AutoQuestComplete/CHANGELOG.md)

> Discord's internal quest endpoints and client stores are undocumented and may change. Review the plugin documentation and Discord's current rules before using automation features.

## Repository structure

```text
Discord-plugins/
├── README.md
└── AutoQuestComplete/
    ├── AutoQuestComplete-Queue.plugin.js
    ├── AutoQuestComplete-old.plugin.js
    ├── CHANGELOG.md
    ├── LICENSE
    ├── README.md
    └── README.original.md
```

## Adding another plugin

When adding a plugin, create a dedicated folder and include, where applicable:

1. The current plugin source file.
2. The original source or upstream snapshot if this is a modification.
3. A folder-specific `README.md` describing installation, features, and technical details.
4. A `CHANGELOG.md` documenting notable changes.
5. The relevant `LICENSE` and attribution notices.

Then add a short entry under **Plugins** above, linking to that plugin's README and main source file. Keep this root README as a concise index; put detailed instructions and implementation notes in each plugin's own folder.
