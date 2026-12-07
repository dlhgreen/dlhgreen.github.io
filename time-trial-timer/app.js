
/*
 * Club Race Timer — application entry point
 *
 * Handles:
 * - Light, dark and system themes
 * - Stage navigation
 * - Settings menu
 */

"use strict";


// --------------------------------------------------
// Theme management
// --------------------------------------------------

const THEME_STORAGE_KEY = "clubRaceTimerTheme";

/**
 * Apply a theme to the whole page.
 *
 * @param {"light" | "dark"} themeName
 */

function applyTheme(themeName) {
    document.documentElement.dataset.theme = themeName;

    // Keep Safari's browser interface colour in step with the theme.
    const themeColour = themeName === "dark"
        ? "#000000"
        : "#b1cbe2";

    const themeMeta = document.querySelector('meta[name="theme-color"]');

    if (themeMeta) {
        themeMeta.setAttribute("content", themeColour);
    }
}


/**
 * Set up the theme selector.
 */
function initialiseTheme() {
    const themeSelect = document.getElementById("theme-select");

    if (!themeSelect) return;

    // Detect the device's preferred appearance.
    const systemPreference = window.matchMedia(
        "(prefers-color-scheme: dark)"
    );

    // Restore the previous choice, or default to System.
    const savedTheme = localStorage.getItem(THEME_STORAGE_KEY);
    const validThemes = ["system", "light", "dark"];

    const startingChoice = validThemes.includes(savedTheme)
        ? savedTheme
        : "system";

    themeSelect.value = startingChoice;

    /**
     * Apply either the selected theme or the device preference.
     */
    function updateTheme() {
        const choice = themeSelect.value;

        if (choice === "system") {
            applyTheme(systemPreference.matches ? "dark" : "light");
        } else {
            applyTheme(choice);
        }
    }

    // Apply the initial theme.
    updateTheme();

    // Save and apply any manual selection.
    themeSelect.addEventListener("change", () => {
        localStorage.setItem(THEME_STORAGE_KEY, themeSelect.value);
        updateTheme();
    });

    // Follow changes to the device appearance when System is selected.
    systemPreference.addEventListener("change", () => {
        if (themeSelect.value === "system") {
            updateTheme();
        }
    });
}


// --------------------------------------------------
// Stage navigation: Import, Timing and Export
// --------------------------------------------------


function initialiseStageNavigation() {
    const stageTabs = document.querySelectorAll(".stage-tab");

    const stagePanels = {
        import: document.getElementById("import-panel"),
        timing: document.getElementById("timing-panel"),
        export: document.getElementById("export-panel")
    };

    // Timing is the default page when the app opens.
    function showStage(selectedStage) {
        Object.entries(stagePanels).forEach(([stage, panel]) => {
            if (panel) {
                panel.hidden = stage !== selectedStage;
            }
        });

        stageTabs.forEach(tab => {
            tab.classList.toggle(
                "active",
                tab.dataset.tab === selectedStage
            );
        });
    }

    stageTabs.forEach(tab => {
        tab.addEventListener("click", () => {
            showStage(tab.dataset.tab);
        });
    });

    showStage("timing");
}



// --------------------------------------------------
// Settings menu
// --------------------------------------------------

function initialiseSettingsMenu() {
    const menuToggle = document.getElementById("menu-toggle");
    const settingsMenu = document.getElementById("settings-menu");

    if (!menuToggle || !settingsMenu) return;

    // Open and close the menu with the hamburger button.
    menuToggle.addEventListener("click", () => {
        const isOpening = settingsMenu.hidden;

        settingsMenu.hidden = !isOpening;
        menuToggle.setAttribute("aria-expanded", String(isOpening));
    });

    // Close the menu when the user clicks elsewhere.
    document.addEventListener("click", event => {
        const clickedMenu = settingsMenu.contains(event.target);
        const clickedButton = menuToggle.contains(event.target);

        if (!clickedMenu && !clickedButton) {
            settingsMenu.hidden = true;
            menuToggle.setAttribute("aria-expanded", "false");
        }
    });

    // Also close the menu with the Escape key.
    document.addEventListener("keydown", event => {
        if (event.key === "Escape") {
            settingsMenu.hidden = true;
            menuToggle.setAttribute("aria-expanded", "false");
        }
    });

    // Close the menu after using Stop & Reset.
    const stopResetButton = document.getElementById("stop-reset");

    if (stopResetButton) {
        stopResetButton.addEventListener("click", () => {
            settingsMenu.hidden = true;
            menuToggle.setAttribute("aria-expanded", "false");
        });
    }
}


function initialiseClearRaceData() {
    const clearButton = document.getElementById("clear-race-data");

    if (!clearButton) return;

    clearButton.addEventListener("click", () => {
        if (typeof window.clearRaceData === "function") {
            window.clearRaceData();
        }
    });
}



// --------------------------------------------------
// Start the application
// --------------------------------------------------


function initialiseApp() {
    initialiseTheme();
    initialiseStageNavigation();
    initialiseSettingsMenu();
    initialiseClearRaceData();
}



document.addEventListener("DOMContentLoaded", initialiseApp);
