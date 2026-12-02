# Pole wartości obok każdego suwaka

Stan: wdrożone, do oceny · 2026-12-02. Użytkownik zlecił implementację
na bieżącej gałęzi `codex/photo-editor-refinements`. Zmiany robocze
na bazie `666641e`.

## Zakres i zgodność

- Wspólny edytor web i desktop: suwak po lewej, jego edytowalne pole
  liczbowe po prawej w tym samym wierszu. Etykieta może pozostać nad wierszem.
  Pole korzysta z istniejącego wzorca FrameNote: wpis z klawiatury, strzałki
  i pionowe przeciąganie za strzałki. Jednostki odpowiadają skali kontrolki:
  EV dla Exposure, % dla zoomu i jakości JPEG. Reference Exponent oraz
  korekty prezentowane dziś jako liczby mają pole bez sufiksu.
- Wykorzystać istniejący `RangeField` (`Slider` i `NumberField` w
  `InlineInputGroup`), rozszerzając go o wariant bez ikony i tooltipa.
  Podłączyć Reference Exponent, każdy suwak w sekcjach Tone i Color
  oraz jakość JPEG w obu ścieżkach eksportu. W Tone i Color pole
  zastępuje dotychczasową etykietę z wartością. Nazwa korekty pozostaje
  nad wierszem, a wartość jest widoczna wyłącznie w polu po prawej.
  Reset na końcu Inversion, Color i Tone przywraca domyślne korekty
  danej sekcji dla bieżącej klatki. W Inversion dotyczy Reference
  Exponent. Wybrany proces pozostaje bez zmian.
  Dwuklik w uchwyt przywraca domyślną wartość pojedynczego suwaka.
  Proces Color Negative pokazuje pozytyw bez przełącznika podglądu.
  None nadal wyświetla i eksportuje obraz wejściowy z kadrem i orientacją.
- Pick film base i Clear sample to osobne przyciski w jednym wierszu.
  Pick film base pokazuje cały pozytyw, łącznie z krawędzią poza kadrem.
  Próbka jest pobierana z odpowiadającego miejsca w skanie źródłowym
  i od razu przelicza podgląd. Próbka RGB w przestrzeni liniowej zastępuje bazę Auto dla
  bieżącej klatki w podglądzie, miniaturze i eksporcie. Clear sample
  usuwa ją niezależnie od resetu korekt. Próbka jest przechowywana w
  sesji, bez zapisu do pliku i bez automatycznego stosowania na rolce.
  Wszystkie pipety zachowują aktywność po udanej próbce do ponownego
  kliknięcia pustego okrągłego przycisku lub Escape. Ikona aktywnej pipety
  znika z przycisku, a kursor nad zdjęciem pokazuje precyzyjny celownik
  z pipetą obok. Wyjście z trybu Film Base przywraca widok kadru.
- W Navigatorze przenieść istniejące pole zoomu obok suwaka, pozostawiając
  Fit i 100% nad wierszem. Zachować istniejące pole na pasku narzędzi,
  jego menu i specjalizowaną logikę zoomu, w tym skalę logarytmiczną.
- W miejscach odziedziczonych z FrameNote zachować istniejące pary suwak–pole
  i ujednolicić ich układ tam, gdzie jest inny. Zaktualizować kompozycje
  Storybooka. Samodzielna demonstracja prymitywu `Slider` pozostaje przykładem API.
- Color udostępnia osobne przyciski Pick neutral i Pick skin tone
  w jednym wierszu nad suwakami. Pick skin tone koryguje Temperature i Tint bieżącej klatki
  na podstawie próbki z pozytywu i ciepłej referencji chromatycznej.
  Oba tryby korzystają z jednej pipety i tej samej obsługi anulowania.
- Modele korekt, zakresy, krok suwaków i format zapisanych danych pozostają
  bez zmian. Brak migracji. Wersja bieżąca: `0.0.1-alpha`. Prognoza
  to `0.1.0-alpha`, ponieważ próbkowanie skóry dodaje nowy sposób
  korekcji koloru, a próbka bazy pozwala jawnie kalibrować odwracanie.
  Wspólną wersję ustalić przy wydaniu.

