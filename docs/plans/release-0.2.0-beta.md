# FrameLab 0.2.0-beta

Stan: lokalne przygotowanie wydania zakończone · 2026-12-08.
Baza wydania to `v0.1.2-beta`. Kandydat obejmuje kod do `873d4f8`
oraz manifesty i changelog wydania. Wersja `0.2.0-beta` wynika z dodania
korekcji winiety, przełączników modułów i porównania RAW z osadzonym podglądem.
Pełny odbiór gotowych paczek i builda webowego pozostaje otwarty.

## Zakres

- Korekcja winiety z ręcznie ustawianym obrysem, prowadnicami i podglądem.
- Przełączniki modułów zapisujące stan klatki, rozszerzone kopiowanie ustawień
  i wspólny pipeline podglądu, miniatur i eksportu.
- Szybki osadzony podgląd RAW z automatycznym dopasowaniem jasności, kontrastu
  i koloru, ręcznym Baseline Exposure i przeciąganym porównaniem. Wydanie
  obejmuje obsługę pionowych RAW-ów i poprawki importu w webie.
- Przeliczanie próbek i obszarów analizy z zapisanych współrzędnych.
  Starsze pliki `.framelab` bez ustawienia dopasowania JPEG otwierają się
  z dopasowaniem wyłączonym. Próbki bez współrzędnych wracają do Auto.
  Starsze wersje aplikacji mogą odrzucić nowe pola edycji.

## Kryteria odbioru

Wyniki należy przypisać do konkretnego buildu webowego i gotowych paczek
macOS ARM64, Windows x64 i Linux x64. Publikację uruchamia tag
`v0.2.0-beta` przez [Desktop release](../../.github/workflows/desktop-release.yml).
Status workflow nie jest monitorowany w ramach tego wydania.

| Kryterium                            | Sprawdzenie                                                                                                                                                                   |
| ------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| AC-01 Import i porównanie RAW        | Pionowy CR3 i Sony ARW z osadzonym podglądem oraz DNG bez podglądu. Sprawdzić orientację, proporcje, widoczność kontrolek, przeciąganie i zamykanie porównania.               |
| AC-02 Podgląd, zapis i eksport       | Zmienić dopasowanie i Baseline Exposure, porównać pierwszy render, pełny detal i eksport. Otworzyć nowy oraz starszy `.framelab`; sprawdzić próbki i stan dopasowania.        |
| AC-03 Moduły, kopiowanie i geometria | Wkleić wybrane ustawienia, sprawdzić przełączniki i Undo. Porównać winietę w podglądzie oraz eksporcie po obrocie i kadrowaniu.                                               |
| AC-04 Zawartość gotowych paczek      | Sprawdzić odczyt osadzonego JPG w zainstalowanych aplikacjach, także w Windows Portable bez osobnego runtime. W webie sprawdzić JPG i PNG oraz RAW przez HTTPS lub localhost. |

## Stan weryfikacji

Dla wersji `0.2.0-beta` przeszły kontrola manifestów i changeloga, build webowy
oraz kompilacja desktopu. Użytkownik
potwierdził ostatnią poprawkę na webie i desktopie. Potwierdzono ekstrakcję
podglądu z przykładowego ARW natywnym LibRaw na macOS i obecność
`simple_dcraw.exe` w przypiętym archiwum Windows. AC-01–AC-04 nadal wymagają
pełnego odbioru na docelowych artefaktach. Obecny smoke test paczek używa DNG
bez osadzonego podglądu, dlatego nie zastępuje otwarcia CR3 i ARW.
