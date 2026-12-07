# Korekcja winietowania

**Stan:** implementacja zakończona, ręczny odbiór otwarty.
Etapy implementacji zapisane w osobnych lokalnych commitach.

Korekcja winiety obiektywu użytego do naświetlenia filmu ma odnosić się do
środka pierwotnej klatki także po zmianie kadru eksportowego. Kalibracja
obiektywu skanującego i podświetlenia wykracza poza proponowany zakres.

## Sidebar i nakładka

- Osobna, zwijana sekcja **Vignette Correction** zawiera **Set Frame Bounds**,
  suwaki korekcji i przełącznik **Show Guides**.
- **Set Frame Bounds** odsłania pełny skan. Użyj wzorca zaznaczenia kadru do
  przesuwania, swobodnej zmiany szerokości i wysokości bez blokady proporcji
  oraz płynnego obrotu. Uchwyty powinny pozwalać wyprowadzić obrys poza skan,
  gdy trzeba oszacować położenie brakującej krawędzi.
- Nakładka pokazuje granice naświetlonej klatki, przekątne przedłużone poza
  narożniki i krzyżyk na ich przecięciu. Kilka koncentrycznych okręgów tworzy
  tarczę. Wyróżnione okręgi pokazują początek korekcji i osiągnięcie pełnej siły.
  Widać je także poza obrysem klatki, w granicach widoku.
- **Apply** zatwierdza geometrię. Na zdjęciu edytuje się obrys klatki,
  a intensywność i promienie reguluje się w sidebarze. Obraz i okręgi reagują
  na suwaki na żywo.

| Kontrolka                | Proponowane działanie                                               |
| ------------------------ | ------------------------------------------------------------------- |
| **Amount**               | Rozjaśnienie w EV, osiągane przy zewnętrznym okręgu.                |
| **Start Radius**         | Odległość od środka, przy której zaczyna się korekcja.              |
| **Full Strength Radius** | Odległość, od której działa pełna siła korekcji.                    |
| **Show Guides**          | Widoczność obrysu, przekątnych, środka i okręgów podczas regulacji. |

Proponowana jednostka promieni to procent odległości od środka zaznaczenia do
narożnika. Przy 50%, 100% i +1 EV korekcja narasta płynnie od połowy tej
odległości i osiąga +1 EV przy narożnikach. Zmiana rozmiaru przelicza promienie.
Obrót wokół środka obraca obrys i przekątne, zachowując położenie i rozmiar
okręgów.

## Model i zgodność

Geometria z kątem obrotu i parametry korekcji są ustawieniami poszczególnej
klatki. Zapis geometrii we współrzędnych pełnego skanu pozwala dzielić
obliczenia między podgląd i eksport. Odległość należy liczyć z uwzględnieniem
proporcji pikselowych skanu. Proponowane miejsce korekcji to pozytyw po
inwersji. Kadr eksportowy oraz obszar analizy mają osobne ustawienia.

Web i desktop korzystają ze wspólnej implementacji. Starsze zapisy odczytują
się z korekcją wyłączoną. Opcjonalne pole korekcji w plikach `.framelab` przechowuje obrys i suwaki.
Dotychczasowy ścisły parser odrzuca pliki zawierające to pole. Presety
kolorystyczne pozostają niezależne od korekcji winiety.

Domyślnie korekcja ma 0 EV, a promienie to 50% i 100%.

Obecna wersja to `0.1.2-beta`. Prognoza dla wydania tej samodzielnej funkcji
to `0.2.0-beta` ze względu na nową funkcję edytora. Zapis planu nie zmienia wersji.

## Kryteria odbioru

| AC    | Zachowanie                                                                                                  | Weryfikacja                                                           | Wynik                     |
| ----- | ----------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- | ------------------------- |
| AC-01 | Można dopasować obrys do krzywego, przesuniętego lub częściowo uciętego skanu.                              | Ręcznie przesunąć, rozciągnąć i obrócić zaznaczenie na pełnym skanie. | Ręczny odbiór niewykonany |
| AC-02 | Przekątne wskazują środek, a okręgi pokazują aktualne promienie korekcji.                                   | Zmienić geometrię i suwaki oraz przełączyć widoczność prowadnic.      | Ręczny odbiór niewykonany |
| AC-03 | Po zmianie kadru, obrocie lub odbiciu zdjęcia korekcja pozostaje związana z tym samym miejscem skanu.       | Porównać wspólny fragment podglądu i eksportu przed zmianą i po niej. | Ręczny odbiór niewykonany |
| AC-04 | Zapis i ponowne otwarcie przywracają geometrię oraz parametry. Starszy zapis zachowuje dotychczasowy obraz. | Otworzyć nowy i starszy zapis w desktopie oraz webie.                 | Ręczny odbiór niewykonany |

Przeszły `pnpm typecheck`, `pnpm lint`, `pnpm check:tokens`, `pnpm build`,
`pnpm desktop:compile` i `pnpm build-storybook`. Próba otwarcia lokalnego Storybooka do ręcznej
weryfikacji zatrzymała się na braku dostępu do interfejsu przeglądarki.
Gotowe pakiety i testy automatyczne pozostają nieweryfikowane.
