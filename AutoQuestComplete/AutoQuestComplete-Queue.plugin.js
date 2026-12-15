/**
 * @name AutoQuestComplete_WithQueue
 * @description Automatically completes quests for you with a quest queue and progress panel
 * @version 0.13.2
 * @updateUrl https://raw.githubusercontent.com/Cuzimgamer2/Discord-plugins/main/AutoQuestComplete/AutoQuestComplete-Queue.plugin.js
 * @author Cuzimgamer2
 * @authorLink https://github.com/Cuzimgamer2
 * @website https://github.com/Cuzimgamer2/Discord-plugins
 * @source https://raw.githubusercontent.com/Cuzimgamer2/Discord-plugins/main/AutoQuestComplete/AutoQuestComplete-Queue.plugin.js
 * @invite vJRe78YmN8
 */

const config = {
    main: 'AutoQuestComplete.plugin.js',
    info: {
        name: 'AutoQuestComplete',
        authorId: "709210314230726776",
        website: "https://github.com/Cuzimgamer2/Discord-plugins",
        version: "0.13.2",
        description: "Automatically completes quests for you",
        author: [
            {
                name: "Cuzimgamer2",
                plugin_author: "Cuzimgamer2",
                github_username: "Cuzimgamer2",
            }
        ],
        github: "https://github.com/Cuzimgamer2/Discord-plugins",
        invite: "vJRe78YmN8",
        github_raw: "https://raw.githubusercontent.com/Cuzimgamer2/Discord-plugins/main/AutoQuestComplete/AutoQuestComplete-Queue.plugin.js"
    },
    changelog: [
        {
            title: "Quests-tab-only UI and upstream attribution",
            type: "added",
            items: [
                "The queue panel and quest-card checkboxes are now visible only while the Discord Quests tab is open.",
                "The automatic update checker remains active regardless of the currently open Discord tab.",
                "Original project maintainer attribution uses the GitHub handle @xenoncolt."
            ]
        }
    ],
    settingsPanel: [
        {
            type: "switch",
            id: "enableNotify",
            name: "New Quest Notification",
            note: "Enable/Disable notification when a new quest is available.",
            value: true
        },
        {
            type: "switch",
            id: "notifyUnsupported",
            name: "Notify For Unsupported Quests",
            note: "Notify for quests this plugin can't complete for you (launch the game achievement quests, PlayStation/Xbox quests)",
            value: false
        },
        {
            type: "category",
            id: "notifyRewardTypes",
            name: "Notification Reward Types", // thanks to discord.food
            collapsible: true,
            shown: false,
            settings: [
                {
                    type: "switch",
                    id: 4, // VIRTUAL_CURRENCY
                    name: "Orbs",
                    note: "Notify for quests that reward Discord Orbs.",
                    value: true
                },
                {
                    type: "switch",
                    id: 1, // REWARD_CODE
                    name: "Redeemable Code",
                    note: "Notify for quests that reward a redeemable in-game code.",
                    value: true
                },
                {
                    type: "switch",
                    id: 2, // IN_GAME
                    name: "In-Game Reward",
                    note: "Notify for quests that reward an item directly in the promoted game.",
                    value: true
                },
                {
                    type: "switch", 
                    id: 3, // COLLECTIBLE
                    name: "Collectible",
                    note: "Notify for quests that reward a Discord collectible (e.g. an avatar decoration).",
                    value: true
                },
                {
                    type: "switch",
                    id: 5, // FRACTIONAL_PREMIUM
                    name: "Nitro Trial",
                    note: "Notify for quests that reward a free Nitro (premium) trial.",
                    value: true
                }
            ]
        }
    ]
}

const { Webpack, UI, Logger, Data, Utils, React } = BdApi;


const SUPPORTED_TASKS = ["WATCH_VIDEO", "WATCH_VIDEO_ON_MOBILE", "PLAY_ON_DESKTOP", "STREAM_ON_DESKTOP", "PLAY_ACTIVITY"];

class AutoQuestComplete {
    constructor() {
        this._config = config;
        this._questsStore = Webpack.Stores.QuestStore;
        this._boundHandleQuestChange = this.handleQuestChange.bind(this);
        this._boundNewQuestHandler = this.handleNewQuest.bind(this);
        this._boundRouteChangeHandler = this.handleRouteChange.bind(this);
        this._routeChangeObserver = null;
        this._isQuestTabVisible = false;
        this._activeQuestId = null;
        this._activeQuestName = null;
        this._unsupportedQuests = new Set();
        this._storedUnsupportedQuests = {};
        this._notifiedQuests = new Set();
        this._remindersTime = new Map();
        this._queueRunning = false;
        this._queueStopRequested = false;
        this._queueSelected = new Set();
        this._queueProcessed = new Set();
        this._queueCurrentQuestId = null;
        this._queueObserver = null;
        this._queueRefreshTimer = null;
        this._queuePanel = null;
        this._queuePanelBody = null;
        this._queueCollapsed = false;
        this._queuePosition = null;
        this._queueCount = null;
        this._queueCollapseButton = null;
        this._updateCheckTimer = null;
        this._updateInterval = null;
        this.settings;

        try {
            let currentVersionInfo = {};
            try {
                currentVersionInfo = Object.assign({}, { version: this._config.info.version, hasShownChangelog: false }, Data.load(this._config.info.name, "currentVersionInfo"));
            } catch (err) {
                currentVersionInfo = { version: this._config.info.version, hasShownChangelog: false };
            }
            if (this._config.info.version != currentVersionInfo.version) currentVersionInfo.hasShownChangelog = false;
            currentVersionInfo.version = this._config.info.version;
            Data.save(this._config.info.name, "currentVersionInfo", currentVersionInfo);



            if (!currentVersionInfo.hasShownChangelog) {
                UI.showChangelogModal({
                    title: "AutoQuestComplete Changelog",
                    subtitle: this._config.info.version,
                    changes: this._config.changelog
                });
                currentVersionInfo.hasShownChangelog = true;
                Data.save(this._config.info.name, "currentVersionInfo", currentVersionInfo);
            }
        }
        catch (err) {
            Logger.error(this._config.info.name, err);
        }
    }




    start() {
        // Check shortly after startup, then once every 24 hours.
        this._updateCheckTimer = setTimeout(() => this.checkForUpdate(), 15000);
        this._updateInterval = setInterval(() => this.checkForUpdate(), 24 * 60 * 60 * 1000);
        const defaultSettings = this._flattenSettings().reduce((acc, setting) => {
            acc[setting.id] = setting.value;
            return acc;
        }, {});
        this.settings = Object.assign(defaultSettings, Data.load(this._config.info.name, "settings") || {});
        this.loadUnsupportedQuests();
        try {
            this.loadQueueSelection();
            this.loadQueuePanelState();
            this.installQuestQueueUI();
            this.installRouteChangeListeners();
            this.updateQuestTabVisibility();
            if (this._questsStore && this._questsStore.addChangeListener) {
                this._questsStore.addChangeListener(this._boundHandleQuestChange);
                this._questsStore.addChangeListener(this._boundNewQuestHandler);
            }

            // If a queue selection is saved, only the queue starts
            // quests. This prevents another quest from starting in parallel when the plugin loads.
            const hasSavedQueueSelection = this._queueSelected.size > 0;
            const quest = hasSavedQueueSelection ? null : [...this._questsStore.quests.values()].find(x =>
                !this._unsupportedQuests.has(x.id) &&
                x.userStatus?.enrolledAt &&
                !x.userStatus?.completedAt &&
                new Date(x.config.expiresAt).getTime() > Date.now()
            );

            if (this._questsStore && quest && this.isOnQuestsTab()) {
                this._activeQuestId = quest.config.application?.id ?? this.getQuestApplicationId(quest) ?? quest.id;
                this._activeQuestName = this.getQuestName(quest);
                this.runQuest(quest);
            }
        } catch (e) {
            Logger.error(this._config.info.name, "Error while starting AutoQuestComplete", e);
            UI.showToast("Error while starting AutoQuestComplete", {type:"error"});
        }
    }

