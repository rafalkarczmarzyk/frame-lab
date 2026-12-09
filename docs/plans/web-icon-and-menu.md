# Ikona webowa i zgodność menu FrameLab

Stan: wdrożone lokalnie · 2026-12-09 · `codex/web-icon-and-menu`.
Użytkownik zlecił przejście przez wszystkie etapy bez odbiorów pośrednich.

## Zakres i zgodność

- Web korzysta z istniejącego logo FrameLab w formatach ICO i PNG. Przeglądarka otrzymuje faviconę, a Wiadomości mogą odczytać ikonę Apple z metadanych.
- Emulsion jest domyślny bez zapisanej preferencji. Webowe Appearance stosuje tę samą preferencję co Settings i odzwierciedla bieżący wybór.
- Wspólne polecenia są pogrupowane według menu desktopowego. Web zapamiętuje widoczność rolki, pobiera plik przez Export edits… i zamyka otwartą rolkę przez Close.
- Open Recent przechowuje do dziesięciu otwartych plików w pamięci karty, bez kopiowania ich do trwałej pamięci przeglądarki. Check for Updates… sprawdza aktualny build witryny. Window udostępnia pełny ekran, gdy przeglądarka go obsługuje. Schowek dla pól tekstowych zależy od uprawnień przeglądarki. Ukrywanie, minimalizowanie i zamykanie okien systemowych pozostają funkcjami desktopu.
- Formaty plików edycji i presetów pozostają zgodne. Bieżąca wersja to 0.2.0-beta. Nowe polecenia webowe uzasadniają prognozę 0.3.0-beta przy wydaniu, zależnie od całego zakresu wydania.

## Kryteria i wynik

| AC    | Zachowanie                                                                                                | Wynik                                                                                             |
| ----- | --------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| AC-01 | Karta przeglądarki i świeży podgląd linku w Wiadomościach pokazują logo FrameLab.                         | Build zawiera poprawne pliki i metadane. Podgląd w Wiadomościach wymaga sprawdzenia po wdrożeniu. |
| AC-02 | Appearance wskazuje aktywny motyw, synchronizuje go z Settings i przywraca po odświeżeniu.                | Wdrożone. Pozostaje ręczne sprawdzenie interakcji.                                                |
| AC-03 | Układ wspólnych poleceń odpowiada desktopowi, a widoczność rolki zachowuje się po odświeżeniu.            | Wdrożone. Pozostaje ręczne porównanie dostępności, klawiatury i małej szerokości.                 |
| AC-04 | Działają przeglądarkowe odpowiedniki sprawdzenia aktualizacji, ostatnich zdjęć, schowka i pełnego ekranu. | Wdrożone. Pozostaje ręczne sprawdzenie uprawnień i zachowania w przeglądarkach.                   |
| AC-05 | Emulsion jest domyślny na desktopie i webie. Zapisane motywy są przywracane.                              | Wspólna wartość domyślna. Pozostaje ręczne sprawdzenie nowego i istniejącego profilu.             |

## Przekazanie

Lokalny build webowy 0.2.0-beta przeszedł kompilację i weryfikację plików ikon.
Kompilacja desktopu, build Storybooka i lint przeszły. Testy automatyczne
nie były zlecane. Weryfikacja gotowych paczek pozostaje poza tym etapem.
