import { checkApplicability, checkDiceArrayEmpty, diceFieldUpgrade, findTotalDice, getMacroSpeaker, makeCompareReady, reformDiceString, splitStatString, checkQuickModifierKey, findActorToken, popupDialogForm } from "../helpers.js";
import { CommonSystemInfo } from "../systeminfo.js";
import { getBaseConditionIronclaw, setTargetConditionQuota } from "../conditions.js";
import { hasConditionsIronclaw } from "../conditions.js";
import { Ironclaw2EItem } from "../item/item.js";
import { AoETemplateIronclaw } from "../aoe-template.js";
import { LIGHT_THEME_CLASSES } from "../theme.js";
const { HandlebarsApplicationMixin } = foundry.applications.api;
const { ActorSheetV2 } = foundry.applications.sheets;
const TextEditor = foundry.applications.ux.TextEditor.implementation;

/**
 * Make an AppV2 action handler that calls the sheet's own instance method, so subclasses can still override the methods
 * @param {string} method The name of the sheet method to call with the event and the clicked element
 * @returns {function(Event, HTMLElement)}
 */
const sheetAction = method => function (event, target) { return this[method](event, target); };

/**
 * The Ironclaw actor sheet, one template per actor type
 * @extends {ActorSheetV2}
 */
export class Ironclaw2EActorSheet extends HandlebarsApplicationMixin(ActorSheetV2) {

    static DEFAULT_OPTIONS = {
        classes: ["ironclaw2e", "sheet", "actor", ...LIGHT_THEME_CLASSES],
        position: { width: 800, height: 720 },
        window: { resizable: true },
        form: { submitOnChange: true },
        actions: {
            itemCreate: sheetAction("_onItemCreate"),
            itemEdit: sheetAction("_onItemEdit"),
            itemDelete: sheetAction("_onItemDelete"),
            orderRoll: sheetAction("_onOrderRoll"),
            initRoll: sheetAction("_onInitRoll"),
            sprintRoll: sheetAction("_onSprintRoll"),
            itemRoll: sheetAction("_onItemRoll"),
            toggleSpellAttacks: sheetAction("_onToggleSpellAttacks"),
            itemChangeStat: sheetAction("_onItemChangeStat"),
            soakRoll: sheetAction("_onSoakRoll"),
            defenseRoll: sheetAction("_onDefenseRoll"),
            rallyRoll: sheetAction("_onRallyRoll"),
            encumbranceChange: sheetAction("_onEncumbranceChange"),
            damageRoll: sheetAction("_onDamageRoll"),
            fireRoll: sheetAction("_onFireRoll"),
            visionRoll: sheetAction("_onVisionRoll"),
            effectsReset: sheetAction("_onEffectsReset"),
            effectsAdd: sheetAction("_onEffectsAdd"),
            effectsDelete: sheetAction("_onEffectsDelete"),
            itemInfo: sheetAction("_onItemInfo")
        }
    };

    /** The template is picked per actor type in _configureRenderParts */
    static PARTS = {
        sheet: { template: "systems/ironclaw2e/templates/actor/actor-character-sheet.html", scrollable: [".sheet-body"] }
    };

    /** The tab every actor sheet starts on */
    static INITIAL_TAB = "battlestats";

    /** @override */
    _configureRenderParts(options) {
        const parts = super._configureRenderParts(options);
        parts.sheet.template = `systems/ironclaw2e/templates/actor/actor-${this.actor.type}-sheet.html`;
        return parts;
    }

    /* -------------------------------------------- */

    /** @override */
    async _prepareContext(options) {
        const editable = this.isEditable;
        const actorData = this.actor.toObject(false);

        let sheetData = {};
        // Insert the basics, with the derived data included like the old sheets had
        sheetData.actor = actorData;
        sheetData.items = actorData.items;
        sheetData.items.sort((a, b) => (a.sort || 0) - (b.sort || 0));

        // Insert necessary misc data
        sheetData.editable = editable;
        sheetData.limited = this.actor.limited;
        sheetData.owner = this.actor.isOwner;
        sheetData.isGM = game.user.isGM;
        sheetData.actorUuid = this.actor.uuid;

        // Prepare items
        if (this.actor.type === 'character') {
            this._prepareCharacterItems(sheetData);
        }
        if (this.actor.type === 'mook') {
            this._prepareCharacterItems(sheetData);
        }
        if (this.actor.type === 'beast') {
            this._prepareBeastItems(sheetData);
        }
        if (this.actor.type === 'vehicle') {
            this._prepareVehicleItems(sheetData);
        }

        // Grab the actual template data and effects
        sheetData.system = actorData.system;
        sheetData.effects = actorData.effects;

        // Prepare the description / biography editor
        sheetData.richDescription = await TextEditor.enrichHTML(sheetData.system.description, { secrets: editable, relativeTo: this.actor });

        // Add structural sheet stuff
        sheetData.isFlying = actorData.system.isFlying === true;
        sheetData.templateHelp = this._prepateTemplateHelp(sheetData);
        let selectables = {
            "vehicleClasses": CommonSystemInfo.vehicleClasses, "draftLevels": CommonSystemInfo.vehicleDraftLevels
        };
        sheetData.selectables = selectables;

        return sheetData;
    }