## Kryteria i wynik

| AC | Obserwowalne zachowanie | Weryfikacja | Wynik |
| --- | --- | --- | --- |
| AC-01 | Każdy suwak w interfejsie ma dokładnie jedno pole po prawej w tym samym wierszu. W Tone i Color nazwa korekty jest nad wierszem, a wartość widnieje w polu. Liczba, jednostka i strzałki mieszczą się także w wąskim panelu. | Ręczny przegląd edytora i Storybooka. Na polecenie porównać istniejące sceny wizualne. | Oczekuje |
| AC-02 | Suwak oraz wpis, strzałki i przeciąganie pola aktualizują tę samą wartość. Granice działają w obie strony. Nieprawidłowy wpis i Escape przywracają poprawną wartość zgodnie z zachowaniem NumberField. | Ręcznie sprawdzić ujemne i ułamkowe EV, wartości graniczne JPEG oraz obsługę klawiaturą. | Oczekuje |
| AC-03 | Dwuklik w uchwyt Reference Exponent przywraca domyślną wartość suwaka i pola. Stan nieaktywny blokuje oba. Presety JPEG, Fit, 100%, gesty zoomu i zmiana klatki aktualizują obie kontrolki. Skala zoomu zachowuje obecne zachowanie. | Ręcznie sprawdzić negatyw, eksport, Navigator i pasek narzędzi na webie i desktopie. | Oczekuje |
| AC-04 | Reset na końcu Inversion, Color i Tone przywraca jedynie korekty tej sekcji na bieżącej klatce. Jest nieaktywny przy wartościach domyślnych. | Zmienić korekty w każdej sekcji na dwóch klatkach, resetować po kolei i porównać obie klatki. | Oczekuje |
| AC-05 | Pick neutral i Pick skin tone działają naprzemiennie. Kliknięcie obszaru skóry w pozytywie aktualizuje Temperature i Tint bieżącej klatki. Kolejne kliknięcie próbuje nowy punkt, a ponowne kliknięcie przycisku lub Escape kończy próbkowanie. Przyciski pipet znajdują się w jednym wierszu nad suwakami. Nieudana próbka lub kliknięcie poza obrazem pokazuje komunikat i pozwala ponowić próbę bez zmiany korekt. | Ręcznie sprawdzić próbkę skóry na kilku portretach, próbkę neutralną, próbkę bez detalu, kliknięcie poza obrazem, anulowanie, kadr z obrotem oraz wąski panel. | Oczekuje |
| AC-06 | Inversion wybiera proces, a proces Color Negative pokazuje pozytyw bez przełączania widoku. None nadal pokazuje obraz bez odwracania. | Sprawdzić import i zmianę procesu na webie i desktopie. | Oczekuje |
| AC-07 | Pick film base pokazuje cały pozytyw także przy aktywnym kadrze. Każda poprawna próbka aktualizuje pozytyw podczas wyboru i trafia do eksportu danej klatki. Clear sample przywraca Auto, a ponowne kliknięcie pipety lub Escape przywraca widok kadru. Nieczytelna próbka pokazuje komunikat i pozwala ponowić próbę. | Sprawdzić czystą krawędź, perforację, obrócony kadr, zmianę klatki oraz eksport JPG/TIFF i ZIP, w tym CR3 na desktopie. | Oczekuje |

## Przekazanie

Zmianę opisano pod Unreleased, a wariant z jednostką i stan nieaktywny
udokumentowano w Storybooku. Build web, kompilacja desktopu, typecheck,
kontrola tokenów i lint zmienionych plików przeszły. Pełny lint zgłasza dziewięć błędów
w niezmienionych plikach. Ręczna ocena webu i desktopu oraz testy
automatyczne pozostają niewykonane. Po odbiorze zamknąć plan i przenieść
trwałą zasadę do design systemu.
