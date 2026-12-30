# Odbiór regresji przepływu pracy z rolką

Zakres wydania opisuje changelog
[`0.4.0-beta`](../../CHANGELOG.md#040-beta---2026-12-30). Przypadki
automatyczne i sposób weryfikacji paczek opisuje [Development](../DEVELOPMENT.md).
Lokalnie przeszły lint, kontrola wersji, tokenów i zasobów desktopowych oraz
kompilacja webu, desktopu i Storybooka.

## Otwarte przed wydaniem

- Sprawdzić nowy zestaw jednostkowy i E2E Chromium na produkcyjnym buildzie.
  Obejrzeć podgląd wygenerowanego TIFF z CR3 w raporcie eksportu.
- Przejrzeć sześć kompozycji Chromium na macOS, 1440 × 900. Zatwierdzić
  referencje według [Visual regression](../UI_VISUAL_TESTS.md).
- W gotowych paczkach macOS, Windows i Linux oraz w buildzie webowym przejść
  od utworzenia rolki do zapisania, zamknięcia i ponownego otwarcia. Użyć
  prawdziwych RAW-ów z jednego ustawienia skanowania oraz osobnego skanu
  nienaświetlonej bazy. Zmienić kadr jednej klatki i sprawdzić, czy poprawka
  wróciła po otwarciu, a TIFF i ZIP zawierają rozwinięte pozytywy.
- Porównać przebieg weryfikacji z wynikiem pomiarów sprzed zmiany aplikacji.
  Historyczny przebieg E2E z buildem webowym trwał 39,7 s na macOS z jednym
  workerem Chromium. Scenariusz dwóch CR3 obejmujący eksport TIFF i ZIP
  trwał 27,5 s. Ocena wydajności obecnego przebiegu jest otwarta.

Testy automatyczne uruchamia się na wyraźne polecenie. Przy zamknięciu
odbioru przenieść trwałe zasady do dokumentacji weryfikacji.
