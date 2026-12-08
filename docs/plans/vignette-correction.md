# Korekcja winietowania

**Stan:** implementacja zakończona, ręczny odbiór otwarty.
Dwukierunkowy Amount i zamykanie prowadnic z widoku zdjęcia są do odbioru.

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
- Nakładka pokazuje granice naświetlonej klatki, przekątne i środek.
  Turkusowy okrąg **Start Radius** oznacza początek korekcji, a żółty
  **Full Strength Radius** oznacza osiągnięcie pełnej siły.
- **Apply** zatwierdza geometrię. Po włączeniu **Show Guides** można
  przeciągać okręgi na zdjęciu oraz regulować **Amount** suwakiem na
  przekątnej między nimi. Pasek u dołu zdjęcia grupuje oba promienie i wartość
  **Amount**. Pasek i sidebar aktualizują się na żywo. **Hide guides** nad
  zdjęciem wyłącza prowadnice i przełącznik **Show Guides** w sidebarze.

| Kontrolka                | Proponowane działanie                                               |
| ------------------------ | ------------------------------------------------------------------- |
| **Amount**               | Od −4 do +4 EV przy zewnętrznym okręgu. Pusty okrąg pośrodku oznacza 0 EV.                |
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
Czytniki sprzed winiety odrzucają pliki zawierające to pole. Czytniki
z zakresem 0–4 EV odrzucają ujemne wartości. Zapisane wartości 0–4 EV
zachowują dotychczasowe działanie. Presety
kolorystyczne pozostają niezależne od korekcji winiety.

Domyślnie korekcja ma 0 EV, a promienie to 50% i 100%.

Obecna wersja to `0.1.2-beta`. Prognoza dla wydania tej samodzielnej funkcji
to `0.2.0-beta` ze względu na nową funkcję edytora. Zapis planu nie zmienia wersji.

## Kryteria odbioru

Dla dwukierunkowego Amount sprawdź oba skrajne położenia i neutralne 0 EV
w sidebarze oraz na prowadnicy. Porównaj ujemną korektę w podglądzie
i eksporcie oraz po zapisie i ponownym otwarciu klatki. Kliknięcie **Hide
guides** ma zgasić **Show Guides** bez zmiany wartości Amount ani promieni.

| AC    | Zachowanie                                                                                                                 | Weryfikacja                                                                                      | Wynik                     |
| ----- | -------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ | ------------------------- |
| AC-01 | Można dopasować obrys do krzywego, przesuniętego lub częściowo uciętego skanu.                                             | Ręcznie przesunąć, rozciągnąć i obrócić zaznaczenie na pełnym skanie.                            | Ręczny odbiór niewykonany |
| AC-02 | Dwa kolorowe okręgi regulują promienie, a suwak na przekątnej reguluje intensywność. Wspólny pasek pokazuje trzy wartości. | Włączyć prowadnice, przeciągnąć oba okręgi i suwak, porównać wartości z sidebarem i cofnąć gest. | Ręczny odbiór niewykonany |
| AC-03 | Po zmianie kadru, obrocie lub odbiciu zdjęcia korekcja pozostaje związana z tym samym miejscem skanu.                      | Porównać wspólny fragment podglądu i eksportu przed zmianą i po niej.                            | Ręczny odbiór niewykonany |
| AC-04 | Zapis i ponowne otwarcie przywracają geometrię oraz parametry. Starszy zapis zachowuje dotychczasowy obraz.                | Otworzyć nowy i starszy zapis w desktopie oraz webie.                                            | Ręczny odbiór niewykonany |

Dla interaktywnych prowadnic przeszły `pnpm typecheck`, `pnpm lint`,
`pnpm check:tokens` i `pnpm build`. Wcześniejsza implementacja przeszła też
`pnpm desktop:compile` i `pnpm build-storybook`. Ręczny odbiór, gotowe
pakiety i testy automatyczne pozostają nieweryfikowane.
