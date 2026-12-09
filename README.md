# RTS3DS

Homebrew RTS for (New) 3DS / 3DS XL, written in C with libctru + citro2d.

## How updates flow

```
PC: git push ─► GitHub Actions builds rts3ds.3dsx ─► GitHub Release "build-N"
                                                          │
Phone: GitHub app notifies you / you tap "Run workflow" ──┘
                                                          ▼
3DS: Universal-Updater ─► sees new version in the RTS3DS store ─► installs to sdmc:/3ds/
```

The 3DS downloads straight from GitHub over Wi-Fi. Your phone is the remote
control: it gets the release notification, can trigger a rebuild, and shows the
QR code you scan once to add the store.

## One-time setup

### PC (already done on this machine)
devkitPro with the `3ds-dev` group is installed at `C:\devkitPro`.
Build from the **devkitPro MSYS2** shell (Start menu → devkitPro → MSYS2), not Git Bash:

```sh
make            # -> rts3ds.3dsx
```

### GitHub
1. Create an empty repo (e.g. `rts3ds`) on github.com. **Make it public**:
   Universal-Updater can't download releases from a private repo.
2. Push this folder:
   ```sh
   git init -b main
   git add .
   git commit -m "Initial RTS3DS scaffold"
   git remote add origin https://github.com/BugsDragon1776/rts3ds.git
   git push -u origin main
   ```
3. Actions tab → `build-and-release` runs → a release `build-1` appears with
   `rts3ds.3dsx` and `rts3ds.unistore` attached.

### Phone
1. Install the **GitHub** mobile app, open the repo → Watch → Custom → Releases.
   You'll get a push notification for each new build.
2. To rebuild from the phone: repo → Actions → build-and-release → Run workflow.
3. Turn this URL into a QR code (any QR generator) and keep it on your phone:
   `https://github.com/BugsDragon1776/rts3ds/releases/latest/download/rts3ds.unistore`

### 3DS (needs Luma3DS + Homebrew Launcher, which your jailbreak gives you)
1. Install **Universal-Updater** (it's in the default Universal-DB store, or grab
   the .cia from its GitHub releases and install with FBI).
2. Universal-Updater → Settings → Select UniStore → `+` → scan the QR on your phone
   (or type the URL).
3. Open the RTS3DS store → RTS3DS → download `rts3ds.3dsx`.
4. Launch it from Homebrew Launcher. The bottom screen shows the build tag, so you
   can confirm which version is running.

Each later update: push → wait for the release → open Universal-Updater → it
flags RTS3DS as updated → install.

## Fast dev loop (no GitHub round-trip)

On the 3DS open Homebrew Launcher and press **Y** (“netloader”). On the PC:

```sh
make send               # auto-discovers the console
make send IP=192.168.1.50
```

The game boots on the 3DS a few seconds later. Use this while coding; use push →
release when you want a build to stick.

## Alternatives

- **Phone → 3DS file copy:** run *ftpd* on the 3DS, use any FTP app on the phone
  to drop `rts3ds.3dsx` into `/3ds/`.
- **Home-menu icon (.cia):** add `makerom` + `bannertool` to the workflow to also
  output a CIA; then FBI → Remote Install → Scan QR Code can install it straight
  from a QR of the release download URL.

## Controls

| Input | Action |
|---|---|
| Circle Pad | Move cursor (edge scrolls) |
| D-Pad | Scroll camera |
| A (tap / hold+drag) | Select unit / box select |
| B | Move selected units to cursor |
| Y | Select all |
| X | Restart match |
| Touch minimap | Jump camera |
| START | Quit |
