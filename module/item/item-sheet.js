import { CommonSystemInfo, getRangeDistanceFromBand, getSpecialSettingsRerolls, getThreatRanges } from "../systeminfo.js";
import { getAllItemsInWorld, popupConfirmationBox, popupDialogForm } from "../helpers.js";
import { getConditionSelectObject } from "../conditions.js";
const { HandlebarsApplicationMixin } = foundry.applications.api;
const { ItemSheetV2 } = foundry.applications.sheets;
const TextEditor = foundry.applications.ux.TextEditor.implementation;

/**
 * The Ironclaw item sheet, one template per item type
 * @extends {ItemSheetV2}
 */
export class Ironclaw2EItemSheet extends HandlebarsApplicationMixin(ItemSheetV2) {

    static DEFAULT_OPTIONS = {
        classes: ["ironclaw2e", "sheet", "item", "themed", "theme-light"], // The system's sheet styles are made for the light theme
        position: { width: 720, height: 600 },
        window: { resizable: true },
        form: { submitOnChange: true },
        actions: {
            addSpecial: Ironclaw2EItemSheet._onAddNewSpecial,
            deleteSpecial: Ironclaw2EItemSheet._onDeleteSpecial,
            copySpecialSettings: Ironclaw2EItemSheet._onCopySpecialSettings,
            copyAllAspects: Ironclaw2EItemSheet._onCopyAllAspects,
            convertToMagic: Ironclaw2EItemSheet._onConvertToMagic,
            addSpellAttack: Ironclaw2EItemSheet._onAddSpellAttack,
            deleteSpellAttack: Ironclaw2EItemSheet._onDeleteSpellAttack,
            addSpellTier: Ironclaw2EItemSheet._onAddSpellTier,
            deleteSpellTier: Ironclaw2EItemSheet._onDeleteSpellTier
        }
    };

    /** The template is picked per item type in _configureRenderParts */
    static PARTS = {
        sheet: { template: "systems/ironclaw2e/templates/item/item-sheet.html", scrollable: [".sheet-body"] }
    };

    /** The tab every item sheet starts on */
    static INITIAL_TAB = "description";

    /** @override */
    _configureRenderParts(options) {
        const parts = super._configureRenderParts(options);
        parts.sheet.template = `systems/ironclaw2e/templates/item/item-${this.item.type}-sheet.html`;
        return parts;
    }

    /* -------------------------------------------- */

    /** @override */
    async _prepareContext(options) {
        const context = await super._prepareContext(options);
        const editable = this.isEditable;

        let sheetData = {};
        // Insert the basics, with the derived data included like the old sheets had
        sheetData.item = this.item.toObject(false);
        sheetData.system = sheetData.item.system;
        sheetData.itemUuid = this.item.uuid;

        // Insert necessary misc data
        sheetData.editable = editable;
        sheetData.limited = this.item.limited;
        sheetData.owner = this.item.isOwner;
        sheetData.isGM = game.user.isGM;
        sheetData.rootId = context.rootId;

        // Prepare the description editor
        sheetData.richDescription = await TextEditor.enrichHTML(sheetData.system.description, { secrets: editable, relativeTo: this.item });

        // Add structural sheet stuff
        let currencyOptions = {};
        const currencySettings = game.settings.get("ironclaw2e", "currencySettings");
        for (let foo of CommonSystemInfo.currencyNames) {
            if (foo === "baseCurrency")
                continue; // Base currency cannot be added as the 'currencyValueChange' bonus
            if (!currencySettings.hasOwnProperty(foo)) {
                console.error("Currency settings was missing a currency field somehow: " + foo);
                continue;
            }
            currencyOptions[foo] = currencySettings[foo].name;
        }
        let selectables = {
            "handedness": CommonSystemInfo.equipHandedness, "range": CommonSystemInfo.rangeBands, "giftOptions": CommonSystemInfo.giftSpecialOptions, "giftStates": CommonSystemInfo.giftWorksStates,
            "currencyOptions": currencyOptions, "giftBonusUses": CommonSystemInfo.giftBonusAutoUseOptions, "giftRerolls": getSpecialSettingsRerolls(), "systemConditions": getConditionSelectObject(),
            "lightAnimations": CONFIG.Canvas.lightAnimations, "extraSenses": CommonSystemInfo.extraSenses, "threatRanges": getThreatRanges(), "staffingConditions": CommonSystemInfo.vehicleStationStaffing,
            "physicalConditions": CommonSystemInfo.vehicleStationPhysical, "mentalConditions": CommonSystemInfo.vehicleStationMental
        };
        sheetData.selectables = selectables;
        sheetData.showDirectoryOptions = game.user.isGM && !this.item.parent;
        sheetData.showGiftSkill = sheetData.system.grantsMark || sheetData.system.specialSkillUse;

        return sheetData;
    }