    stop() {
        if (this._updateCheckTimer) clearTimeout(this._updateCheckTimer);
        if (this._updateInterval) clearInterval(this._updateInterval);
        this._updateCheckTimer = null;
        this._updateInterval = null;
        this._queueStopRequested = true;
        this.removeRouteChangeListeners();
        if (this._queueObserver) this._queueObserver.disconnect();
        if (this._queueRefreshTimer) clearInterval(this._queueRefreshTimer);
        if (this._queuePanel) this._queuePanel.remove();
        this._queuePanel = null;
        this._queuePanelBody = null;
        document.querySelectorAll("[data-aqc-queue-checkbox]").forEach(node => node.remove());
        if (this._questsStore && this._questsStore.removeChangeListener) {
            this._questsStore.removeChangeListener(this._boundHandleQuestChange);
            this._questsStore.removeChangeListener(this._boundNewQuestHandler);
        }
        for (const [questId, timeout] of this._remindersTime.entries()) {
            clearTimeout(timeout);
        }
        this._unsupportedQuests.clear();
        this._notifiedQuests.clear();
        this._remindersTime.clear();
    }




    loadQueueSelection() {
        const saved = Data.load(this._config.info.name, "queueSelection") || [];
        this._queueSelected = new Set(Array.isArray(saved) ? saved : []);
    }

    saveQueueSelection() {
        Data.save(this._config.info.name, "queueSelection", [...this._queueSelected]);
    }

    toggleQueueQuest(questId, checked) {
        if (checked) this._queueSelected.add(questId);
        else this._queueSelected.delete(questId);
        this.saveQueueSelection();
        this.refreshQueueUI();
    }

    isOnQuestsTab() {
        // Discord's Quest home route currently uses /quest-home.
        // Keep /quests/ as a compatibility fallback for older client routes.
        const pathname = window.location.pathname.replace(/\/+$/, "");
        return pathname === "/quest-home" || pathname.startsWith("/quests/");
    }

    updateQuestTabVisibility() {
        const visible = this.isOnQuestsTab();
        this._isQuestTabVisible = visible;

        if (this._queuePanel) {
            this._queuePanel.style.display = visible ? "flex" : "none";
        }

        if (!visible) {
            document.querySelectorAll("[data-aqc-queue-checkbox]").forEach(node => node.remove());
            return;
        }

        this.decorateQuestCards();
        this.refreshQueueUI();
    }

    handleRouteChange() {
        this.updateQuestTabVisibility();
        // Discord renders route contents asynchronously after SPA navigation.
        setTimeout(() => this.updateQuestTabVisibility(), 120);
        setTimeout(() => this.updateQuestTabVisibility(), 400);
    }

    installRouteChangeListeners() {
        window.addEventListener("popstate", this._boundRouteChangeHandler);

        // A lightweight URL watcher catches Discord router transitions that
        // don't emit a browser navigation event.
        let previousUrl = window.location.href;
        this._routeChangeObserver = setInterval(() => {
            if (window.location.href === previousUrl) return;
            previousUrl = window.location.href;
            this.handleRouteChange();
        }, 400);
    }

    removeRouteChangeListeners() {
        window.removeEventListener("popstate", this._boundRouteChangeHandler);
        if (this._routeChangeObserver) clearInterval(this._routeChangeObserver);
        this._routeChangeObserver = null;
    }

    installQuestQueueUI() {
        this._queuePanel = document.createElement("section");
        this._queuePanel.id = "aqc-queue-progress-panel";
        Object.assign(this._queuePanel.style, {
            position: "fixed", top: "90px", right: "24px", width: "320px", maxHeight: "70vh",
            zIndex: "9999", display: "flex", flexDirection: "column",
            background: "var(--background-secondary, #2b2d31)", color: "var(--text-normal, #dbdee1)",
            border: "1px solid var(--background-modifier-accent, #444)", borderRadius: "10px",
            boxShadow: "0 8px 28px rgba(0,0,0,.35)", fontFamily: "var(--font-primary)",
            boxSizing: "border-box", overflow: "hidden",
            display: "none"
        });
        if (this._queuePosition) {
            this._queuePanel.style.left = `${this._queuePosition.left}px`;
            this._queuePanel.style.top = `${this._queuePosition.top}px`;
            this._queuePanel.style.right = "auto";
        }
        const header = document.createElement("div");
        Object.assign(header.style, {
            display: "flex", alignItems: "center", gap: "8px", padding: "11px 12px",
            cursor: "grab", userSelect: "none", borderBottom: "1px solid var(--background-modifier-accent, #444)",
            flexShrink: "0"
        });
        const title = document.createElement("div");
        title.textContent = "Quest Queue";
        Object.assign(title.style, { fontSize: "14px", fontWeight: "700", flex: "1" });
        header.appendChild(title);
        this._queueCount = document.createElement("span");
        Object.assign(this._queueCount.style, { fontSize: "11px", opacity: ".7" });
        header.appendChild(this._queueCount);
        const collapse = document.createElement("button");
        collapse.type = "button";
        Object.assign(collapse.style, { border: "0", background: "transparent", color: "inherit", cursor: "pointer", fontSize: "18px", padding: "0 3px" });
        collapse.addEventListener("pointerdown", ev => ev.stopPropagation());
        collapse.addEventListener("click", ev => {
            ev.stopPropagation();
            this._queueCollapsed = !this._queueCollapsed;
            this.saveQueuePanelState();
            this.applyQueueCollapsedState();
        });
        header.appendChild(collapse);
        this._queueCollapseButton = collapse;

        let drag = null;
        header.addEventListener("pointerdown", ev => {
            if (ev.button !== 0 || ev.target.closest("button")) return;
            const rect = this._queuePanel.getBoundingClientRect();
            drag = { id: ev.pointerId, x: ev.clientX - rect.left, y: ev.clientY - rect.top };
            header.style.cursor = "grabbing";
            header.setPointerCapture(ev.pointerId);
            ev.preventDefault();
        });
        header.addEventListener("pointermove", ev => {
            if (!drag || drag.id !== ev.pointerId) return;
            const left = Math.max(0, Math.min(window.innerWidth - this._queuePanel.offsetWidth, ev.clientX - drag.x));
            const top = Math.max(0, Math.min(window.innerHeight - Math.min(this._queuePanel.offsetHeight, window.innerHeight), ev.clientY - drag.y));
            Object.assign(this._queuePanel.style, { left: `${left}px`, top: `${top}px`, right: "auto" });
        });
        const endDrag = ev => {
            if (!drag || drag.id !== ev.pointerId) return;
            drag = null;
            header.style.cursor = "grab";
            const rect = this._queuePanel.getBoundingClientRect();
            this._queuePosition = { left: Math.round(rect.left), top: Math.round(rect.top) };
            this.saveQueuePanelState();
        };
        header.addEventListener("pointerup", endDrag);
        header.addEventListener("pointercancel", endDrag);

        this._queuePanelBody = document.createElement("div");
        Object.assign(this._queuePanelBody.style, { padding: "12px", overflowY: "auto", minHeight: "0" });
        this._queuePanel.append(header, this._queuePanelBody);
        document.body.appendChild(this._queuePanel);
        this.applyQueueCollapsedState();
        this._queueObserver = new MutationObserver(() => this.decorateQuestCards());
        this._queueObserver.observe(document.body, { childList: true, subtree: true });
        this._queueRefreshTimer = setInterval(() => { this.decorateQuestCards(); this.refreshQueueUI(); }, 1200);
        this.decorateQuestCards();
        this.refreshQueueUI();
    }

    loadQueuePanelState() {
        const saved = Data.load(this._config.info.name, "queuePanelState") || {};
        this._queueCollapsed = Boolean(saved.collapsed);
        this._queuePosition = saved.position && Number.isFinite(saved.position.left) && Number.isFinite(saved.position.top) ? saved.position : null;
    }

    saveQueuePanelState() {
        Data.save(this._config.info.name, "queuePanelState", { collapsed: this._queueCollapsed, position: this._queuePosition });
    }

    applyQueueCollapsedState() {
        if (!this._queuePanelBody || !this._queueCollapseButton) return;
        this._queuePanelBody.hidden = this._queueCollapsed;
        this._queueCollapseButton.textContent = this._queueCollapsed ? "▾" : "▴";
        this._queueCollapseButton.title = this._queueCollapsed ? "Expand queue" : "Minimize queue";
        this._queuePanel.style.width = this._queueCollapsed ? "220px" : "320px";
        this._queuePanel.style.maxHeight = this._queueCollapsed ? "none" : "70vh";
    }

    removeQueueQuest(id) {
        this._queueSelected.delete(id);
        this.saveQueueSelection();
        this.refreshQueueUI();
        this.decorateQuestCards();
    }

