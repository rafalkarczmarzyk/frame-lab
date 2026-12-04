# FrameLab 0.1.1-beta

Stan: przygotowane do publikacji · baza `v0.1.0-beta` · 2026-12-04.

## Zakres

- Desktop sprawdza GitHub Releases przy starcie i informuje o dostępnej wersji.
  Powiadomienie otwiera stronę pobierania. Ustawienie jest domyślnie włączone
  i można je wyłączyć w **Settings → On startup**. Zapisane ustawienia są respektowane.
- Menu aplikacji pozwala sprawdzić aktualizacje ręcznie, również po wyłączeniu
  sprawdzania przy starcie.
- Workflow automatycznie ponawia potwierdzone awarie alokacji runnera. Ręczny
  build tworzy paczki, a osobny workflow odzyskuje draft z gotowych artefaktów.
  Testy jednostkowe są warunkiem budowania wydania.
- GitHub Actions publikuje kompletne wydanie jako **Latest**, z zachowaniem
  sufiksu `-beta` w tytule i tagu.
- Weryfikacja obejmuje aktualne testy importu zdjęć, rolki i publikacji.
  Formaty zapisanych edycji i presetów pozostają bez zmian.

## Kryteria wydania

| AC    | Oczekiwane zachowanie                                                                              | Weryfikacja                                                                                  |
| ----- | -------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| AC-01 | Nowa wersja pokazuje powiadomienie przy starcie.                                                   | Kontrolowany feed Atom z nowszą wersją i otwarcie strony wydania.                            |
| AC-02 | Bieżąca wersja, wyłączona opcja i awaria sieci pozwalają normalnie pracować.                       | Kontrolowany start desktopu w każdym z tych stanów.                                          |
| AC-03 | GitHub pokazuje 0.1.1-beta jako Latest.                                                            | DMG, EXE, AppImage, źródła i SHA256SUMS po publikacji taga `v0.1.1-beta`.                    |
| AC-04 | Menu sprawdza aktualizacje niezależnie od ustawienia startu.                                       | Ręczne sprawdzenie z wyłączoną opcją, także gdy wersja jest aktualna lub połączenie zawodzi. |
| AC-05 | Ręczny build tworzy paczki bez publikacji, a test jednostkowy blokuje build wydania w razie błędu. | Weryfikacja przebiegów GitHub Actions.                                                       |
| AC-06 | Awaria runnera ponawia tylko nieudane zadania. Gotowe paczki można odzyskać w drafcie.             | Kontrola konfiguracji i weryfikacja obu ścieżek w GitHub Actions.                            |

## Kolejność

1. Manifesty i wpisy wydania są przygotowane na 0.1.1-beta.
2. Po wypchnięciu taga GitHub Actions weryfikuje testy jednostkowe, trzy
   paczki i archiwum źródeł. W razie awarii przed publikacją zachować numer
   0.1.1-beta.
3. Po publikacji sprawdzić link Releases/latest, komplet paczek i zachowanie
   checkera z kontrolowanym feedem. Build 0.1.0-beta nie wywołuje checkera
   przy starcie.

Przeszły kompilacja desktopu, lint, kontrola wersji i tokenów oraz parsowanie YAML.
Testy startu, ręcznego sprawdzania i przebiegi GitHub Actions dla tego wydania
pozostają otwarte.
