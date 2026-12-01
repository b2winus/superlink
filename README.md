# SuperLink

**English** · [한국어](README.ko.md) · [中文](README.zh.md)

**Link your Supernote reading to your vault: highlights, digests, and handwritten notes in one place.**

SuperLink brings the highlights and Digests from books you read on a Supernote into Obsidian notes, and lets you open Supernote notebooks (`.note`) right inside Obsidian. It works on Mac and Windows as well as iPad and phones.

Interface languages: English · 한국어 · 中文 (简体) (Settings → Language; follows Obsidian's language by default)

Developer: Paul Hong

---

## Installation
SuperLink is available in Obsidian's official **Community plugins** directory.

1. Settings → **Community plugins** → turn off Restricted mode if it's on
2. **Browse** → search for **SuperLink** → **Install** → **Enable**

Or open [obsidian://show-plugin?id=superlink](obsidian://show-plugin?id=superlink) to go straight to the plugin page. Updates arrive through Settings → Community plugins → **Check for updates**.

Install the same way on iPad and phones. Requires Obsidian 1.7.2 or later.

<details>
<summary>Other ways (beta versions, manual install)</summary>

- **BRAT** (to try versions before they reach the directory): BRAT plugin → "Add Beta plugin" → `b2winus/superlink`
- **Manual:** download `main.js`, `manifest.json` and `styles.css` from [Releases](https://github.com/b2winus/superlink/releases), put them in `<vault>/.obsidian/plugins/superlink/`, then turn on **SuperLink** in Settings → Community plugins.

</details>

---

## Getting started: choose the Supernote folder

SuperLink works from one **Supernote folder** — the place where your device's `Note`, `Document` and `EXPORT` folders are synced. The note list is built from this folder, and highlight backups (`.snbak`) are found here.

Choose its location in Settings → SuperLink → **Supernote folder**.

| Location | Devices | When |
|---|---|---|
| **Inside the vault** | All devices | You keep the Supernote files in a vault folder (e.g. `Supernote/`) |
| **Outside the vault** | Desktop | Dropbox, Supernote Partner, etc. sync somewhere else on your computer |

Follow one of these setups depending on your devices.

### A. Mac (or Windows) only
1. Location: **Outside the vault**
2. Folder outside the vault: the folder your Supernote syncs to. Folder suggestions appear as you type a path.
   - Dropbox sync: e.g. `~/Dropbox/Supernote` (with Dropbox sync turned on in the device settings)
   - Supernote Partner app: the sync folder you chose in Partner
   - A folder you copied over USB or Browse & Access also works.

### B. Mac and iPad together (recommended)
Your vault needs to sync between both devices with Obsidian Sync or iCloud.

**On the Mac**
1. Location: **Outside the vault**, folder outside the vault set as in A
2. Folder in the vault: e.g. `Supernote`
3. Turn on **Copy into the vault folder (for iPad & phones)**
   - Every 5 minutes, SuperLink on the Mac copies new or changed `.note` and `.snbak` files into the vault folder. One-way; it never deletes anything.
   - Use the "Copy now" button or the command **"Copy Supernote folder into the vault"** to copy right away.
4. With Obsidian Sync, turn on Settings → Sync → **"Sync all other types"** so `.note` and `.snbak` files reach the iPad. (Nothing to do for an iCloud vault.)

**On the iPad**
- If plugin settings sync with the Mac (iCloud vault, or Obsidian Sync with plugin settings sync on), there is nothing to do. The iPad can't read folders outside the vault, so it automatically uses the **folder in the vault** (`Supernote`).
- If settings don't sync, set the location to **Inside the vault** and the folder to `Supernote` on the iPad.

### C. iPad (or phone) only
1. Location: **Inside the vault**, folder: e.g. `Supernote`
2. Put your Supernote files in that folder — for example, copy them from Supernote Cloud or Dropbox into the vault's `Supernote` folder with the Files app.
3. Put highlight backups in this folder too, or pick them in the Files app when importing.

---

## Importing highlights and Digests

### 1. Make a backup on the device
1. Supernote: Settings → **System → Backup and Restore** → menu at the top right → **Backup**
2. Check **Digest** → **Back Up Now**
3. `Supernote_<date>.snbak` appears in the **EXPORT** folder. With sync on, it arrives in your Supernote folder automatically.

### 2. Import in Obsidian
- Right-click the SuperLink ribbon icon → **Import highlights**, or run **"Import highlights from Supernote backup (.snbak)"**
  - **Backups found** lists the backups in the Supernote folder and the vault, newest first. Click "Import".
  - Not listed? Use **"Choose .snbak file…"** to pick a file from anywhere (opens the Files app on iPad).
- **"Import the newest backup"** opens the most recent backup directly.
- The book list shows each book's highlight count and **how many are new**; choose the books and import.

### Where highlights go: Bookdrop book notes
If you have a book note made with [Bookdrop](https://github.com/b2winus/bookdrop), highlights go into **that note, under `## Highlights` › `### Supernote`**. [ExCalibre](https://github.com/b2winus/excalibre) writes under `### Calibre` in the same `## Highlights` section, so book info, reading log, quotes and highlights from every device end up in one note.

```markdown
## Highlights
### Supernote
> [!quote] p. 17 · 2025-03-18 #supernote
> A sentence highlighted on the device
### Calibre
#### Chapter 1. …
> [!quote] 2025-04-02 #calibre
> A sentence highlighted in Calibre
## Notes
```

The book note is found in this order:
1. A note already linked (`superlink_book` property)
2. **Calibre ID** — EPUBs sent from Calibre to the Supernote carry Calibre's book ID, so this match is exact
3. **ISBN** — from inside the EPUB, or in the file name
4. **Same title** — when exactly one book note has the same title, ignoring spaces and punctuation

- The Calibre ID and ISBN are read from the **actual EPUB file** in the Supernote folder (or the vault), so the `Document` folder needs to be synced into the Supernote folder.
- A note whose title is only similar is never used automatically; SuperLink asks "Book note '…'? [Use]".
- The import window shows where each book will go (→ book note name and how it was found). **Change…** lets you pick another book note, a separate SuperLink note, or skip the book.
- SuperLink writes only inside its `### Supernote` sub-section and leaves the rest of the note (quotes, notes, Bookdrop properties) alone. It only sets the `superlink_book` and `highlights_supernote` (highlight count) properties, and fills in `calibre_uuid` if the note has none.
- A new `## Highlights` section is created just above Bookdrop's `## Notes`, so book notes read quotes → highlights → notes.
- A `## Supernote Highlights` section from an earlier version moves into `## Highlights` › `### Supernote` on the next import.
- **Books without a book note:** with Bookdrop 0.7 or later, the import window offers **Create the book note with Bookdrop** (also in the **Change…** list). With an ISBN the note is created right away; otherwise Bookdrop's search window opens with the title filled in. The new note also stores the Calibre ID.
- **Mark as reading:** when new highlights arrive in a book note, Bookdrop is told, so a "to read" book becomes "reading" (can be turned off in Bookdrop).
- Without Bookdrop, books with no book note get their own **SuperLink note** in the highlights folder (with author, ISBN and Calibre ID read from the EPUB).
- In Settings → **Where highlights go** you can switch to "Always a separate SuperLink note", and change the section heading, sub-section and source tag (default `#supernote`; empty for none).
- When a book you imported earlier into a SuperLink note gets linked to a Bookdrop note, all its highlights are added to the book note. The old SuperLink note isn't deleted — check it and delete it yourself.

### What an import does
- **Re-importing** skips highlights already there and adds only new ones. Renamed or moved notes are found again through the `superlink_book` property.
- **Merging duplicates:** when the device saved the same passage twice (a highlight with a page, plus a copy in a Digest category), they become one entry that keeps both the page and the category.
- **Digest categories** become `#supernote/<category>` tags.
- **Handwritten comments** can be saved as an image, text (OCR), or both.
  - Images are cropped to the writing, about 10 KB each.
  - Text recognition: **Apple text recognition** (macOS 13+, free and offline, Mac only) or the **Claude API** (needs an Anthropic API key, every device, most accurate for handwriting).
  - Comments that can't be read are kept as images. Use **Test recognition** in the settings to check an engine first.
- The small `%%sl:…%%` at the end of each highlight's first line is hidden in Reading view and Live Preview. It keeps re-imports from adding duplicates — leave it, or that highlight will come in again. Markers from earlier versions (`%% superlink:… %%`) are still recognized.

### Highlight formats (choose in settings)
| Format | Looks like |
|---|---|
| Callout | `> [!quote] p. 17 · 2025-03-18` + text (callout type and folding selectable) |
| Blockquote | `> text` + `> — p. 17 · date` |
| Plain text | text + *p. 17 · date* |
| Custom template | `{{text}} {{page}} {{date}} {{tag}} {{category}} {{comment}} {{handwriting}} {{image}} {{id}}` |

You can also choose whether to show page, date and category, and the date format, with a live preview in the settings.

---

## Viewing Supernote notes

### Note list
- **Click** the SuperLink ribbon icon, or run **"Open Supernote note list"** → the list opens in the left sidebar.
- It shows the notes in the **Supernote folder** and other `.note` files in the vault, in their folder structure, with search and sorting (last modified / name).
- Clicking a note opens it in the open viewer, or in a split on the right. Cmd/Ctrl+click opens a new split.
- **"Open Supernote note in split pane"** opens a note by search.

> **There is one ribbon icon.** Click it to open the note list; right-click it for a menu with note list · open note · import highlights · import newest backup · copy folder · settings. Change what a click does in **Settings → Ribbon icon click** (on iPad and phones, which have no right-click, choose "Show the menu" to open it with one tap).

### Viewer
| Feature | How |
|---|---|
| Turn pages | ◀ ▶ buttons, ←/→ keys |
| Pages & contents panel | Left panel button: thumbnails, plus a table of contents from the **titles** (as handwritten) and **starred keywords** you marked on the Supernote |
| Zoom | − / + buttons, Cmd/Ctrl+wheel, Cmd/Ctrl +/−/0. Click the zoom level to fit width |
| Links in notes | Links made on the Supernote open a page in the same note, another note (and page), a web page, or a vault document. Go **back** with the button or Alt+← |
| Recognized text | T button to show, copy button to copy (notes with handwriting recognition on the device) |
| Insert into note | Inserts the recognized text, the page image, or both at the cursor of the Markdown note you last edited, with a "— note name, p.3" source line |
| Dark mode | Inverts page colors in a dark theme (follow theme / always / never) |
| Auto refresh | Redraws the note on the same page when sync changes it |

You can also right-click a `.note` file in the vault → "Open in SuperLink viewer". Turn on the setting to open `.note` files with a single click (off by default, since it may clash with other Supernote plugins).

---

## What works where

| Feature | Mac · Windows | iPad · phone |
|---|---|---|
| Supernote folder inside the vault | ✓ | ✓ |
| Supernote folder outside the vault | ✓ | — (uses the vault folder instead) |
| Copy into the vault (mirroring) | ✓ | — |
| Import backups (found / pick a file) | ✓ | ✓ |
| Handwriting recognition: Apple | Mac only | — |
| Handwriting recognition: Claude API | ✓ | ✓ |
| Note viewer · list · links · insert into note | ✓ | ✓ |

---

## What SuperLink accesses
SuperLink only reaches outside the vault for features you turn on, and only on desktop:
- **Files outside the vault** (Node.js `fs`): reads `.note`, `.snbak` and EPUB files from the Supernote folder you set as "Outside the vault", and copies them into the vault when mirroring is on. It never deletes or changes files there.
- **Running a system command** (`child_process`): only for **Apple text recognition** of handwritten comments, which runs macOS's built-in `/usr/bin/osascript` with a small script that calls the Vision framework. Not used if you choose image-only or the Claude API.
- **Network**: only the Claude API (`api.anthropic.com`), and only when you choose it for handwriting recognition and enter your own API key.
- **Clipboard**: only when you press the copy button in the viewer.

On iPad and phones none of the first two are available, and SuperLink works with vault files only.

## Known limitations
- Digest comments typed with the keyboard are supported but not yet verified with real device data.
- Recognized text in the viewer appears only for notes with handwriting recognition turned on on the device.
- `.note` files copied into the vault count toward your Obsidian Sync storage (usually a few hundred KB to a few MB per note).

## Development
```bash
npm install
npm run build   # builds main.js
npm run dev     # watch mode
npm test        # unit tests
npm run lint    # same rules as the Obsidian community review
```
Bump the version in `manifest.json` and push to main: GitHub Actions builds, tests, and creates the matching tag and release.

## Thanks
Parsing and rendering of `.note`/`.mark` files uses Brandon Philips' [supernote-typescript](https://github.com/philips/supernote-typescript) (Apache-2.0).
