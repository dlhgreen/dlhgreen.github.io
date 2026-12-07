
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

// Display finished runners in a results table
function updateResultsTable() {
    const resultsTable = document.getElementById("results-table");

    const results = [];

    groupStates.forEach(group => {
        group.runners.forEach(runner => {
            if (runner.finishTime === null) return;

            const actualSeconds = runner.finishTime / 1000;
            const difference = actualSeconds - runner.predictedSeconds;

            const name = [
                runner.firstName,
                runner.lastName
            ].filter(Boolean).join(" ");

            results.push({
                name,
                actualSeconds,
                difference
            });
        });
    });

    // Fastest finishers first
    results.sort((a, b) => a.actualSeconds - b.actualSeconds);

    if (results.length === 0) {
        resultsTable.innerHTML =
            '<p class="muted small">No finishers yet.</p>';
        return;
    }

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

        row.innerHTML = `
            <td></td>
            <td>${formatExportTime(result.actualSeconds)}</td>
            <td>${differenceText}</td>
        `;

        // Use textContent for names rather than inserting them as HTML
        row.cells[0].textContent = result.name;

        tbody.appendChild(row);
    });

    resultsTable.replaceChildren(table);
}

// Escape values so they are safe to put in a CSV file
function csvCell(value) {
    const text = String(value ?? "");
    return `"${text.replace(/"/g, '""')}"`;
}

// Build the CSV rows
function buildResultsCSV() {
    const today = new Date();

    // Format today's date as dd/mm/yyyy
    const date = [
        String(today.getDate()).padStart(2, "0"),
        String(today.getMonth() + 1).padStart(2, "0"),
        today.getFullYear()
    ].join("/");

    const rows = [
        ["Name", "Date", "Race Time"]
    ];

    groupStates.forEach(group => {
        group.runners.forEach(runner => {
            // Only include runners who have finished
            if (runner.finishTime === null) return;

            const name = [
                runner.firstName,
                runner.lastName
            ].filter(Boolean).join(" ");

            // Finish time is measured from that runner's group start
            const raceTime = formatExportTime(
                runner.finishTime / 1000
            );

            rows.push([name, date, raceTime]);
        });
    });

    return rows
        .map(row => row.map(csvCell).join(","))
        .join("\r\n");
}

// Download the results as a CSV file
function exportResults() {
    if (!groupStates || groupStates.length === 0) {
        exportMessage.textContent = "There is no race to export yet.";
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

// Update the summary when a race is imported or a runner finishes
function updateExportSummary() {
    const runners = window.activeRace || [];

    exportButton.disabled = runners.length === 0;

    if (runners.length === 0) {
        exportSummary.textContent = "Import a race to prepare its results.";
        return;
    }

    const finishedCount = groupStates.reduce(
        (total, group) => total + group.runners.filter(
            runner => runner.finishTime !== null
        ).length,
        0
    );

    exportSummary.textContent =
        `${runners.length} runners imported. ${finishedCount} finished so far.`;
}

// Listen for race changes
document.addEventListener("race:imported", () => {
    updateExportSummary();
    updateResultsTable();
});

document.addEventListener("race:updated", () => {
    updateExportSummary();
    updateResultsTable();
});

exportButton.addEventListener("click", exportResults);