    /**
     * Organize and classify Items for Character and Mook sheets.
     *
     * @param {Object} actorData The actor to prepare.
     *
     * @return {undefined}
     */
    _prepareCharacterItems(sheetData) {
        const actorData = sheetData.actor;

        // Initialize containers.
        const gear = [];
        const gifts = [];
        const magicGifts = [];
        const extraCareers = [];
        const weapons = [];
        const armors = [];
        const shields = [];
        const lightItems = [];

        // Iterate through items, allocating to containers
        for (let i of sheetData.items) {
            let item = i;
            i.img = i.img || DEFAULT_TOKEN;

            // Switch-case to append the item to the proper list
            switch (i.type) {
                case 'item':
                    gear.push(i);
                    break;
                case 'gift':
                    gifts.push(i);
                    break;
                case 'magicGift':
                    i.spellAttackRows = this._getSpellAttackRows(i._id);
                    i.spellExpanded = this._getExpandedSpells().has(i._id);
                    magicGifts.push(i);
                    break;
                case 'extraCareer':
                    extraCareers.push(i);
                    break;
                case 'weapon':
                    weapons.push(i);
                    break;
                case 'armor':
                    armors.push(i);
                    break;
                case 'shield':
                    shields.push(i);
                    break;
                case 'illumination':
                    lightItems.push(i);
                    break;
                default:
                    gear.push(i);
                    console.warn("Unknown item type in character data, pushed into gear: " + i.name);
                    break;
            }
        }

        // Assign and return
        actorData.gear = gear;
        actorData.gifts = gifts;
        actorData.magicGifts = magicGifts;
        actorData.extraCareers = extraCareers;
        actorData.weapons = weapons;
        actorData.armors = armors;
        actorData.shields = shields;
        actorData.lightItems = lightItems;
    }

    /**
     * Get which magic gifts have their spell attacks expanded on this sheet, stored per user in the browser
     * @returns {Set<string>} The ids of the expanded magic gifts
     */
    _getExpandedSpells() {
        try {
            const stored = JSON.parse(localStorage.getItem(`ironclaw2e.expandedSpells.${this.actor.uuid}`) ?? "[]");
            return new Set(Array.isArray(stored) ? stored : []);
        } catch (err) {
            return new Set();
        }
    }

    /**
     * Store which magic gifts have their spell attacks expanded on this sheet
     * @param {Set<string>} expanded
     */
    _setExpandedSpells(expanded) {
        try {
            localStorage.setItem(`ironclaw2e.expandedSpells.${this.actor.uuid}`, JSON.stringify([...expanded]));
        } catch (err) {
            // Storage being unavailable only means the expanded state isn't remembered
        }
    }

    /**
     * Get the display data for each of a magic gift's spell attacks on the sheet
     * @param {string} itemid
     * @returns {object[]}
     */
    _getSpellAttackRows(itemid) {
        const item = this.actor.items.get(itemid);
        const rows = [];
        item?.system.spellAttacks?.forEach((attack, index) => {
            const prepared = item.getSpellAttack(index);
            rows.push({
                "index": index, "name": attack.name, "fullName": prepared.name, "effect": attack.effect, "attackDice": attack.attackDice, "counterDice": attack.counterDice,
                "attackHasTemplate": prepared.system.attackHasTemplate, "multiAttackRangeShown": prepared.system.multiAttackRangeShown
            });
        });
        return rows;
    }

