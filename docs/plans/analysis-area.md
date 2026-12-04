# Obszar automatycznej analizy negatywu

Stan: wdrożone i zaakceptowane do scalenia. Po otwarciu edycji widoczny
jest jeden obrys. Przerywany obrys pojawia się po zmianie szkicu i pokazuje
obszar używany przez bieżącą kalibrację. Otwarte pozostaje porównanie
podglądu z eksportem TIFF na CR3.

## Zachowanie

- Auto działa od pierwszego otwarcia klatki według dotychczasowych zasad.
  Domyślny obszar to wnętrze skanu po odjęciu 5% z każdej krawędzi,
  z obecnym zaokrągleniem do pikseli i selekcją próbek. Brak ręcznego
  obszaru zachowuje dotychczasowy wynik.
- **Analysis area** w **Inversion** otwiera pełny skan z obrysem obszaru
  aktualnie używanego do analizy. Gdy szkic różni się od zatwierdzonego
  obszaru, przerywany obrys wskazuje obszar, na którym opiera się bieżąca
  kalibracja. Dotyczy to zarówno domyślnego, jak i własnego obszaru.
- Użyj uchwytów **Crop** do przesuwania, zmiany rozmiaru i obracania
  prostokąta. Przy otwarciu widoczny jest cały skan. Po zamknięciu wróć
  do poprzedniego widoku klatki. Zmiany w trakcie edycji dotyczą obrysu.
  **Apply** zatwierdza obszar i przelicza Auto w jednym kroku cofania.
  **Cancel** lub Escape porzucają szkic. **Reset to default** przywraca
  obrys domyślny w szkicu, a **Apply** zatwierdza reset.
- Obszar analizy i kadr wyjściowy są niezależnymi ustawieniami klatki.
  Zmiana kadru, prostowania, zoomu lub położenia widoku nie zmienia próbek.
  Po obrocie lub odbiciu klatki obrys nadal wskazuje te same piksele.
  Operacje na obszarze nie zmieniają geometrii podglądu pozytywu i eksportu.
- Własny obszar służy do estymacji bazy w trybie Auto oraz do pomiaru
  punktów tonalnych. Ręczna próbka **Film base** zachowuje pierwszeństwo
  i może leżeć poza obszarem. Zatwierdzenie zmiany obszaru przelicza zapisane
  punkty **Pick neutral spots** z użyciem nowej analizy. Jeśli próbki nie
  nadają się do ponownej kalibracji, edytor zatwierdza obszar, zachowuje
  **Red Ratio** i **Blue Ratio** oraz prosi o ponowne próbkowanie. Całość
  można cofnąć.
- Ustawienie jest lokalne dla klatki w bieżącej sesji. Zakres obejmuje JPEG
  i PNG na webie i desktopie oraz CR3 na macOS, bez zmian formatu presetów,
  kopiowania ustawień koloru, wyboru obszaru dla całej rolki i automatycznego
  wykrywania granic klatki. W trybie **None** kontrolka jest niedostępna.

## Etapy wdrożenia

1. **Geometria i silnik.** Zapisać środek, rozmiar i kąt w konwencji
   geometrii klatki. Środek i rozmiar powiązać ze współrzędnymi źródła, a
   obrót i przynależność piksela liczyć w proporcjach obrazu źródłowego.
   Próbkować piksele wewnątrz obróconego obrysu, z ograniczeniem do skanu
   i obecnym filtrem przezroczystości oraz clippingu. Odrzucić obszar bez
   wystarczającej liczby prawidłowych próbek i zachować dotychczasową
   kalibrację. Na domyślnej ścieżce zachować obecny przebieg obliczeń.
2. **Edycja i historia.** Wpiąć **Analysis area** w istniejący sidebar i
   wykorzystać `CropOverlay`, wraz z konwersją współrzędnych po obrocie,
   odbiciu i zmianie skali. Dostosować ograniczenia uchwytów do zaznaczenia
   obszaru źródła. Nie uruchamiać jednocześnie edycji kadru i obszaru.
   Podczas zmiany klatki porzucić szkic i unieważnić oczekujące obliczenie.
   Przy niewłaściwym zaznaczeniu użyć istniejącego toasta, zostawić szkic
   do poprawy i pozwolić ponowić próbę.
3. **Podgląd i eksport.** Przeliczać Auto w workerze przy zatwierdzeniu,
   zmianie ręcznej maski lub przywróceniu zapisanego stanu. Dla zatwierdzonego
   obszaru przekazać tę samą geometrię i wyliczone parametry analizy do
   podglądu roboczego, pełnego detalu CR3 oraz eksportu klatki i rolki.
   Jeśli podgląd zawiera za mało użytecznych pikseli, ponowić analizę
   na pełnej rozdzielczości. Odświeżyć
   miniaturę i histogram pozytywu po zatwierdzeniu. Histogram **Scan**
   nadal opisuje cały podgląd skanu.
4. **Odbiór.** Porównać równy skan, krzywy skan z uchwytem lub perforacją,
   już wykadrowane zdjęcie i klatkę z ręcznie wybraną maską. Sprawdzić
   ten sam fragment w podglądzie i TIFF oraz eksport rolki.

## Kryteria odbioru

| AC | Zachowanie | Weryfikacja |
| --- | --- | --- |
| AC-01 | Nowa klatka ma dzisiejszy kolor Auto i widoczny domyślny obrys po otwarciu edycji. | Porównanie buforów i oględziny w aplikacji. |
| AC-02 | Przesunięcie, zmiana rozmiaru i obrót szkicu pozostawiają kolor bez zmian. Apply przelicza raz, Cancel odrzuca szkic, a zatwierdzony reset odtwarza Auto. | Scenariusz interakcji. |
| AC-03 | Analiza używa pikseli wewnątrz obróconego obrysu. Kadr, odbicie, obrót klatki i prostowanie zachowują ustaloną kalibrację. | Dane kontrolne z krawędzią poza zaznaczeniem i ręczna ocena transformacji. |
| AC-04 | Zbyt mały lub pusty obszar pokazuje toast i zachowuje poprzedni wynik. Ręczna maska nadal działa spoza obrysu. | Scenariusz błędnej próbki i skanu z czystym marginesem. |
| AC-05 | Cofnięcie przywraca obrys i parametry, łącznie z poprzednią kotwicą próbek neutralnych. Zmiana klatki zachowuje zatwierdzone ustawienia każdej klatki. | Scenariusz historii i przełączania klatek. |
| AC-06 | Podgląd, detal CR3, eksport pojedynczy i ZIP używają tej samej zatwierdzonej kalibracji. | Porównanie JPEG/PNG i CR3 w odpowiadających obszarach eksportu. |

Kontrola typów, lint zmienionych modułów oraz buildy web i desktop przeszły.
Kryteria funkcji pozostają do ręcznej weryfikacji. Testy automatyczne oraz
`pnpm test:visual` uruchamiać wyłącznie na wyraźne polecenie użytkownika.

## Wersja

Baza manifestów to `0.0.1-alpha`. Dla wydania z nową kontrolą analizy
prognoza to `0.1.0-alpha`, do przeliczenia dla całego Unreleased w chwili
zlecenia wydania.
