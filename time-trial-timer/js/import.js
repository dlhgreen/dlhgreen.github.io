
/*
 * Club Race Timer
 * Race import
 *
 * Reads tab-separated data copied from Google Sheets.
 * This file handles importing, previewing and
 * remembering the last import.
 */

"use strict";

const IMPORT_STORAGE_KEY = "clubRaceTimerImport";

const importButton = document.getElementById("preview-import");
const importTextarea = document.getElementById("race-data");
const importMessage = document.getElementById("import-message");
const importPreview = document.getElementById("import-preview");
const confirmButton = document.getElementById("confirm-import");


// --------------------------------------------------
// Time conversion
// --------------------------------------------------

/*
 * Convert a time value into seconds.
 *
 * Examples:
 * 00:40:51 = 2451 seconds
 * 40:51    = 2451 seconds
 * 40       = 40 seconds
 */
function timeToSeconds(value) {
    const cleaned = String(value).trim();

    if (!cleaned) {
        return null;
    }

    // A decimal spreadsheet value represents a fraction of a day.
    if (/^\d*\.?\d+$/.test(cleaned)) {
        const number = Number(cleaned);

        // Values below 1 are treated as fractions of a day.
        if (number > 0 && number < 1) {
            return Math.round(number * 86400);
        }

        return Math.round(number);
    }

    const parts = cleaned.split(":").map(Number);

    if (
        parts.some(part => !Number.isFinite(part)) ||
        parts.length < 2 ||
        parts.length > 3
    ) {
        return null;
    }

    if (parts.length === 2) {
        return parts[0] * 60 + parts[1];
    }

    return parts[0] * 3600 + parts[1] * 60 + parts[2];
}


/*
 * Convert a start offset into seconds.
 *
 * Google Sheets may copy this as:
 * 0.00694444
 * 10:00
 * 00:10:00
 */
function offsetToSeconds(value) {
    if (String(value).trim() === "") {
        return 0;
    }

    return timeToSeconds(value);
}


// --------------------------------------------------
// Parse imported data
// --------------------------------------------------


/*
 * Read the pasted rows and turn them into runner objects.
 *
 * Current format:
 * First Name | Last Name | Predicted | Group | Start Offset
 *
 * Older formats are also recognised:
 * Name | Predicted | Group | Start Offset
 * Name | Predicted | Attending | Group | Start Offset
 * First Name | Last Name | Predicted | Attending | Group | Start Offset
 */
function parseRaceData(text) {
    const rows = text
        .trim()
        .split(/\r?\n/)
        .map(row => row.split("\t").map(cell => cell.trim()))
        .filter(row => row.some(cell => cell !== ""));

    if (rows.length === 0) {
        throw new Error("Please paste your race table first.");
    }

    // Detect and remove a header row if one is present.
    const firstCell = rows[0][0].toLowerCase();

    if (
        firstCell === "first name" ||
        firstCell === "name"
    ) {
        rows.shift();
    }

    const runners = [];

    rows.forEach((row, index) => {
        let firstName;
        let lastName;
        let predicted;
        let attending = "Y";
        let group;
        let offset;

        // Current format: First Name, Last Name, Predicted, Group, Offset
        if (
            row.length === 5 &&
            !["Y", "N"].includes(row[2].toUpperCase())
        ) {
            [
                firstName,
                lastName,
                predicted,
                group,
                offset
            ] = row;

        // Older format with separate names and Attending column.
        } else if (row.length === 6) {
            [
                firstName,
                lastName,
                predicted,
                attending,
                group,
                offset
            ] = row;

        // Older single-name format, with or without Attending.
        } else if (row.length === 5) {
            const fullName = row[0].split(/\s+/);

            firstName = fullName.shift();
            lastName = fullName.join(" ");

            [predicted, attending, group, offset] = row.slice(1);

        } else if (row.length === 4) {
            const fullName = row[0].split(/\s+/);

            firstName = fullName.shift();
            lastName = fullName.join(" ");

            [predicted, group, offset] = row.slice(1);

        } else {
            throw new Error(
                `Row ${index + 1} does not contain the expected columns.`
            );
        }

        // Retain support for older imports containing Attending.
        if (String(attending).trim().toUpperCase() === "N") {
            return;
        }

        const predictedSeconds = timeToSeconds(predicted);
        const offsetSeconds = offsetToSeconds(offset);

        if (!firstName || predictedSeconds === null || !group) {
            throw new Error(
                `Please check the name, predicted time and group on row ${index + 1}.`
            );
        }

        if (offsetSeconds === null) {
            throw new Error(
                `The start offset on row ${index + 1} is not a valid time.`
            );
        }

        runners.push({
            firstName,
            lastName: lastName || "",
            predictedSeconds,
            attending: true,
            group,
            startOffsetSeconds: offsetSeconds
        });
    });

    if (runners.length === 0) {
        throw new Error("There are no runners to import.");
    }

    return runners;
}