    _prepareBeastItems(sheetData) {
        const actorData = sheetData.actor;

        // Initialize containers.
        const gear = [];
        const gifts = [];
        const magicGifts = [];
        const extraCareers = [];
        const weapons = [];
        const lightItems = [];

        // Iterate through items, allocating to containers
        for (let i of sheetData.items) {
            let item = i;
            i.img = i.img || DEFAULT_TOKEN;

            // Switch-case to append the item to the proper list, but also remove the default warning since beasts might end up having misc stuff, even if they're not supposed to
            switch (i.type) {
                case 'item':
                    gear.push(i);
                    break;
                case 'gift':
                    gifts.push(i);
                    break;
                case 'magicGift':
                    i.spellAttackRows = this._getSpellAttackRows(i._id);
                    i.spellExpanded = this._getExpandedSpells().has(i._id);
                    magicGifts.push(i);
                    break;
                case 'extraCareer':
                    extraCareers.push(i);
                    break;
                case 'weapon':
                    weapons.push(i);
                    break;
                case 'illumination':
                    lightItems.push(i);
                    break;
                default:
                    gear.push(i);
                    break;
            }
        }

        // Assign and return
        actorData.gear = gear;
        actorData.gifts = gifts;
        actorData.magicGifts = magicGifts;
        actorData.extraCareers = extraCareers;
        actorData.weapons = weapons;
        actorData.lightItems = lightItems;
    }

    _prepareVehicleItems(sheetData) {
        const actorData = sheetData.actor;

        // Initialize containers.
        const gear = [];
        const stations = [];
        const modifications = [];
        const lightItems = [];

        // Iterate through items, allocating to containers
        for (let i of sheetData.items) {
            let item = i;
            i.img = i.img || DEFAULT_TOKEN;

            // Switch-case to append the item to the proper list, but also remove the default warning since vehicles might end up having misc stuff as cargo
            switch (i.type) {
                case 'vehicleStation':
                    stations.push(i);
                    break;
                case 'vehicleModification':
                    modifications.push(i);
                    break;
                case 'illumination':
                    lightItems.push(i);
                    break;
                case 'item':
                    gear.push(i);
                    break;
                default:
                    gear.push(i);
                    break;
            }
        }

        // Assign and return
        actorData.gear = gear;
        actorData.stations = stations;
        actorData.modifications = modifications;
        actorData.lightItems = lightItems;
    }

    _prepateTemplateHelp(sheetData) {
        let help = {
            "skillSystem": this.actor.type !== 'beast' && this.actor.type !== 'vehicle',
            "favoredUse": this.actor.type === 'character',
            "encumbranceInItems": this.actor.type === 'beast',
            "armorsDisabled": this.actor.type === 'beast',
            "shieldsDisabled": this.actor.type === 'beast',
            "coinageDisabled": false,
            "tonnageDisabled": this.actor.type !== 'vehicle',
            "showDirectoryOptions": (game.user.isGM && !this.actor.parent)
        };
        return help;
    }

    /* -------------------------------------------- */

    /** @override */
    async _onRender(context, options) {
        // Item rows can be dragged, for macros and to other sheets; ActorSheetV2 binds the dragging to the draggable class
        for (const li of this.element.querySelectorAll("li.item[data-item-id]")) li.classList.add("draggable");
        await super._onRender(context, options);

        // Open the remembered tab, or the default one if the remembered tab isn't on this sheet
        const tabs = Array.from(this.element.querySelectorAll('.tabs [data-group="primary"][data-tab]'), x => x.dataset.tab);
        if (tabs.length > 0) {
            const tab = (tabs.includes(this.tabGroups.primary) ? this.tabGroups.primary : (tabs.includes(Ironclaw2EActorSheet.INITIAL_TAB) ? Ironclaw2EActorSheet.INITIAL_TAB : tabs[0]));
            this.changeTab(tab, "primary", { force: true, updatePosition: false });
        }

        // Double-click info cards
        for (const element of this.element.querySelectorAll(".roll-double-info-item")) {
            element.addEventListener("dblclick", event => this._onItemInfo(event, event.currentTarget));
        }
        for (const element of this.element.querySelectorAll(".roll-double-info-cond")) {
            element.addEventListener("dblclick", event => this._onConditionInfo(event, event.currentTarget));
        }

        // Everything below here is only needed if the sheet is editable
        if (!this.isEditable) return;

        // Inputs that update something other than the actor itself, kept from also submitting the sheet form
        const changeHandlers = {
            ".roll-career-dice-change": this._onChangeExtraCareerDice,
            ".roll-effects-quota-change": this._onConditionQuotaChange
        };
        for (const [selector, handler] of Object.entries(changeHandlers)) {
            for (const element of this.element.querySelectorAll(selector)) {
                element.addEventListener("change", event => {
                    event.stopPropagation();
                    handler.call(this, event);
                });
            }
        }
    }