    clearQueue() {
        this._queueSelected.clear();
        this.saveQueueSelection();
        this.refreshQueueUI();
        this.decorateQuestCards();
    }

    decorateQuestCards() {
        if (!this._isQuestTabVisible || !this.isOnQuestsTab()) {
            document.querySelectorAll("[data-aqc-queue-checkbox]").forEach(node => node.remove());
            return;
        }
        if (!this._questsStore?.quests) return;
        for (const quest of this._questsStore.quests.values()) {
            const task = this.getQueueTask(quest);
            const expiry = new Date(quest.config?.expiresAt).getTime();
            const supported = ["WATCH_VIDEO", "WATCH_VIDEO_ON_MOBILE", "PLAY_ON_DESKTOP", "STREAM_ON_DESKTOP", "PLAY_ACTIVITY"].includes(task);
            if (!supported || quest.userStatus?.completedAt || expiry <= Date.now()) continue;
            const card = document.getElementById(`quest-tile-${quest.id}`);
            if (!card || card.querySelector("[data-aqc-queue-checkbox]")) continue;
            if (getComputedStyle(card).position === "static") card.style.position = "relative";

            const wrapper = document.createElement("label");
            wrapper.setAttribute("data-aqc-queue-checkbox", quest.id);
            wrapper.title = "Add to or remove from the quest queue";
            Object.assign(wrapper.style, {
                position: "absolute", top: "10px", left: "10px", zIndex: "20",
                display: "flex", alignItems: "center", justifyContent: "center",
                width: "30px", height: "30px", borderRadius: "6px",
                background: "rgba(20,20,24,.88)", border: "1px solid rgba(255,255,255,.5)",
                cursor: "pointer", boxShadow: "0 2px 8px rgba(0,0,0,.35)"
            });
            const checkbox = document.createElement("input");
            checkbox.type = "checkbox";
            checkbox.checked = this._queueSelected.has(quest.id);
            checkbox.setAttribute("aria-label", "Add quest to queue");
            Object.assign(checkbox.style, { width: "18px", height: "18px", accentColor: "#5865f2", cursor: "pointer", margin: "0" });
            checkbox.addEventListener("click", event => event.stopPropagation());
            checkbox.addEventListener("change", event => {
                event.stopPropagation();
                this.toggleQueueQuest(quest.id, checkbox.checked);
            });
            wrapper.addEventListener("click", event => event.stopPropagation());
            wrapper.appendChild(checkbox);
            card.appendChild(wrapper);
        }
    }

    refreshQueueUI() {
        if (!this._queuePanel || !this._queuePanelBody || !this._questsStore?.quests) return;
        const content = document.createElement("div");
        const toolbar = document.createElement("div");
        Object.assign(toolbar.style,{display:"flex",alignItems:"center",justifyContent:"space-between",gap:"8px",marginBottom:"10px"});
        const count = document.createElement("div");
        count.textContent = this._queueRunning ? `${this._queueSelected.size} quest(s) selected · running` : `${this._queueSelected.size} quest(s) selected`;
        Object.assign(count.style,{fontSize:"11px",opacity:".7"});
        toolbar.appendChild(count);
        const clear = document.createElement("button");
        clear.type="button"; clear.textContent="Delete all"; clear.disabled=!this._queueSelected.size;
        Object.assign(clear.style,{border:"0",borderRadius:"5px",padding:"5px 8px",background:"var(--background-tertiary, #1e1f22)",color:"var(--text-normal, #dbdee1)",cursor:clear.disabled?"default":"pointer",opacity:clear.disabled?".45":"1",fontSize:"11px"});
        clear.addEventListener("click",()=>this.clearQueue());
        toolbar.appendChild(clear); content.appendChild(toolbar);

        if (!this._queueSelected.size) {
            const empty=document.createElement("div"); empty.textContent="Select quests using the checkboxes on the quest cards.";
            Object.assign(empty.style,{fontSize:"12px",lineHeight:"1.4",opacity:".8",marginBottom:"12px"}); content.appendChild(empty);
        }
        for (const id of this._queueSelected) {
            const q=this.getQueueQuest(id); if(!q) continue;
            const task=this.getQueueTask(q), target=q.config?.taskConfigV2?.tasks?.[task]?.target??0;
            const progress=q.userStatus?.progress?.[task]?.value??0;
            const percent=target>0?Math.max(0,Math.min(100,progress/target*100)):0;
            const row=document.createElement("div");
            Object.assign(row.style,{display:"flex",alignItems:"flex-start",gap:"8px",marginBottom:"11px",paddingBottom:"10px",borderBottom:"1px solid var(--background-modifier-accent, #444)"});
            const details=document.createElement("div"); Object.assign(details.style,{flex:"1",minWidth:"0"});
            const name=document.createElement("div"); name.textContent=this.getQuestName(q);
            Object.assign(name.style,{fontSize:"12px",fontWeight:"600",marginBottom:"5px",overflowWrap:"anywhere"}); details.appendChild(name);
            const bg=document.createElement("div"); Object.assign(bg.style,{height:"8px",width:"100%",background:"rgba(255,255,255,.12)",borderRadius:"20px",overflow:"hidden"});
            const bar=document.createElement("div"); Object.assign(bar.style,{height:"100%",width:`${percent}%`,background:q.userStatus?.completedAt?"#3ba55d":"#23a55a",borderRadius:"20px",transition:"width .25s ease"});
            bg.appendChild(bar); details.appendChild(bg);
            const running=this._queueCurrentQuestId===id;
            const status=document.createElement("div");
            status.textContent=q.userStatus?.completedAt?"Completed":`${Math.floor(progress)} / ${target||"?"} sec · ${Math.floor(percent)}%${running?" · In progress":""}`;
            Object.assign(status.style,{fontSize:"11px",opacity:".75",marginTop:"4px"}); details.appendChild(status); row.appendChild(details);
            const remove=document.createElement("button"); remove.type="button"; remove.textContent="×"; remove.title="Remove this quest from the queue";
            remove.setAttribute("aria-label",`Remove ${this.getQuestName(q)} from queue`);
            Object.assign(remove.style,{flexShrink:"0",width:"24px",height:"24px",border:"0",borderRadius:"5px",background:"var(--background-tertiary, #1e1f22)",color:"var(--text-normal, #dbdee1)",cursor:"pointer",fontSize:"18px",lineHeight:"20px",padding:"0"});
            remove.addEventListener("click",()=>this.removeQueueQuest(id)); row.appendChild(remove); content.appendChild(row);
        }
        const buttons=document.createElement("div"); Object.assign(buttons.style,{display:"flex",gap:"8px",marginTop:"8px"});
        const start=document.createElement("button"); start.textContent=this._queueRunning?"Queue running...":"Start queue";
        start.disabled=this._queueRunning||this._queueSelected.size===0;
        Object.assign(start.style,{flex:"1",background:"#5865f2",color:"white",border:"0",borderRadius:"5px",padding:"8px",cursor:start.disabled?"default":"pointer",opacity:start.disabled?".55":"1"});
        start.onclick=()=>this.processQuestQueue([...this._queueSelected]); buttons.appendChild(start);
        const stop=document.createElement("button"); stop.textContent="Stop"; stop.disabled=!this._queueRunning;
        Object.assign(stop.style,{background:"var(--background-tertiary, #1e1f22)",color:"white",border:"0",borderRadius:"5px",padding:"8px 10px",cursor:stop.disabled?"default":"pointer",opacity:stop.disabled?".45":"1"});
        stop.onclick=()=>{this._queueStopRequested=true;}; buttons.appendChild(stop); content.appendChild(buttons);
        this._queuePanelBody.replaceChildren(content);
        if(this._queueCount) this._queueCount.textContent=String(this._queueSelected.size);
        this.applyQueueCollapsedState();
        this._queuePanel.style.display = this.isOnQuestsTab() ? "flex" : "none";
    }

    _flattenSettings(settings = this._config.settingsPanel) {
        return settings.flatMap(setting =>
            setting.type === "category" && Array.isArray(setting.settings)
                ? this._flattenSettings(setting.settings)
                : [setting]
        );
    }