    /* -------------------------------------------- */

    /** @override */
    async _onFirstRender(context, options) {
        await super._onFirstRender(context, options);
        // Actors can be dropped onto the sheet, the outer element stays the same between renders so this is only done once
        this.element.addEventListener("dragover", event => event.preventDefault());
        this.element.addEventListener("drop", this._onDrop.bind(this));
    }

    /** @override */
    async _onRender(context, options) {
        await super._onRender(context, options);

        // Open the remembered tab, or the first one if the remembered tab isn't on this sheet
        const tabs = Array.from(this.element.querySelectorAll('.tabs [data-group="primary"][data-tab]'), x => x.dataset.tab);
        if (tabs.length > 0) {
            const tab = (tabs.includes(this.tabGroups.primary) ? this.tabGroups.primary : (tabs.includes(Ironclaw2EItemSheet.INITIAL_TAB) ? Ironclaw2EItemSheet.INITIAL_TAB : tabs[0]));
            this.changeTab(tab, "primary", { force: true, updatePosition: false });
        }

        // Everything below here is only needed if the sheet is editable
        if (!this.isEditable) return;

        // Gift special settings and spell attacks are saved through their own item functions instead of the sheet form
        const changeHandlers = {
            ".change-setting-mode": this._onChangeSpecialOption,
            ".special-change-field": this._onChangeSpecialField,
            ".special-change-number": this._onChangeSpecialNumber,
            ".special-change-boolean": this._onChangeSpecialBoolean,
            ".spell-attack-field": this._onChangeSpellAttackField,
            ".spell-attack-boolean": this._onChangeSpellAttackField,
            ".spell-tier-field": this._onChangeSpellTierField,
            ".spell-tier-number": this._onChangeSpellTierField
        };
        for (const [selector, handler] of Object.entries(changeHandlers)) {
            for (const element of this.element.querySelectorAll(selector)) {
                element.addEventListener("change", event => {
                    event.stopPropagation(); // Keep the sheet form from also submitting the change
                    handler.call(this, event);
                });
            }
        }
    }

    /**
     * Only submit the actual item fields, the special setting and spell attack inputs are handled separately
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

    /* -------------------------------------------- */
    /* Click actions, called with the sheet as this  */
    /* -------------------------------------------- */

    /**
     * Convert a gift into a magic gift, after confirmation
     */
    static async _onConvertToMagic(event, target) {
        const confirmation = await popupConfirmationBox("ironclaw2e.dialog.convertMagicGift.title", "ironclaw2e.dialog.convertMagicGift.header", "ironclaw2e.dialog.convert",
            { "itemname": this.item.name, "defaultbutton": "two" });
        if (!confirmation.confirmed) return;

        // Close the gift sheet first, so the item reopens with the magic gift sheet
        const item = this.item;
        await this.close();
        const converted = await item.giftConvertToMagic();
        if (converted) converted.sheet.render(true);
    }

    /**
     * Add a new spell attack to a magic gift
     */
    static _onAddSpellAttack(event, target) {
        this.item.spellAddAttack();
    }

