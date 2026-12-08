/*
 * Club Race Timer
 * Group starts, countdowns, active runners and finished runners.
 *
 * Group start times use Date.now() so they can be
 * restored after the app is closed or suspended.
 *
 * Runner finish times remain elapsed milliseconds
 * from their own group's actual start.
 *
 * Actual group start order and runner finish order
 * are recorded separately from their timing values.
 *
 * Race state, undo history and the most recent results
 * are saved automatically in localStorage.
 */

"use strict";

const RACE_STORAGE_KEY = "clubRaceTimerRaceState";

const groupControls = document.getElementById("group-controls");
const finishControls = document.getElementById("finish-controls");

const groupStartsHeading = document.getElementById(
    "group-starts-heading"
);

const masterClock = document.querySelector(".clock-value");

const masterClockStatus = document.querySelector(
    ".clock-card .muted.small:last-child"
);

const stopResetButton = document.getElementById("stop-reset");
const undoButton = document.getElementById("undo-action");

let groupStates = [];
let masterStartTime = null;
let masterFinishTime = null;
let clockInterval = null;

// Records the order in which runners are marked finished.
let finishSequence = 0;

// The most recent set of race results.
let previousResults = null;

// True once at least one runner has finished in the current run.
let resultCaptureStarted = false;

// Recent race states that can be restored with the Undo button.
let undoHistory = [];
const MAX_UNDO_STEPS = 20;

window.previousRaceResults = previousResults;


// --------------------------------------------------
// Time formatting
// --------------------------------------------------

/*
 * Format elapsed time as MM:SS.hh.
 */
function formatLiveClock(milliseconds) {
    const hundredths = Math.floor(milliseconds / 10);
    const minutes = Math.floor(hundredths / 6000);
    const seconds = Math.floor((hundredths % 6000) / 100);
    const fraction = hundredths % 100;

    return (
        String(minutes).padStart(2, "0") + ":" +
        String(seconds).padStart(2, "0") + "." +
        String(fraction).padStart(2, "0")
    );
}


/*
 * Format a countdown as MM:SS.
 */
function formatCountdown(seconds) {
    const wholeSeconds = Math.max(0, Math.ceil(seconds));
    const minutes = Math.floor(wholeSeconds / 60);
    const remainingSeconds = wholeSeconds % 60;

    return (
        String(minutes).padStart(2, "0") + ":" +
        String(remainingSeconds).padStart(2, "0")
    );
}


/*
 * Create a display name using the shortest surname prefix
 * needed to distinguish runners with the same first name.
 */
function getRunnerDisplayName(runner) {
    if (!runner.lastName) {
        return runner.firstName;
    }

    const sameFirstName = groupStates
        .flatMap(group => group.runners)
        .filter(other =>
            other.firstName.toLowerCase() ===
            runner.firstName.toLowerCase()
        );

    const surname = runner.lastName;
    let prefixLength = 1;

    while (prefixLength < surname.length) {
        const prefix = surname
            .slice(0, prefixLength)
            .toLowerCase();

        const matchingRunners = sameFirstName.filter(other =>
            other.lastName &&
            other.lastName.slice(0, prefixLength).toLowerCase() === prefix
        );

        if (matchingRunners.length === 1) {
            break;
        }

        prefixLength++;
    }

    return `${runner.firstName} ${surname.slice(0, prefixLength)}`;
}


/*
 * Return today's date as dd/mm/yyyy.
 */
function getTodayDate() {
    const today = new Date();

    return [
        String(today.getDate()).padStart(2, "0"),
        String(today.getMonth() + 1).padStart(2, "0"),
        today.getFullYear()
    ].join("/");
}


// --------------------------------------------------
// Saving and restoring
// --------------------------------------------------

/*
 * Create a plain-data snapshot of the current race.
 *
 * DOM elements are deliberately excluded. They are
 * rebuilt whenever the race is restored.
 */
