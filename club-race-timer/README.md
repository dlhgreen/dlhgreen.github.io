# Club Race Timer

An offline-first race timing tool for a running club.

This is the first foundation milestone. It contains the initial responsive
interface and a working light/dark theme switch. Race importing and timing
will be added in later milestones.

## 1. Open the project

1. Unzip the project folder.
2. Open Visual Studio Code.
3. Choose **File → Open Folder...**
4. Select the `club-race-timer` folder.

## 2. Run it locally

The simplest option is the VS Code extension **Live Server**:

1. In VS Code, open Extensions.
2. Search for `Live Server` and install it.
3. Open `index.html`.
4. Right-click in the editor and choose **Open with Live Server**.

Your browser should open the application. Changes to the files will normally
refresh the page automatically.

You can also use a small local web server from the VS Code terminal if you
have Python 3 installed:

```bash
python3 -m http.server 8000
```

Then visit:

`http://localhost:8000`

Stop the server with `Control-C` in the terminal.

## 3. Where to make changes

- `index.html` — page structure and visible text.
- `css/styles.css` — colours, spacing, typography and responsive layout.
- `js/app.js` — current interactive behaviour (theme switching).

The code includes comments explaining the purpose of each section.

## 4. Current limitations

This milestone is not yet a PWA and does not yet work offline after closing
the browser. It does not import runners, run timers or store race data.

Those features will be added and tested deliberately in later milestones.
Do not use this foundation preview to time a real event.
