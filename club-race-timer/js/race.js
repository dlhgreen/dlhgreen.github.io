/*
 * Club Race Timer
 * Group starts, countdowns and combined finish list.
 *
 * All clocks use performance.now() for consistent timing.
 */

const groupControls = document.getElementById("group-controls");
const finishControls = document.getElementById("finish-controls");
const masterClock = document.querySelector(".clock-value");
const masterClockStatus = document.querySelector(
    ".clock-card .muted.small:last-child"
);
const stopResetButton = document.getElementById("stop-reset");

let groupStates = [];
let masterStartTime = null;
let clockInterval = null;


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
 * Format a scheduled offset as HH:MM:SS.
 */
function formatDuration(seconds) {
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    const remainingSeconds = seconds % 60;

    return [
        hours,
        minutes,
        remainingSeconds
    ].map(value => String(value).padStart(2, "0")).join(":");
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
 * Create the display name used throughout the screen.
 */
function getRunnerDisplayName(runner) {
    if (runner.lastName) {
        return `${runner.firstName} ${runner.lastName.charAt(0)}`;
    }

    return runner.firstName;
}


/*
 * Build the group cards and prepare the finish list.
 */
function buildRaceGroups() {
    const runners = window.activeRace || [];

    if (runners.length === 0) {
        groupControls.innerHTML = `
            <p class="muted small">
                Import and confirm a race to see its start groups here.
            </p>
        `;

        finishControls.innerHTML = `
            <h3>Runners — finish recording</h3>
            <p class="muted small">
                Runners will appear here when their groups have started.
            </p>
        `;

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
            finishTime: null
        });
    });

    // Keep ALL groups in the race state, sorted by start offset.
    groupStates = Array.from(groups.values()).sort(
        (a, b) => a.offset - b.offset
    );

    // Initialise every group, not just the first three.
    groupStates.forEach(group => {
        group.startedAt = null;
        group.card = null;
        group.button = null;
        group.countdown = null;
    });

    // Reset the clocks.
    if (clockInterval !== null) {
        clearInterval(clockInterval);
        clockInterval = null;
    }

    masterStartTime = null;

    if (masterClock) {
        masterClock.textContent = "00:00.00";
    }

    if (masterClockStatus) {
        masterClockStatus.textContent = "Not started";
    }

    renderUpcomingGroups();
    renderFinishList();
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

        if (group.offset === 0) {
            card.classList.add("group-due");
        } else {
            card.classList.add("group-waiting");
        }

        // Top-left: countdown.
        const countdown = document.createElement("strong");
        countdown.className = "group-countdown";
        countdown.textContent =
            group.offset === 0 ? "READY" : formatCountdown(group.offset);

        // Top-right: group name.
        const headingArea = document.createElement("div");
        headingArea.className = "group-heading-area";

        const heading = document.createElement("h3");
        heading.className = "group-name";
        heading.textContent = group.name;

        headingArea.appendChild(heading);

        // Bottom-left: start button.
        const button = document.createElement("button");
        button.type = "button";
        button.className = "button button-primary";
        button.textContent = "Start Group";

        button.addEventListener("click", () => {
            startGroup(group);
        });

        // Bottom-right: runner names.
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
}

/*
 * Start a group manually.
 */
/*
 * Start a group manually.
 */
function startGroup(group) {
    if (group.startedAt !== null) {
        return;
    }

    group.startedAt = performance.now();

    // The first group started establishes the master clock reference.
    if (masterStartTime === null) {
        masterStartTime = group.startedAt;

        if (masterClockStatus) {
            masterClockStatus.textContent = "Race in progress";
        }
    }

    // Refresh the queue to bring in the next waiting group.
    renderUpcomingGroups();

    renderFinishList();

    if (clockInterval === null) {
        clockInterval = setInterval(updateClocks, 50);
    }

    updateClocks();
}


/*
 * Display all runners whose groups have started.
 * Runners from different groups appear together.
 */