// --------------------------------------------------
// Preview formatting
// --------------------------------------------------

/*
 * Format seconds as HH:MM:SS.
 */
function formatTime(seconds) {
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    const remainingSeconds = seconds % 60;

    return [
        hours,
        minutes,
        remainingSeconds
    ]
        .map(value => String(value).padStart(2, "0"))
        .join(":");
}


/*
 * Format a suggested start offset as minutes:seconds.
 * For example, 5 minutes 30 seconds becomes 05:30.
 */
function formatOffset(seconds) {
    const minutes = Math.floor(seconds / 60);
    const remainingSeconds = seconds % 60;

    return [
        minutes,
        remainingSeconds
    ]
        .map(value => String(value).padStart(2, "0"))
        .join(":");
}


// --------------------------------------------------
// Display the preview
// --------------------------------------------------

/*
 * Display the preview, organised by group.
 */

/*
 * Display the import preview using a separate table
 * for each group.
 */
function showImportPreview(runners) {
    const groups = {};

    // Organise runners into groups.
    runners.forEach(runner => {
        if (!groups[runner.group]) {
            groups[runner.group] = {
                offset: runner.startOffsetSeconds,
                members: [],
                hasOffsetMismatch: false
            };
        }

        const group = groups[runner.group];

        if (group.offset !== runner.startOffsetSeconds) {
            group.hasOffsetMismatch = true;
        }

        group.members.push(runner);
    });

    importPreview.innerHTML = "";

    // Overall preview heading.
    const heading = document.createElement("h3");
    heading.textContent = `Preview: ${runners.length} runners`;
    importPreview.appendChild(heading);

    // Display groups in suggested start order.
    const sortedGroups = Object.entries(groups).sort(
        (a, b) => a[1].offset - b[1].offset
    );

    sortedGroups.forEach(([groupName, group]) => {
        const section = document.createElement("section");
        section.className = "import-group";

        // Group heading and information.
        const headingArea = document.createElement("div");
        headingArea.className = "import-group-heading";

        const title = document.createElement("h4");
        title.textContent = groupName;

        const details = document.createElement("span");
        details.className = "import-group-details";
        details.textContent =
            `${group.members.length} runners · Start ${formatOffset(group.offset)}`;

        headingArea.append(title, details);
        section.appendChild(headingArea);

        // Warn if runners in this group have different offsets.
        if (group.hasOffsetMismatch) {
            const warning = document.createElement("p");
            warning.className = "import-warning";
            warning.textContent =
                "Warning: Runners in this group have different start offsets.";

            section.appendChild(warning);
        }

        // Create this group's runner table.
        const table = document.createElement("table");
        table.className = "results-table import-table";

        table.innerHTML = `
            <thead>
                <tr>
                    <th>Runner</th>
                    <th>Predicted time</th>
                </tr>
            </thead>
            <tbody></tbody>
        `;

        const tbody = table.querySelector("tbody");

        group.members.forEach(runner => {
            const row = document.createElement("tr");

            const name = runner.lastName
                ? `${runner.firstName} ${runner.lastName}`
                : runner.firstName;

            const nameCell = document.createElement("td");
            nameCell.textContent = name;

            const timeCell = document.createElement("td");
            timeCell.textContent =
                formatTime(runner.predictedSeconds);

            row.append(nameCell, timeCell);
            tbody.appendChild(row);
        });

        section.appendChild(table);
        importPreview.appendChild(section);
    });
}



