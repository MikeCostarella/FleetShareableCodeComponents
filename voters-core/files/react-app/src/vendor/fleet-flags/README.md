# fleet-flags: vendored library

**Do not edit anything in this directory.** It is a copy of
`FleetShareableCodeComponents/fleet-flags/src`, placed here by Statehouse's
`sync-shared-code.py --lib fleet-flags`. Fix it there, bump `VERSION`, and sync.

One switch file for the whole fleet. Every app that vendors this folder reads

    https://mikecostarella.github.io/OhioCounties/fleet-flags.json

on start. The file lives in `OhioCounties\react-app\public\fleet-flags.json`. Change a value there,
commit and deploy the hub, and every app follows on its next load (GitHub Pages can take about ten
minutes to hand out the new file). No other app is rebuilt.

```tsx
import { useFleetFlag } from "../vendor/fleet-flags/fleetFlags";

const csvOn = useFleetFlag("csvDownload");
{csvOn && <button onClick={onExportCsv}>Download CSV</button>}
```

| Flag | What it controls |
|---|---|
| `csvDownload` | Every "Download CSV" button and menu item |

## The rule: hidden unless the switch says show

- file read, flag is exactly `true`: shown
- file read, flag is `false`, missing or anything else: hidden
- file not readable (offline, hub down, file deleted): the last value this browser saw; hidden if it
  has never seen one

All fleet apps share one origin (`mikecostarella.github.io`), so the remembered value in
`localStorage["fleet-flags"]` is shared too: once any fleet app has read the file, the others start
from that value while they fetch.

## What it is not

A flag hides a control. The app's data files stay publicly readable. This is not access control.

## Adding a flag

Add the name to the `FleetFlag` type in `fleetFlags.ts` and to `fleet-flags.json` in the hub, bump
`VERSION`, sync, then use `useFleetFlag("name")` in the apps.
