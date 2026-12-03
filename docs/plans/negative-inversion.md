# Odwracanie kolorowych negatywów

Stan: funkcja przyjęta do scalenia. Otwarte pomiary i kontrole opisano poniżej. Obecny edytor ma już
Reference Exponent, próbkę maski filmu oraz korekty Color, Tone i Color by tone.
Suwak Reference Exponent ma zakres 0,50–5,00. Pole liczbowe
przyjmuje wartości do 12,00. Krok wynosi 0,05, a wartość domyślna to 1,00.

## Cel i zakres

Dodać Red Ratio i Blue Ratio do Inversion oraz akcję Pick neutral spots.
Obie metody dostrajają inwersję pojedynczej klatki. Color by tone pozostaje
ręczną korektą cieni i świateł na pozytywie. Dotychczasowa pipeta Color służy
do balansu z jednego pola, a Pick film base nadal próbkuje nienaświetloną maskę.

Auto szacuje bazę z 99. percentyla każdego kanału i używa stałych proporcji
wykładników RGB. Domyślne wartości nowych kontrolek mają odtwarzać ten wynik.
Plan obejmuje JPEG i PNG w webie i na desktopie oraz CR3 na macOS.
Kalibracja rolki pozostaje [odłożona](../NICE_TO_HAVE.md#kalibracja-rolki).
Analyze crop, regulowany margines analizy, Output Level i Cool/Warm to
osobne kandydatury do oceny po wdrożeniu tej funkcji.

[Film Negative w RawTherapee 5.13](https://github.com/RawTherapee/RawTherapee/blob/5.13/rtengine/filmnegativeproc.cc)
też stosuje potęgę per kanał. Ustala poziom wyjścia względem referencyjnego
RGB, a wykładniki czerwieni i błękitu wiąże z wykładnikiem zieleni.
Domyślną referencję szacuje z median kanałów. Dwie neutralne próbki
o różnej jasności pozwalają wyznaczyć proporcje wykładników, a próbka
balansu ustala wygląd jednego poziomu. Klatka ze świadomą dominantą
oświetlenia służy do sprawdzenia, czy Auto nie gasi koloru sceny.
[Kontrolki RawTherapee](https://github.com/RawTherapee/RawTherapee/blob/5.13/rtdata/languages/default).

## 1. Prototyp silnika i porównanie obrazów

- Zdefiniować Red Ratio i Blue Ratio jako mnożniki obecnych proporcji
  wykładników względem zieleni. Wartość 1,00 odtwarza dotychczasowe
  krzywe. Reference Exponent nadal reguluje wspólny wykładnik. Zakres
  suwaków i walidacji presetów to 0,25–4,00 z krokiem 0,01 w edytorze.
  Zakres jest wstępny i wymaga sprawdzenia na referencjach.
- Próbkować małe pola z liniowego RGB, w przestrzeni używanej przez inwersję.
  Użyć odpornych statystyk obszaru i odrzucać próbki z niewystarczającą liczbą
  poprawnych pikseli, clippingiem, zbyt małą separacją tonalną lub wynikiem
  poza zakresem. Kolejność rozpoznać po przewidywanej jasności pozytywu.
- Dopasować względną zmianę odpowiedzi R/G i B/G między próbkami na
  faktycznej krzywej FrameLab. Samo ratio wyrównuje zmianę dominanty wraz
  z jasnością. Do ustawienia bezwzględnego balansu obu pól potrzebna jest
  również kotwica RGB. Zweryfikować model z korektą wzmocnień R i B w torze
  inwersji, z zielenią jako odniesieniem i z zachowaniem rozróżnienia
  jasności. Zapisać rozwiązane parametry i sprawdzić, czy rzeczywiście
  ograniczają błąd neutralności po renderze. Zachować maskę filmu jako
  osobny parametr.
- Porównać obecne Auto, ręczne ratio i kalibrację dwupunktową na
  [IMG_4040 i IMG_4041](color-negative-process.md#klatki-odniesienia),
  o ile lokalne źródła są dostępne, oraz na klatce z wiarygodnymi neutralnymi
  polami i klatce z zamierzoną dominantą. Porównać ten sam kadr i przestrzeń
  wyjściową. Zmierzyć różnicę między kanałami na neutralnych polach, obejrzeć
  skórę, cienie i światła, zanotować czas i liczbę korekt.
- Odbiór etapu obejmuje obrazy A/B oraz decyzję o zakresie suwaków i sposobie
  zakotwiczenia balansu przed integracją z edytorem.

## 2. Integracja edytora, historii i eksportu

- W Inversion użyć istniejącego SidebarSection i Slider z polem liczbowym.
  Pick neutral spots rozpoczyna dwa kliknięcia na pozytywie. Komunikaty
  prowadzą przez ciemniejsze i jaśniejsze neutralne pole, z akceptacją
  odwrotnej kolejności. Pokazać pierwszą próbkę, umożliwić ponowienie drugiej
  i anulowanie przez Escape. W trybie None akcja jest niedostępna.
- Przeliczać kliknięcia na współrzędne źródła, uwzględniając zoom, przesunięcie,
  obrót, odbicie, kadr i prostowanie. Próbki pobrać z tego samego bufora
  w workerze. Związać żądanie z klatką i stanem kalibracji, odrzucić spóźniony
  wynik po anulowaniu, zmianie klatki lub zmianie ustawień wpływających na próbkę.
- Udane próbkowanie zapisuje ratio i kotwicę jednym krokiem undo/redo.
  Każdy gest suwaka korzysta z istniejącego grupowania historii. Reset
  Inversion przywraca domyślny wykładnik, ratio i kotwicę. Ponowne próbkowanie
  zastępuje wcześniejszy wynik. Zmiana maski czyści kotwicę z próbek.
- Przenosić ratio przez kopiowanie ustawień i presety. Kotwicę wyliczoną
  z pikseli trzymać w sesji klatki, wraz z historią. Przy zastosowaniu
  presetu zawierającego ustawienia inwersji usunąć wcześniejszą kotwicę.
  Starsze presety odczytywać z ratio 1,00. Rozszerzenie schematu jest
  addytywne. Starszy ścisły parser może odrzucić plik z nowymi polami.
- Używać tych samych zatwierdzonych ratio i kotwicy w podglądzie roboczym,
  detalu CR3 oraz w eksporcie klatki i ZIP. Podpiąć aktualizację pod
  istniejące odświeżanie pozytywu, histogramu i miniatury. Zmierzyć osobno
  wpływ ponownego wyliczania punktów tonalnych przy zmianie rozdzielczości.
  Dla skalibrowanej klatki podgląd i eksport używają tej samej bazy,
  punktu odniesienia, czerni i bieli ustalonych przy próbkowaniu.

## 3. Weryfikacja i odbiór

| AC | Kryterium | Weryfikacja |
| --- | --- | --- |
| AC-01 | Domyślne ratio zachowują dzisiejszy Auto. Oba suwaki dają przewidywalną zmianę kanału, a Reference Exponent i Color by tone działają nadal. | Porównanie buforów przy ustawieniach domyślnych i ręczne A/B na klatkach. |
| AC-02 | Dwie poprawne próbki zmniejszają dominantę na obu polach. Odwrotna kolejność daje ten sam wynik, a błędne pary pozostawiają edycję bez zmian. | Dane kontrolne i ręczny odbiór na neutralnych polach, skórze i scenie z zamierzonym zafarbem. |
| AC-03 | Kliknięcia trafiają w ten sam obszar źródła po zoomie, kadrowaniu, prostowaniu, obrocie i odbiciu. Escape i zmiana klatki anulują pobieranie. | Scenariusz interakcji na desktopie i w webie. |
| AC-04 | Dwa kliknięcia tworzą jeden krok undo. Reset, redo, zmiana klatki, kopiowanie i presety stosują ustalone zasady. | Scenariusze historii oraz odczytu i zapisu presetów. |
| AC-05 | Podgląd, detal CR3 i eksport klatki oraz ZIP zachowują ustaloną kalibrację. None pokazuje i eksportuje skan. | Porównanie tego samego obszaru w aplikacji i wyeksportowanym obrazie. |
| AC-06 | Nowe kontrolki mieszczą się w istniejącym sidebarze i działają klawiaturą. | Storybook i istniejąca kompozycja wizualna. |

Kontrola typów, build web, kompilacja desktopu i lint zmienionych plików
przeszły. Porównanie A/B i ręczna weryfikacja AC-01–AC-06 pozostają otwarte.
Pary CR3/TIFF z RawTherapee nie były dostępne w sprawdzonych katalogach.
Testów automatycznych nie uruchamiano. Użytkownik zlecił przejście przez
wszystkie etapy z commitami po etapach i odbiór na końcu.

Wcześniejszy odbiór Reference Exponent potwierdził zmianę krzywej. Test
jednostkowy i Chromium e2e przeszły dla tamtej zmiany. Odbiór rozszerzonego
zakresu numerycznego, zgodności podglądu z TIFF-em CR3 i wzorce wizualne
macOS pozostawały otwarte.

## Wersja i dostarczenie

Baza manifestów to 0.0.1-alpha. Prognoza wydania z kalibracją dwupunktową
to 0.1.0-alpha po uwzględnieniu pozostałych zmian Unreleased. Zmiany opisano pod Unreleased.