function createRaceSnapshot() {
    const savedGroups = groupStates.map(group => ({
        name: group.name,
        offset: group.offset,
        startedAt: group.startedAt,
        startOrder: group.startOrder ?? null,

        runners: group.runners.map(runner => ({
            firstName: runner.firstName,
            lastName: runner.lastName,
            predictedSeconds: runner.predictedSeconds,
            attending: runner.attending,
            group: runner.group,
            startOffsetSeconds: runner.startOffsetSeconds,
            finishTime: runner.finishTime,
            finishOrder: runner.finishOrder ?? null
        }))
    }));

    return {
        version: 1,
        activeRace: window.activeRace || [],
        groups: savedGroups,
        masterStartTime,
        masterFinishTime,
        finishSequence,
        previousResults,
        resultCaptureStarted
    };
}


/*
 * Save the current race, undo history and previous results.
 */
function saveRaceState() {
    const savedState = {
        ...createRaceSnapshot(),
        undoHistory
    };

    try {
        localStorage.setItem(
            RACE_STORAGE_KEY,
            JSON.stringify(savedState)
        );
    } catch (error) {
        console.error("Could not save race state:", error);
    }

    updateUndoButton();
}


/*
 * Save the state immediately before an action that can be undone.
 */
function recordUndoState() {
    const snapshot = JSON.parse(
        JSON.stringify(createRaceSnapshot())
    );

    undoHistory.push(snapshot);

    if (undoHistory.length > MAX_UNDO_STEPS) {
        undoHistory.shift();
    }

    updateUndoButton();
}


/*
 * Enable Undo only when there is an earlier state to restore.
 */
function updateUndoButton() {
    if (!undoButton) {
        return;
    }

    undoButton.disabled = undoHistory.length === 0;
}


/*
 * Read the saved race state.
 */
function loadRaceState() {
    try {
        const saved = localStorage.getItem(RACE_STORAGE_KEY);

        if (!saved) {
            return null;
        }

        const state = JSON.parse(saved);

        if (
            state.version !== 1 ||
            !Array.isArray(state.activeRace) ||
            !Array.isArray(state.groups)
        ) {
            return null;
        }

        return state;

    } catch (error) {
        console.error("Could not load saved race state:", error);
        return null;
    }
}


/*
 * Restore the saved race and rebuild its screen.
 */
function restoreRaceState(savedState) {
    window.activeRace = savedState.activeRace;

    if (Array.isArray(savedState.undoHistory)) {
        undoHistory = savedState.undoHistory;
    }

    previousResults = savedState.previousResults || null;
    window.previousRaceResults = previousResults;

    resultCaptureStarted =
        savedState.resultCaptureStarted === true;

    groupStates = savedState.groups.map((group, groupIndex) => ({
        name: group.name,
        offset: group.offset,
        startedAt: group.startedAt ?? null,
        startOrder: group.startOrder ?? (
            group.startedAt === null
                ? null
                : groupIndex
        ),
        card: null,
        button: null,
        countdown: null,

        runners: group.runners.map(runner => ({
            ...runner,
            finishTime: runner.finishTime ?? null,
            finishOrder: runner.finishOrder ?? null,
            timerElement: null
        }))
    }));

    masterStartTime = savedState.masterStartTime ?? null;
    masterFinishTime = savedState.masterFinishTime ?? null;
    finishSequence = savedState.finishSequence ?? 0;

    // Ensure the counter is ahead of any restored finish order.
    groupStates.forEach(group => {
        group.runners.forEach(runner => {
            if (
                runner.finishOrder !== null &&
                runner.finishOrder > finishSequence
            ) {
                finishSequence = runner.finishOrder;
            }
        });
    });

    renderUpcomingGroups();
    renderFinishList();

    const allRunners = groupStates.flatMap(
        group => group.runners
    );

    const allFinished = allRunners.length > 0 &&
        allRunners.every(runner => runner.finishTime !== null);

    if (allFinished && masterStartTime !== null) {

        // Completed race: show the saved final master time.
        if (masterFinishTime === null) {
            const finishTimes = groupStates.flatMap(group =>
                group.runners
                    .filter(runner => runner.finishTime !== null)
                    .map(runner =>
                        group.startedAt +
                        runner.finishTime -
                        masterStartTime
                    )
            );

            masterFinishTime = Math.max(...finishTimes);
            saveRaceState();
        }

        if (masterClock) {
            masterClock.textContent =
                formatLiveClock(masterFinishTime);
        }

        checkRaceCompletion();

    } else if (masterStartTime !== null) {

        // Race still in progress: catch up to the current time.
        updateClocks();

        if (masterClockStatus) {
            masterClockStatus.textContent = "Race in progress";
        }

        clockInterval = setInterval(updateClocks, 50);

    } else {

        if (masterClock) {
            masterClock.textContent = "00:00.00";
        }

        if (masterClockStatus) {
            masterClockStatus.textContent = "Not started";
        }
    }
}


