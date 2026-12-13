# Non-Steam Uninstall

A [Millennium](https://steambrew.app) plugin for the Steam client that uninstalls non-Steam games in one click: it removes the game from your library and deletes its folder from the disk.

![The new item in the Manage menu](docs/menu.png)

## Install

1. Install [Millennium](https://steambrew.app) 3.7 or newer.
2. Download `com.kiologyn.non-steam-uninstall.star` from the [latest release](https://github.com/Kiologyn/non-steam-uninstall/releases).
3. Put it in `Steam\millennium\plugins\` (usually `C:\Program Files (x86)\Steam\millennium\plugins\`).
4. Restart Steam, then turn on **Non-Steam Uninstall** in Millennium's settings → Plugins.

## How to use

Right-click a non-Steam game in the library, open **Manage** and choose **Remove game and delete its folder**. It sits right under Steam's own "Remove non-Steam game from your library".

The folder that gets deleted is the game's **Start In** folder (Properties → Shortcut → Start In). You see it before anything happens:

![The confirmation dialog](docs/confirm.png)

**Delete** removes the folder with everything inside it, **permanently, without the Recycle Bin**, and then removes the game from the library.

## Features

- **One click** — the folder and the library entry go together, no Explorer needed.
- **You see what goes** — the dialog shows the game and the exact folder; nothing happens until you press Delete.
- **Safe folders stay** — drive roots, Windows, Program Files and ProgramData themselves, your user folder with its Desktop, Documents, Downloads and AppData, and Steam's own folders and libraries are never deleted, nor any folder that contains them.
- **Shared folders are flagged** — if other non-Steam games live in the same folder, the dialog names them.
- **Running games are left alone** — close the game first.
- **Missing folder** — if Start In points nowhere, you can still remove the game from the library only.
- **Nothing half-done** — if some files can't be deleted (in use, no access), the game stays in the library so you can try again.
- **Looks native** — the menu item is a copy of Steam's own, so it fits any theme.

## Requirements

- Windows
- Steam with [Millennium](https://steambrew.app) 3.7 or newer

Non-Steam Uninstall is not affiliated with Valve.

## License

[MIT](LICENSE)