    /**
     * Only submit the actual actor fields, other named inputs are handled by their own change handlers
     * @override
     */
    _processFormData(event, form, formData) {
        const data = super._processFormData(event, form, formData);
        const allowed = {};
        for (const key of ["name", "img", "system"]) {
            if (key in data) allowed[key] = data[key];
        }
        return allowed;
    }

    /**
     * In case of vehicles, insert the dropped mook as the default crew member
     * @override
     */
    async _onDropActor(event, actor) {
        if (!this.actor.isOwner) return null;
        if (this.actor.type !== "vehicle") return null;

        // Mooks from the directory can be dragged onto a vehicle as the default crew member
        if (actor.type !== "mook") {
            ui.notifications.info(game.i18n.format("ironclaw2e.ui.actorTypeMismatch", { mismatch: actor.type }));
            return null;
        }
        if (actor.parent) {
            ui.notifications.info("ironclaw2e.ui.actorFromDirectoryWarning", { localize: true });
            return null;
        }
        await this.actor.update({ "system.defaultCrewMember": actor.uuid });
        return actor;
    }

    /**
     * Dropped items from elsewhere go through the gift special processing before being created, items from this actor are sorted
     * @override
     */
    async _onDropItem(event, item) {
        if (!this.actor.isOwner) return null;
        if (this.actor.uuid === item.parent?.uuid) return super._onDropItem(event, item);
        const created = await this._onDropItemCreate(item.toObject());
        return created?.[0] ?? null;
    }

    /**
     * Dropping a folder of items adds all of them
     * @override
     */
    async _onDropFolder(event, folder) {
        if (!this.actor.isOwner || folder.type !== "Item") return null;
        const items = folder.contents.map(x => x.toObject());
        if (items.length === 0) return null;
        await this._onDropItemCreate(items);
        return folder;
    }

    /**
     * Handle creating a new Owned Item for the actor using initial data defined in the HTML dataset
     * @param {Event} event The originating click event
     * @param {HTMLElement} target The clicked element
     * @private
     */
    async _onItemCreate(event, target) {
        // Get the type of item to create.
        const type = target.dataset.type;
        // Grab any data associated with this control, except the action and type that are only for the button.
        const data = foundry.utils.duplicate(target.dataset);
        delete data["type"];
        delete data["action"];
        const itemData = {
            name: `New ${type.capitalize()}`,
            type: type,
            system: data
        };

        // Finally, create the item!
        return await Item.create(itemData, { parent: this.actor });
    }

    /**
     * Open an owned item's sheet
     * @param {Event} event The originating click event
     * @param {HTMLElement} target The clicked element
     * @private
     */
    _onItemEdit(event, target) {
        const item = this.actor.items.get(target.closest(".item")?.dataset.itemId);
        item?.sheet.render(true);
    }

    /**
     * Delete an owned item, the sheet re-renders by itself once it is gone
     * @param {Event} event The originating click event
     * @param {HTMLElement} target The clicked element
     * @private
     */
    _onItemDelete(event, target) {
        const item = this.actor.items.get(target.closest(".item")?.dataset.itemId);
        item?.delete();
    }

