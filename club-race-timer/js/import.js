/*
 * Club Race Timer
 * Race import
 *
 * Reads tab-separated data copied from Google Sheets.
 * This file handles importing and previewing only.
 */

const importButton = document.getElementById("preview-import");
const importTextarea = document.getElementById("race-data");
const importMessage = document.getElementById("import-message");
const importPreview = document.getElementById("import-preview");
const confirmButton = document.getElementById("confirm-import");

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


/*
 * Read the pasted rows and turn them into runner objects.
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
        let attending;
        let group;
        let offset;

        if (row.length >= 6) {
            [
                firstName,
                lastName,
                predicted,
                attending,
                group,
                offset
            ] = row;
        } else if (row.length >= 5) {
            const fullName = row[0].split(/\s+/);

            firstName = fullName.shift();
            lastName = fullName.join(" ");
            [predicted, attending, group, offset] = row.slice(1);
        } else {
            throw new Error(
                `Row ${index + 1} does not contain enough columns.`
            );
        }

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
        throw new Error("There are no attending runners to import.");
    }

    return runners;
}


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


/*
 * Display the preview, organised by group.
 */

/*
 * Display the preview, organised by group.
 */
function showImportPreview(runners) {
    const groups = {};

    runners.forEach(runner => {
        if (!groups[runner.group]) {
		    groups[runner.group] = {
		        offset: runner.startOffsetSeconds,
		        members: [],
		        hasOffsetMismatch: false
		    };
		}
		
		// Check that every runner in this group has the same offset.
		if (groups[runner.group].offset !== runner.startOffsetSeconds) {
		    groups[runner.group].hasOffsetMismatch = true;
		}
		
		groups[runner.group].members.push(runner);
    });

    importPreview.innerHTML = "";

    const heading = document.createElement("h3");
    heading.textContent = `Preview: ${runners.length} runners`;
    importPreview.appendChild(heading);

    Object.entries(groups).forEach(([groupName, group]) => {
        const section = document.createElement("section");
        section.className = "import-group";

        // Group name and suggested start offset.
        const title = document.createElement("h4");
        title.textContent =
    `${groupName} — Suggested start: ${formatOffset(group.offset)}`;

		section.appendChild(title);
		
		// Warn if runners in this group have inconsistent offsets.
		if (group.hasOffsetMismatch) {
		    const warning = document.createElement("p");
		    warning.className = "import-warning";
		    warning.textContent =
		        "Warning: Runners in this group have different start offsets.";
		
		    section.appendChild(warning);
		}

        const list = document.createElement("ul");

        group.members.forEach(runner => {
            const item = document.createElement("li");

            const displayName = runner.lastName
                ? `${runner.firstName} ${runner.lastName}`
                : runner.firstName;

            item.textContent =
                `${displayName} — ${formatTime(runner.predictedSeconds)}`;

            list.appendChild(item);
        });

        section.appendChild(list);
        importPreview.appendChild(section);
    });
}



/*
 * Handle the preview button.
 */
importButton.addEventListener("click", () => {
    try {
        const runners = parseRaceData(importTextarea.value);

        showImportPreview(runners);

        importMessage.textContent =
            "Preview ready. Check the groups and runners before importing.";

        // Store the preview temporarily until confirmed.
        window.pendingRaceImport = runners;

        // Show the confirmation button.
        confirmButton.hidden = false;

    } catch (error) {
        importPreview.innerHTML = "";
        importMessage.textContent = error.message;

        window.pendingRaceImport = null;
        window.activeRace = null;

        confirmButton.hidden = true;
    }
});


/*
 * Confirm the import and make it the active race.
 */
confirmButton.addEventListener("click", () => {
    if (!window.pendingRaceImport) {
        importMessage.textContent =
            "Please preview a race before confirming.";
        return;
    }

    // Copy the preview into the active race.
    window.activeRace = window.pendingRaceImport.map(runner => ({
        ...runner
    }));
    // Tell the race controls that a new race is ready.
document.dispatchEvent(new Event("race:imported"));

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