/*
 * Club Race Timer — application entry point
 *
 * This file currently contains only the small amount of behaviour needed
 * by the first development milestone: switching between light and dark
 * themes.
 *
 * Later, this file will coordinate the import, timing, storage and results
 * modules. Those features will live in their own files rather than making
 * this one difficult to navigate.
 */

"use strict";

/**
 * Apply a colour theme to the whole page.
 *
 * The CSS file contains the actual colours. This function simply sets
 * a data attribute on the root HTML element so CSS can select the theme.
 *
 * @param {"light" | "dark"} themeName - Theme to display.
 */
function applyTheme(themeName) {
    document.documentElement.dataset.theme = themeName;

    // Update the button text so it describes the action the button will take.
    const themeLabel = document.getElementById("theme-toggle-label");
    const themeIcon = document.getElementById("theme-toggle-icon");

    if (themeName === "dark") {
        themeLabel.textContent = "Light mode";
        themeIcon.textContent = "☀";
    } else {
        themeLabel.textContent = "Dark mode";
        themeIcon.textContent = "☾";
    }
}

/**
 * Set up the theme toggle button.
 *
 * For this first version, the theme choice is kept in localStorage.
 * This is a small browser setting, not race data. Race data will use
 * IndexedDB in a later milestone.
 */
function initialiseThemeToggle() {
    const themeButton = document.getElementById("theme-toggle");

    // Restore the user's previous choice, or use light mode by default.
    const savedTheme = localStorage.getItem("clubRaceTimerTheme");
    const startingTheme = savedTheme === "dark" ? "dark" : "light";

    applyTheme(startingTheme);

    themeButton.addEventListener("click", () => {
        const currentTheme = document.documentElement.dataset.theme;
        const nextTheme = currentTheme === "dark" ? "light" : "dark";

        applyTheme(nextTheme);
        localStorage.setItem("clubRaceTimerTheme", nextTheme);
    });
}

/**
 * Start the application once the page has loaded.
 */
function initialiseApp() {
    initialiseThemeToggle();
}

// Wait until the HTML has been read before looking for its buttons.
document.addEventListener("DOMContentLoaded", initialiseApp);


// --------------------------------------------------
// Stage navigation: Import, Timing and Export
// --------------------------------------------------

const stageTabs = document.querySelectorAll(".stage-tab");

const stagePanels = {
  import: document.getElementById("import-panel"),
  timing: document.getElementById("timing-panel"),
  export: document.getElementById("export-panel")
};

stageTabs.forEach(tab => {
  tab.addEventListener("click", () => {
    const selectedStage = tab.dataset.tab;

    // Show the selected page and hide the others.
    Object.entries(stagePanels).forEach(([stage, panel]) => {
      panel.hidden = stage !== selectedStage;
    });

    // Update the selected navigation button.
    stageTabs.forEach(button => {
      button.classList.toggle("active", button === tab);
    });
  });
});



/*
 * Open and close the settings menu.
 */
const menuToggle = document.getElementById("menu-toggle");
const settingsMenu = document.getElementById("settings-menu");
const themeToggle = document.getElementById("theme-toggle");

if (menuToggle && settingsMenu) {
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
}
