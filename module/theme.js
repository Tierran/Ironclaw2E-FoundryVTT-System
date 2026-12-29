/**
 * Classes that put the system's windows on Foundry's light theme, whatever the user's color scheme setting is.
 * The system's styles are only made for the light theme for now, until a proper dark theme is designed.
 * Core leaves any application that already has the "themed" class alone.
 * This module has no imports, so it is safe to use in static class options anywhere.
 */
export const LIGHT_THEME_CLASSES = Object.freeze(["themed", "theme-light"]);
