# Handoff: obsidian-immich, 2026-11-02

## Stan

- Gałąź `main`: `47fe443`, dokumentacja i `npm run deploy`.
- Gałąź `fix/review-findings`: `c0da57d` (poprawki z review), `31b1bf0` (okno podglądu). Jeszcze niezmergowana do `main`.
- Vault `~/sync/obsidian` ma wgraną wersję z `fix/review-findings` (deploy 2026-11-02 18:35). Czeka na test autora w Obsidianie.
- Powrót do starej wersji: `git switch main && npm run deploy`.

## Zmiany na `main` (`47fe443`)

- `agents.md` → `AGENTS.md`, przepisany jako instrukcja dla agentów: build, deploy, architektura, pułapki, pozostałości po upstreamie.
- `CLAUDE.md`: jedna linia `@AGENTS.md`.
- `README.md`: instalacja ręczna, deploy, wydawanie wersji, troubleshooting, poprawiona kolejność kluczy front matter, naprawione bloki kodu.
- `package.json`: skrypt `deploy` (build, a potem kopia `main.js`, `manifest.json`, `styles.css` do `~/sync/obsidian/.obsidian/plugins/immich/`). Celowo kopia zamiast symlinku, bo vault jest synchronizowany między komputerami. `data.json` (klucz API) zostaje nietknięty.

## Zmiany na `fix/review-findings`

### Poprawki błędów (`c0da57d`)

- **Fallback adresów dla miniatur.** Wcześniej miniatury szły zawsze na pierwszy URL (lokalny IP), więc poza domem się nie ładowały. Teraz wszystko idzie przez `requestRaw` z fallbackiem, a ostatni działający URL jest próbowany jako pierwszy (`lastWorkingUrl`).
- **Wieczorne zdjęcia.** `localDateTime` z Immich to czas lokalny z sufiksem `Z`. Stary kod przeliczał go na strefę Warszawy, więc zdjęcia po ~23:00 przeskakiwały na następny dzień i wypadały z wyników. Nowy `takenAt()` czyta go przez `moment.utc`. Sprawdzone na serwerze autora (Immich 3.3.5): zdjęcie z 09:30 UTC ma `localDateTime` `10:30Z`.
- **Data notatki.** Jeden helper `getNoteDate()` w `main.ts` zamiast dwóch kopii. Bierze pierwszy klucz `title` → `created` → `date`, który zaczyna się od `YYYY-MM-DD`. Wcześniej `title: My Daily Note` blokował `created`, a `2025-12-18T10:00` było odrzucane.
- **Linki do Immich.** `immich_photo_url` = `<zdalny URL>/photos/{id}` (UI webowe). Wcześniej był to `/api/assets/{id}/original`, który wymaga klucza API (nie wyświetlał się w notatce) i często miał lokalny IP. Tryb bez pobierania wstawia link tekstowy `[📷 YYYY-MM-DD HH:mm](...)`.
- **Pobieranie bez nadpisywania.** Istniejący plik dostaje sufiks `-1`, `-2`, a zapis idzie przez `createBinary`.
- **Zły klucz API.** 401/403 daje komunikat o kluczu, a nie ogólny błąd. `requestUrl` z `throw: false`.
- **Wydajność i pamięć.** Miniatury ładują się równolegle. Blob URL-e są zwalniane po zamknięciu okna i po przerysowaniu codeblocku (`MarkdownRenderChild`).
- **`handlebarParse`.** `$` w wartości wstawiany dosłownie.

### Sprzątanie (`c0da57d`)

- Usunięte nieużywane ustawienia: `thumbnailWidth/Height`, `location*`, `convertPastedLink`, `getDateFrom*`, `showPhotos*`, `defaultToDailyPhotos`, enum `GetDateFromOptions`. Stare klucze w `data.json` są ignorowane.
- Usunięte pliki: `src/oauth.ts`, `src/suggesters/`, codeblock `photos` (Google), zmienne szablonu `google_*`, klasa `Renderer` i nieużywane metody.
- Usunięte zależności `@popperjs/core` i `litepicker`. `main.js` zmalał z 96 KB do 23 KB.
- Nowe helpery w `renderer.ts`: `groupByYear`, `yearLabel`, `linkMarkdown`.

### Okno podglądu (`31b1bf0`)

- Kliknięcie zdjęcia w codeblocku `immichMemories` otwiera `PhotoPreviewModal`: duży podgląd (`size=preview`, ok. 500 KB JPEG) tylko w pamięci, bez zapisu do vaulta, plus przycisk „Otwórz w Immich” (przeglądarka). Wcześniej kliknięcie wstawiało link w miejscu kursora.
- Powód: autor nie chce pobierać zdjęć do vaulta, chce je oglądać z Immich.
- Style w `styles.css` (`.immich-preview-*`).

## Weryfikacja

- `npm run build` przechodzi.
- Test logiki dat (`takenAt`, `convertImmichAsset`, `getNoteDate`) przeszedł. Był jednorazowy, w scratchpadzie, i nie jest w repo, bo projekt nie ma infrastruktury testów.
- Na serwerze autora sprawdzone `curl`: `/api/memories`, format `localDateTime`, `thumbnail?size=preview` (200). Autor potwierdził, że działa `immich.bobiko.pl/photos/<id>`.
- **Niesprawdzone w Obsidianie:** wygląd okna podglądu, przycisk otwierający przeglądarkę (`window.open`), fallback poza domem po zmianach.
- `npm run lint` zgłasza 33 błędy stylu (`space-before-function-paren`), które były wcześniej. Nie poprawiane.

## Do zrobienia

1. Autor testuje w Obsidianie: codeblock, podgląd, „Otwórz w Immich”, komenda „Insert Immich Photo”, działanie poza domem.
2. Po pozytywnym teście: merge `fix/review-findings` do `main`.
3. Opcjonalnie:
   - usunąć `MIGRATION_SUMMARY.md` i `.github/ISSUE_TEMPLATE/new-issue.md` (pozostałości po upstreamie),
   - poprawić `versions.json` (brak `1.0.0`),
   - zaktualizować `IMMICH_FORK.md` (wspomina nieużywany już `/api/search/metadata`),
   - `npm run lint:fix`,
   - przewijanie strzałkami w oknie podglądu,
   - wyciąć publiczne elementy README (badge, Releasing), bo projekt jest prywatny.

## Uwagi

- `downloadImages` w `data.json` autora ma wartość `null`, co działa jak wyłączone (tylko linki). To zgodne z jego preferencją.
- Ustawienia autora: lokalny `http://192.168.8.142:2283`, zdalny `https://immich.bobiko.pl`, `preferLocal: true`.
