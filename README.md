# DROP!T

A free panel for Photoshop and Illustrator (2022 or later) on Windows. A Mac installer can be built from the kit below. It shows shared Google Drive folders and local folders, one tab each. Drag or place pictures into your document. No sign-in.

## Install

1. Close Photoshop and Illustrator.
2. Run `DROPIT-Setup.exe`. Windows can show a SmartScreen warning, because the installer is not code-signed. Choose **More info**, then **Run anyway**.
3. Select Photoshop, Illustrator or both, then select **Install**. Keep **Allow unsigned panels** on, or the panel does not load.
4. Start the application and open **Window > Extensions (legacy) > DROP!T**.

To remove it, run the installer again and select **Uninstall**.

The Illustrator panel starts with the folders of the Photoshop panel. After that, each panel keeps its own list. In Illustrator, a picture is embedded in the middle of the view.

## Add folders

Select **+** (first screen) or the folder button left of Refresh.

**Drive folder:**
1. In Google Drive, right-click the folder and open **Share**.
2. Under **General access**, choose **Anyone with the link**. Everyone who has the link can then see these files.
3. Click **Copy link** and paste it in DROP!T.

**Local folder:** choose a folder on your PC. With no document open, **Place** opens your original file, so **Save** changes that file.

**x** on a tab removes the tab only. DROP!T never changes or deletes a file in a folder that you add.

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
- Mac without GitHub: `build-mac.ps1` makes `dist/DROPIT-macOS-build-kit.zip`. On a Mac, `bash build-pkg.sh` makes `DROPIT-macOS.pkg` (steps in `BUILD-ON-MAC.txt`). The kit contains the key. Photoshop on Apple Silicon needs Rosetta.
- CEP is off by default in Photoshop from December 2027.