    getSettingsPanel() {
        for (const setting of this._flattenSettings()) setting.value = this.settings[setting.id];
        const self = this;
        const e = React.createElement;

        class SettingsWithQueue extends React.Component {
            constructor(props) {
                super(props);
                this.panelRef = React.createRef();
            }
            componentDidMount() {
                const panel = UI.buildSettingsPanel({
                    settings: self._config.settingsPanel,
                    onChange: (category, id, value) => {
                        self.settings[id] = value;
                        Data.save(self._config.info.name, "settings", self.settings);
                    }
                });
                if (panel instanceof HTMLElement) this.panelRef.current.appendChild(panel);
                else if (panel) {
                    const root = BdApi.ReactDOM?.createRoot;
                    if (root) {
                        this.panelRoot = root(this.panelRef.current);
                        this.panelRoot.render(panel);
                    }
                }
            }
            componentWillUnmount() {
                if (this.panelRoot) this.panelRoot.unmount();
            }
            render() {
                return e("div", null,
                    e("div", { style: { display: "flex", alignItems: "center", justifyContent: "space-between", gap: "12px", padding: "10px 0 14px", marginBottom: "8px", borderBottom: "1px solid var(--background-modifier-accent)" } },
                        e("div", null,
                            e("div", { style: { fontWeight: 600, color: "var(--header-primary)" } }, "Quest Queue"),
                            e("div", { style: { fontSize: "12px", color: "var(--text-muted)", marginTop: "3px" } }, "Select video and time-based quests and complete them one after another.")
                        ),
                        e("button", { className: "aqc-queue-button", onClick: () => self.showQuestQueueModal(), style: { background: "#5865f2", color: "white", border: 0, borderRadius: "4px", padding: "8px 14px", cursor: "pointer", fontWeight: 600 } }, "Open Queue")
                    ),
                    e("div", { ref: this.panelRef }),
                    e("div", { style: { display: "flex", alignItems: "center", justifyContent: "space-between", gap: "12px", padding: "14px 0", marginTop: "8px", borderTop: "1px solid var(--background-modifier-accent)" } },
                        e("div", null,
                            e("div", { style: { fontWeight: 600, color: "var(--header-primary)" } }, "Developer GitHub"),
                            e("div", { style: { fontSize: "12px", color: "var(--text-muted)", marginTop: "3px" } }, "Visit the plugin developer's GitHub profile.")
                        ),
                        e("a", { href: "https://github.com/Cuzimgamer2", target: "_blank", rel: "noopener noreferrer", style: { background: "#5865f2", color: "white", borderRadius: "4px", padding: "8px 14px", textDecoration: "none", fontWeight: 600 } }, "Open GitHub")
                    )
                );
            }
        }
        return e(SettingsWithQueue, null);
    }

    getQueueTask(quest) {
        const tasks = quest?.config?.taskConfigV2?.tasks ?? {};
        return ["WATCH_VIDEO", "WATCH_VIDEO_ON_MOBILE", "PLAY_ON_DESKTOP", "STREAM_ON_DESKTOP", "PLAY_ACTIVITY"]
            .find(type => tasks[type] != null) ?? null;
    }

    getQueueQuest(questId) {
        // getQuest() is the QuestStore accessor provided by Discord.
        return this._questsStore?.getQuest?.(questId)
            ?? this._questsStore?.quests?.get?.(questId)
            ?? [...(this._questsStore?.quests?.values?.() ?? [])].find(q => q.id === questId)
            ?? null;
    }

    async waitForQuestEnrollment(questId, timeoutMs = 15000) {
        const started = Date.now();
        while (Date.now() - started < timeoutMs) {
            if (this._queueStopRequested) return null;
            const current = this.getQueueQuest(questId);
            if (current?.userStatus?.enrolledAt) return current;
            await new Promise(resolve => setTimeout(resolve, 500));
        }
        return this.getQueueQuest(questId);
    }

    async enrollQueueQuest(quest) {
        const currentQuest = this.getQueueQuest(quest.id) ?? quest;
        if (currentQuest.userStatus?.enrolledAt) return currentQuest;

        const api = Webpack.getModule(m => m?.Bo?.get)?.Bo;
        if (!api?.post) throw new Error("Discord API module not found");

        // Discord already provides this sealed value for each quest in the QuestStore.
        // Do not hardcode it; it must belong to the respective quest.
        const trafficMetadataSealed = currentQuest.trafficMetadataSealed;
        if (typeof trafficMetadataSealed !== "string" || !trafficMetadataSealed.length) {
            throw new Error("trafficMetadataSealed is missing for this quest in the QuestStore");
        }

        const response = await api.post({
            url: `/quests/${quest.id}/enroll`,
            body: {
                location: 11,
                is_targeted: false,
                metadata_sealed: null,
                traffic_metadata_sealed: trafficMetadataSealed
            }
        });

        // Discord normally updates the QuestStore automatically. Wait briefly
        // so runQuest() can receive the enrolledAt status.
        const refreshedQuest = await this.waitForQuestEnrollment(quest.id, 15000);
        if (this._queueStopRequested) return null;
        if (refreshedQuest?.userStatus?.enrolledAt) return refreshedQuest;

        // The enrollment endpoint also returns enrolled_at in its response.
        // If the store has not updated yet, this confirmation is sufficient
        // for the local runQuest() call; progress verification remains
        // tied to the actual QuestStore status.
        const enrolledAt = response?.body?.enrolled_at ?? response?.enrolled_at;
        if (enrolledAt) {
            return {
                ...currentQuest,
                userStatus: {
                    ...(currentQuest.userStatus ?? {}),
                    enrolledAt
                }
            };
        }

        throw new Error("Quest enrollment was submitted, but Discord did not confirm enrolledAt");
    }

    async waitForQuestCompletion(questId, taskName, timeoutMs) {
        const started = Date.now();
        let reachedTargetAt = null;

        while (Date.now() - started < timeoutMs) {
            if (this._queueStopRequested) return "stopped";
            const current = this.getQueueQuest(questId);
            if (!current) throw new Error("Quest disappeared from the QuestStore while being processed");
            if (current.userStatus?.completedAt) return "completed";

            // Reaching the target progress is not yet a reliable completion confirmation.
            // Wait for completedAt so the next quest does not start too early.
            const target = current.config?.taskConfigV2?.tasks?.[taskName]?.target ?? 0;
            const progress = current.userStatus?.progress?.[taskName]?.value ?? 0;
            if (target > 0 && progress >= target && reachedTargetAt === null) {
                reachedTargetAt = Date.now();
            }

            await new Promise(resolve => setTimeout(resolve, 1500));
        }

        return "timeout";
    }

    async processQuestQueue(questIds) {
        if (this._queueRunning) {
            UI.showToast("A quest queue is already running.", { type: "warning" });
            return;
        }

        // The quests selected at startup remain in _queueSelected.
        // While the queue is running, toggleQueueQuest() can modify this set:
        // newly added quests are picked up live, while removed quests that have not
        // started yet are skipped.
        for (const id of questIds) this._queueSelected.add(id);
        this._queueProcessed = new Set();
        this._queueRunning = true;
        this._queueStopRequested = false;
        let completed = 0;
        let attempted = 0;
        let stoppedReason = null;

        try {
            while (!this._queueStopRequested) {
                // Read the current selection immediately before each iteration.
                // This ensures checkbox changes
                // made while the previous quest is running are applied.
                const nextId = [...this._queueSelected].find(id => !this._queueProcessed.has(id));
                if (!nextId) break;

                const id = nextId;
                this._queueProcessed.add(id);
                attempted++;
                this._queueCurrentQuestId = id;
                this.refreshQueueUI();

                let quest = this.getQueueQuest(id);
                if (!quest || quest.userStatus?.completedAt || new Date(quest.config?.expiresAt).getTime() <= Date.now()) {
                    UI.showToast(`[Queue] Quest is no longer available - skipping.`, { type: "warning" });
                    continue;
                }

                const taskName = this.getQueueTask(quest);
                if (!taskName) {
                    UI.showToast(`[Queue] ${this.getQuestName(quest)} is not supported - skipping.`, { type: "warning" });
                    continue;
                }

                const name = this.getQuestName(quest);
                const target = quest.config?.taskConfigV2?.tasks?.[taskName]?.target ?? 0;
                const progress = quest.userStatus?.progress?.[taskName]?.value ?? 0;
                const remaining = Math.max(0, target - progress);
                const estimateMs = taskName.startsWith("WATCH_VIDEO")
                    ? (remaining / 7) * 1000 + 30000
                    : remaining * 2500 + 120000;
                const timeoutMs = Math.max(180000, Math.min(estimateMs, 3 * 60 * 60 * 1000));

                UI.showToast(`[Queue] Starting: ${name}`, { type: "info" });

                try {
                    if (!quest.userStatus?.enrolledAt) {
                        UI.showToast(`[Queue] Enrolling: ${name}`, { type: "info" });
                        quest = await this.enrollQueueQuest(quest);
                        if (this._queueStopRequested || !quest) break;
                    }

                    // Query the store again immediately before starting.
                    quest = this.getQueueQuest(id) ?? quest;
                    this._activeQuestId = quest.config?.application?.id ?? this.getQuestApplicationId(quest) ?? quest.id;
                    this._activeQuestName = name;
                    this._activeAppId = this.getQuestApplicationId(quest);

                    // Keep the existing task and progress logic unchanged.
                    this.runQuest(quest);

                    const result = await this.waitForQuestCompletion(id, taskName, timeoutMs);
                    if (result === "completed") {
                        completed++;
                        UI.showToast(`[Queue] Completed: ${name}`, { type: "success" });
                    } else if (result === "stopped") {
                        stoppedReason = "stopped by user";
                        break;
                    } else {
                        stoppedReason = `timeout on ${name}`;
                        UI.showToast(`[Queue] Completion of ${name} could not be confirmed. The queue will stop.`, { type: "error" });
                        break;
                    }
                } catch (err) {
                    stoppedReason = `error on ${name}`;
                    Logger.error(this._config.info.name, "Queue error", err);
                    UI.showToast(`[Queue] Error on ${name}: ${err.message}. The queue will stop.`, { type: "error" });
                    break;
                }
            }
        } finally {
            this._queueRunning = false;
            this._queueCurrentQuestId = null;
            this._queueStopRequested = false;
            this.refreshQueueUI();
            const pendingCount = [...this._queueSelected].filter(id => !this._queueProcessed.has(id)).length;
            const suffix = stoppedReason ? ` (${stoppedReason})` : pendingCount ? ` (${pendingCount} quest(s) still selected)` : "";
            UI.showToast(`[Queue] Finished. ${completed} quest(s) completed.${suffix}`, {
                type: stoppedReason && stoppedReason !== "stopped by user" ? "warning" : "success"
            });
            this._queueProcessed = new Set();
        }
    }

