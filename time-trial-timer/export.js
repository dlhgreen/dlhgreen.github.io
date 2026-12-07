
// Elements on the Export tab
const exportButton = document.getElementById("export-results");
const exportSummary = document.getElementById("export-summary");
const exportMessage = document.getElementById("export-message");

// Format a race time as HH:MM:SS
function formatExportTime(seconds) {
    if (seconds === null || seconds === undefined) return "";

    const totalSeconds = Math.round(seconds);

    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const remainingSeconds = totalSeconds % 60;

    return [hours, minutes, remainingSeconds]
        .map(value => String(value).padStart(2, "0"))
        .join(":");
}

// Get the saved results from race.js
function getPreviousResults() {
    return window.previousRaceResults || null;
}

// Display the saved results in a table
function updateResultsTable() {
    const resultsTable = document.getElementById("results-table");
    const previousRace = getPreviousResults();

    if (!previousRace || !previousRace.results ||
        previousRace.results.length === 0) {

        resultsTable.innerHTML =
            '<p class="muted small">No previous race results yet.</p>';
        return;
    }

    const results = [...previousRace.results];

    // Fastest finishers first
    results.sort((a, b) => a.actualSeconds - b.actualSeconds);

    const table = document.createElement("table");
    table.className = "results-table";

    table.innerHTML = `
        <thead>
            <tr>
                <th>Name</th>
                <th>Time</th>
                <th>+/- Predicted</th>
            </tr>
        </thead>
        <tbody></tbody>
    `;

    const tbody = table.querySelector("tbody");

    results.forEach(result => {
        const row = document.createElement("tr");

        const difference = result.difference;
        const sign = difference > 0 ? "+" : difference < 0 ? "-" : "";
        const differenceText =
            sign + formatExportTime(Math.abs(difference));

        const nameCell = document.createElement("td");
        nameCell.textContent = result.name;

        const timeCell = document.createElement("td");
        timeCell.textContent = formatExportTime(result.actualSeconds);

        const differenceCell = document.createElement("td");
        differenceCell.textContent = differenceText;

        row.append(nameCell, timeCell, differenceCell);
        tbody.appendChild(row);
    });

    resultsTable.replaceChildren(table);
}

// Escape values so they are safe to put in a CSV file
function csvCell(value) {
    const text = String(value ?? "");
    return `"${text.replace(/"/g, '""')}"`;
}

// Build the CSV using the saved results and their original date
function buildResultsCSV() {
    const previousRace = getPreviousResults();

    if (!previousRace || !previousRace.results) {
        return "";
    }

    const rows = [
        ["Name", "Date", "Race Time"]
    ];

    previousRace.results.forEach(result => {
        const raceTime = formatExportTime(result.actualSeconds);

        rows.push([
            result.name,
            previousRace.date,
            raceTime
        ]);
    });

    return rows
        .map(row => row.map(csvCell).join(","))
        .join("\r\n");
}

// Download the saved results as a CSV file
function exportResults() {
    const previousRace = getPreviousResults();

    if (!previousRace || !previousRace.results ||
        previousRace.results.length === 0) {

        exportMessage.textContent = "There are no previous results to export.";
        return;
    }

    const csv = buildResultsCSV();

    const file = new Blob(
        ["\uFEFF" + csv],
        { type: "text/csv;charset=utf-8;" }
    );

    const url = URL.createObjectURL(file);
    const link = document.createElement("a");

    link.href = url;
    link.download = "club-race-results.csv";

    document.body.appendChild(link);
    link.click();
    link.remove();

    URL.revokeObjectURL(url);

    exportMessage.textContent = "Your race results CSV has been prepared.";
}

// Update the summary and export button

function updateExportSummary() {
    const previousRace = getPreviousResults();
    const results = previousRace?.results || [];
    const activeRunners = window.activeRace || [];

    exportButton.disabled = results.length === 0;

    if (results.length === 0) {
        exportSummary.textContent = "No race results yet.";
        return;
    }

    // Check whether the current race still has unfinished runners
    const raceInProgress = activeRunners.length > 0 &&
        results.length < activeRunners.length;

    if (raceInProgress) {
        exportSummary.textContent =
            `Active race — ${results.length} finished so far.`;
    } else {
        exportSummary.textContent =
            `Previous race results — ${results.length} finisher${results.length === 1 ? "" : "s"}.`;
    }
}


// Listen for race changes
document.addEventListener("race:imported", () => {
    updateExportSummary();
    updateResultsTable();
    exportMessage.textContent = "";
});

document.addEventListener("race:updated", () => {
    updateExportSummary();
    updateResultsTable();
});

// Export button
exportButton.addEventListener("click", exportResults);

// Initialise the Export tab from the saved results
updateExportSummary();
updateResultsTable();