    /**
     * Handle the final creation of dropped Item data on the Actor
     * @param {object[]|object} itemData Item data for the new item
     * @override
     */
    async _onDropItemCreate(itemData) {
        itemData = itemData instanceof Array ? itemData : [itemData];

        let statTriggered = false;
        let diceTriggered = false;
        for (let item of itemData) {

            if (this.actor.system.processingLists?.statChange) { // Check if the processing list and stat change list even exist
                for (let special of this.actor.system.processingLists.statChange) { // Loop through the stat change specials
                    if (checkApplicability(special, item, this.actor)) { // Check if the current special applies
                        if (special.changeFrom && special.changeTo) { // Check whether the special has the necessary fields
                            for (let i = 0; i < special.changeFrom.length && i < special.changeTo.length; ++i) { // Go through all the potential changes
                                let nameAdded = false;

                                const reg = new RegExp("(" + special.changeFrom[i] + "|" + makeCompareReady(special.changeFrom[i]) + ")", "gi"); // Prepare the regex
                                if (item.system.useDice) { // Check if the item even has anything in the roll field
                                    // Replace the roll field with a case-insensitive regex-replaced version with the from-word changed to to-word, with regex to account both for space and no-space versions
                                    item.system.useDice = item.system.useDice.replace(reg, special.changeTo[i]);
                                    if (nameAdded === false && special.nameAdditionField) { // If the item's name has not been changed yet and there is anything in the addition field
                                        item.name += " " + special.nameAdditionField; // Append the name
                                        nameAdded = true; // Set the bool to mark that the item's name has been changed already
                                    }
                                    statTriggered = true;
                                }

                                if (item.system.attackDice) {
                                    item.system.attackDice = item.system.attackDice.replace(reg, special.changeTo[i]);
                                    if (nameAdded === false && special.nameAdditionField) {
                                        item.name += " " + special.nameAdditionField;
                                        nameAdded = true;
                                    }
                                    statTriggered = true;
                                }
                                if (item.system.defenseDice) {
                                    item.system.defenseDice = item.system.defenseDice.replace(reg, special.changeTo[i]);
                                    if (nameAdded === false && special.nameAdditionField) {
                                        item.name += " " + special.nameAdditionField;
                                        nameAdded = true;
                                    }
                                    statTriggered = true;
                                }
                                if (item.system.counterDice) {
                                    item.system.counterDice = item.system.counterDice.replace(reg, special.changeTo[i]);
                                    if (nameAdded === false && special.nameAdditionField) {
                                        item.name += " " + special.nameAdditionField;
                                        nameAdded = true;
                                    }
                                    statTriggered = true;
                                }
                            }
                        }
                    }
                }
            }

            if (this.actor.system.processingLists?.diceUpgrade) { // Check if the processing list and dice upgrade list even exist
                for (let special of this.actor.system.processingLists.diceUpgrade) { // Loop through the dice upgrade specials
                    if (checkApplicability(special, item, this.actor)) { // Check if the current special applies
                        let nameAdded = false;

                        if (item.system.useDice) { // Check if the item even has anything in the roll field
                            const foo = item.system.useDice.split(";"); // Split the roll field into stats and dice
                            if (foo.length > 1) { // If it has dice
                                let bar = findTotalDice(foo[1]); // Find the total amount of dice in it
                                if (checkDiceArrayEmpty(bar)) { // Assuming any dice were found
                                    item.system.useDice = foo[0] + ";" + reformDiceString(diceFieldUpgrade(bar, special.upgradeStepsNumber), true); // Replace the roll field with the original stats and a reformed, upgraded dice string
                                    if (nameAdded === false && special.nameAdditionField) { // If the item's name has not been changed yet and there is anything in the addition field
                                        item.name += " " + special.nameAdditionField; // Append the name
                                        nameAdded = true; // Set the bool to mark that the item's name has been changed already
                                    }
                                    diceTriggered = true;
                                }
                            }
                        }

                        if (item.system.attackDice) {
                            const foo = item.system.attackDice.split(";");
                            if (foo.length > 1) {
                                let bar = findTotalDice(foo[1]);
                                if (checkDiceArrayEmpty(bar)) {
                                    item.system.attackDice = foo[0] + ";" + reformDiceString(diceFieldUpgrade(bar, special.upgradeStepsNumber), true);
                                    if (nameAdded === false && special.nameAdditionField) {
                                        item.name += " " + special.nameAdditionField;
                                        nameAdded = true;
                                    }
                                    diceTriggered = true;
                                }
                            }
                        }
                        if (item.system.defenseDice) {
                            const foo = item.system.defenseDice.split(";");
                            if (foo.length > 1) {
                                let bar = findTotalDice(foo[1]);
                                if (checkDiceArrayEmpty(bar)) {
                                    item.system.defenseDice = foo[0] + ";" + reformDiceString(diceFieldUpgrade(bar, special.upgradeStepsNumber), true);
                                    if (nameAdded === false && special.nameAdditionField) {
                                        item.name += " " + special.nameAdditionField;
                                        nameAdded = true;
                                    }
                                    diceTriggered = true;
                                }
                            }
                        }
                        if (item.system.counterDice) {
                            const foo = item.system.counterDice.split(";");
                            if (foo.length > 1) {
                                let bar = findTotalDice(foo[1]);
                                if (checkDiceArrayEmpty(bar)) {
                                    item.system.counterDice = foo[0] + ";" + reformDiceString(diceFieldUpgrade(bar, special.upgradeStepsNumber), true);
                                    if (nameAdded === false && special.nameAdditionField) {
                                        item.name += " " + special.nameAdditionField;
                                        nameAdded = true;
                                    }
                                    diceTriggered = true;
                                }
                            }
                        }
                        if (item.system.sparkDie) {
                            let bar = findTotalDice(item.system.sparkDie);
                            if (checkDiceArrayEmpty(bar)) {
                                item.system.sparkDie = reformDiceString(diceFieldUpgrade(bar, special.upgradeStepsNumber), true);
                                if (nameAdded === false && special.nameAdditionField) {
                                    item.name += " " + special.nameAdditionField;
                                    nameAdded = true;
                                }
                                diceTriggered = true;
                            }
                        }

                        if (item.system.armorDice) {
                            let bar = findTotalDice(item.system.armorDice);
                            if (checkDiceArrayEmpty(bar)) {
                                item.system.armorDice = reformDiceString(diceFieldUpgrade(bar, special.upgradeStepsNumber), true);
                                if (nameAdded === false && special.nameAdditionField) {
                                    item.name += " " + special.nameAdditionField;
                                    nameAdded = true;
                                }
                                diceTriggered = true;
                            }
                        }

                        if (item.system.coverDie) {
                            let bar = findTotalDice(item.system.coverDie);
                            if (checkDiceArrayEmpty(bar)) {
                                item.system.coverDie = reformDiceString(diceFieldUpgrade(bar, special.upgradeStepsNumber), true);
                                if (nameAdded === false && special.nameAdditionField) {
                                    item.name += " " + special.nameAdditionField;
                                    nameAdded = true;
                                }
                                diceTriggered = true;
                            }
                        }
                    }
                }
            }
        }

        if (statTriggered || diceTriggered) {
            console.log(game.ironclaw2e.ironclawLogHeader + "The gift special bonus system changed the item: " + (statTriggered ? "Stat change triggered" : "") + " " + (diceTriggered ? "Dice change triggered" : ""));
        }
        return this.actor.createEmbeddedDocuments("Item", itemData, { confirmCreation: true });
    }