    showQuestQueueModal() {
        if (!this.isOnQuestsTab()) {
            UI.showToast("Open the Quests tab to use the quest queue.", { type: "info" });
            return;
        }
        const e = React.createElement;
        const quests = [...this._questsStore.quests.values()].filter(q =>
            !q.userStatus?.completedAt &&
            new Date(q.config?.expiresAt).getTime() > Date.now() &&
            this.getQueueTask(q) != null
        );
        if (!quests.length) {
            UI.showToast("No supported, active quests found.", { type: "warning" });
            return;
        }
        const self = this;
        let selected = new Set();
        class QueuePicker extends React.Component {
            constructor(props) { super(props); this.state = { selected: new Set() }; }
            toggle(id) {
                const next = new Set(this.state.selected);
                next.has(id) ? next.delete(id) : next.add(id);
                selected = next;
                this.setState({ selected: next });
            }
            render() {
                return e("div", { style: { display: "flex", flexDirection: "column", gap: "8px", maxHeight: "55vh", overflowY: "auto" } },
                    e("div", { style: { fontSize: "12px", color: "var(--text-muted)" } }, "Supported: video, desktop play time, stream time, and activity time. Quests requiring actual achievements or in-game actions are not shown."),
                    quests.map(q => {
                        const task = self.getQueueTask(q);
                        const target = q.config.taskConfigV2.tasks[task]?.target ?? 0;
                        const progress = q.userStatus?.progress?.[task]?.value ?? 0;
                        const labels = { WATCH_VIDEO: "Video", WATCH_VIDEO_ON_MOBILE: "Video (Mobile)", PLAY_ON_DESKTOP: "Desktop Play Time", STREAM_ON_DESKTOP: "Stream Time", PLAY_ACTIVITY: "Activity Time" };
                        const checked = this.state.selected.has(q.id);
                        return e("label", { key: q.id, style: { display: "flex", alignItems: "center", gap: "10px", padding: "9px", borderRadius: "6px", cursor: "pointer", background: checked ? "rgba(88,101,242,.18)" : "var(--background-secondary)" } },
                            e("input", { type: "checkbox", checked, onChange: () => this.toggle(q.id) }),
                            e("div", { style: { minWidth: 0 } },
                                e("div", { style: { fontWeight: 600 } }, self.getQuestName(q)),
                                e("div", { style: { fontSize: "12px", color: "var(--text-muted)" } }, `${labels[task]} - ${Math.floor(progress)}/${target} seconds - ${self.getRewardText(q) ?? "No reward information"}`),
                                e("div", { style: { fontSize: "11px", color: q.userStatus?.enrolledAt ? "#3ba55d" : "#faa61a" } }, q.userStatus?.enrolledAt ? "Already accepted" : "Will be accepted when the queue starts")
                            )
                        );
                    })
                );
            }
        }
        UI.showConfirmationModal("Quest Queue", e(QueuePicker, null), {
            confirmText: "Start Queue",
            cancelText: "Cancel",
            onConfirm: () => {
                if (!selected.size) {
                    UI.showToast("Please select at least one quest.", { type: "warning" });
                    return;
                }
                this.processQuestQueue([...selected]);
            }
        });
    }


    loadUnsupportedQuests() {
        let stored = {};
        try {
            stored = Data.load(this._config.info.name, "unsupportedQuests") || {};
        } catch (err) {
            stored = {};
        }

        const now = Date.now();
        this._storedUnsupportedQuests = {};
        for (const [questId, expiresAt] of Object.entries(stored)) {
            if (typeof expiresAt !== "number" || expiresAt <= now) continue; 
            this._storedUnsupportedQuests[questId] = expiresAt;
            this._unsupportedQuests.add(questId);
        }

        this.saveUnsupportedQuests();
    }

    markQuestUnsupported(quest) {
        this._unsupportedQuests.add(quest.id);
        const expires_at = new Date(quest?.config?.expiresAt).getTime();
        this._storedUnsupportedQuests[quest.id] = Number.isFinite(expires_at) ? expires_at : Date.now() + 7 * 24 * 60 * 60 * 1000;
        this.saveUnsupportedQuests();
    }

    saveUnsupportedQuests() {
        try {
            Data.save(this._config.info.name, "unsupportedQuests", this._storedUnsupportedQuests);
        } catch (err) {
            Logger.error(this._config.info.name, "Failed to save unsupported quests", err);
        }
    }


    getQuestApplicationId(quest) {
        const tasks = quest?.config?.taskConfigV2?.tasks ?? {};
        for (const task of Object.values(tasks)) {
            const id = task?.applications?.[0]?.id;
            if (id) return id;
        }
        return quest?.config?.application?.id ?? null;
    }

    
    getQuestName(quest) {
        return quest?.config?.messages?.questName ?? quest?.config?.messages?.gameTitle ?? "Unknown Quest";
    }

    getQuestRewards(quest) {
        return quest?.config?.rewardsConfig?.rewards ?? [];
    }

    isQuestSupported(quest) {
        const tasks = quest?.config?.taskConfigV2?.tasks ?? {};
        return SUPPORTED_TASKS.some(x => tasks[x] != null);
    }

    shouldNotifyForQuest(quest) {
        const rewards = this.getQuestRewards(quest);
        if (!rewards.length) return true;
        return rewards.some(reward => this.settings[reward?.type] !== false);
    }

    getRewardText(quest) {
        const parts = this.getQuestRewards(quest).map(reward => {
            if (typeof reward?.orbQuantity === "number" && reward.orbQuantity > 0) {
                return reward.premiumOrbQuantity && reward.premiumOrbQuantity !== reward.orbQuantity 
                ? `${reward.orbQuantity} Orbs (${reward.premiumOrbQuantity} with Nitro)` : `${reward.orbQuantity} Orbs`;
            }
            return reward?.messages?.name;
        }).filter(Boolean);

        return parts.length ? parts.join(", ") : null;
    }