// --------------------------------------------------
// Import persistence
// --------------------------------------------------

/*
 * Save the pasted data and whether it has been confirmed.
 */
function saveImportState(confirmed = false) {
    const state = {
        text: importTextarea.value,
        confirmed
    };

    try {
        localStorage.setItem(
            IMPORT_STORAGE_KEY,
            JSON.stringify(state)
        );
    } catch (error) {
        console.error("Could not save import data:", error);
    }
}


/*
 * Restore the import text and preview when the app opens.
 */
function restoreImportState() {
    const saved = localStorage.getItem(IMPORT_STORAGE_KEY);

    if (!saved) {
        return;
    }

    try {
        const state = JSON.parse(saved);

        importTextarea.value = state.text || "";

        if (!state.text) {
            return;
        }

        const runners = parseRaceData(state.text);

        showImportPreview(runners);

        window.pendingRaceImport = runners;

        if (state.confirmed) {
            const heading = importPreview.querySelector("h3");

            if (heading) {
                heading.textContent =
                    `Active race: ${runners.length} runners`;
            }

            confirmButton.hidden = true;

            importMessage.textContent =
                "Previously imported race restored.";

        } else {
            confirmButton.hidden = false;

            importMessage.textContent =
                "Previous preview restored. Check it before importing.";
        }

    } catch (error) {
        // Keep the pasted text, even if it no longer parses.
        window.pendingRaceImport = null;
        confirmButton.hidden = true;

        importMessage.textContent =
            "Previous import text restored, but it needs checking.";
    }
}


// --------------------------------------------------
// Event listeners
// --------------------------------------------------

/*
 * Editing the pasted data invalidates the old preview.
 */
importTextarea.addEventListener("input", () => {
    window.pendingRaceImport = null;
    confirmButton.hidden = true;

    saveImportState(false);
});


/*
 * Generate a preview from the pasted data.
 */
importButton.addEventListener("click", () => {
    try {
        const runners = parseRaceData(importTextarea.value);

        showImportPreview(runners);

        importMessage.textContent =
            "Preview ready. Check the groups and runners before importing.";

        // Store the preview temporarily until confirmed.
        window.pendingRaceImport = runners;

        saveImportState(false);

        confirmButton.hidden = false;

    } catch (error) {
        importPreview.innerHTML = "";
        importMessage.textContent = error.message;

        window.pendingRaceImport = null;
        confirmButton.hidden = true;

        saveImportState(false);
    }
});


/*
 * Confirm the import and make it the active race.
 */
confirmButton.addEventListener("click", () => {
    if (!window.pendingRaceImport) {
        importMessage.textContent =
            "Please preview a race before importing.";
        return;
    }

    // Copy the preview into the active race.
    window.activeRace = window.pendingRaceImport.map(runner => ({
        ...runner
    }));

    // Tell the race controls that a new race is ready.
    document.dispatchEvent(new Event("race:imported"));

    saveImportState(true);

    importMessage.textContent =
        `Race imported successfully: ${window.activeRace.length} runners ready.`;

    confirmButton.hidden = true;

    // Change the preview heading to show that the race is active.
    const heading = importPreview.querySelector("h3");

    if (heading) {
        heading.textContent =
            `Active race: ${window.activeRace.length} runners`;
    }
});


// --------------------------------------------------
// Startup
// --------------------------------------------------

// Restore the previous import when the app opens.
restoreImportState();
