# Miniatury i zamykanie klatek w rolce

Stan: implementacja na `codex/film-roll-thumbnails`. Zlecono commity po etapach i kontynuację bez przerw na odbiór. Etap synchronizacji przeszedł TypeScript.

## Zakres i zgodność

- Miniatura przedstawia całą klatkę z aktualnym trybem inwersji, korekcją, zatwierdzonym kadrem i orientacją. Powstaje również wtedy, gdy rolka jest ukryta.
- W prawym górnym rogu każdej klatki rolki znajduje się przycisk zamknięcia. Zamyka wskazaną klatkę w sesji. Po zamknięciu aktywnej klatki sesja wybiera sąsiednią według istniejącej reguły.
- Usunąć jasne obwódki przy skalowaniu obrazu na canvasie i w rolce.
- Zakres obejmuje wspólny edytor web i desktop oraz istniejącą kompozycję FilmRoll w Storybooku. Format presetów i zapisanych danych pozostaje bez zmian.
- Wersja bieżąca to `0.0.1-alpha`. Prognoza dla samego zadania to `0.0.2-alpha` przy wydaniu jako poprawka istniejącej rolki.

## Kryteria i wynik

| AC | Obserwowalne zachowanie | Weryfikacja |
| --- | --- | --- |
| AC-01 | Po edycji jedynej klatki i dodaniu kolejnej pierwsza miniatura pokazuje aktualny obraz lub stan aktualizacji. | Import jednej klatki, korekcja koloru i dodanie drugiej. |
| AC-02 | Miniatury dochodzą do aktualnej wersji po szybkiej zmianie klatki, wklejeniu ustawień, undo/redo lub zmianie trybu inwersji. Opóźniony wynik nie nadpisuje nowszej wersji. | Sprawdzenie aktywnej i nieaktywnej klatki w obu trybach. |
| AC-03 | Przy pierwszym ładowaniu spinner jest na środku pola miniatury. Przy aktualizacji pozostaje poprzedni obraz z obniżonym kryciem i spinnerem. Po podmianie obraz odzyskuje pełne krycie. Błąd kończy animację. | Storybook i sprawdzenie przejść między stanami w edytorze. |
| AC-04 | Przycisk zamknięcia działa myszą i klawiaturą. Zamknięcie nieaktywnej klatki zachowuje bieżący podgląd, a zamknięcie aktywnej przełącza na sąsiednią. | Zamknąć klatkę aktywną i nieaktywną, w tym przy dwóch zdjęciach. |
| AC-05 | Jasny obrys zaznaczenia jest odseparowany od krawędzi obrazu, a jasne tło canvasu nie prześwituje przy skalowaniu nieprzezroczystego zdjęcia. | Ciemna klatka przy różnych skalach i przesunięciach oraz po obrocie. |

## Decyzje i pozostała praca

- Powiązać wynik renderowania z klatką i wersją jej ustawień. Utrzymać stan aktualizacji aż do gotowości nowego obrazu do wyświetlenia.
- Rozszerzyć istniejący FilmRoll o stan miniatury i akcję zamknięcia. Użyć wspólnego IconButton i uwzględnić preferencję ograniczenia ruchu.
- Etapy to synchronizacja miniatur, kontrolki i stany rolki oraz poprawka krawędzi. Weryfikacja automatyczna jest niewykonana i wymaga wyraźnego polecenia.