    getQuestTaskInfo(quest) {
        const tasks = quest?.config?.taskConfigV2?.tasks ?? {};
        const labels = {
            WATCH_VIDEO: "Watch a video",
            WATCH_VIDEO_ON_MOBILE: "Watch a video (mobile)",
            PLAY_ON_DESKTOP: "Play the game",
            STREAM_ON_DESKTOP: "Stream the game",
            PLAY_ACTIVITY: "Play an activity",
            ACHIEVEMENT_IN_ACTIVITY: "Earn an achievement",
            PLAY_ON_PLAYSTATION: "Play on PlayStation",
            PLAY_ON_XBOX: "Play on Xbox"
        };
        const taskName = Object.keys(labels).find(x => tasks[x] != null);
        if (!taskName) return null;
        const seconds = tasks[taskName]?.target ?? 0;
        if (!seconds) return labels[taskName];
        const duration = seconds >= 60 ? `${Math.round(seconds / 60)} min` : `${seconds} sec`;
        return `${labels[taskName]} (~${duration})`;
    }

    formatRelativeTime(dateStr) {
        const ms = new Date(dateStr).getTime() - Date.now();
        if (!Number.isFinite(ms) || ms <= 0) return null;
        const minutes = Math.floor(ms / 60000);
        const days = Math.floor(minutes / 1440);
        const hours = Math.floor((minutes % 1440) / 60);
        if (days > 0) return `${days}d ${hours}h`;
        if (hours > 0) return `${hours}h ${minutes % 60}m`;
        return `${minutes}m`;
    }

    getQuestIconUrl(quest) {
        const assets = quest?.config?.assets ?? {};
        const file = assets.gameTileLight || assets.gameTileDark || assets.logotypeLight;
        if (!file) return null;
        return `https://cdn.discordapp.com/${file}`;
    }

    buildQuestIcon(quest) {
        const url = this.getQuestIconUrl(quest);
        if (!url || !React) return undefined;
        return () => React.createElement("img", {
            src: url,
            width: 36,
            height: 36,
            style: { borderRadius: "8px", objectFit: "cover" },
            onError: (event) => { event.currentTarget.style.display = "none"; }
        });
    }

    buildNotificationContent(quest) {
        const intro = this.isQuestSupported(quest) ? `Accept "${this.getQuestName(quest)}" to start auto-completing.` : `"${this.getQuestName(quest)}" has to be completed manually, AutoQuestComplete can't do this quest type for you.`;
        const reward = this.getRewardText(quest);
        const task = this.getQuestTaskInfo(quest);
        const publisher = quest?.config?.messages?.gamePublisher;
        const expiresIn = this.formatRelativeTime(quest?.config?.expiresAt);

        if (!React) {
            return [intro,
                reward && `Reward: ${reward}`,
                task && `Task: ${task}`,
                publisher && `Publisher: ${publisher}`,
                expiresIn && `Expires in ${expiresIn}`
            ].filter(Boolean).join(" | ");
        }

        const e = React.createElement;
        const row = (label, value) => value
            ? e("div", { style: { opacity: 0.95 } },
                e("strong", null, `${label}: `), value)
            : null;

        return e("div", { style: { display: "flex", flexDirection: "column", gap: "3px" } },
            e("div", { style: { marginBottom: "2px" } }, intro),
            row("Reward", reward),
            row("Task", task),
            row("Publisher", publisher),
            row("Expires in", expiresIn)
        );
    }

    handleNewQuest() {
        if (!this.isOnQuestsTab()) return;
        const quest = [...this._questsStore.quests.values()].find(x =>
            x.userStatus?.enrolledAt &&
            !x.userStatus?.completedAt &&
            new Date(x.config.expiresAt).getTime() > Date.now()
        );

        const new_quest = [...this._questsStore.quests.values()].find(x =>
            !x.userStatus?.enrolledAt &&
            !x.userStatus?.completedAt &&
            new Date(x.config.expiresAt).getTime() > Date.now()
        );

        if (new_quest && new_quest !== quest && this.settings.enableNotify && !this._notifiedQuests.has(new_quest.config.application?.id ?? this.getQuestApplicationId(new_quest) ?? new_quest.id)) {
            if (!this.shouldNotifyForQuest(new_quest)) return;
            if (!this.settings.notifyUnsupported && !this.isQuestSupported(new_quest)) {
                Logger.info(this._config.info.name, `Skipping notification for "${this.getQuestName(new_quest)}", coz its task can't be completed by the plugin.`);
                return;
            }
            // UI.showNotice("New quest available! Please accept it to start auto completing.", {
            //     type: "info",
            //     timeout: 5 * 60 * 1000,
            //     buttons: [
            //         {
            //             label: "Go to Quests",
            //             onClick: () => {
            //                 open(`/quests/${new_quest.id}`);
            //             }
            //         }
            //     ]
            // });
            this._notifiedQuests.add(new_quest.config.application?.id ?? this.getQuestApplicationId(new_quest) ?? new_quest.id);
            this.showQuestNotification(new_quest);
        }
    }


    async openQuests() {
        try {
            const quest_link = document.querySelector('a[href="/quest-home"]');

            if (quest_link) {
                quest_link.click();
                await new Promise(r => setTimeout(r, 300));
                if (location.pathname.startsWith("/quest")) return;
            }

            const Router = Webpack.getModule(m => m?.transitionTo && m?.replaceWith && m?.getHistory, { searchExports: true });
            if (Router?.transitionTo) {
                Router.transitionTo("/quest-home");
                return;
            }

            window.history.pushState({}, "", "/quest-home");
            window.dispatchEvent(new PopStateEvent("popstate"));

        } catch (err) {
            Logger.error(this._config.info.name, "Failed to open quests page", err);
        }
    }


    focusQuestContainer(quest) {
        const quest_title_id = `quest-tile-${quest.id}`;
        let attempts = 0;

        const highlight_container = () => {
            const quest_container = document.getElementById(quest_title_id);

            if (!quest_container) {
                if (attempts++ < 40) {
                    setTimeout(highlight_container, 250);
                } else {
                    Logger.warn(this._config.info.name, `Gave up waiting for ${quest_title_id} to render.`);
                }
                return;
            }

            quest_container.scrollIntoView({ behavior: "smooth", block: "center", inline: "nearest" });
            quest_container.setAttribute("tabindex", "-1");
            quest_container.focus({ preventScroll: true });

            const originalOutline = quest_container.style.outline;
            const originalOutlineOffset = quest_container.style.outlineOffset;
            const originalBoxShadow = quest_container.style.boxShadow;
            const originalTransition = quest_container.style.transition;

            quest_container.style.transition = "box-shadow 180ms ease, outline 180ms ease";
            quest_container.style.outline = "3px solid rgba(88, 101, 242, 0.95)";
            quest_container.style.outlineOffset = "6px";
            quest_container.style.boxShadow = "0 0 0 8px rgba(88, 101, 242, 0.2)";

            setTimeout(() => {
                if (!quest_container.isConnected) return;
                quest_container.style.outline = originalOutline;
                quest_container.style.outlineOffset = originalOutlineOffset;
                quest_container.style.boxShadow = originalBoxShadow;
                quest_container.style.transition = originalTransition;
            }, 5000);
        };

        setTimeout(highlight_container, 250);
    }


    showQuestNotification(quest, reminder = false) {
        if (!quest) return;
        const title = reminder ? `Reminder: New Quest Available!` : `New Quest Available!`;
        
        UI.showNotification({
            title: title,
            content: this.buildNotificationContent(quest),
            icon: this.buildQuestIcon(quest),
            type: "info",
            duration: 5 * 60 * 1000,
            actions: [
                {
                    label: "Go to Quests",
                    onClick: async () => {
                        await this.openQuests();
                        this.focusQuestContainer(quest);
                    }
                },
                {
                    label: "Remind Me Later",
                    onClick: () => {
                        const existing_reminder = this._remindersTime.get(quest.config.application?.id ?? this.getQuestApplicationId(quest) ?? quest.id);
                        if (existing_reminder) clearTimeout(existing_reminder);
                        const reminderTimeout = setTimeout(() => {
                            this._remindersTime.delete(quest.config.application?.id ?? this.getQuestApplicationId(quest) ?? quest.id);
                            this.showQuestNotification(quest, true);
                        }, 60 * 60 * 1000);
                        this._remindersTime.set(quest.config.application?.id ?? this.getQuestApplicationId(quest) ?? quest.id, reminderTimeout);
                    }
                }
            ]
        })
    }