    /**
     * Handle the click event to pop-up
     * @param {Event} event   The originating click event
     * @private
     */
    _onOrderRoll(event, target) {

        this.actor.basicRollSelector();
    }

    /**
     * Handle sheet initiative rolls.
     * @param {Event} event   The originating click event
     * @private
     */
    async _onInitRoll(event, target) {
        const element = target;
        const directroll = checkQuickModifierKey();

        const foo = this.actor.initiativeRoll(0, 2, directroll);
        if (await foo) {
            this.render();
        }
    }

    /**
     * Handle sheet Sprint rolls.
     * @param {Event} event   The originating click event
     * @private
     */
    _onSprintRoll(event, target) {
        const element = target;
        const directroll = checkQuickModifierKey();

        this.actor.sprintRoll(0, directroll);
    }

    /**
     * Handle the soak roll special case
     * @param {Event} event   The originating click event
     * @private
     */
    _onSoakRoll(event, target) {
        const element = target;
        const dataset = element.dataset;
        const data = this.actor.system;
        let selected = [];
        const directroll = checkQuickModifierKey();

        if (dataset.roll) {
            selected = splitStatString(dataset.roll);
        } else {
            selected = this.actor.getActorScaleType() === "vehicle" ? CommonSystemInfo.soakVehicleStats : CommonSystemInfo.soakBaseStats;
        }

        this.actor.popupSoakRoll({ "prechecked": selected, "tnyes": true, "tnnum": 3 }, { directroll });
    }

    /**
     * Handle the defense roll special case
     * @param {Event} event   The originating click event
     * @private
     */
    _onDefenseRoll(event, target) {
        const element = target;
        const dataset = element.dataset;
        const data = this.actor.system;
        let selected = [];
        const directroll = checkQuickModifierKey();

        if (dataset.roll) {
            selected = splitStatString(dataset.roll);
        } else {
            selected = CommonSystemInfo.dodgingBaseStats;
        }

        this.actor.popupDefenseRoll({ "prechecked": selected }, { directroll });
    }

    /**
     * Handle the rally roll special case
     * @param {Event} event   The originating click event
     * @private
     */
    _onRallyRoll(event, target) {
        const element = target;
        const dataset = element.dataset;
        const actor = this.actor;
        const token = findActorToken(actor);
        let selected = [];
        const directroll = checkQuickModifierKey();

        if (dataset.roll) {
            selected = splitStatString(dataset.roll);
        } else {
            selected = CommonSystemInfo.rallyBaseStats;
        }

        const [targetToken] = (game.user.targets?.size > 0 ? game.user.targets : [null]);
        const otherlabel = game.i18n.format("ironclaw2e.chatInfo.itemInfo.rallyRoll", { name: getMacroSpeaker(this.actor)?.alias });
        let tnnum = 3;
        if (targetToken) { // Check the targetToken disposition for the default TN
            if (actor?.hasPlayerOwner === true || token?.disposition === CONST.TOKEN_DISPOSITIONS.FRIENDLY) {
                // Friendly / PC rallyer
                if (targetToken.actor?.hasPlayerOwner === false) {
                    if (targetToken.disposition !== CONST.TOKEN_DISPOSITIONS.FRIENDLY)
                        tnnum = 6;
                }
            } else if (token?.disposition === CONST.TOKEN_DISPOSITIONS.NEUTRAL) {
                // Neutral rallyer
                if (targetToken.disposition !== CONST.TOKEN_DISPOSITIONS.NEUTRAL)
                    tnnum = 6;
            } else if (token?.disposition === CONST.TOKEN_DISPOSITIONS.HOSTILE) {
                // Hostile rallyer
                if (targetToken.disposition !== CONST.TOKEN_DISPOSITIONS.HOSTILE || targetToken.actor?.hasPlayerOwner === true) {
                        tnnum = 6;
                }
            }

        }

        this.actor.popupRallyRoll({ "prechecked": selected, "tnyes": true, tnnum, otherlabel }, { directroll, "targetpos": targetToken });
    }

