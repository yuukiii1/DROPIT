<p align="center">
  <img src="visuals/readme/hero.svg" alt="DROP!T: your folders, inside Photoshop." width="100%">
</p>

<p align="center">
  <a href="#install"><img src="https://img.shields.io/badge/PRICE-FREE-c6ff00?style=for-the-badge&labelColor=0b0b0b" alt="Free"></a>
  <img src="https://img.shields.io/badge/PHOTOSHOP-2022%2B-1473e6?style=for-the-badge&labelColor=0b0b0b" alt="Photoshop 2022 or later">
  <img src="https://img.shields.io/badge/ILLUSTRATOR-2022%2B-ff2fb3?style=for-the-badge&labelColor=0b0b0b" alt="Illustrator 2022 or later">
  <img src="https://img.shields.io/badge/SIGN--IN-NONE-ffd400?style=for-the-badge&labelColor=0b0b0b" alt="No sign-in">
</p>

<h3 align="center">Your Google Drive folders and local folders, in a panel beside your canvas.<br>Paste a link. Grab a picture. Drop it on the art.</h3>

<p align="center"><img src="visuals/readme/poster-1.png" alt="Stop alt-tabbing. The add folder dialog and the thumbnail grid." width="100%"></p>
<p align="center"><img src="visuals/readme/poster-2.png" alt="Grab, drag, drop. The start screen and two selected pictures." width="100%"></p>

<sub>Screens show the panel in its browser sample mode, with generated sample art.</sub>

## What it does

| | |
|---|---|
| 🔗 **Paste a Drive link** | Any folder shared with "Anyone with the link". No Google sign-in. |
| 💻 **Local folders** | Folders from your PC sit beside the Drive ones, one tab each. |
| 🖱️ **Drag to place** | Release over the document. Undo removes it. |
| 📚 **Place a pile** | Shift+click several pictures, then **Place**. |
| 🔍 **Find it fast** | Search by name, sort, and keep favourites. |
| 🛟 **Read only** | DROP!T never changes or deletes a file in a folder that you add. |

## Install

Get the installer from the latest successful run of [**Build installers**](https://github.com/yuukiii1/DROPIT/actions/workflows/installers.yml) (you need a GitHub sign-in): `DROPIT-Setup.exe` for Windows, `DROPIT-macOS.pkg` for Mac.

**Windows**

1. Close Photoshop and Illustrator.
2. Run `DROPIT-Setup.exe`. Windows can show a SmartScreen warning, because the installer is not code-signed. Choose **More info**, then **Run anyway**.
3. Select Photoshop, Illustrator or both, then select **Install**. Keep **Allow unsigned panels** on, or the panel does not load.
4. Start the application and open **Window > Extensions (legacy) > DROP!T**.

To remove it, run the installer again and select **Uninstall**.

**Mac:** the package is not signed. Right-click the `.pkg` and choose **Open**. On Apple Silicon, open Photoshop with Rosetta.

The Illustrator panel starts with the folders of the Photoshop panel. After that, each panel keeps its own list. In Illustrator, a picture is embedded in the middle of the view.

## Add folders

Select **+** (first screen) or the folder button left of Refresh.

**Drive folder:**
1. In Google Drive, right-click the folder and open **Share**.
2. Under **General access**, choose **Anyone with the link**. Everyone who has the link can then see these files.
3. Click **Copy link** and paste it in DROP!T.

**Local folder:** choose a folder on your computer. With no document open, **Place** opens your original file, so **Save** changes that file.

**x** on a tab removes the tab only.

## Use

- Drag a picture out of the panel and release it over your document. Press Escape to cancel.
- A release anywhere outside the panel places the picture. Undo removes it.
- Double-click or Enter places one picture.
- Shift+click selects pictures (Space on the keyboard). Then drag one, or select **Place**, to place all of them.
- **Search this folder** filters by name. It does not look in subfolders.
- Arrows move, Backspace goes up, F sets a favourite.

A Drive file downloads to a temporary folder, goes into the document as an embedded layer, then the temporary file is deleted.
With no document open, it opens as a new document and stays in `%APPDATA%\DROPIT\opened` until you delete it in Settings.

Google can refuse downloads for a time when there are many. Try again later.

## For the developer

- API key: in Google Cloud, create an API key that is restricted to **Google Drive API**. Do not add a website restriction. Put it in `com.dropit.cep/js/client.json` (see `client.example.json`). The installer contains the key, so anyone can read it and use the quota.
- Test: `node --test`. UI without Photoshop: `python -m http.server 8765 --directory com.dropit.cep`.
- Release: `build.ps1` makes `dist/DROPIT-Setup.exe` (check it with `test/installer.test.ps1` in `powershell.exe`). Then set the same number in `site/version.json` and publish `site/`. Installed panels then show the update notice.
- Both installers on GitHub: add the API key once as the repository secret `DRIVE_API_KEY` (Settings > Secrets and variables > Actions). Then **Actions > Build installers > Run workflow** makes `DROPIT-Setup.exe` and `DROPIT-macOS.pkg`; download them from the finished run. Both contain the key.
- Mac without GitHub: `build-mac.ps1` makes `dist/DROPIT-macOS-build-kit.zip`. On a Mac, `bash build-pkg.sh` makes `DROPIT-macOS.pkg` (steps in `BUILD-ON-MAC.txt`). The kit contains the key.
- CEP is off by default in Photoshop from December 2027.

<sub>DROP!T is not made or endorsed by Google or Adobe. Google Drive is a trademark of Google LLC. Photoshop and Illustrator are trademarks of Adobe.</sub>
