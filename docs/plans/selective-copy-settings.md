# Selektywne kopiowanie ustawień klatek

Stan: implementacja do oceny na webie i desktopie. Funkcja rozwija istniejące
[kopiowanie ustawień](color-presets-and-copy-settings.md).

## Zakres i zgodność

- **Copy settings** w sidebarze oraz **Copy** przy miniaturze otwierają ten sam
  modal z drzewem. Źródłem jest klatka wskazana przez akcję. Otwarcie dialogu
  utrwala migawkę wartości źródła. Akcja przy miniaturze zachowuje aktywną klatkę.
- Dialog obejmuje moduły edycji, geometrię, RAW Decoder i wielokrotnego użytku
  metadane. Próbki, sterowane przez nie wartości, obszar analizy i czas wykonania
  zdjęcia są powiązane z klatką. RAW Decoder jest dostępny dla źródeł RAW
  i jest wklejany tylko do klatek RAW.
- Domyślnie zaznaczone są ustawienia włączonych modułów i dostępne ustawienia
  RAW Decoder. **Select all** zaznacza wszystkie dostępne pola, **Select none**
  czyści wybór, a **Skip calibration** pomija **Negative Conversion**.
  Rodzic zaznacza lub odznacza wszystkich potomków. Przy częściowym wyborze
  rodzic ma stan pośredni, a kliknięcie jego checkboxa zaznacza całą grupę.
  Grupy są stale rozwinięte. **Copy** jest aktywne
  od pierwszego wybranego parametru. **Cancel** i Escape zachowują poprzednią
  kopię. Dialog składa się ze wspólnych `Modal` i `Button`. Storybook pokazuje
  pełne, puste i częściowe zaznaczenie oraz obsługę klawiaturą.
- Po potwierdzeniu kopia sesyjna zawiera wyłącznie zaznaczone pola i ich wartości,
  w tym zero i wartości domyślne. **Paste settings** od razu nakłada tę kopię
  na wskazaną klatkę. Kopię można wkleić wielokrotnie. Zmiana trafia do historii
  klatki jako jeden krok i odświeża istniejącą ścieżkę podglądu, miniatury
  i eksportu.
- Miniatura klatki z zapisanymi edycjami pokazuje dyskietkę w lewym górnym
  rogu. Gwiazdka oznacza niezapisane zmiany. Gdy oba stany występują
  jednocześnie, gwiazdka jest po prawej stronie dyskietki.
- Wspólny edytor wdraża to samo zachowanie na webie i desktopie. Model kopii
  wykorzystuje wspólną listę ustawień i przypisanych modułów. Wklejanie nakłada te
  pola w osobnej operacji historii i aktywuje moduły, które otrzymały ustawienia. Ręczne wartości koloru lub
  proporcji zastępują odpowiednią próbkę klatki docelowej.
  Format presetów i plików `.framelab` pozostaje zgodny z bieżącym formatem,
  bez migracji. Stosowanie presetów zachowuje dotychczasowe zachowanie.
- Manifesty mają wersję `0.1.2-beta`. Rozszerzenie istniejącego dialogu kwalifikuje
  się do kolejnego wydania skupionego na poprawkach. Wersję wylicza się
  ponownie przy wydaniu na podstawie całego jego zakresu.

## Kryteria akceptacji

| AC    | Obserwowalne zachowanie                                                                                                                                                      | Weryfikacja                                                           |
| ----- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| AC-01 | Sidebar i miniatura otwierają modal dla właściwej klatki. Kopiowanie z nieaktywnej miniatury zachowuje aktywną klatkę.                                                       | Ręcznie na webie i desktopie.                                         |
| AC-02 | Zmiana rodzica obejmuje także zwinięte gałęzie. Zaznaczenie jednego dziecka daje stan pośredni na przodkach, a rodzeństwo zachowuje swój wybór.                              | Storybook i ręczne sprawdzenie myszą oraz klawiaturą.                 |
| AC-03 | Pusty wybór blokuje Copy. Cancel i Escape zachowują wcześniejszą kopię oraz przywracają fokus. Paste jest niedostępne bez kopii.                                             | Ręcznie na webie i desktopie.                                         |
| AC-04 | Wklejenie wyłącznie Exposure o wartości 0 na klatkę z inną Exposure zastępuje ją zerem. Pozostałe wartości, w tym kalibracja neutralnych punktów, zachowują ustawienia celu. | Porównanie dwóch klatek i weryfikacja logiki częściowej aktualizacji. |
| AC-05 | Ta sama migawka działa na kolejnych klatkach po późniejszej edycji źródła. Undo/Redo obejmuje całe pojedyncze wklejenie. Podgląd, miniatura i eksport używają jego wyniku.   | Przebieg A → B → C, również z wklejeniem na nieaktywną miniaturę.     |
| AC-06 | Dotychczas zapisane presety i pliki edycji otwierają się i zapisują w bieżącym formacie. Preset stosuje pełny zestaw korekt.                                                 | Odczyt i zapis istniejących danych, zastosowanie presetu.             |
| AC-07 | Zapis i ponowne otwarcie pokazują dyskietkę. Zmiana po zapisie pokazuje gwiazdkę zaraz za nią. Po wyczyszczeniu zapisanych edycji dyskietka znika.                           | Zapis, ponowne otwarcie, edycja, cofnięcie i usunięcie zapisu.        |

## Odbiór

AC-01–07 są zaimplementowane i czekają na ręczny odbiór.
Przebieg do sprawdzenia: skopiować samo Exposure z nieaktywnej miniatury,
wkleić do aktywnej klatki z inną korektą i kalibracją, sprawdzić Undo/Redo,
a potem wkleić tę samą kopię do kolejnej klatki. W dialogu sprawdzić pusty
wybór, stan pośredni oraz powrót fokusu po Escape.

Kompilacje web, desktop i Storybook, kontrola typów, ESLint zmienionych
plików oraz Prettier przeszły. Kontrola tokenów zgłasza te same pięć
naruszeń co na bazowym `27621a9`. Testy automatyczne i kontrola wizualna
nie były uruchamiane. Wersja do odbioru to `0.1.2-beta` ze zmianami
opisanymi w sekcji Unreleased.
