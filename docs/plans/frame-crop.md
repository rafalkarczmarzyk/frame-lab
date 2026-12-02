# Kadrowanie klatki

Stan: etapy 1 i 2 wdrożone, do odbioru. Eksport wdrożony, do odbioru. Wspólny edytor web i desktop. Prognoza wydania
`0.2.0-beta`; wersja manifestów na etapie prac pozostaje bez zmian.

## Interfejs

- Osobna sekcja **Crop** w sidebarze, za **Orientation**. Proporcje:
  **Free**, **Original**, **1:1**, **3:2**, **4:3**, **4:5**, **16:9**.
  Proporcje niesymetryczne można przełączyć między pionem a poziomem.
- **Edit crop** pokazuje pełną klatkę i aktualne zaznaczenie. Użytkownik może
  wyznaczyć prostokąt przez Alt/Option i przeciągnięcie poza zaznaczeniem. Krawędzie
  i narożniki zmieniają rozmiar, a przeciągnięcie wnętrza przesuwa kadr.
  Zaznaczenie zachowuje wybrane proporcje i może wyjść do 25% wymiaru zdjęcia
  poza każdą krawędź. Podgląd i eksport wypełniają obszar poza zdjęciem czernią.
- Przeciągnięcie poza zaznaczeniem i pole **Angle** prostują kadr od −45°
  do 45°. Shift zachowuje proporcje przy skalowaniu w trybie Free i
  spowalnia obrót dziesięciokrotnie.
- **Done** zatwierdza kadr. **Cancel** lub Escape porzuca zmiany tej edycji.
  **Reset** przywraca pełną klatkę i proporcje **Free**. Ponowne **Edit crop**
  otwiera pełny obraz z ostatnim zatwierdzonym kadrem.

## Model i renderowanie

- Każda klatka przechowuje własny prostokąt w znormalizowanych współrzędnych
  źródła. Kadrowanie jest niedestrukcyjne. Obrót i odbicie przekształcają
  widok tego samego fragmentu. Zaznaczenie robocze istnieje do zatwierdzenia.
- Po **Done** canvas i miniatura Navigatora pokazują ten sam przycięty obraz.
  **Fit** dopasowuje się do kadru. Tryby Negative i Positive stosują tę samą
  geometrię. Próbnik neutralności mapuje punkt na piksele źródłowe.
- Eksport bieżącej klatki i rolki zapisuje zatwierdzony kadr w pełnej
  rozdzielczości. Rozmiar pliku w ustawieniach eksportu przelicza się po
  zmianie kadru. Automatyczna konwersja nadal analizuje pełne źródło, więc
  samo przesunięcie kadru nie zmienia kolorów.

## Etapy i odbiór

1. Model kadru i edycja na canvasie. Sprawdzić rysowanie, przeciąganie każdej
   krawędzi i wnętrza, stałe proporcje, czarne wypełnienie poza obrazem oraz
   **Done**, **Cancel** i **Reset**.
2. Canvas i Navigator po zatwierdzeniu. Sprawdzić **Fit**, powrót do edycji,
   przełączanie klatek, obrót i odbicie oraz zgodność pozytywu z negatywem.
3. Eksport. Porównać obszar i wymiary zapisanego obrazu z kadrem w edytorze,
   sprawdzić klatki o różnych kadrach w jednej rolce oraz rozmiar pliku.

## Następny etap eksportu

- Rozdzielczość wyjściowa: pełna rozdzielczość kadru albo określona długość
  dłuższego boku w pikselach, z zachowaniem proporcji.
- Poziom kompresji TIFF ZIP: wybrać koder Deflate z regulacją poziomu.
  Poziom wpływa na czas kodowania i rozmiar, a wynik pozostaje bezstratny.
- Obie opcje mają działać dla klatki i całej rolki oraz aktualizować
  rozmiar gotowego pliku w ustawieniach eksportu.
