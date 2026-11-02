# AGENTS.md

Wtyczka Obsidiana (id `immich`) wstawiająca zdjęcia z serwera Immich do notatek. Fork [obsidian-google-photos](https://github.com/alangrainger/obsidian-google-photos), przerobiony z Google Photos na Immich API. Opis funkcji dla użytkownika: `README.md`.

## Build i weryfikacja

- `npm run build`: `tsc` (typecheck) + esbuild, wynik to `main.js` w katalogu głównym. To jest bramka "gotowe": zmiana musi przejść build.
- `npm run dev`: esbuild w trybie watch, inline sourcemap.
- `npm run lint`: lint nie jest czysty (~66 problemów zastanych, stan z 2026-11). Oceniaj tylko błędy w liniach, które zmieniasz.
- Testów brak. Zachowanie sprawdza się ręcznie w Obsidianie po deployu (niżej).

Entry point w `esbuild.config.mjs` to `main.ts`, ale plik leży w `src/main.ts`: esbuild rozwiązuje go przez `baseUrl: "src"` z `tsconfig.json`. Nie przenoś `main.ts` do roota.

## Deploy do vaulta

Obsidian ładuje wtyczkę z `<vault>/.obsidian/plugins/immich/` (nazwa katalogu = `id` z `manifest.json`). Potrzebne są tylko 3 pliki: `main.js`, `manifest.json`, `styles.css`.

Vault autora: `~/sync/obsidian`. Wtyczka jest tam zainstalowana jako zwykła kopia plików, bez symlinków, bo vault jest synchronizowany między komputerami. Deploy robi `npm run deploy` (build, a po nim kopia 3 plików; przy błędzie builda nic nie jest kopiowane).

Potem w Obsidianie: Ustawienia → Community plugins → wyłącz i włącz Immich (albo restart Obsidiana).

`data.json` w katalogu wtyczki w vaulcie trzyma ustawienia użytkownika, w tym klucz API Immich. Deploy kopiuje wyłącznie trzy pliki powyżej i zostawia `data.json` nietknięty. Treść `data.json` nie trafia do repo, logów ani commitów (jest w `.gitignore`).

## Architektura

- `src/main.ts`: rejestruje komendę `insert-immich-photo`, codeblocki `immichMemories` i `photos` (ten drugi to pozostałość po Google Photos, obsługiwany przez ten sam `CodeblockProcessor`), zakładkę ustawień.
- `src/photosApi.ts`: wszystkie wywołania Immich. Auth nagłówkiem `x-api-key`. Każde żądanie próbuje kolejno URL lokalny i zdalny (kolejność wg `preferLocal`). Requesty idą przez `requestUrl` z Obsidiana, bo omija CORS; `fetch` z przeglądarki do Immich nie przejdzie.
- `src/renderer.ts`: miniatury pobierane przez `requestUrl` z kluczem API i podstawiane jako blob URL, bo `<img src>` nie wyśle nagłówka `x-api-key`.
- `src/photoModal.ts`: `PickerModal` (nazwa historyczna z Google Picker API) to modal wyboru zdjęć z grupowaniem po roku.
- `src/codeblockProcessor.ts`: galeria wspomnień w notatce.
- `src/settings.ts`: ustawienia i `DEFAULT_SETTINGS`.

Data notatki: modal i codeblock biorą ją z front matter w kolejności `title` → `created` → `date`, w przeciwnym razie dzisiejsza. Ustawienia `getDateFrom*` i `ImmichPlugin.getNoteDate()` zostały po upstreamie i filtrowania nie sterują.

Endpointy Immich: `GET /api/memories?for=YYYY-MM-DD`, `POST /api/search/metadata`, `GET /api/assets/{id}/thumbnail`, `GET /api/assets/{id}/original`.

## Pozostałości po upstreamie

Niezweryfikowane jako potrzebne, kandydaci do usunięcia przy okazji:

- `src/oauth.ts`: pusty stub, nieimportowany.
- `MIGRATION_SUMMARY.md`: opisuje migrację Google Photos → Picker API, nie dotyczy Immich.
- `.github/ISSUE_TEMPLATE/new-issue.md`: tekst autora upstreamu ("no one is maintaining this plugin").
- `versions.json`: wersje upstreamu (1.1.0–2.0.0), brak w nim obecnej `1.0.0`.

## Wydanie wersji

`npm version <x.y.z>` uruchamia `version-bump.mjs`: ustawia wersję w `manifest.json` i dopisuje ją do `versions.json`. `main.js` nie jest commitowany; na GitHub Release dołącza się `main.js`, `manifest.json`, `styles.css` jako assety, a tag ma być równy wersji bez prefiksu `v` (wymóg Obsidiana i BRAT).
