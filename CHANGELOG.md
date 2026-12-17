# Changelog

## 2.1.0 (2026-12-17)

First release of the Immich fork with its own version line. Versions 1.0.0–2.0.0 belong to the upstream obsidian-google-photos plugin.

### Fixed

- Notes with older dates showed no photos. Photos are now found by date with the metadata search (`POST /api/search/metadata`) for every year that has photos in that month, instead of `/api/memories`, which only covers dates around today.
- A failed request for one year no longer hides the whole gallery: the other years are shown with a notice.

### Added

- Preview window: previous/next photo with the ← / → keys or the ‹ › buttons, and a photo counter.
- Results for past dates are cached until the plugin reloads. Today and later dates are always fetched again.

### Changed

- Updated build tooling: `obsidian` 1.16, esbuild 0.28, TypeScript 5.9, typescript-eslint 8.
- The `immich_photo_desc` template variable is documented as always empty (kept for existing templates).
- README matches the current behaviour and credits the upstream plugin.

### Removed

- Leftovers from Google Photos: migration notes, issue template, unused styles and type fields.
