# Releasing GraphBook Pro for Desktop

This guide walks you through publishing the Windows desktop app using **GitHub Desktop** and the **GitHub website**. You do not need to write code or install Electron on your computer.

---

## 1. Put the project on GitHub (first time only)

1. Install **GitHub Desktop** from `https://desktop.github.com` and sign in with your GitHub account.
2. Put your GraphBook Pro project folder somewhere easy to find (for example `Documents\GraphBook-Pro`).
3. In GitHub Desktop, choose **File > Add local repository…** and select that folder.
   - If it says the folder is not a Git repository yet, click **create a repository** in the message and confirm with the default settings.
4. Type a short summary in the bottom-left **Summary** box (for example `Initial desktop release setup`) and click **Commit to main**.
5. Click **Publish repository** at the top of GitHub Desktop.
6. **Important — make the repository Public**: untick **Keep this code private**.
   - Public repositories get **free, unlimited GitHub Actions build minutes** and allow **automatic updates** to reach users without needing passwords or tokens.
   - Private repositories block automatic updates because users' computers cannot download releases without signing in.
7. Click **Publish repository**.

### Check workflow permissions (one-time check)
So GitHub Actions can attach installers to your releases:
1. Open your repository on the GitHub website.
2. Go to **Settings > Actions > General**.
3. Scroll to **Workflow permissions**.
4. Select **Read and write permissions**.
5. Click **Save**.

---

## 2. Optional: use your own app icon

GraphBook Pro already includes a built-in icon at `build/icon.svg`, which is automatically turned into a PNG icon during every build.

If you want a custom icon instead:
- Place a square PNG image at `build/icon.png` (at least **512 × 512 pixels**; **1024 × 1024** is ideal).
- Commit and push it with GitHub Desktop. The build will automatically use your `build/icon.png` instead of `build/icon.svg`.

---

## 3. Publish a new desktop release

Whenever you want to release a new version (for example `v1.0.0`, then later `v1.0.1` or `v1.1.0`):

1. Make sure all changes are committed and pushed using **GitHub Desktop** (**Commit to main**, then **Push origin**).
2. On the GitHub website, open your repository and click **Releases** (on the right side of the page).
3. Click **Draft a new release**.
4. Click **Choose a tag**, type a new tag in the exact form **`vX.Y.Z`** (for example `v1.0.0`), and click **Create new tag: v1.0.0 on publish**.
   - Always start with a lowercase `v`, followed by three numbers separated by dots (for example `v1.0.0`, `v1.2.0`, `v2.0.1`).
5. Give the release a title (for example `GraphBook Pro 1.0.0`) and write a brief summary of what changed.
6. Click **Publish release**.
7. Open the **Actions** tab at the top of your repository and wait for **Build & Publish Desktop Release** to turn green (usually 5–10 minutes).
8. Go back to **Releases** and refresh the page. You will see these files attached:
   - `GraphBook-Pro-1.0.0-Setup.exe` — the standard Windows installer.
   - `GraphBook-Pro-1.0.0-Portable.exe` — the portable version for a folder or USB drive.
   - `GraphBook-Pro-1.0.0-Setup.exe.blockmap` and `latest.yml` — used for automatic updates (leave these alone).

### Building Linux or macOS versions manually
Windows builds run automatically on every published release. If you also want a Linux AppImage or macOS DMG:
1. Open the **Actions** tab > **Build & Publish Desktop Release**.
2. Click **Run workflow**.
3. Type the existing release tag (for example `v1.0.0`).
4. Tick **Also build Linux AppImage** and/or **Also build macOS DMG**.
5. Click **Run workflow**. The files will be uploaded to that same release and saved as workflow artifacts.

---

## 4. Installing and using the Windows app

