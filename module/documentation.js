import { LIGHT_THEME_CLASSES } from "./theme.js";
const TextEditor = foundry.applications.ux.TextEditor.implementation;
const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;

/** Application meant to view Ironclaw's markdown files within Foundry itself */
export class IronclawDocumentationViewer extends HandlebarsApplicationMixin(ApplicationV2) {
    /**
     * Create a new document viewer
     * @param {string} path The path to the markdown file
     * @param {object} options
     */
    constructor(path, options = {}) {
        super(options);
        this.path = path;
    }

    /**
     * Bi-directional HTML <-> Markdown converter.
     * @type {showdown.Converter}
     * @protected
     */
    static _converter = (() => {
        Object.entries(CONST.SHOWDOWN_OPTIONS).forEach(([k, v]) => showdown.setOption(k, v));
        return new showdown.Converter();
    })();

    static DEFAULT_OPTIONS = {
        classes: ["ironclaw2e-document-viewer", "markdown", ...LIGHT_THEME_CLASSES],
        window: {
            title: "ironclaw2e.documentViewer.defaultTitle",
            icon: "fas fa-book",
            resizable: true
        },
        position: { width: 700, height: 900 }
    };

    static PARTS = {
        doc: { template: "systems/ironclaw2e/templates/popup/document-viewer.html", scrollable: [""] }
    };

    /** @override */
    async _prepareContext(options) {
        let md = "";
        try {
            md = await (await fetch(this.path)).text();
        } catch (err) {
            console.error(err);
        }
        const converted = await TextEditor.enrichHTML(IronclawDocumentationViewer._converter.makeHtml(md));
        return {
            "doc": converted
        };
    }
}
