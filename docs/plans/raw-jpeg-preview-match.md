# Dopasowanie RAW do podglądu aparatu

**Stan:** automatyczna jasność, kontrast i kolor działają pod jednym przełącznikiem w podglądzie i eksporcie. Użytkownik
zlecił implementację etapami z osobnym commitem po każdym etapie.
Odniesienie pochodzi z osadzonego rastra odczytywanego przez LibRaw, także
w Sony ARW. Dla CR3 pozostaje szybki odczyt kontenera. Brak zapisanego
ustawienia dopasowania w starszym pliku edycji oznacza wyłączone Auto.
Ręczny odbiór i dobór próbek pozostają otwarte. Estymacja porównuje kolejne kandydatury na odłożonych próbkach i odrzuca poprawki, które nie zmniejszają błędu.

Próbki maski, punktów neutralnych i balansu oraz pole analizy są zapisane jako
współrzędne i przeliczane na wejściu danego modułu. Starsze zapisy ze
współrzędnymi są przekształcane podczas odczytu. Do ręcznego odbioru pozostaje
ponowne otwarcie starszej klatki, przełączenie dopasowania, sprawdzenie
komunikatu przy nieprawidłowej próbce i porównanie wyniku z eksportem.
Komunikat porównania używa wspólnego powiadomienia z akcją **Close comparison**.

## Zachowanie

Osadzony JPEG nadal pokazuje się od razu. Po zdekodowaniu RAW aplikacja
pokazuje własny podgląd o możliwie zbliżonej jasności, kontraście i kolorze.
JPEG służy jako odniesienie dla dopasowania, a eksport używa pikseli RAW.

Sekcja **RAW Decoder** jest widoczna wyłącznie dla klatek RAW. Proponowane
sterowanie to **Match Embedded JPEG** dla jasności, kontrastu i koloru oraz ręczny **Baseline Exposure** w EV. Auto jest domyślne tam,
gdzie dostępny jest wiarygodny osadzony JPEG. Bez niego korekta Auto wynosi
0 EV, a ręczna regulacja pozostaje dostępna. JPEG i PNG używają zwykłego
przepływu. Skorygowane dane liniowe RAW trafiają do kolejnych modułów,
w tym do kalibracji i konwersji negatywu. Przełącznik **Match Embedded JPEG**
wyłącza automatyczne dopasowanie niezależnie od pozostałych modułów.

Jedna decyzja dla klatki obowiązuje w podglądzie, miniaturze, szczegółach RAW
i eksporcie. Dopasowanie odbywa się przed korektami użytkownika. Histogram
**Scan** nadal mierzy liniowy skan, a histogram renderowanego obrazu widzi
wynik dopasowania.

## Etapy

1. **Wiarygodne odniesienie.** Rozróżnić JPEG rzeczywiście osadzony w RAW od
   podglądu wygenerowanego przez dekoder. Ustalić orientację, proporcje i
   wspólny fragment obu obrazów oraz sprowadzić małe próbki do wspólnej
   przestrzeni barw. Zbyt mała zgodność, brak podglądu lub mocne przycięcie
   kanałów oznaczają brak automatycznego dopasowania. Wyświetlenie JPEG-a
   nie czeka na tę analizę.
2. **Jasność i integracja.** Porównać luminancję tych samych fragmentów,
   po linearyzacji JPEG-a. Oszacować przesunięcie EV z odpornych statystyk
   półtonów, pomijając przepalone światła i najgłębsze cienie. Użyć parametru
   od pierwszego właściwego renderu RAW i zachować go przy przejściu na pełną
   rozdzielczość oraz w eksporcie. Podłączyć sekcję, zapis ustawień i Undo.
3. **Kontrast.** Na tej samej próbce sprawdzić, co pozostaje po dopasowaniu EV.
   Jeśli różnica jest powtarzalna, dopasować łagodną, monotoniczną krzywą
   jasności z ochroną świateł i cieni. Odbiór porównuje wynik osobno po
   dopasowaniu EV i po dodaniu krzywej.
4. **Kolor.** Po jasności i krzywej dopasować transformację chromatyczności i ocenić różnice odcienia oraz nasycenia względem JPG. Dodatkową korektę
   stosować, gdy poprawia wynik na różnych scenach i nie niszczy neutralnych
   barw. Efekty lokalne, wyostrzanie i odszumianie aparatu nie wchodzą w
   ten zakres.
5. **Odbiór.** Porównać pierwszą klatkę JPEG z pierwszym renderem RAW, detalem
   i eksportem. Użyć m.in. Canon CR3 i Sony ARW z podglądem, pliku RAW bez referencji,
   jasnej sceny z nasyconymi światłami, ciemnej sceny, dominującego koloru
   i skanu negatywu. Przy każdym wdrażanym etapie zaktualizować [diagram
   README](../../README.md#image-processing-pipeline) oraz [dokumentację
   pipeline’u](../IMAGE_PIPELINE.md) w zakresie rzeczywistej zmiany.

## Zapis i wersja

Desktop i web mają wspólną estymację i renderowanie. Adaptery dekoderów
ustalają pochodzenie szybkiego podglądu. Przewidywany zapis `.framelab` to
opcjonalne ustawienia RAW zapisujące wybór Auto, wyłączenie lub ręczną
wartość. Współczynniki Auto są ponownie estymowane z tego samego źródła i osadzonego JPEG-a podczas otwarcia.
Presety koloru pozostają osobnym formatem. Obecna wersja to `0.1.2-beta`,
a prognoza nowej funkcji to wydanie minor, `0.2.0-beta` przy obecnej bazie.

## Kryteria odbioru

| AC    | Zachowanie                                                                                                  | Weryfikacja                                                                           |
| ----- | ----------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| AC-01 | Osadzony JPEG jest widoczny od razu. Pierwszy render RAW ma mniejszy skok jasności.                         | Porównać półtony tych samych fragmentów przed dopasowaniem i po nim.                  |
| AC-02 | Podgląd, miniatura, detal i eksport używają tego samego dopasowania niezależnie od kolejności ich otwarcia. | Porównać klatkę przed i po zapisie oraz eksport pojedynczy i eksport rolki.           |
| AC-03 | Brak wiarygodnej referencji zostawia neutralne Auto, a JPEG i PNG nie pokazują sekcji RAW Decoder.          | Otworzyć RAW bez osadzonego JPEG-a oraz zwykłe pliki JPEG i PNG.                      |
| AC-04 | Negative Conversion otrzymuje liniowe wyjście RAW Decoder, z opcjonalnym dopasowaniem JPEG.                                      | Przełączyć dopasowanie JPEG przy włączonej konwersji i porównać podgląd oraz eksport.     |
| AC-05 | Krzywa i korekta koloru zmniejszają różnice względem JPEG-a po dopasowaniu EV.                              | Na uzgodnionych próbkach porównać jasność, kontrast, odcienie neutralne i klipowanie. |

Kryteria ręczne są otwarte. Repozytorium zawiera syntetyczny DNG bez
referencji JPEG, a nie zawiera przykładowego Canon CR3. Przeszły TypeScript,
lint oraz build webowy i kompilacja desktopu. Ręczne porównanie tonów i barw
na zdjęciach referencyjnych pozostaje do odbioru.