/*
 * Build a results snapshot from all runners who have
 * finished in the current run.
 */
function updatePreviousResults() {
    const results = [];

    groupStates.forEach(group => {
        group.runners.forEach(runner => {
            if (runner.finishTime === null) {
                return;
            }

            const actualSeconds = runner.finishTime / 1000;
            const difference =
                actualSeconds - runner.predictedSeconds;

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

    if (results.length === 0) {
        return;
    }

    const date = resultCaptureStarted && previousResults
        ? previousResults.date
        : getTodayDate();

    // Export results remain sorted by actual time.
    results.sort((a, b) => a.actualSeconds - b.actualSeconds);

    previousResults = {
        date,
        results
    };

    window.previousRaceResults = previousResults;
    resultCaptureStarted = true;
}


// --------------------------------------------------
// Build and render the race
// --------------------------------------------------

/*
 * Build the group cards and prepare the runner sections
 * after a new race has been imported.
 */
function buildRaceGroups() {
    const runners = window.activeRace || [];

    resultCaptureStarted = false;
    finishSequence = 0;

    // A new import starts a new undo history.
    undoHistory = [];

    if (clockInterval !== null) {
        clearInterval(clockInterval);
        clockInterval = null;
    }

    if (runners.length === 0) {
        groupStates = [];
        masterStartTime = null;
        masterFinishTime = null;

        groupControls.innerHTML = `
            <p class="muted small">
                Import and confirm a race to see its start groups here.
            </p>
        `;

        finishControls.innerHTML = `
            <h2>Active runners</h2>
            <p class="muted small">
                Runners will appear here when their groups have started.
            </p>
            <h2>Finished runners</h2>
            <p class="muted small">
                Finished runners will appear here.
            </p>
        `;

        if (groupStartsHeading) {
            groupStartsHeading.hidden = true;
        }

        saveRaceState();
        return;
    }

    const groups = new Map();

    runners.forEach(runner => {
        if (!groups.has(runner.group)) {
            groups.set(runner.group, {
                name: runner.group,
                offset: runner.startOffsetSeconds,
                runners: []
            });
        }

        groups.get(runner.group).runners.push({
            ...runner,
            finishTime: null,
            finishOrder: null
        });
    });

    groupStates = Array.from(groups.values()).sort(
        (a, b) => a.offset - b.offset
    );

    groupStates.forEach(group => {
        group.startedAt = null;
        group.startOrder = null;
        group.card = null;
        group.button = null;
        group.countdown = null;
    });

    masterStartTime = null;
    masterFinishTime = null;

    if (masterClock) {
        masterClock.textContent = "00:00.00";
    }

    if (masterClockStatus) {
        masterClockStatus.textContent = "Not started";
    }

    renderUpcomingGroups();
    renderFinishList();

    saveRaceState();
}


/*
 * Display the next three groups waiting to start.
 */
function renderUpcomingGroups() {
    groupControls.innerHTML = "";

    const upcomingGroups = groupStates
        .filter(group => group.startedAt === null)
        .slice(0, 3);

    upcomingGroups.forEach(group => {
        const card = document.createElement("article");
        card.className = "group-control-card";

        const countdown = document.createElement("strong");
        countdown.className = "group-countdown";

        const headingArea = document.createElement("div");
        headingArea.className = "group-heading-area";

        const heading = document.createElement("h2");
        heading.className = "group-name";
        heading.textContent = group.name;

        headingArea.appendChild(heading);

        const button = document.createElement("button");
        button.type = "button";
        button.className = "button button-primary";
        button.textContent = "Start Group";

        button.addEventListener("click", () => {
            startGroup(group);
        });

        const names = document.createElement("div");
        names.className = "group-runner-names";

        group.runners.forEach(runner => {
            const name = document.createElement("div");
            name.className = "group-runner-name";
            name.textContent = getRunnerDisplayName(runner);
            names.appendChild(name);
        });

        card.append(countdown, headingArea, button, names);

        group.card = card;
        group.button = button;
        group.countdown = countdown;

        groupControls.appendChild(card);
    });

    // Hide the heading when every group has started.
    if (groupStartsHeading) {
        groupStartsHeading.hidden = upcomingGroups.length === 0;
    }

    // Set the initial countdown appearance.
    updateGroupCountdowns();
}


/*
 * Display active and finished runners in separate lists.
 *
 * Active runners are sorted by first name, then last name.
 * Finished runners are sorted by finish-button press order.
 */
function renderFinishList() {
    finishControls.innerHTML = "";

    const startedGroups = groupStates.filter(
        group => group.startedAt !== null
    );

    const activeRunners = [];
    const finishedRunners = [];

    startedGroups.forEach(group => {
        group.runners.forEach(runner => {
            const entry = { runner, group };

            if (runner.finishTime === null) {
                activeRunners.push(entry);
            } else {
                finishedRunners.push(entry);
            }
        });
    });

    // Sort active runners by first name, then last name.
    activeRunners.sort((a, b) => {
        const firstNameOrder = a.runner.firstName.localeCompare(
            b.runner.firstName,
            undefined,
            { sensitivity: "base" }
        );

        if (firstNameOrder !== 0) {
            return firstNameOrder;
        }

        return a.runner.lastName.localeCompare(
            b.runner.lastName,
            undefined,
            { sensitivity: "base" }
        );
    });

    finishedRunners.sort((a, b) => {
        const aOrder = a.runner.finishOrder ??
            (a.group.startedAt + a.runner.finishTime);

        const bOrder = b.runner.finishOrder ??
            (b.group.startedAt + b.runner.finishTime);

        return aOrder - bOrder;
    });


    /*
     * Create a section with a heading and runner cards.
     */
    function createRunnerSection(title, entries, isFinished) {
        const section = document.createElement("section");

        section.className = isFinished
            ? "runner-section finished-runner-section"
            : "runner-section active-runner-section";

        const heading = document.createElement("h2");
        heading.textContent = title;
        section.appendChild(heading);

        if (entries.length === 0) {
            const message = document.createElement("p");
            message.className = "muted small";
            message.textContent = isFinished
                ? "Finished runners will appear here."
                : "Runners will appear here when their groups start.";

            section.appendChild(message);
            finishControls.appendChild(section);
            return;
        }

        const runnerList = document.createElement("div");
        runnerList.className = "combined-runner-list";

        entries.forEach(({ runner, group }) => {
            const card = document.createElement("button");
            card.type = "button";
            card.className = "runner-card";

            const name = document.createElement("span");
            name.className = "runner-name";
            name.textContent = getRunnerDisplayName(runner);

            const timer = document.createElement("strong");
            timer.className = "runner-finish-time";
            timer.textContent = runner.finishTime === null
                ? "00:00.00"
                : formatLiveClock(runner.finishTime);

            runner.timerElement = timer;

            const status = document.createElement("span");
            status.className = "runner-status";

            if (isFinished) {
                card.classList.add("runner-finished");
                card.disabled = true;
                status.textContent = "Finished";
            } else {
                card.classList.add("runner-running");
                status.textContent = "Tap to finish";

                card.addEventListener("click", () => {
                    recordRunnerFinish(group, runner);
                });
            }

            card.append(timer, name, status);
            runnerList.appendChild(card);
        });

        section.appendChild(runnerList);
        finishControls.appendChild(section);
    }

    // Only show Active runners while there are runners still to finish.
    if (activeRunners.length > 0 || finishedRunners.length === 0) {
        createRunnerSection("Active runners", activeRunners, false);
    }

    createRunnerSection("Finished runners", finishedRunners, true);
}


// --------------------------------------------------
// Race timing
// --------------------------------------------------

/*
 * Start a group manually.
 */
function startGroup(group) {
    if (group.startedAt !== null) {
        return;
    }

    // Save the state before starting the group.
    recordUndoState();

    group.startedAt = Date.now();

    // Record the actual order in which groups were started.
    group.startOrder = groupStates.filter(
        candidate => candidate.startedAt !== null
    ).length - 1;

    if (masterStartTime === null) {
        masterStartTime = group.startedAt;
        masterFinishTime = null;

        if (masterClockStatus) {
            masterClockStatus.textContent = "Race in progress";
        }
    }

    renderUpcomingGroups();
    renderFinishList();

    if (clockInterval === null) {
        clockInterval = setInterval(updateClocks, 50);
    }

    updateClocks();
    saveRaceState();
}


/*
 * Record a runner's elapsed time from their own
 * group's actual start.
 */
function recordRunnerFinish(group, runner) {
    if (group.startedAt === null || runner.finishTime !== null) {
        return;
    }

    // Save the state before recording the finish.
    recordUndoState();

    runner.finishTime = Date.now() - group.startedAt;

    // Record the order in which finish buttons were pressed.
    finishSequence += 1;
    runner.finishOrder = finishSequence;

    updatePreviousResults();
    saveRaceState();

    renderFinishList();
    updateClocks();
    checkRaceCompletion();

    document.dispatchEvent(new Event("race:updated"));
}


/*
 * Update all unstarted group countdowns and their colours.
 */
function updateGroupCountdowns() {
    groupStates.forEach(group => {
        if (
            group.startedAt !== null ||
            !group.card ||
            !group.countdown
        ) {
            return;
        }

        // Before the first group starts, show scheduled offsets.
        const raceElapsed = masterStartTime === null
            ? 0
            : (Date.now() - masterStartTime) / 1000;

        const remaining = group.offset - raceElapsed;

        group.card.classList.remove(
            "group-waiting",
            "group-soon",
            "group-due"
        );

        if (remaining <= 0) {
            group.countdown.textContent = "DUE";
            group.card.classList.add("group-due");

        } else if (remaining <= 10) {
            group.countdown.textContent = formatCountdown(remaining);
            group.card.classList.add("group-soon");

        } else {
            group.countdown.textContent = formatCountdown(remaining);
            group.card.classList.add("group-waiting");
        }
    });
}


/*
 * Update the master clock, group countdowns
 * and individual runner timers.
 */
function updateClocks() {
    if (masterStartTime === null) {
        // Countdown still needs to work before the race starts.
        updateGroupCountdowns();
        return;
    }

    const now = Date.now();

    if (masterClock) {
        masterClock.textContent = formatLiveClock(
            now - masterStartTime
        );
    }

    updateGroupCountdowns();

    groupStates.forEach(group => {
        if (group.startedAt === null) {
            return;
        }

        group.runners.forEach(runner => {
            if (runner.finishTime !== null) {
                return;
            }

            const elapsed = now - group.startedAt;

            if (runner.timerElement) {
                runner.timerElement.textContent =
                    formatLiveClock(elapsed);
            }
        });
    });
}


// --------------------------------------------------
// Race completion
// --------------------------------------------------

/*
 * Stop live updates when every runner has finished.
 */
function checkRaceCompletion() {
    const allRunners = groupStates.flatMap(group => group.runners);

    const allFinished = allRunners.length > 0 &&
        allRunners.every(runner => runner.finishTime !== null);

    if (!allFinished) {
        return;
    }

    if (masterFinishTime === null && masterStartTime !== null) {
        masterFinishTime = Date.now() - masterStartTime;

        if (masterClock) {
            masterClock.textContent =
                formatLiveClock(masterFinishTime);
        }

        saveRaceState();
    }

    if (clockInterval !== null) {
        clearInterval(clockInterval);
        clockInterval = null;
    }

    if (masterClockStatus) {
        masterClockStatus.textContent = "Race complete";
    }
}


// --------------------------------------------------
// Stop and reset
// --------------------------------------------------

/*
 * Stop and reset the race.
 * Imported runners and previous results are retained.
 */
function stopAndResetRace() {
    const raceHasStarted = groupStates.some(
        group => group.startedAt !== null
    );

    if (!raceHasStarted) {
        alert("No groups have started yet.");
        return;
    }

    const confirmed = window.confirm(
        "Stop and reset the race?\n\n" +
        "All group starts, countdowns and recorded finish times " +
        "will be cleared. Your imported runners will be kept."
    );

    if (!confirmed) {
        return;
    }

    // Save the state before resetting the race.
    recordUndoState();

    if (clockInterval !== null) {
        clearInterval(clockInterval);
        clockInterval = null;
    }

    masterStartTime = null;
    masterFinishTime = null;
    finishSequence = 0;

    if (masterClock) {
        masterClock.textContent = "00:00.00";
    }

    if (masterClockStatus) {
        masterClockStatus.textContent = "Not started";
    }

    groupStates.forEach(group => {
        group.startedAt = null;
        group.startOrder = null;

        group.runners.forEach(runner => {
            runner.finishTime = null;
            runner.finishOrder = null;
        });

        group.card = null;
        group.button = null;
        group.countdown = null;
    });

    // Keep the previous results snapshot.
    resultCaptureStarted = false;

    renderUpcomingGroups();
    renderFinishList();

    saveRaceState();
}


// --------------------------------------------------
// Undo
// --------------------------------------------------

/*
 * Restore the state immediately before the most recent action.
 */
function undoLastAction() {
    if (undoHistory.length === 0) {
        return;
    }

    const previousState = undoHistory.pop();

    if (clockInterval !== null) {
        clearInterval(clockInterval);
        clockInterval = null;
    }

    restoreRaceState(previousState);
    saveRaceState();

    document.dispatchEvent(new Event("race:updated"));
}


// --------------------------------------------------
// Clear all race data
// --------------------------------------------------

function clearRaceData() {
    const confirmed = window.confirm(
        "Clear all race data? This will remove the imported runners, " +
        "timing information and previous results. This cannot be undone."
    );

    if (!confirmed) {
        return;
    }

    localStorage.removeItem("clubRaceTimerRaceState");
    localStorage.removeItem("clubRaceTimerImport");

    window.location.reload();
}

// Make the function available to app.js.
window.clearRaceData = clearRaceData;


// --------------------------------------------------
// Application events and startup
// --------------------------------------------------

document.addEventListener("race:imported", buildRaceGroups);

stopResetButton.addEventListener("click", stopAndResetRace);

if (undoButton) {
    undoButton.addEventListener("click", undoLastAction);
}


// Restore the last saved race when the app opens.
const savedRaceState = loadRaceState();

if (savedRaceState && savedRaceState.activeRace.length > 0) {
    restoreRaceState(savedRaceState);

} else if (window.activeRace && window.activeRace.length > 0) {
    buildRaceGroups();

} else {
    renderUpcomingGroups();
    renderFinishList();
}

// Set the correct initial state of the Undo button.
updateUndoButton();