    /**
     * Handle applying encumbrance conditions
     * @param {Event} event   The originating click event
     * @private
     */
    _onEncumbranceChange(event, target) {
        const element = target;
        const dataset = element.dataset;
        const manageburdened = game.settings.get("ironclaw2e", "manageEncumbranceAuto");

        if (manageburdened) {
            ui.notifications.info(game.i18n.localize("ironclaw2e.ui.encumbranceAutoActive"));
            return;
        }

        let removal = dataset.removals.split(",");
        let addition = dataset.additions.split(",");

        if (dataset.removals.length > 0)
            this.actor.deleteEffect(removal);
        if (dataset.additions.length > 0)
            this.actor.addEffect(addition);
    }

    /**
     * Handle the damage applying command
     * @param {Event} event   The originating click event
     * @private
     */
    _onDamageRoll(event, target) {

        this.actor.popupDamage();
    }

    /**
     * Handle the click event to pop-up
     * @param {Event} event   The originating click event
     * @private
     */
    _onFireRoll(event, target) {

        this.actor.activateFireSource();
    }

    /**
     * Handle the click event to pop-up
     * @param {Event} event   The originating click event
     * @private
     */
    _onVisionRoll(event, target) {
        const element = target;
        const dataset = element.dataset;
        const data = this.actor.system;

        if (dataset.item) {
            const item = this.actor.items.get(dataset.item);
            this.actor.changeVisionMode(item, 2);
        }
    }

    /**
     * Handle the condition reset
     * @param {Event} event   The originating click event
     * @private
     */
    async _onEffectsReset(event, target) {

        const confirmed = await popupDialogForm({
            "title": game.i18n.localize("ironclaw2e.dialog.statusResetConfirmation.title"),
            "content": `<div class="ironclaw2e ironclaw2e-dialog"><p class="dialog-message">${game.i18n.localize("ironclaw2e.dialog.statusResetConfirmation.note")}</p></div>`,
            "label": "ironclaw2e.yes",
            "cancelLabel": "ironclaw2e.no",
            "defaultCancel": true
        });
        if (confirmed) {
            this.actor.resetEffects();
        }
    }

    /**
     * Handle the condition applying command
     * @param {Event} event   The originating click event
     * @private
     */
    _onEffectsAdd(event, target) {

        this.actor.popupAddCondition();
    }

    /**
     * Handle the condition deletion
     * @param {Event} event   The originating click event
     * @private
     */
    _onEffectsDelete(event, target) {
        const element = target;
        const dataset = element.dataset;

        this.actor.deleteEffect(dataset.id, true);
    }

    /**
     * Handle the condition deletion
     * @param {Event} event   The originating click event
     * @private
     */
    _onChangeExtraCareerDice(event) {
        event.preventDefault();
        const element = event.currentTarget;
        const dataset = element.dataset;

        if (dataset.item) {
            const item = this.actor.items.get(dataset.item);
            item.update({ "_id": item.id, "data.dice": element.value });
        }
    }

    /**
     * Expand or collapse a magic gift's spell attack rows
     * @param {Event} event   The originating click event
     * @private
     */
    _onToggleSpellAttacks(event, target) {
        const element = target;
        const itemid = element.dataset.item;
        const expanded = this._getExpandedSpells();
        const nowExpanded = !expanded.has(itemid);
        if (nowExpanded) expanded.add(itemid);
        else expanded.delete(itemid);
        this._setExpandedSpells(expanded);

        // Toggle the rows directly rather than re-rendering the whole sheet
        for (const row of element.closest(".items-list")?.querySelectorAll(`.spell-attack-row[data-item-id="${itemid}"]`) ?? []) {
            row.style.display = (nowExpanded ? "" : "none");
        }
        const icon = element.querySelector("i");
        icon?.classList.toggle("fa-caret-right", !nowExpanded);
        icon?.classList.toggle("fa-caret-down", nowExpanded);
    }

