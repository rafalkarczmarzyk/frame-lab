# Ręczne punkty czerni i bieli inwersji

Stan: wdrożone na gałęzi `codex/tonal-range`. Układ Input Levels i wygląd
uchwytów zaakceptowane. Porównanie podglądu z eksportem i ocena koloru na
skanach pozostają otwarte.

## Cel i interfejs

Auto ustala jasność czerni i bieli z percentyli po inwersji. Render
używa tych wartości przed kompresją świateł i korektami palety Tone.
Nowe kontrolki pozwolą poprawić błędny zakres, np. gdy duży obszar
nieba zawyża biel albo scena we mgle wymaga zachowania detalu blisko czerni.

- Osobna sekcja **Input Levels** zawiera niezależne kontrolki
  **Black point** i **White point**. Obie startują w **Auto** i pokazują
  wartość wybraną przez analizę. Edycja jednej wartości włącza nadpisanie
  tej wartości. Każda kontrolka ma osobny powrót do **Auto**.
- Suwak i histogram mają wspólną, stałą skalę logarytmiczną 0–255.
  Wartości są niezależne od aktualnego punktu bieli Auto. Środkowy
  uchwyt steruje gammą półtonów. Gamma 1,00 zachowuje obecny wynik,
  wyższe wartości rozjaśniają półtony, a oba progi pozostają na miejscu.
  Punkty
  definiują zakres wejściowy dla krzywej, a punkt bieli nadal przechodzi
  przez kompresję świateł. **Blacks**, **Whites** i reszta palety **Tone**
  działają na obrazie już po tym mapowaniu.
- Jeden tor pokazuje trzy uchwyty. Pola liczbowe i powrót do Auto są
  dostępne dla każdego punktu osobno. Histogram wejściowy pokazuje
  jasność pełnego skanu przed zastosowaniem punktów. Przeciąganie uchwytów
  nie zmienia rozkładu ani skali histogramu.
- Ustawienia są per klatka w sesji. Zmiana kadru, orientacji, zoomu
  i prostowania nie rusza punktów. Zmiana **Analysis area** odświeża
  punkty pozostawione w Auto. Wartości ręczne zachowują się podczas
  ponownej analizy i pozostają widoczne w kontrolkach. Zmiana **Film base**
  lub kalibracji dwupunktowej może zmienić rozkład jasności w silniku.
  Zachowuje ręczne wartości i umożliwia niezależny powrót do Auto.
- Kolejność czerni i bieli jest zawsze poprawna. Zabezpieczyć minimalny
  zakres z uwzględnieniem skali sygnału. Uchwyty mają wspólną skalę. Jeśli automat po nowej analizie
  wyznaczyłby punkt po niewłaściwej stronie ręcznego, ograniczyć punkt
  automatyczny do poprawnej granicy i pokazać jego efektywną wartość.
  Gdy oba punkty są ręczne, nie przesuwać drugiego automatycznie.

## Etapy

1. **Silnik i próbka jakości.** Oddzielić wyliczoną parę Auto od
   efektywnych punktów używanych przez renderer. Nadpisanie stosować
   przed mapowaniem jasności, po wybraniu źródła kalibracji z obecnej
   ścieżki Auto, Analysis area lub Pick neutral spots. Zostawić obecny
   rezultat dla obu punktów w Auto. Porównać zakresy na klatce
   o niskim kontraście, krzywym skanie i mocnych światłach.
2. **Edytor i historia.** Umieścić kontrolki w sekcji Input Levels. Użyć istniejącej
   historii klatki, jeden gest odpowiada jednemu wpisowi. Zmiany odświeżają
   pozytyw i jego histogram, a reset jednego punktu zachowuje drugi.
   W trybie None regulacja jest niedostępna.
3. **Podgląd i eksport.** Przekazać efektywne punkty do podglądu roboczego,
   detalu CR3 oraz eksportu pojedynczej klatki i ZIP. Kiedy jeden punkt
   pozostaje w Auto, jego efektywna wartość również musi być spójna
   między rozdzielczościami. Wykorzystać zapisany wynik analizy, a przy
   pierwszym wejściu w tryb ręczny zachować aktualny wynik Auto klatki.
   Odświeżanie tej analizy nadal jest jawne. Presety koloru i kopiowanie
   ustawień zachowują dotychczasowy format.
4. **Odbiór.** Porównać obecne Auto z nową ścieżką domyślną i ocenić
   ręczne ustawienia przed kompresją świateł na tych samych kadrach.
   Sprawdzić JPEG/PNG w webie i CR3 w desktopie.

## Kryteria odbioru

| AC | Zachowanie | Weryfikacja |
| --- | --- | --- |
| AC-01 | Oba punkty w Auto dają dotychczasowy obraz. | Porównanie buforów i obrazów. |
| AC-02 | Każdy punkt da się nadpisać osobno. Reset jednego zachowuje stan drugiego. | Scenariusz UI i kontrola wartości. |
| AC-03 | Kolor reaguje na zakres przed kompresją świateł. Niepoprawny przedział nie powoduje skoku do czerni ani bieli. | Próbka kontrolna i ręczny odbiór. |
| AC-04 | Zmiana kadru i orientacji zachowuje wartości. Zatwierdzenie obszaru analizy odświeża Auto. Cofanie przywraca poprzedni stan. | Scenariusz edycji klatki. |
| AC-05 | Podgląd, pełny detal CR3, TIFF i ZIP korzystają z tych samych efektywnych punktów i gammy. | Porównanie wyników po zmianie rozdzielczości. |
| AC-06 | Przesunięcie gammy nie zmienia punktów ani histogramu wejściowego. Gamma 1,00 zachowuje dotychczasowe mapowanie. | Porównanie obrazu i kontrola wartości w edytorze. |

Lint zmienionych modułów, kontrola typów oraz buildy web i desktop przeszły.
Kryteria pozostają do ręcznej weryfikacji. Testy automatyczne oraz `pnpm test:visual`
uruchamiać wyłącznie na wyraźne polecenie użytkownika.

## Kolejne kandydatury

- **Output Level / Cool/Warm** — porównać regulację punktu odniesienia
  z Exposure i Temperature. Dodać osobne kontrolki tylko po potwierdzeniu
  różnicy na rzeczywistych klatkach.
- **Kompresja świateł** — ocenić klatki po ręcznym ustawieniu bieli.
  Regulację kompresji rozważyć, jeśli istnieją przypadki, w których
  White point i Highlights wciąż ograniczają kontrolę nad światłami.
- **Kalibracja rolki** — pozostaje w [odłożonych pomysłach](../NICE_TO_HAVE.md#kalibracja-rolki).

## Wersja

Baza manifestów to `0.0.1-alpha`. Prognoza dla wydania obejmującego
ręczne punkty tonalne to `0.1.0-alpha`, do przeliczenia dla całego
Unreleased w chwili zlecenia wydania.
