# Odwracanie kolorowych negatywów

Stan: suwak i układ panelu wdrożone · 2026-12-02.
Suwak Reference Exponent ma zakres 0,50–5,00. Pole liczbowe
przyjmuje wartości do 12,00. Krok wynosi 0,05, a wartość domyślna to 1,00.
Rozszerzony zakres czeka na ocenę na klatkach użytkownika. Sidebar
prowadzi kolejno przez Inversion, Color i Tone. Otwarte pozostają porównanie zielonego zafarbu
i kontrastu w Auto, ocena próbkowania dwupunktowego oraz porównanie
regulacji kotwicy z istniejącymi suwakami.

## Diagnoza i zakres

FrameLab szacuje bazę jako 99. percentyl każdego kanału we wnętrzu
klatki. To mogą być wartości z różnych pikseli sceny. Odwrócenie używa
stałych wykładników RGB, a domyślna krzywa kompresuje jasne wartości
każdego kanału osobno. Estymacja bazy, proporcje wykładników i krzywa to
osobne hipotezy do sprawdzenia dla zieleni i małego kontrastu.

[Film Negative w RawTherapee 5.13](https://github.com/RawTherapee/RawTherapee/blob/5.13/rtengine/filmnegativeproc.cc)
też stosuje potęgę per kanał. Ustala poziom wyjścia względem referencyjnego
RGB, a wykładniki czerwieni i błękitu wiąże z wykładnikiem zieleni.
Domyślną referencję szacuje z median kanałów. Dwie neutralne próbki
o różnej jasności pozwalają wyznaczyć proporcje wykładników, a próbka
balansu ustala wygląd jednego poziomu. Klatka ze świadomą dominantą
oświetlenia służy do sprawdzenia, czy Auto nie gasi koloru sceny.
[Kontrolki RawTherapee](https://github.com/RawTherapee/RawTherapee/blob/5.13/rtdata/languages/default).

## Etapy do uzgodnienia

1. **Porównanie.** Użyć klatek użytkownika, w tym dostępnych par
   IMG_4040 i IMG_4041 opisanych w [planie procesu](color-negative-process.md).
   Zgodny kadr, orientacja i profil wyjściowy. Porównać Auto z obecnego
   FrameLaba, warianty na identycznych liniowych pikselach i pozytyw z
   RawTherapee. Użyć pliku PP3, jeśli jest dostępny. Porównanie różnych
   dekoderów i profili traktować osobno. Sprawdzić neutralne obszary w
   cieniach i półtonach, skórę, clipping oraz detale w światłach. Zanotować
   czas do pierwszego pozytywu i czas/liczbę ruchów do akceptowalnego efektu.
2. **Prototyp konwersji.** Osobno sprawdzić kotwicę RGB opartą o mediany,
   dopasowanie względnych wykładników z dwóch neutralnych pól oraz
   wspólne mapowanie jasności z łagodną kompresją świateł. Użytkownik
   wskazał **Reference Exponent** jako szczególnie skuteczny w RawTherapee.
   Prototyp ma zmieniać wspólny wykładnik odwracania przy zachowaniu
   proporcji wykładników RGB i poziomu wyjściowego punktu odniesienia
   przed mapowaniem tonalnym. Wyższa wartość powinna zwiększać kontrast
   wokół tego punktu. Zakres i wartość domyślną dobrać na klatkach
   testowych. Porównać wpływ każdej zmiany, także przy Color i Tone na
   wartościach domyślnych. Sprawdzić, czy zielony zafarb jest stały,
   czy zmienia się między cieniami a światłami. Przy słabej próbce zachować
   ostatnie poprawne ustawienia i pokazać komunikat. Kalibracja rolki
   próbką maski pozostaje [odłożona](../NICE_TO_HAVE.md#kalibracja-rolki).
3. **Sidebar i integracja po odbiorze prototypu.** Trzy sąsiadujące
   sekcje z istniejącego SidebarSection. **Inversion** zawiera tryb Auto,
   Negative / Positive oraz widoczny suwak **Reference Exponent** z
   resetem do domyślnej wartości dla klatki. Jeśli prototyp potwierdzi
   skuteczność dwóch próbek, dodać akcję Pick neutral spots.
   **Color** zawiera Temperature, Tint, Saturation oraz dotychczasowe
   Pick neutral dla korekty pozytywu. **Tone** zawiera Exposure, Contrast,
   Highlights, Shadows, Whites i Blacks. Sekcje nie wymagają przechodzenia
   przez kreator. Korekty Color i Tone nie uruchamiają ponownej estymacji
   parametrów odwrócenia. Współrzędne próbek muszą uwzględniać kadr i orientację.

### Poziom wyjścia i balans

Użytkownik wskazał **Output Level** i **Cool/Warm** jako przydatne
przy wyrównywaniu klatek. W prototypie porównać zmianę poziomu
kotwicy przed mapowaniem tonalnym z **Exposure** oraz zmianę balansu
kotwicy z **Temperature**. Sprawdzić podgląd przy różnych wartościach
Reference Exponent, dopasowując jasność półtonów albo balans neutralnego
pola. Ocenić też światła, cienie i pozostałe kolory.

Proponowany punkt wyjścia dla interfejsu to jeden widoczny suwak na cel:
**Exposure** w Tone i **Temperature** w Color. Dodatkowy suwak w
Inversion ma sens, jeśli próba wykaże, że regulacja kotwicy daje
praktycznie odmienny rezultat potrzebny przy odwracaniu. Samą kotwicę
silnik może ustalać w Auto lub przy próbkowaniu.

## Kryteria i wynik

| AC    | Oczekiwane zachowanie                                                                                                                                                    | Weryfikacja                                                                                                                                      | Wynik                                                                         |
| ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------- |
| AC-01 | Na zgłoszonych klatkach mniej zieleni w neutralnych partiach i czytelniejsza separacja tonów przy zachowaniu detalu i zamierzonego światła                               | Porównanie A/B i ręczny odbiór użytkownika, zapis czasów i liczby korekt                                                                         | Niewykonane                                                                   |
| AC-02 | Dwie poprawne próbki o różnej jasności pozwalają skorygować neutralność w dwóch zakresach. Zbyt podobne lub sklipowane próbki nie psują ustawień. Auto działa bez próbek | Test silnika na danych kontrolnych i odbiór na negatywach z marginesem i bez                                                                     | Niewykonane                                                                   |
| AC-03 | Inversion → Color → Tone jest czytelne i działa po zmianie klatki                                                                                                        | Istniejąca kompozycja Storybooka, sześć scen wizualnych oraz test importu i nawigacji                                                            | Chromium e2e przeszedł. Brak wzorców wizualnych macOS                         |
| AC-04 | Szybki podgląd, dokładny podgląd i TIFF używają tych samych parametrów kalibracji, także przy eksporcie rolki. Ustawienia są przypisane do klatki                        | Porównanie tego samego kadru, próbki po obrocie i odbiciu, CR3 na macOS oraz JPEG/PNG w Chromium. Testy desktopowe i przeglądarkowe kolejno      | Niewykonane                                                                   |
| AC-05 | Reference Exponent zmienia kontrast odwrócenia wokół punktu odniesienia i daje się zresetować per klatka                                                                 | Test niezmienności kotwicy przed mapowaniem tonalnym. Ręczne porównanie zieleni, kontrastu i detalu podczas ruchu suwaka na klatkach użytkownika | Test jednostkowy i Chromium e2e przeszły. Użytkownik potwierdził efekt suwaka |

## Zgodność i wersja

Wspólny silnik i sidebar dla desktopu i webu. CR3 na desktopie oraz
JPEG/PNG w istniejących ścieżkach importu. Parametry odwrócenia w modelu
sesji per klatka, dla braku parametrów domyślnie Auto. Format presetów
i ustawień aplikacji poza zakresem. Zmiana Auto może zmienić wygląd
ponownie importowanych skanów. Obecna wersja to 0.0.1-alpha. Prognoza
0.1.0-alpha dla wydania obejmującego kalibrację dwupunktową. Jeżeli
zakres ograniczy się do ulepszenia Auto i ułożenia panelu, prognoza
0.0.2-alpha. Etapy implementacji do odbioru osobno.
