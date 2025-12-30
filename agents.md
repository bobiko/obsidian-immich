# Agenci: opis integracji Immich × Obsidian

Ten dokument w języku polskim opisuje, czym jest wtyczka **Immich for Obsidian**, jakie ma możliwości oraz jak z niej korzystać. Materiał można wykorzystać jako skróconą ściągę dla osób (lub agentów automatyzujących działania), które potrzebują wstępnej wiedzy o projekcie bez zagłębiania się w kod.

## Co robi ta wtyczka

-   Wstawia zdjęcia z własnego serwera Immich bezpośrednio do notatek w Obsidianie.
-   Zapewnia automatyczny fallback: najpierw próbuje URL lokalny, a gdy jest niedostępny, używa zdalnego.
-   Używa uwierzytelniania kluczem API (nagłówek `x-api-key`); nie wymaga OAuth.
-   Grupuje zdjęcia według roku, aby pokazać „wspomnienia” z tej samej daty w różnych latach.
-   Pozwala pobierać pliki lokalnie albo wstawiać linki bez pobierania.
-   Automatycznie wykrywa datę z front matter notatki (kolejno: `title`, `created`, `date`).

## Szybki start

1. W Immich utwórz klucz API (Profil → API Keys).
2. W Obsidianie przejdź do Ustawień → Wtyczki społecznościowe → Immich i wprowadź:
    - Lokalny URL (np. `http://192.168.1.10:2283`)
    - Zdalny URL (np. `https://photos.example.com`)
    - Klucz API
    - Preferuj URL lokalny (przełącznik)
3. Włącz tryb pobierania, jeśli chcesz zapisywać pliki w vault; pozostaw wyłączony, jeśli wystarczą linki do Immich.
4. Użyj komendy „Insert Immich Photo”, aby wstawić zdjęcie z widoku modalnego.

## Główne funkcje i zachowanie

-   **Wspomnienia dzienne**: modal otwiera zdjęcia z daty wykrytej w front matter; układ pogrupowany rocznikami.
-   **Codeblock `immichMemories`**: wstaw do notatki, aby osadzić galerię wspomnień dla daty z front matter:

    ````markdown
    ```immichMemories

    ```
    ````

-   **Download vs. link**: przełącznik w ustawieniach decyduje, czy pliki są pobierane do folderu załączników Obsidiana, czy wstawiane jako odnośniki do Immich.
-   **Fallback URL**: jeśli lokalny adres nie odpowiada, żądania przechodzą na adres zdalny bez ingerencji użytkownika.

## Najważniejsze endpointy Immich używane przez wtyczkę

-   `GET /api/memories?for=YYYY-MM-DD` – lista wspomnień dla wskazanej daty.
-   `POST /api/search/metadata` – wyszukiwanie metadanych zasobów (np. po dacie).
-   `GET /api/assets/{id}/thumbnail` – miniatura zdjęcia.
-   `GET /api/assets/{id}/original` – oryginalny plik (do pobierania lub linkowania).

## Pliki, które warto znać (kod źródłowy)

-   [src/main.ts](src/main.ts) – rejestracja komend i inicjalizacja wtyczki w Obsidianie.
-   [src/photosApi.ts](src/photosApi.ts) – logika wywołań API Immich i fallback URL.
-   [src/photoModal.ts](src/photoModal.ts) – modal wyboru zdjęć i obsługa wspomnień.
-   [src/settings.ts](src/settings.ts) – definicje ustawień (URL, klucz API, pobieranie).
-   [src/codeblockProcessor.ts](src/codeblockProcessor.ts) – obsługa codeblocka `immichMemories`.

## Bezpieczeństwo i dobre praktyki

-   Traktuj klucz API jak dane wrażliwe; nie commituj go do repozytorium.
-   Jeśli używasz URL zdalnego, stosuj HTTPS i unikalny klucz o ograniczonych uprawnieniach.
-   Przy pobieraniu plików upewnij się, że folder załączników ma wystarczające miejsce i kopie zapasowe.

## Typowe problemy i jak je diagnozować

-   **Brak miniatur lub timeout**: sprawdź dostępność lokalnego URL; jeśli jest poza siecią, upewnij się, że zdalny URL działa i certyfikat SSL jest poprawny.
-   **Błąd autoryzacji**: zweryfikuj nagłówek `x-api-key` i czy klucz nie wygasł/nie został usunięty.
-   **Brak daty w widoku wspomnień**: dodaj do front matter `created`, `date` lub dopasuj `title` do wzorca daty.
-   **Pobieranie nie zapisuje plików**: sprawdź, czy w Obsidianie ustawiono folder załączników i masz prawa zapisu w vault.

## Gdzie znaleźć więcej informacji

-   Dokumentacja użytkownika: [README.md](README.md)
-   Szczegóły zmian w forku Immich: [IMMICH_FORK.md](IMMICH_FORK.md)
-   Podsumowanie migracji (historyczne, Google Photos → Picker): [MIGRATION_SUMMARY.md](MIGRATION_SUMMARY.md)

> Jeśli tworzysz automaty lub agentów, którzy mają działać na repozytorium, punktami startowymi do zrozumienia logiki są pliki wymienione w sekcji „Pliki, które warto znać”.
