# Immich for Obsidian

A plugin to insert photos from your [Immich](https://immich.app/) server into your [Obsidian](https://obsidian.md/) notes.

This is a fork of [obsidian-google-photos](https://github.com/alangrainger/obsidian-google-photos), adapted to work with Immich instead of Google Photos.

## Features

- Insert photos from your Immich server into Obsidian notes
- Automatic fallback between local and remote URLs
- API key authentication (no OAuth needed)
- Photos grouped by year - see your memories from past years
- Download photos locally or link directly to Immich
- Automatic date detection from note front matter

## Installation

The plugin is not in the Community Plugins directory yet. Install it manually:

1. Build it (see [Development](#development)) or download `main.js`, `manifest.json` and `styles.css` from a GitHub release.
2. Copy those three files to `<your vault>/.obsidian/plugins/immich/` (create the folder if needed).
3. In Obsidian: Settings → Community plugins → enable **Immich** (reload the list or restart Obsidian if it does not show up).
4. Configure your Immich server details in the plugin settings.

## Setup

1. **Get your Immich API Key**:

    - Open your Immich server
    - Go to Profile → API Keys
    - Create a new API key

2. **Configure in Obsidian**:

    - Settings → Community Plugins → Immich
    - **Local URL (Immich)**: Your local URL (e.g. `http://192.168.1.10:2283`)
    - **Remote URL (Immich)**: Your remote URL (e.g. `https://photos.example.com`)
    - **Immich API Key**: Paste your API key
    - **Prefer local URL**: Sets which URL is tried first

3. **Choose how to insert photos**:
    - **Download images locally** (ON): Saves a thumbnail to your vault (Obsidian's attachment folder setting) and links it to the photo in Immich
    - **Download images locally** (OFF): Inserts a text link to the photo in Immich. Immich images cannot be embedded directly, because Immich requires the API key

### URL fallback

Set both URLs and the plugin switches between them per request. The "Prefer local URL" toggle only decides the order of the first request: local then remote, or remote then local. After a URL answers successfully, it is tried first for the rest of the session, so an unreachable local URL does not slow down every request.

A `401` or `403` response ends the request without trying the second URL. The server answered, so it would reject the same API key as well. Check the key in the plugin settings.

Links inserted into notes point at the remote URL when it is set, so they still open outside your home network.

## Usage

1. Open your Obsidian note
2. Run command: "Insert Immich Photo"
3. The modal shows photos from the note's date (detected from front matter, otherwise today)
4. Photos are grouped by year - see memories from past years
5. Click a photo to insert it into your note

### Codeblock: immichMemories

Embed memories for the note's date:

````markdown
```immichMemories
```
````

Photos load from that calendar day across all years of your library and group by year. Click a photo to open a large preview (loaded from Immich, nothing is saved to the vault) with an "Otwórz w Immich" button that opens it in the browser.

### How photos are found

The gallery and the insert modal both show photos taken on the same day and month in every year of the library. They find them with a metadata search by date, not with `/api/memories`, which only returns dates around today. Note dates far from today work too.

Lookups for today or later dates, and failed or partial lookups, are not cached, so photos added during the day show up without a restart. Results for older dates stay in memory until the plugin reloads or Obsidian restarts.

## Front Matter

The plugin detects the date from your note's front matter:

```yaml
---
created: 2025-12-18
---
```

The plugin will show all photos taken on December 18th from any year. Supported front matter keys, in order of precedence: `title`, `created`, `date`. The first one that starts with a `YYYY-MM-DD` date wins, so `title: My Daily Note` is skipped and `created: 2025-12-18T10:00` works. Without any of them, today's date is used.

## Troubleshooting

-   **No thumbnails or timeouts**: check that the local URL is reachable; outside your network, make sure the remote URL works and its SSL certificate is valid.
-   **Authorization error**: check that the API key still exists in Immich and was pasted without extra spaces.
-   **Wrong or missing date**: add `created` or `date` to the front matter (a `title` that is a date wins over them).
-   **Downloads not saved**: check Obsidian's attachment folder setting and write access to the vault.

Your API key is stored in `.obsidian/plugins/immich/data.json` inside your vault. Treat it as a secret if you sync or share the vault. Use HTTPS for the remote URL.

## Development

```bash
npm install
npm run build   # typecheck + production bundle -> main.js
npm run dev     # rebuild on every change
```

To install your build into the vault, run the following, then toggle the plugin off and on in Obsidian:

```bash
npm run deploy   # build + copy main.js, manifest.json, styles.css to ~/sync/obsidian/.obsidian/plugins/immich/
```

For a different vault, edit the path in the `deploy` script in `package.json`. Copy only these three files: `data.json` in that folder holds your settings and API key.

### Releasing

```bash
npm version 1.0.1   # updates manifest.json and versions.json, tags 1.0.1 (no "v" prefix)
npm run build
```

Create a GitHub release for the tag and attach `main.js`, `manifest.json` and `styles.css`.

## Credits

- Original plugin: [obsidian-google-photos](https://github.com/alangrainger/obsidian-google-photos) by Alan Grainger
- Loading spinner from [loading.io](https://loading.io/)
- License: GPL-3.0 (see [LICENSE](LICENSE))