### Standard installer (`GraphBook-Pro-X.Y.Z-Setup.exe`)
- Installs **for your Windows user only** — no administrator password is required.
- Creates a **Desktop shortcut** and a **Start menu shortcut**.
- **Windows SmartScreen warning**: because this app is not code-signed yet, Windows may show a blue screen saying *"Windows protected your PC"*. Click **More info**, then click **Run anyway**.

### Portable version (`GraphBook-Pro-X.Y.Z-Portable.exe`)
- Runs directly from any folder or USB drive without installing.
- Automatic updates are **turned off** in the portable edition. To upgrade, download the newest `Portable.exe` from the Releases page and replace the old file.

### Helpful desktop shortcuts and menus
- **F11**: toggle full-screen mode.
- **Ctrl+C / Ctrl+X / Ctrl+V / Ctrl+A**: Copy, Cut, Paste and Select All.
- **Help > Troubleshooting**: open the logs folder, open developer tools, or turn off hardware acceleration (restarts the app — useful if an older computer flickers or shows a blank screen).
- **Help > About GraphBook Pro**: see the installed version, toggle automatic updates, or click **Check for updates**.

---

## 5. How updates and rollbacks work

- Installed copies quietly check GitHub Releases shortly after opening.
- If a newer version exists (for example `v1.0.1` after `v1.0.0`), it downloads in the background **without interrupting drawing** and shows a quiet **Update ready** bar asking you to restart when you finish your step.
- If the computer is offline, the check fails silently and nothing interrupts your work.
- You can turn automatic updates off at any time in **Help > About GraphBook Pro**.
- **How to roll back**:
  1. Download an older installer (for example `v1.0.0`) from the **Releases** page and run it, **or**
  2. Delete the faulty release on GitHub and mark the previous release as **Latest** (**Releases > Edit > Set as the latest release > Update release**).

---

## 6. Where notebooks are saved

- **Desktop notebooks** are saved in your Windows user profile folder (inside `%APPDATA%\GraphBook Pro`), **not** inside the program folder.
- Notebooks **survive uninstalling** and **survive every update**.
- **Separate from the website**: the desktop app and the web app each keep their own separate notebooks. To move notebooks between the website and the desktop app:
  1. On the source app, open **File > Save project backup (.json)**.
  2. On the destination app, open **File > Import project backup…** and select that `.json` file.

---

## 7. Common errors and fixes

| What you see | Why it happened | How to fix it |
| --- | --- | --- |
| Release build fails with a **403 / permissions error** when uploading files | Workflow permissions are set to read-only | Go to **Settings > Actions > General > Workflow permissions**, choose **Read and write permissions**, save, then re-run the failed job from the **Actions** tab. |
| **Invalid release tag** error immediately | The tag was not in the form `vX.Y.Z` (e.g. `1.0.0` or `v1.0`) | Delete the draft/release tag and create a new release using a tag like `v1.0.0`. |
| **Automatic updates need a public repository** message in the app | The GitHub repository is private | Change visibility to **Public** under **Settings > General > Danger Zone > Change repository visibility**, or update manually by downloading new installers. |
| Blue screen: *"Windows protected your PC"* | The installer is unsigned (normal for independent apps) | Click **More info**, then click **Run anyway**. |
| App window flickers, feels sluggish or stays blank on an older computer | Graphics driver compatibility issue | Open **Help > Troubleshooting** and click **Turn off hardware acceleration (restart)**. If the app itself cannot open, click **Open logs folder** or **Reset layout** on the recovery screen. |
| **Check Web App** workflow turns red | A TypeScript or build issue was pushed | Open the red run in the **Actions** tab to see the error line, fix the file, commit and push again. |
| Missing installers on the Release page after publishing | The Actions workflow is still running or failed | Open the **Actions** tab and wait until the run turns green. Refresh the Release page once complete. |
| Cannot find the uploaded files after a manual run with a typo in the tag | The tag did not match an existing GitHub release | First publish the release with that exact tag, or download the built files directly from the **Artifacts** section at the bottom of the workflow run. |