function renderFinishList() {
    finishControls.innerHTML = "";

    const heading = document.createElement("h3");
    heading.textContent = "Finish recording";
    finishControls.appendChild(heading);

    const startedRunners = groupStates
        .filter(group => group.startedAt !== null)
        .flatMap(group => group.runners);

    // Keep unfinished runners first and finished runners at the bottom.
    startedRunners.sort((a, b) => {
        return Number(a.finishTime !== null) -
            Number(b.finishTime !== null);
    });

    if (startedRunners.length === 0) {
        const message = document.createElement("p");
        message.className = "muted small";
        message.textContent =
            "Runners will appear here when their groups have started.";

        finishControls.appendChild(message);
        return;
    }

    const runnerList = document.createElement("div");
    runnerList.className = "combined-runner-list";

    startedRunners.forEach(runner => {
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

        // Keep a reference so updateClocks() can update this timer.
        runner.timerElement = timer;

        const status = document.createElement("span");
        status.className = "runner-status";

        if (runner.finishTime !== null) {
            card.classList.add("runner-finished");
            card.disabled = true;
            status.textContent = "Finished";
        } else {
            card.classList.add("runner-running");
            status.textContent = "Tap to finish";

            const group = groupStates.find(candidate =>
                candidate.runners.includes(runner)
            );

            card.addEventListener("click", () => {
			    recordRunnerFinish(group, runner);
			});
        }

        card.append(name, timer, status);
        runnerList.appendChild(card);
    });

    finishControls.appendChild(runnerList);
}



/*
 * Record an individual runner's elapsed time
 * from their own group's actual start.
 */

function recordRunnerFinish(group, runner) {
    if (group.startedAt === null || runner.finishTime !== null) {
        return;
    }

    runner.finishTime = performance.now() - group.startedAt;

    // Immediately rebuild the finish list so the card changes to green.
    renderFinishList();

    // Update clocks and check whether the race is complete.
    updateClocks();
    checkRaceCompletion();

    // Tell the export page that results have changed.
    document.dispatchEvent(new Event("race:updated"));
}


/*
 * Update the master clock, group countdowns
 * and individual runner timers.
 */

function updateClocks() {
    if (masterStartTime === null) {
        return;
    }

    const now = performance.now();
    const raceElapsed = (now - masterStartTime) / 1000;

    // Update the master clock in the header.
    if (masterClock) {
        masterClock.textContent = formatLiveClock(
            now - masterStartTime
        );
    }

    groupStates.forEach(group => {

        // Update countdowns for groups that haven't started.
        if (group.startedAt === null) {

            // Some waiting groups don't currently have a visible card.
            // Only update countdowns for groups that are on screen.
            if (!group.card || !group.countdown) {
                return;
            }

            const remaining = group.offset - raceElapsed;

            if (remaining > 0) {
                group.countdown.textContent =
                    formatCountdown(remaining);

                group.card.classList.remove("group-due");
                group.card.classList.add("group-waiting");
            } else {
                group.countdown.textContent = "DUE";

                group.card.classList.remove("group-waiting");
                group.card.classList.add("group-due");
            }

            return;
        }

        // Update each unfinished runner's personal timer.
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




/*
 * Stop the live updates when every runner has finished.
 */
function checkRaceCompletion() {
    const allRunners = groupStates.flatMap(group => group.runners);

    const allFinished = allRunners.length > 0 &&
        allRunners.every(runner => runner.finishTime !== null);

    if (!allFinished) {
        return;
    }

    if (clockInterval !== null) {
        clearInterval(clockInterval);
        clockInterval = null;
    }

    if (masterClockStatus) {
        masterClockStatus.textContent = "Race complete";
    }
}



/*
 * Stop and reset the race.
 * Imported runners and group membership are retained.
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

    // Stop the master clock update.
    if (clockInterval !== null) {
        clearInterval(clockInterval);
        clockInterval = null;
    }

    // Reset the master clock.
    masterStartTime = null;

    if (masterClock) {
        masterClock.textContent = "00:00.00";
    }

    if (masterClockStatus) {
        masterClockStatus.textContent = "Not started";
    }

    // Reset every group and all its runners.
    groupStates.forEach(group => {
        group.startedAt = null;

        group.runners.forEach(runner => {
            runner.finishTime = null;
        });

        // Clear old references to displayed elements.
        // The rendering function will create fresh cards.
        group.card = null;
        group.button = null;
        group.countdown = null;
    });

    // Rebuild the group cards and finish list.
    renderUpcomingGroups();
    renderFinishList();
}


/*
 * Listen for a newly confirmed race import.
 */
document.addEventListener("race:imported", buildRaceGroups);

stopResetButton.addEventListener("click", stopAndResetRace);


/*
 * Build the screen if a race already exists.
 */
if (window.activeRace) {
    buildRaceGroups();
}