    /**
     * Delete a spell attack from a magic gift
     */
    static _onDeleteSpellAttack(event, target) {
        this.item.spellDeleteAttack(getElementIndex(target, ".spell-attack", "attackIndex"));
    }

    /**
     * Add a new success tier to a spell attack
     */
    static _onAddSpellTier(event, target) {
        this.item.spellAddTier(getElementIndex(target, ".spell-attack", "attackIndex"));
    }

    /**
     * Delete a success tier from a spell attack
     */
    static _onDeleteSpellTier(event, target) {
        const [attackindex, tierindex] = getSpellTierIndices(target);
        this.item.spellDeleteTier(attackindex, tierindex);
    }

    /**
     * Add a new special option to a gift
     */
    static _onAddNewSpecial(event, target) {
        this.item.giftAddSpecialSetting();
    }

    /**
     * Delete a special option from a gift
     */
    static _onDeleteSpecial(event, target) {
        this.item.giftDeleteSpecialSetting(getElementIndex(target, ".special-option", "specialIndex"));
    }

    /**
     * Copy this gift's special settings to every other gift in the world with the same name, after confirmation
     */
    static async _onCopySpecialSettings(event, target) {
        if (!game.user.isGM) return;
        const confirmed = await popupDialogForm({
            "title": game.i18n.localize("ironclaw2e.dialog.copyItem.title"),
            "content": `<div class="ironclaw2e ironclaw2e-dialog"><p class="dialog-message">${game.i18n.format("ironclaw2e.dialog.copyItem.copySpecial", { "name": Handlebars.escapeExpression(this.item.name) })}</p></div>`,
            "label": "ironclaw2e.dialog.copy"
        });
        if (!confirmed) return;
        // Only copy these settings and replace existing ones if confirmed
        const gifts = getAllItemsInWorld(this.item.type);
        gifts.delete(this.item);
        ui.notifications.info("ironclaw2e.ui.itemUpdateInProgress", { localize: true, permanent: true });
        for (let gift of gifts) {
            if (gift.name === this.item.name) {
                console.log(gift); // Log all potential changes to console, just in case
                await gift.update({ "system.specialSettings": this.item.system.specialSettings });
            }
        }
        ui.notifications.info("ironclaw2e.ui.itemUpdateComplete", { localize: true, permanent: true });
    }

    /**
     * Copy all of this item's data to every other item of the same type in the world with the same name, after confirmation
     */
    static async _onCopyAllAspects(event, target) {
        if (!game.user.isGM) return;
        const confirmed = await popupDialogForm({
            "title": game.i18n.localize("ironclaw2e.dialog.copyItem.title"),
            "content": `<div class="ironclaw2e ironclaw2e-dialog"><p class="dialog-message">${game.i18n.format("ironclaw2e.dialog.copyItem.copyAll", { "name": Handlebars.escapeExpression(this.item.name) })}</p></div>`,
            "label": "ironclaw2e.dialog.copy"
        });
        if (!confirmed) return;
        // Only copy the item data and replace existing ones if confirmed
        const items = getAllItemsInWorld(this.item.type);
        items.delete(this.item);
        // Grab the source data only
        const sorsa = this.item._source;
        ui.notifications.info("ironclaw2e.ui.itemUpdateInProgress", { localize: true, permanent: true });
        for (let item of items) {
            if (item.name === this.item.name) {
                console.log(item); // Log all potential changes to console, just in case
                await item.update({ "system": sorsa.system, "img": sorsa.img });
            }
        }
        ui.notifications.info("ironclaw2e.ui.itemUpdateComplete", { localize: true, permanent: true });
    }

    /* -------------------------------------------- */
    /* Change handlers                               */
    /* -------------------------------------------- */

    /**
     * Change a field in a spell attack
     * @param {Event} event
     * @private
     */
    _onChangeSpellAttackField(event) {
        const element = event.currentTarget;
        const index = getElementIndex(element, ".spell-attack", "attackIndex");
        const value = element.type === "checkbox" ? element.checked : element.value;
        this.item.spellChangeAttackField(index, element.dataset.field, value);
    }

