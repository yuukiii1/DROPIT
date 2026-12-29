# DriveShop

A free Photoshop panel for Windows (Photoshop 2022 or later). It shows shared Google Drive folders and local folders, one tab each. Drag or place pictures into your document. No sign-in.

## Install

1. Unzip the package.
2. Run `install.ps1`. It turns on CEP debug mode, because the panel is not signed.
3. Restart Photoshop.
4. Open **Window > Extensions (legacy) > DriveShop**.

## Add folders

Select **+** (first screen) or the folder button left of Refresh.

**Drive folder:**
1. In Google Drive, right-click the folder and open **Share**.
2. Under **General access**, choose **Anyone with the link**. Everyone who has the link can then see these files.
3. Click **Copy link** and paste it in DriveShop.

**Local folder:** choose a folder on your PC. With no document open, **Place** opens your original file, so **Save** changes that file.

**x** on a tab removes the tab only. DriveShop never changes or deletes a file in a folder that you add.

## Use

- Drag a picture out of the panel and release it over your document. Press Escape to cancel.
- A release anywhere outside the panel places the picture. Undo removes it.
- Double-click or Enter places one picture.
- Shift+click selects pictures (Space on the keyboard). Then drag one, or select **Place**, to place all of them.
- **Search this folder** filters by name. It does not look in subfolders.
- Arrows move, Backspace goes up, F sets a favourite.

A Drive file downloads to a temporary folder, goes into the document as an embedded layer, then the temporary file is deleted.
With no document open, it opens as a new document and stays in `%APPDATA%\DriveShop\opened` until you delete it in Settings.

Google can refuse downloads for a time when there are many. Try again later.

## For the developer

- API key: in Google Cloud, create an API key that is restricted to **Google Drive API**. Do not add a website restriction. Put it in `com.driveshop.cep/js/client.json` (see `client.example.json`). The release zip contains the key, so anyone can read it and use the quota.
- Test: `node --test`. UI without Photoshop: `python -m http.server 8765 --directory com.driveshop.cep`.
- Release: `build.ps1` makes `dist/DriveShop-<version>.zip`. Then set the same number in `site/version.json` and publish `site/`. Installed panels then show the update notice.
- CEP is off by default in Photoshop from December 2027.
