# AGENTS.md

Wtyczka Obsidiana (id `immich`) wstawiająca zdjęcia z serwera Immich do notatek. Fork [obsidian-google-photos](https://github.com/alangrainger/obsidian-google-photos), przerobiony z Google Photos na Immich API. Opis funkcji dla użytkownika: `README.md`.

## Build i weryfikacja

- `npm run build`: `tsc` (typecheck) + esbuild, wynik to `main.js` w katalogu głównym.
- `npm run check`: `node scripts/check-dates.mjs`, test logiki dat (`src/dateWindow.ts`) bez dodatkowych zależności.
- Bramka "gotowe": `npm run build` i `npm run check` zielone.
- `npm run dev`: esbuild w trybie watch, inline sourcemap.
- `npm run lint`: lint nie jest czysty (~41 problemów zastanych, stan z 2026-12). Oceniaj tylko błędy w liniach, które zmieniasz.
- Testów brak. Zachowanie sprawdza się ręcznie w Obsidianie po deployu (niżej).

Entry point w `esbuild.config.mjs` to `main.ts`, ale plik leży w `src/main.ts`: esbuild rozwiązuje go przez `baseUrl: "src"` z `tsconfig.json`. Nie przenoś `main.ts` do roota.

## Deploy do vaulta

Obsidian ładuje wtyczkę z `<vault>/.obsidian/plugins/immich/` (nazwa katalogu = `id` z `manifest.json`). Potrzebne są tylko 3 pliki: `main.js`, `manifest.json`, `styles.css`.

Vault autora: `~/sync/obsidian`. Wtyczka jest tam zainstalowana jako zwykła kopia plików, bez symlinków, bo vault jest synchronizowany między komputerami. Deploy robi `npm run deploy` (build, a po nim kopia 3 plików; przy błędzie builda nic nie jest kopiowane).

Potem w Obsidianie: Ustawienia → Community plugins → wyłącz i włącz Immich (albo restart Obsidiana).

`data.json` w katalogu wtyczki w vaulcie trzyma ustawienia użytkownika, w tym klucz API Immich. Deploy kopiuje wyłącznie trzy pliki powyżej i zostawia `data.json` nietknięty. Treść `data.json` nie trafia do repo, logów ani commitów (jest w `.gitignore`).

## Architektura

- `src/main.ts`: rejestruje komendę `insert-immich-photo`, codeblock `immichMemories`, zakładkę ustawień. `getNoteDate()` to jedyne miejsce wykrywania daty notatki: pierwszy klucz front matter z `title` → `created` → `date`, który zaczyna się od `YYYY-MM-DD`; brak daty = dzisiejsza.
- `src/photosApi.ts`: wszystkie wywołania Immich, auth nagłówkiem `x-api-key`. Każde żądanie, także miniatury (`getThumbnail`), idzie przez `requestRaw` z fallbackiem lokalny/zdalny; ostatni działający URL jest próbowany jako pierwszy. Requesty idą przez `requestUrl` z Obsidiana, bo omija CORS.
- `src/renderer.ts`: grid miniatur i wspólne helpery (`groupByYear`, `yearLabel`, `linkMarkdown`).
- `src/photoModal.ts`: `PickerModal` (nazwa historyczna z Google Picker API) to modal wyboru zdjęć z grupowaniem po roku.
- `src/codeblockProcessor.ts`: galeria wspomnień w notatce. Kliknięcie otwiera `PhotoPreviewModal` (`photoModal.ts`): podgląd `size=preview` tylko w pamięci i przycisk do UI Immich. Autor nie chce zapisywać zdjęć w vaulcie przy przeglądaniu.
- `src/settings.ts`: ustawienia i `DEFAULT_SETTINGS`.

Dwie pułapki Immich API, na których opiera się kod:

- Każdy URL zasobu Immich (`/api/assets/...`) wymaga `x-api-key`. Obrazek osadzony w notatce (`![](...)`) albo `<img src>` nie wyśle nagłówka, więc się nie wyświetli. Dlatego miniatury idą przez `requestUrl` jako blob URL, tryb bez pobierania wstawia link tekstowy, a `immich_photo_url` wskazuje UI webowe (`/photos/{id}`) na zdalnym URL.
- `localDateTime` to lokalny czas zrobienia zdjęcia zapisany z sufiksem `Z`. Czytaj go przez `takenAt()` (`moment.utc`); `moment(localDateTime)` przesuwa wieczorne zdjęcia na następny dzień.

Endpointy Immich: `GET /api/timeline/buckets` (lista lat z miesiącem daty notatki), `POST /api/search/metadata` (body `{ takenAfter, takenBefore, size: 250, page }`, paginacja po `assets.nextPage` aż do null), `GET /api/assets/{id}/thumbnail`. `/api/memories` nie jest używane: zwraca tylko okolice dzisiejszej daty.

`listRecentAssets` (`src/photosApi.ts`) bierze lata z bucketów, dla każdego roku odpytuje równolegle okno UTC dnia ±1 dzień i dopiero potem filtruje po `takenAt()` (miesiąc i dzień), bo `takenAfter/takenBefore` są w UTC, a `localDateTime` lokalny. Rok bieżący wchodzi, jeśli data nie jest w przyszłości; 29 lutego pomija lata nieprzestępne. Czysta logika dat jest w `src/dateWindow.ts`, sprawdza ją `node scripts/check-dates.mjs`.

## Pozostałości po upstreamie

Kandydaci do usunięcia przy okazji:

- `MIGRATION_SUMMARY.md`: opisuje migrację Google Photos → Picker API, nie dotyczy Immich.
- `.github/ISSUE_TEMPLATE/new-issue.md`: tekst autora upstreamu ("no one is maintaining this plugin").
- `versions.json`: wersje upstreamu (1.1.0–2.0.0), brak w nim obecnej `1.0.0`.

## Wydanie wersji

`npm version <x.y.z>` uruchamia `version-bump.mjs`: ustawia wersję w `manifest.json` i dopisuje ją do `versions.json`. `main.js` nie jest commitowany; na GitHub Release dołącza się `main.js`, `manifest.json`, `styles.css` jako assety, a tag ma być równy wersji bez prefiksu `v` (wymóg Obsidiana i BRAT).