    /**
     * Handle the item roll clicks
     * @param {Event} event   The originating click event
     * @private
     */
    _onItemRoll(event, target) {
        const element = target;
        const dataset = element.dataset;
        const data = this.actor.system;

        if (dataset.roll && dataset.item) {
            const item = this.actor.items.get(dataset.item)?.asSpellAttack(dataset.attack !== undefined ? parseInt(dataset.attack) : null);
            const directroll = checkQuickModifierKey();

            switch (dataset.roll) {
                case "gift":
                    item.giftRoll(directroll);
                    break;
                case "attack":
                    item.attackRoll(directroll);
                    break;
                case "defense":
                    item.defenseRoll(directroll);
                    break;
                case "counter":
                    item.counterRoll(directroll);
                    break;
                case "spark":
                    item.sparkRoll(directroll);
                    break;
                case "light":
                    this.actor.changeLightSource(item);
                    break;
                case "template":
                    const attackToken = findActorToken(this.actor);
                    const template = AoETemplateIronclaw.fromRange(item.system.multiAttackRange, { "elevation": attackToken.elevation, "originSheet": this });
                    if (template) template.drawPreview();
                    break;
                case "station":
                    item.vehicleStationRoll(directroll);
                    break;
                default:
                    console.warn("_onItemRoll got an unknown value: " + dataset.roll);
                    break;
            }
        }
    }

    /**
     * Handle the item roll clicks
     * @param {Event} event   The originating click event
     * @private
     */
    _onItemChangeStat(event, target) {
        const element = target;
        const dataset = element.dataset;
        const data = this.actor.system;

        if (dataset.stat && dataset.item) {
            const item = this.actor.items.get(dataset.item);
            let foobar = null;

            if (dataset.stat === "readied") {
                // Readied special case
                if (item.isWeaponLike)
                    item.weaponToggleReady();
            } else {
                if (item.system.hasOwnProperty(dataset.stat)) {
                    const propertyName = "system." + dataset.stat;
                    foobar = { "_id": item.id };
                    foobar[propertyName] = !item.system[dataset.stat];
                }
            }

            if (foobar) {
                item.update(foobar);
            }
        }
    }

    /**
     * Handle the double-click info-dump event for items
     * @param {Event} event   The originating click event
     * @private
     */
    _onItemInfo(event, target) {
        const element = target;
        const dataset = element.dataset;
        const data = this.actor.system;

        const li = target.closest(".item");
        const spellAttack = parseInt(li?.dataset.spellAttack);
        const item = this.actor.items.get(li?.dataset.itemId)?.asSpellAttack(Number.isInteger(spellAttack) ? spellAttack : null);
        item?.sendInfoToChat();
    }

    /**
     * Handle the double-click info-dump event for conditions
     * @param {Event} event   The originating click event
     * @private
     */
    _onConditionInfo(event, target) {
        const element = target;
        const dataset = element.dataset;
        const data = this.actor.system;

        const li = target.closest(".effect");
        const cond = this.actor.effects.get(li?.dataset.effectId);
        if (!cond) return;
        const basecondition = getBaseConditionIronclaw(cond);
        if (!basecondition) return;
        let chatdata;
        const speak = getMacroSpeaker(this.actor);
        if (basecondition?.referenceId) {
            chatdata = { speaker: speak, content: `${basecondition.referenceId}` };
        } else {
            let localname = basecondition.name;
            chatdata = {
                speaker: speak,
                content: `<div class="ironclaw2e"><div class="flexrow flex-left"><img class="item-image" style="max-width:20px" src="${basecondition.img}" title="${localname}" width="20" height="20"/>
                          <span class="normal-label">${localname}</span></div></div>`
            };
        }

        ChatMessage.applyRollMode(chatdata, game.settings.get("core", "rollMode"));
        CONFIG.ChatMessage.documentClass.create(chatdata);
    }

    /**
     * Handle updating condition quota
     * @param {Event} event   The originating change event
     * @private
     */
    _onConditionQuotaChange(event) {
        event.preventDefault();
        const element = event.currentTarget;
        const dataset = element.dataset;

        if (dataset.id) {
            const effect = this.actor.effects.get(dataset.id);
            const inputvalue = (isNaN(element.value) ? parseInt(element.value) : element.value);
            setTargetConditionQuota(effect, inputvalue);
        }
    }
}