    /**
     * Change a field in a spell attack's success tier
     * @param {Event} event
     * @private
     */
    _onChangeSpellTierField(event) {
        const element = event.currentTarget;
        const [attackindex, tierindex] = getSpellTierIndices(element);
        let value = element.value;
        if (element.type === "number") {
            value = parseInt(value);
            if (isNaN(value)) return;
        }
        this.item.spellChangeTierField(attackindex, tierindex, element.dataset.field, value);
    }

    /**
     * Handle the change of a setting mode
     * @param {Event} event Originating event
     * @private
     */
    _onChangeSpecialOption(event) {
        const index = getElementIndex(event.currentTarget, ".special-option", "specialIndex");
        this.item.giftChangeSpecialSetting(index, event.currentTarget.value);
    }

    /**
     * Handle change in a text field special setting
     * @param {Event} event Originating event
     * @private
     */
    _onChangeSpecialField(event) {
        const index = getElementIndex(event.currentTarget, ".special-option", "specialIndex");
        this.item.giftChangeSpecialField(index, event.currentTarget.name, event.currentTarget.value);
    }

    /**
     * Handle change in a number field special setting
     * @param {Event} event Originating event
     * @private
     */
    _onChangeSpecialNumber(event) {
        const index = getElementIndex(event.currentTarget, ".special-option", "specialIndex");
        const value = parseInt(event.currentTarget.value);
        if (isNaN(value)) return;
        this.item.giftChangeSpecialField(index, event.currentTarget.name, value);
    }

    /**
     * Handle change in a boolean special setting
     * @param {Event} event Originating event
     * @private
     */
    _onChangeSpecialBoolean(event) {
        const index = getElementIndex(event.currentTarget, ".special-option", "specialIndex");
        this.item.giftChangeSpecialField(index, event.currentTarget.name, event.currentTarget.checked);
    }

    /* -------------------------------------------- */
    /* Drag and drop                                 */
    /* -------------------------------------------- */

    /**
     * Handle something being dropped onto the sheet
     * @param {DragEvent} event
     * @private
     */
    _onDrop(event) {
        if (!this.isEditable) return;
        const data = TextEditor.getDragEventData(event);

        if (data.type === "Actor") {
            return this._onDropActor(event, data);
        }
    }

    /**
     * In case of vehicle stations, insert the dragged actor as the captain
     */
    async _onDropActor(event, data) {
        if (!this.item.isOwner) return false;
        if (this.item.type !== "vehicleStation") return false;

        // Actors with actual stats from the directory can be dragged onto a vehicle station as the captain
        try {
            const dropped = fromUuidSync(data.uuid);
            if (dropped.type !== "character" && dropped.type !== "mook" && dropped.type !== "beast") {
                ui.notifications.info(game.i18n.format("ironclaw2e.ui.actorTypeMismatch", { mismatch: dropped.type }));
                return false;
            }
            if (dropped.parent) {
                ui.notifications.info("ironclaw2e.ui.actorFromDirectoryWarning", { localize: true });
                return false;
            }
            await this.item.update({ "_id": this.item.id, "system.stationCaptain": data.uuid });
            return true;
        }
        catch (err) {
            ui.notifications.warn(err);
        }
        return false;
    }
}

/**
 * Get the index stored on the closest list entry of an element
 * @param {HTMLElement} element The element inside the list entry
 * @param {string} selector Selector of the list entry
 * @param {string} key The dataset key holding the index
 * @returns {number}
 */
function getElementIndex(element, selector, key) {
    return parseInt(element.closest(selector)?.dataset[key]);
}

/**
 * Get the spell attack and success tier indices of a tier element
 * @param {HTMLElement} element
 * @returns {number[]}
 */
function getSpellTierIndices(element) {
    return [getElementIndex(element, ".spell-attack", "attackIndex"), getElementIndex(element, ".spell-tier", "tierIndex")];
}
