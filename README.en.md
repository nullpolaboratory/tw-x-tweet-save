# Twitter Tweet Save

[日本語](README.md) | English

A Chrome extension that copies the content of X (formerly Twitter) posts, or saves it as a text file, with one click. It adds three buttons to a post's action bar.

## Features

- **Copy** (`Copy Tweet`): Copies the post's content to the clipboard.
- **Save** (`Save Tweet`): Saves the same content as a UTF-8 text file (`.txt`).
- **Copy link** (`Copy Link`): Copies only the post's URL.
- The button tooltips can be shown in Japanese (e.g. "ツイートをコピー") or English (e.g. `Copy Tweet`).
- Shortened URLs (`t.co`) in the text are converted back to the original URLs.
- For embedded cards such as YouTube, the original URL is added.
- Long-form articles output their title and body.
- The post time is shown as this device's time together with UTC (e.g. `Timestamp: 2026-12-11 13:20:41 (UTC+09:00) / 2026-12-11 04:20:41 (UTC)`).
- The saved text can also end with the time it was saved (optional, off by default).
- A quoted post is appended after "--- 引用元ポスト ---" (with one blank line before and after it) with its URL, author, date and time, and text.
- When X's automatic translation is shown for a post or quoted post, the original text is also output after the translation, under "--- 原文 ---".
- For an edited post or quoted post, `Edit history:` after `Timestamp:` lists each version's date/time and address from the first version to the latest (the text of each version is not output).
- When a post body is cut off by "Show more" or in a quote frame, the full text from the fetched data is output after checking that it matches the text shown on the screen.
- An article can optionally be saved as Markdown with its images (original resolution) in one ZIP file (off by default. Videos are not saved; a numbered note is placed where each video is).
- The file name template, the time zone for dates (this device / Japan time), the save dialog and the display language (日本語 / English) can be set on the options page. Settings can also be exported to and imported from JSON.
- Works on `x.com` and `twitter.com`.

## Installation

Load it as an unpacked extension in Chrome. It is not published on the Chrome Web Store.

1. Clone this repository, or download it with "Code" → "Download ZIP" and extract it.
2. Open `chrome://extensions` in Chrome and turn on "Developer mode" (top right).
3. Click "Load unpacked" and select the folder that contains `manifest.json`.
4. If X is already open in a tab, reload it.

Chrome is the intended browser. Operation in other Chromium-based browsers such as Microsoft Edge is not guaranteed. Chrome 111 or later is required.

### Updating

Overwrite the files and reload the extension with the update button on `chrome://extensions`. If it misbehaves after an update, remove the extension once and load it again (the settings are reset, so export them first with "Settings backup (JSON)").

## Usage

1. Open a post on X. Three buttons (copy, save and copy link) appear in the action bar (the row with reply, repost and so on).
2. Press a button. When copying or copying the link succeeds, `Copied!` (`コピー済` in Japanese) appears near the button; on failure, `Failed!` (`失敗`) appears.
3. Press "Save" to download a text file. It goes to Chrome's usual download folder.
4. Click the toolbar icon to open the popup, and press "Open filename & save settings" to open the options page.

### What is copied or saved

The content is output in this order:

1. The post URL
2. Display name and account name (e.g. `Test Taro @taro`)
3. Date and time of the post (`Timestamp:` followed by this device's time and UTC, e.g. `Timestamp: 2026-12-11 13:20:41 (UTC+09:00) / 2026-12-11 04:20:41 (UTC)`)
4. The text (for an article, `Title:` and its body; when automatic translation is shown, the translation followed by "--- 原文 ---" and the original text)
5. The original URL of an embedded card, if any
6. For a quoted post, "--- 引用元ポスト ---" (with one blank line before and after it) followed by the quoted post's URL, display name and account name, date and time, and text
   - A quoted post embedded inside an article body is output in the same format. Because the article text continues after the quote, the end of the quote is marked with the line "--- 引用元ポスト ここまで ---". Both the start and the end lines have one blank line before and after them. The quoted post's reply, repost, like and view counts, the video length and similar items are not output.
7. (Only in saved text, when the option is on) After three blank lines, `Saved:` followed by the time it was saved (this device's time and UTC)

The format of this content is not affected by the display language. The times after `Timestamp:` and `Saved:` are always this device's time and UTC, not the "Time zone" setting.

The quoted post's URL, the original URLs of shortened links, the original text behind an automatic translation, the full text of a cut-off post, and the post IDs in an edit history are not shown on the screen, so they are looked up from the data X's own page has fetched. **The extension never calls X's API itself.** If something cannot be found, only that line is omitted (if the original text cannot be found, only the translation shown on the screen is output).

### Only the text shown on the screen can be captured

The text this extension captures is **only the part shown on the browser screen**. For example, it cannot capture the omitted part in these cases:

- The quoted post's text is long and is cut off on the screen with "Show more" or "…" (the same applies to a quoted post embedded in an article body).
- The quoted post was deleted or is private, so its text is not shown.

The reason is that the extension works by reading X's page (the DOM) and is designed so that **it never calls X's API itself**. The full text of an omitted part is not on the screen, so it cannot be obtained by reading the screen. If you need the full text of a shortened post, open that post first so that the full text is shown, and then save it.

However, if the data X's page has fetched contains the full text and it matches the text shown on the screen, the full text is output without pressing "Show more". For a post or quoted post showing an automatic translation, both the translation and the original are output.

Note that for an image in an article body, what is output is not the image file's URL but a link to X's image viewer page (`.../article/.../media/...`). The image itself is not saved.

### Save as Markdown (articles)

On an article page, the body can be saved as Markdown (`.md`) together with its images in one ZIP file. Regular posts are still saved as text (`.txt`).

**How to use**

1. In the toolbar popup or on the options page, turn on "Save as Markdown (article pages only)". The two places are linked. It is off by default (text is saved as before).
2. Press the save button on an article page.

**What is in the ZIP**

```
file-name/
├─ article.md
└─ media/
   ├─ cover.jpg      (if the article has a cover image)
   ├─ img-01.jpg     (images in the body, numbered in the order they appear)
   └─ img-02.png
```

- The ZIP file name follows the same file name pattern as text saving (only the extension is `.zip`). The contents are placed in a folder with the same name, so that several ZIP files do not mix when extracted.
- Images are linked from the Markdown with relative paths such as `![Image 1](media/img-01.jpg)`, so the extracted folder can be opened as it is in a Markdown viewer (Typora, Obsidian, VS Code, etc.).
- Images are saved in their **original resolution** (the same setting as [Twitter Image Downloader](https://github.com/nullpolaboratory/tw-x-image-downloader)).
- The ZIP contains the title, post URL, author, date and time, cover image and body. Headings, bold text, links, numbered lists, code blocks, tables and quoted posts embedded in the article are written in Markdown. A quoted post is written as a block quote (`>`) from "--- 引用元ポスト ---" to "--- 引用元ポスト ここまで ---".
- When "Add the save time" is on, a `Saved:` line is added at the end of the Markdown.

**Videos are not included in the ZIP**

Videos are large and would make the browser heavy, so they are not saved. Where a video is in the article, the Markdown has a note with a **serial number**, in the order the videos appear.

```
> 🎬 **Video #1**(0:10): A video is embedded at this position
```

Save the videos with the sister extension "[Twitter Video Downloader](https://github.com/nullpolaboratory/tw-x-video-downloader)", which numbers the files. `#1`, `#2`… in the Markdown match the serial numbers (`?serialnum?`) of the saved video files, in the same order. Videos inside a quoted post embedded in the article are not counted.

**How the body is built**

- X delivers an article over the network in a structured form (headings, bold text, links, code blocks, positions of images and videos). This extension reads that network data (it never sends requests to X's servers by itself) and turns it into Markdown.
- If the network data could not be obtained, the Markdown is built from the page (DOM). In that case the code block language, nested lists and video length are not available.
- Right after the extension is updated or reloaded, it may not have seen the network data. Reload the article page (`F5`) before saving.

**Limits**

- If an image cannot be fetched, the ZIP is built with the other files and the URLs of the failed images are written to `media/_failed.txt`. The button shows `Partly failed`.
- A quoted post embedded in the article contains only the part shown on the screen (text cut off by "Show more" cannot be captured). A quoted post that is not shown on the screen becomes just its URL.
- For articles with restricted viewing (paid, etc.), only the part that can be obtained is saved.
- Markdown cannot express text color, size, font or spacing. The structure (headings, bold text, links, code, lists, images, etc.) is kept.
- Elements that this version does not know are written as `(Unsupported element: …)`.

### Order of buttons with the other extensions

This extension can be used together with its sister extensions, [Twitter Image Downloader](https://github.com/nullpolaboratory/tw-x-image-downloader) and [Twitter Video Downloader](https://github.com/nullpolaboratory/tw-x-video-downloader). When they are used together, the buttons are lined up in the order "download images → download video → copy → save → copy link", no matter which extension loads first.

## Settings

Settings are on the options page. Open it with the "Open filename & save settings" button in the popup that appears when you click the toolbar icon (or via "Extension options" in the extension's details on `chrome://extensions`).

- **File name pattern**: Decide the names of saved files with a template.
- **Time zone**: Choose the time zone used for dates and times in file names: "This device's time zone" (default) or "Japan Standard Time (JST, UTC+9)".
- **Save dialog**: Choose whether the "Save as" dialog is shown (default: not shown).
- **Add the save time at the end of the text**: Adds a `Saved:` line (this device's time and UTC) after three blank lines at the end of the saved text (default: off). It applies only to saved text, not to text copied to the clipboard.
- **Save as Markdown**: Choose whether an article is saved as Markdown with its images in one ZIP file (default: off). It is linked with the checkbox in the popup.
- **Save history ("done" mark)**: Marks the posts you have saved with a blue square check mark. You can set the number of entries to keep (default 10,000, maximum 100,000; 0 turns it off) and whether Shift+click marks / unmarks a post. See "Save history" below.
- **Language**: Choose the display language, "日本語" (default) or "English".
- **Settings backup (JSON)**: Export and import your settings as a JSON file.

Press "Save settings" to apply the settings. Only the language changes immediately and is saved right away when you select it.

### File name pattern

- Write a template in the text box. Each `?name?` is replaced with the actual value when saving.
- Press a button below the box to insert a placeholder at the cursor. Separators such as "_" and "-" can be typed as they are.
- A preview of the resulting file name is shown with sample values.
- The "Presets" buttons fill in the "Current format", "ID-focused" and "Date-focused" templates. "Reset to defaults" restores the template, the save dialog and the time zone (and the save-time line) to their defaults (the language is not changed).

#### Placeholders

| Input | Replaced with |
|---|---|
| `?username?` | Display name (emoji etc. removed) |
| `?account?` | Account name (without the `@`) |
| `?tweetid?` | Post ID (the number after `status/` in the post URL) |
| `?serialnum?` | Two-digit serial number (`01`, `02`…) |
| `?year?` `?month?` `?day?` | Year, month and day of the post |
| `?hour?` `?minute?` `?second?` | Hour, minute and second of the post (24-hour clock) |
| `?dlyear?` `?dlmonth?` `?dlday?` | Year, month and day of the download |
| `?dlhour?` `?dlminute?` `?dlsecond?` | Hour, minute and second of the download (24-hour clock) |

The default template is the following, which gives the same result as the original naming rule.

```
?year??month??day??hour??minute??second?_?username?_?account?_status_?tweetid?_?serialnum?
```

```
Example: 20261211132041_Test Taro_taro_status_1796962823793_01.txt
```

#### Value rules

- Dates and times follow the "Time zone" setting. Years have 4 digits; months, days, hours, minutes and seconds have 2 digits (zero-padded).
- The post date and time is the post's timestamp. The download date and time is the moment you pressed the button; when one action saves several files, they all share the same time.
- The post time is read from the time shown on the screen. If it cannot be read, it is calculated from the post ID (Snowflake ID); if that is not possible either (for example, IDs of very old posts), the current time is used instead.
- `?username?` has emoji etc. removed, and leading/trailing whitespace and trailing dots trimmed. If nothing is left, the value of `?account?` is used instead.
- `?serialnum?` is a two-digit serial number, but text is saved one file at a time, so it is always `01`.
- The extension is added automatically (always `txt`). Do not write it in the template.
- For a post that contains a quoted post, the outer (original) post is used for the file name.
- If a file with the same name already exists, Chrome appends a number such as "(1)".

#### Characters that cannot be used

- File names cannot contain `< > : " / \ | ? *` or control characters. Typing them directly into the template is an error and the template cannot be saved. Folder separators are included, so subfolders cannot be specified.
- If such characters appear inside a value (for example in a display name), they are replaced with `_`.

#### Errors and warnings

- **Errors** (the Save button is disabled): an unknown placeholder (e.g. `?minut?`; a similar name is suggested if there is one), a lone `?` (e.g. one `?` missing in `?minute??second?`), characters that cannot be used, or an empty template.
- **Warnings** (you can still save): no `?tweetid?`, so different posts may get the same name; a placeholder name not enclosed in `?` and written as plain text (such as `minute`); a file name longer than 150 characters.
- If the saved settings are somehow invalid, the file name is built with the default template.

#### File name length (Windows)

On Windows, saving may fail when the whole path including the destination folder exceeds about 260 characters. The options page shows a warning when the preview file name (including the extension) is longer than 150 characters. File names are never shortened automatically.

### Save dialog

You can choose on the options page whether the "Save as" dialog is shown. The default is off. Versions up to 1.12 always showed the dialog; since 1.13.0 the default is off.

> [!IMPORTANT]
> If "Ask where to save each file before downloading" is ON in Chrome's Downloads settings, the dialog appears even when this option is off. An extension cannot override the browser's setting. To save without the dialog, turn that browser setting OFF.
> Conversely, if you turn the dialog on in the extension, it is shown regardless of the browser's setting.

### Save history ("done" mark)

The extension remembers the posts you have saved and changes the bottom right of the Save button (floppy-disk icon) to a blue square check mark. The colors and shapes stay the same (only the badge at the bottom right changes). Even when the mark is shown, pressing the button saves the post again.

- **When it is recorded**: A post is recorded as soon as the save request is made. So even if you cancel the save dialog (when it is set to appear), the post is marked as done. You can unmark it with the methods below.
- **Number of entries**: Set it on the options page. The default is 10,000 and the maximum is 100,000. **Setting it to 0 turns the history off** (no "done" mark is shown and nothing is recorded). When the limit is exceeded, the oldest entries are removed first. One entry takes about 22 bytes, so 10,000 entries are about 220 KB.
- Only the Save button is covered. The Copy and Copy-link buttons just put text on the clipboard, so they are not recorded. Saving text and saving an article as Markdown share the same history.
- **How to delete history**:
  1. On the post, **Shift+click the icon**: removes the "done" mark of that single post (Shift+clicking a post that is not marked adds the mark manually).
  2. On the options page, **paste post IDs or URLs and delete** them (separate several with line breaks or spaces).
  3. On the options page, **delete the latest N entries at once** (to undo what you recently saved).
  4. On the options page, **delete all** entries.
- **Turning Shift+click on or off**: If it conflicts with the Shift+click behavior of another extension, turn it off on the options page (default: on). When off, Shift+click works like a normal click (save).
- Only the history (the "done" marks) is removed; the files you saved are not deleted. Delete operations take effect immediately, without pressing "Save settings".
- The history is stored only in the browser (`chrome.storage.local`) and is never sent anywhere. Each extension has its own history; they are not shared with the others.

### Language

You can choose "日本語" (default) or "English" with the language selector on the options page. The change is applied and saved immediately.

- **Changes**: the options page, the popup, and the tooltips of the buttons added to the page (including the `Copied!` / `Failed!` messages).
- **Does not change**: the extension name and description shown on `chrome://extensions` (they come from `manifest.json`). The content of the copied or saved text (`Timestamp:`, "--- 引用元ポスト ---") is the same regardless of the language.

### Settings backup (JSON)

"Export settings (JSON)" and "Import settings (JSON)" on the options page let you save your settings to a file and load them later. Removing and reinstalling the extension resets the settings, so exporting first is handy.

- The export contains the file name template, the save dialog, the time zone and the language, the save-time line setting and the Save as Markdown setting. It exports what is in the form (including unsaved changes) and is blocked while the template has errors.
- The history limit, the Shift+click setting and the history itself (a list of post IDs) are exported too. **The more entries the history has, the larger the exported JSON file gets** (about 220 KB for 10,000 entries, 2.2 MB for 100,000). When imported, the history is added to your current history (duplicates are skipped) and applied immediately. Only the history from this extension's own JSON is imported.
- The file name is `x_post_copy_save_settings_YYYYMMDDHHMMSS.json`, with the export time (following the time zone setting).
- Importing fills in the form. Nothing is applied until you press "Save settings" (only the language switches and is saved immediately).
- You can also import the JSON of the other extensions (Twitter Image Downloader, Twitter Video Downloader, Twitter Tweet Save); only the shared items (template, save dialog, time zone, language) are read.
- If the template has errors, or an item has the wrong format, that item is ignored.
- Example:

```json
{
  "app": "x_post_copy_save",
  "schemaVersion": 1,
  "exportedAt": "2026-12-11T04:20:41.000Z",
  "settings": {
    "filenameTemplate": "?account?_?tweetid?_?serialnum?",
    "saveAs": false,
    "timeZone": "device",
    "language": "en",
    "appendSaveTime": false,
    "saveMarkdown": false,
    "historyLimit": 10000,
    "historyShiftClick": true
  },
  "history": [
    "1796962823793000003", "1796962823793000002", "1796962823793000001"
  ]
}
```

## Permissions

| Permission | Why it is needed |
|---|---|
| `clipboardWrite` | To copy the post's content to the clipboard |
| `downloads` | To save the post's content as a text file |
| `storage` | To store the settings and the history (file name template, time zone, save dialog, language, Markdown saving) |
| `offscreen` | To use a hidden page that fetches the images and builds the ZIP for Markdown saving (nothing is shown on the screen) |
| Host (`pbs.twimg.com`) | To fetch the article's images from X's image server for Markdown saving (nothing but images is fetched) |
| Host (`x.com`, `twitter.com`) | To add the buttons to posts and read the post content and the page's network data |

Settings are stored only in the browser (`chrome.storage.local`). Nothing is sent to any external server.

## Files

| File | Description |
|---|---|
| `manifest.json` | Extension definition |
| `inject.js` | Runs in the page (MAIN world) and collects quoted-post, shortened-link and card URLs, the article body data, and automatic-translation texts and originals from X's network data |
| `content.js / styles.css` | Adds the three buttons to X pages and builds the post content |
| `background.js` | Saves the text and downloads the ZIP of Markdown saving (service worker) |
| `markdown.js` | Converts the article data to Markdown |
| `offscreen.html / offscreen.js` | Fetches the images and builds the ZIP (hidden page; no external library, an uncompressed ZIP is written directly) |
| `filename.js` | Validates the template, builds file names, and holds the shared time helpers (dual time display, time from the post ID) |
| `history.js` | Shared code for the download history ("done" mark): recording and deleting post IDs and managing the limit |
| `i18n.js` | Display language switching (日本語 / English) |
| `xdom.js` | Shared code that absorbs the differences between X's new and old page structures |
| `options.html / options.js` | Options page |
| `history-options.js` | The history section of the options page (limit, Shift+click setting, deletion, JSON export and import) |
| `popup.html / popup.js / popup.css` | Toolbar popup |
| `icons/` | Icons |

## Notes

- This is an unofficial extension and is not affiliated with X Corp.
- It may stop working when X changes its page structure or network behavior. Markdown saving depends on the internal (non-public) format of X's articles, so when it changes, the extension may fall back to building from the page, or stop working.
- After an update, the browser may ask you to approve the new permissions (`offscreen` and `pbs.twimg.com`).
- You are responsible for how you use what you save. Respect the copyright of posts and X's Terms of Service.
- The author is not liable for any damage resulting from the use of this extension.

## Changelog

Versions 1.1.0 and 1.2.0 were local test versions and were not released.

### v1.4.2

- Fixed article Markdown saving after X changed how initial page data is delivered.

### v1.4.1

- Fixed the author, date/time, and file name not being captured on the individual page of an edited post.
- For an edited post or quoted post, `Edit history:` after `Timestamp:` now lists each version's date/time and address.

### v1.4.0

- Post and quoted-post text cut off by "Show more" or in a quote frame is now completed from the fetched data, only when it matches the text shown on the screen.
- When retaining text for the same post, the more complete form is now preferred, and among equally complete forms the one from later fetched data is used, instead of simply keeping the longer text. This avoids retaining stale text after an edit that shortened a post, or text for a post later reported as deleted.

### v1.3.1

- Fixed post and quoted-post text not being captured when X's automatic translation was shown.
- When automatic translation is shown, the original text is now also output after the translation, under "--- 原文 ---".
- Fixed the main post being misidentified as another post linked from its text on an individual post page.

### v1.3.0

- Added support for X's new UI by fixing post detection, button placement, and the copy/save handling.
- Added `xdom.js`, shared code that absorbs the differences between the new and old page structures.

### v1.0.0

- Initial release.

## License

[CC0 1.0 Universal](LICENSE) (public domain)