    handleQuestChange() {
        if (this._queueRunning || !this.isOnQuestsTab()) return;
        const quest = [...this._questsStore.quests.values()].find(x =>
            !this._unsupportedQuests.has(x.id) &&
            x.userStatus?.enrolledAt &&
            !x.userStatus?.completedAt &&
            new Date(x.config.expiresAt).getTime() > Date.now()
        );
        // Logger.info(this._config.info.name, "Quest: ", quest);

        if (quest && (quest.config.application?.id ?? this.getQuestApplicationId(quest) ?? quest.id) !== this._activeQuestId) {
            this._activeQuestId = quest.config.application?.id ?? this.getQuestApplicationId(quest) ?? quest.id;
            this._activeQuestName = this.getQuestName(quest);
            this._activeAppId = this.getQuestApplicationId(quest);
            UI.showToast(`New quest found: ${this._activeQuestName}`, {type:"info"});
            this.runQuest(quest);
        }
    }

    runQuest(quest) {
        try {
            delete window.$;

            let ApplicationStreamingStore = Webpack.Stores.ApplicationStreamingStore;
            let FluxDispatcher = Webpack.getByKeys('dispatch', 'subscribe', 'register', { searchExports: true });
            let api = Webpack.getModule(m => m?.Bo?.get)?.Bo;
            let RunningGameStore = Webpack.Stores.RunningGameStore;

            if (!quest) {
                Logger.info(this._config.info.name, "No uncompleted quests found.");
                UI.showToast("No uncompleted quests found.", { type: "info" });
                return;
            }

            if (this._remindersTime.has(quest.config.application?.id ?? this.getQuestApplicationId(quest) ?? quest.id)) {
                clearTimeout(this._remindersTime.get(quest.config.application?.id ?? this.getQuestApplicationId(quest) ?? quest.id));
                this._remindersTime.delete(quest.config.application?.id ?? this.getQuestApplicationId(quest) ?? quest.id);
            }

            if (this._notifiedQuests.has(quest.config.application?.id ?? this.getQuestApplicationId(quest) ?? quest.id)) {
                this._notifiedQuests.delete(quest.config.application?.id ?? this.getQuestApplicationId(quest) ?? quest.id);
            }

            const pid = Math.floor(Math.random() * 30000) + 1000;
            // const tasked = quest.config.taskConfigV2 ?? quest.config.taskConfig;
            const taskName = [...SUPPORTED_TASKS, "ACHIEVEMENT_IN_ACTIVITY"].find(x => quest.config.taskConfigV2.tasks[x] != null);

            if (!taskName) {
                if (this._unsupportedQuests.has(quest.id)) return;
                this.markQuestUnsupported(quest);
                const taskList = Object.keys(quest.config.taskConfigV2.tasks).join(", ");
                Logger.info(this._config.info.name, `${this._activeQuestName} is not supported by this plugin. "Xbox and Playstation" Task.`);
                UI.showToast(`Skipping ${this._activeQuestName}.`, { type: "warning" });
                setTimeout(() => this.handleQuestChange(), 1000);
                return;
            }

            const secondsNeeded = quest.config.taskConfigV2.tasks[taskName].target;
            let secondsDone = quest.userStatus?.progress?.[taskName]?.value ?? 0;

            if (taskName === "WATCH_VIDEO" || taskName === "WATCH_VIDEO_ON_MOBILE") {
                const speed = 7;
                const enrolledAt = new Date(quest.userStatus.enrolledAt).getTime();
                let isFinished = false;

                (async () => {
                    while (true) {
                        const remain = Math.min(speed, secondsNeeded - secondsDone);
                        await new Promise(resolve => setTimeout(resolve, remain * 1000));
                        const timestamp = secondsDone + speed;


                            const response = await api.post({ url: `/quests/${quest.id}/video-progress`, body: { timestamp: Math.min(secondsNeeded, timestamp + Math.random()) } });
                            isFinished = response.body.completed_at != null;
                            secondsDone = Math.min(secondsNeeded, timestamp);


                        if (timestamp >= secondsNeeded) {
                            break;
                        }
                    }
                    if (!isFinished) {
                        await api.post({ url: `/quests/${quest.id}/video-progress`, body: { timestamp: secondsNeeded } });
                    }
                    Logger.info(this._config.info.name, "Quest completed!");
                    UI.showToast("Quest completed!", { type: "success" });
                })();

                Logger.info(this._config.info.name, `Spoofing video for ${this._activeQuestName}.`);
                UI.showToast(`Spoofing video for ${this._activeQuestName}. Wait ~${Math.ceil((secondsNeeded - secondsDone) / speed)} sec.`, { type: "info" });
            }
            else if (taskName === "PLAY_ON_DESKTOP") {
                if (!this._activeQuestId) {
                    Logger.error(this._config.info.name, `Could not resolve the application id for "${this._activeQuestName}".`);
                    UI.showToast(`Could not resolve the application id for "${this._activeQuestName}".`, { type: "error" });
                    return;
                }
                api.get({ url: `/applications/public?application_ids=${this._activeQuestId}` }).then(res => {
                    const appData = res.body[0];
                    const exeName = appData.executables?.find(x => x.os === "win32")?.name?.replace(">", "") ?? appData.name.replace(/[\/\\:*?"<>|]/g, "");
                    const fakeGame = {
                        cmdLine: `C:\\Program Files\\${appData.name}\\${exeName}`,
                        exeName,
                        exePath: `c:/program files/${appData.name.toLowerCase()}/${exeName}`,
                        hidden: false,
                        isLauncher: false,
                        id: this._activeQuestId,
                        name: appData.name,
                        pid: pid,
                        pidPath: [pid],
                        processName: appData.name,
                        start: Date.now(),
                    };
                    const realGames = RunningGameStore.getRunningGames();
                    const fakeGames = [fakeGame];
                    const realGetRunningGames = RunningGameStore.getRunningGames;
                    const realGetGameForPID = RunningGameStore.getGameForPID;
                    //games.push(fakeGame);
                    RunningGameStore.getRunningGames = () => fakeGames;
                    RunningGameStore.getGameForPID = (pid) => fakeGames.find(x => x.pid === pid);
                    FluxDispatcher.dispatch({ type: "RUNNING_GAMES_CHANGE", removed: realGames, added: [fakeGame], games: fakeGames });

                    let fn = data => {
                        let progress = quest.config.configVersion === 1 ? data.userStatus.streamProgressSeconds : Math.floor(data.userStatus.progress.PLAY_ON_DESKTOP.value);
                        Logger.info(this._config.info.name, `Quest progress: ${progress}/${secondsNeeded}`);
                        UI.showToast(`Quest progress: ${progress}/${secondsNeeded}`, { type: "info" });
                        if (progress >= secondsNeeded) {
                            Logger.info(this._config.info.name, "Quest completed!");
                            UI.showToast("Quest completed!", { type: "success" });
                            // const idx = games.indexOf(fakeGame);
                            // if(idx > -1) {
                            //     games.splice(idx, 1);
                            //     FluxDispatcher.dispatch({type: "RUNNING_GAMES_CHANGE", removed: [fakeGame], added: [], games: []});
                            // }
                            RunningGameStore.getRunningGames = realGetRunningGames;
                            RunningGameStore.getGameForPID = realGetGameForPID;
                            FluxDispatcher.dispatch({ type: "RUNNING_GAMES_CHANGE", removed: [fakeGame], added: [], games: [] });
                            FluxDispatcher.unsubscribe("QUESTS_SEND_HEARTBEAT_SUCCESS", fn);
                        }
                    };
                    FluxDispatcher.subscribe("QUESTS_SEND_HEARTBEAT_SUCCESS", fn);
                    Logger.info(this._config.info.name, `Spoofed game to ${this._activeQuestName}. Wait ~${Math.ceil((secondsNeeded - secondsDone) / 60)} min.`);
                    UI.showToast(`Spoofed game to ${this._activeQuestName}. Wait ~${Math.ceil((secondsNeeded - secondsDone) / 60)} min.`, { type: "info" });
                });
            }
            else if (taskName === "STREAM_ON_DESKTOP") {
                this._originalStreamerFunc = ApplicationStreamingStore.getStreamerActiveStreamMetadata;
                ApplicationStreamingStore.getStreamerActiveStreamMetadata = () => ({
                    id: this._activeQuestId,
                    pid,
                    sourceName: null
                });
                let fn = data => {
                    let progress = quest.config.configVersion === 1 ? data.userStatus.streamProgressSeconds : Math.floor(data.userStatus.progress.STREAM_ON_DESKTOP.value);
                    Logger.info(this._config.info.name, `Quest progress: ${progress}/${secondsNeeded}`);
                    UI.showToast(`Quest progress: ${progress}/${secondsNeeded}`, { type: "info" });
                    if (progress >= secondsNeeded) {
                        Logger.info(this._config.info.name, "Quest completed!");
                        UI.showToast("Quest completed!", { type: "success" });
                        ApplicationStreamingStore.getStreamerActiveStreamMetadata = this._originalStreamerFunc;
                        FluxDispatcher.unsubscribe("QUESTS_SEND_HEARTBEAT_SUCCESS", fn);
                    }
                };
                FluxDispatcher.subscribe("QUESTS_SEND_HEARTBEAT_SUCCESS", fn);
                Logger.info(this._config.info.name, `Spoofed stream to ${this._activeQuestName}. Stream ~${Math.ceil((secondsNeeded - secondsDone) / 60)} min. (Need at least one VC peer)`);
                UI.showToast(`Spoofed stream to ${this._activeQuestName}. Stream ~${Math.ceil((secondsNeeded - secondsDone) / 60)} min. (Need at least one VC peer)`, { type: "info" });
            }
            else if (taskName === "PLAY_ACTIVITY") {
                const channelId = Webpack.Stores.ChannelStore.getSortedPrivateChannels()[0]?.id ||
                    Object.values(Webpack.Stores.GuildChannelStore.getAllGuilds()).find(x => x && x.VOCAL.length > 0).VOCAL[0].channel.id;
                const streamKey = `call:${channelId}:1`;
                (async () => {
                    Logger.info(this._config.info.name, "Completing quest", this._activeQuestName, "-", quest.config.messages.questName);
                    UI.showToast(`Completing quest ${this._activeQuestName} - ${quest.config.messages.questName}`, { type: "info" });
                    while (true) {
                        const res = await api.post({ url: `/quests/${quest.id}/heartbeat`, body: { stream_key: streamKey, terminal: false } });
                        const progress = res.body.progress.PLAY_ACTIVITY.value;
                        Logger.info(this._config.info.name, `Quest progress: ${progress}/${secondsNeeded}`);
                        UI.showToast(`Quest progress: ${progress}/${secondsNeeded}`, { type: "info" });
                        await new Promise(resolve => setTimeout(resolve, 20000));
                        if (progress >= secondsNeeded) {
                            await api.post({ url: `/quests/${quest.id}/heartbeat`, body: { stream_key: streamKey, terminal: true } });
                            break;
                        }
                    }
                    Logger.info(this._config.info.name, "Quest completed!");
                    UI.showToast("Quest completed!", { type: "success" });
                })();
            }
            else if (taskName === "ACHIEVEMENT_IN_ACTIVITY") {
                if (this._unsupportedQuests.has(quest.id)) return;
                this.markQuestUnsupported(quest);
                UI.showConfirmationModal("Unsupported Quest Task", [`The quest "${this._activeQuestName}" has an unsupported Quest type: ${taskName}.`, "AutoQuestComplete will not be able to complete this quest. Because it's a server-side quest.\n  **Please complete it manually**."], {
                    confirmText: "Go to Quest",
                    onConfirm: async (e) => {
                        await new Promise(resolve => {
                            const started = Date.now();
                            const check = () => {
                                if (!document.querySelector('[role="dialog"]') || Date.now() - started > 3000) return resolve();
                                setTimeout(check, 100);
                            };
                            check();
                        });
                        await this.openQuests();
                        this.focusQuestContainer(quest);
                    }
                });
                setTimeout(() => this.handleQuestChange(), 5000);
            }
        } catch (err) {
            UI.showConfirmationModal("Error", ["An error occurred while trying to complete the quest. Please reach out to developer with the following information:", `Quest Name: ${this._activeQuestName}`, `Error: ${err.message}`, `Or click to send report to create an issue on github`], {
                confirmText: "Report Issue",
                onConfirm: async () => {
                    const issueTitle = encodeURIComponent(`Error while completing quest: ${this._activeQuestName}`);
                    const issueBody = encodeURIComponent(`**Quest Name:** ${this._activeQuestName}\n**Error:** ${err.message}\n**Stack Trace:**\n\`\`\`${err.stack}\`\`\``);
                    const issueUrl = `https://github.com/xenoncolt/AutoQuestComplete/issues/new?title=${issueTitle}&body=${issueBody}`;
                    open(issueUrl);
                },
            })
        }
    }

    async checkForUpdate() {
        try {
            // Check the tracked raw plugin file on main; GitHub Releases are not required.
            const response = await BdApi.Net.fetch(this._config.info.github_raw, {
                headers: { Accept: "text/plain" },
                cache: "no-store"
            });
            if (!response.ok) throw new Error(`Update check failed: HTTP ${response.status}`);

            const remoteFile = await response.text();
            const remoteMeta = this.parseMeta(remoteFile);

            if (!remoteMeta.version || !remoteMeta.name || !remoteFile.includes("module.exports")) {
                throw new Error("The remote plugin file has invalid or incomplete metadata");
            }
            if (remoteMeta.name !== "AutoQuestComplete_WithQueue") {
                throw new Error("The remote file is not the AutoQuestComplete queue plugin");
            }

            if (Utils.semverCompare(this._config.info.version, remoteMeta.version) === 1) {
                await this.installUpdate(remoteFile, remoteMeta);
            }
        }
        catch (err) {
            Logger.error(this._config.info.name, "Automatic update check failed", err);
        }
    }

    async installUpdate(remoteFile, remoteMeta) {
        const fs = require("fs");
        const path = require("path");
        const installedFile = path.join(BdApi.Plugins.folder, path.basename(__filename));
        const temporaryFile = installedFile + ".update";
        const backupFile = installedFile + ".backup";

        try {
            if (!remoteFile.startsWith("/**") ||
                !remoteFile.includes("@name AutoQuestComplete_WithQueue") ||
                !remoteFile.includes(`@version ${remoteMeta.version}`) ||
                !remoteFile.includes("module.exports")) {
                throw new Error("Downloaded update failed validation");
            }

            fs.writeFileSync(temporaryFile, remoteFile, "utf8");
            if (fs.existsSync(backupFile)) fs.unlinkSync(backupFile);
            fs.renameSync(installedFile, backupFile);

            try {
                fs.renameSync(temporaryFile, installedFile);
            }
            catch (replaceError) {
                if (fs.existsSync(installedFile)) fs.unlinkSync(installedFile);
                fs.renameSync(backupFile, installedFile);
                throw replaceError;
            }

            const currentVersionInfo = Data.load(this._config.info.name, "currentVersionInfo") || {};
            currentVersionInfo.version = remoteMeta.version;
            currentVersionInfo.hasShownChangelog = false;
            Data.save(this._config.info.name, "currentVersionInfo", currentVersionInfo);

            Logger.info(this._config.info.name, `Updated to version ${remoteMeta.version}`);
            UI.showToast(`AutoQuestComplete updated to ${remoteMeta.version}. Reloading plugin...`, { type: "success" });

            setTimeout(() => {
                try {
                    const reloaded = BdApi.Plugins.reload(path.basename(installedFile));
                    if (!reloaded) {
                        UI.showToast("Update installed. Please reload the plugin in BetterDiscord.", { type: "info" });
                    }
                    else if (fs.existsSync(backupFile)) {
                        fs.unlinkSync(backupFile);
                    }
                }
                catch (reloadError) {
                    Logger.error(this._config.info.name, "Update installed, but automatic reload failed", reloadError);
                    UI.showToast("Update installed. Please reload Discord or the plugin manually.", { type: "warning" });
                }
            }, 500);
        }
        catch (err) {
            try {
                if (fs.existsSync(temporaryFile)) fs.unlinkSync(temporaryFile);
                if (fs.existsSync(backupFile) && !fs.existsSync(installedFile)) {
                    fs.renameSync(backupFile, installedFile);
                }
            } catch (rollbackError) {
                Logger.error(this._config.info.name, "Update rollback failed", rollbackError);
            }
            throw err;
        }
    }

    parseMeta(fileContent) {
        const meta = {};
        // Only parse the leading BetterDiscord metadata block. Searching the whole
        // source also matched "@name ..." inside updater validation strings and
        // overwrote the actual plugin name/version.
        const header = fileContent.match(/^\/\*\*[\s\S]*?\*\//);
        if (!header) return meta;

        const regex = /^\s*\*\s*@([a-zA-Z]+)\s+(.+?)\s*$/gm;
        let match;
        while ((match = regex.exec(header[0])) !== null) {
            meta[match[1]] = match[2].trim();
        }
        return meta;
    }
}

module.exports = AutoQuestComplete;