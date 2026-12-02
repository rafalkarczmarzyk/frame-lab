# Presety kolorystyczne i kopiowanie ustawień klatek

Stan: etap 2 do oceny, 2026-12-02. Etap 1 zaakceptowany i zapisany
w commicie `fdcc218`. Użytkownik zlecił przejście do etapu 2.
Branch: `codex/color-presets-and-copy-settings`.

## Zachowanie

- Na dole sidebara **Copy settings** i **Paste settings** działają na aktywnej
  klatce. Na rolce rozwinięcie akcji przy miniaturze udostępnia **Copy** i
  **Paste** dla tej klatki, zgodnie ze wzorcem FrameNote. Kliknięcie samej
  miniatury wybiera klatkę. Akcje na miniaturze działają na jej identyfikatorze,
  bez przełączania aktywnego zdjęcia.
- Kopiowanie zapamiętuje wartości z chwili kliknięcia wewnątrz aplikacji, do
  zamknięcia sesji edytora. Oba miejsca korzystają z tej samej kopii. **Paste**
  jest nieaktywne przed pierwszym kopiowaniem. Po wklejeniu ta sama kopia jest
  dostępna dla następnej klatki. Krótki komunikat wskazuje źródło lub cel.
- Cały interfejs presetów i kopiowania przenieść 1:1 z FrameNote. W nagłówku
  użyć tego samego selektora presetów i przycisku dzielonego **Save preset**,
  z oznaczeniem niezapisanych zmian. Zachować menu **Reset to saved**,
  **Save as new**, **Duplicate**, **Rename** i **Manage presets**, panel
  zarządzania z importem i eksportem oraz istniejące potwierdzenia.
  Zachować układ, ikony, stany, fokus i zachowanie klawiatury. Teksty odnoszące
  się do układu zdjęcia w FrameNote dostosować do ustawień korekcji FrameLab.
  Zastosowanie presetu wpisuje wartości do klatki. Późniejsza zmiana lub
  usunięcie presetu nie zmienia wcześniej zastosowanych wartości.
- Proponowany wspólny zakres migawki to kontrolki **Color** i **Tone**
  (włącznie z ekspozycją) oraz **Reference exponent**. **Pick neutral**
  przenosi wynik jako wartości Temperature i Tint. Zastosowanie zastępuje
  cały ten zestaw wraz z wartościami domyślnymi. Poza zakresem są próbka
  **Film Base**, tryb **Inversion**, kadr, orientacja, zoom i ustawienia eksportu.
  Przy **Inversion → None** korekty wciąż można zapisać i przenieść.
  Efekt jest widoczny po ponownym włączeniu inwersji.
- Kopiowanie i stosowanie dotyczą pojedynczych klatek. Poza zakresem są
  operacje grupowe i synchronizacja między instalacjami.

## Model i zgodność

`NegativeWorkspace` przechowuje korekty wg ID klatki. Wydzielić w modelu
jawną listę przenoszonych pól `NegativeAdjustments` i jedną operację ich
zastosowania do wskazanej klatki. Preset i kopiowanie korzystają z tej samej
operacji. Aktualizacja trafia do istniejącej ścieżki podglądu, miniatur
i eksportu. Na rolce wykorzystać `FilmRoll.renderPhotoActions`; w sidebarze
stopkę i istniejące `Button`, `FloatingPanel` oraz `PickerList`.

Web i desktop współdzielą model i interfejs. Desktop wykorzysta istniejące
`PresetFiles` i most Electron po podłączeniu formatu korekt FrameLab. Przy
ładowaniu biblioteki ma powstać katalog `~/FrameLab/presets`, także gdy
biblioteka jest pusta. Przy własnym profilu jest to
`<user-data-dir>/FrameLab/presets`. Jak w FrameNote, każdy preset ma osobny
plik. Web zapisuje bibliotekę w pamięci przeglądarki. Import i eksport
korzystają z bieżącego formatu FrameLab na obu platformach.

Decyzja użytkownika dla alfy: format presetów bez pola wersji, migracji
i obsługi wcześniejszych schematów. Zmiany formatu mogą łamać zgodność.
Walidacja sprawdza aktualny schemat, a niezgodne pliki zgłasza bez ich
nadpisywania. Błąd biblioteki pozostawia edycję zdjęcia dostępną.

Aktualna wersja w manifestach: `0.0.1-alpha`. Prognoza samodzielnego
wydania tej funkcji: `0.1.0-alpha` (MINOR, nowa funkcja).

## Kryteria akceptacji

| AC | Zachowanie | Weryfikacja |
| --- | --- | --- |
| AC-01 | Kopiowanie z nieaktywnej klatki na rolce i wklejenie z sidebara działa. Działa też odwrotny kierunek i ponowne wklejenie. Akcje rolki nie przełączają klatki. | Ręczny przebieg A → B → C na webie i desktopie, w tym obsługa klawiaturą. |
| AC-02 | Kopia i preset przenoszą te same pola, w tym ustawienia zerowe. Próbka maski, tryb inwersji i geometria pozostają ustawieniami celu. Podgląd, miniatura oraz eksport pokazują zastosowaną korektę. | Porównanie różnych korekt, próbek i kadrów w klatkach A i B, także z Inversion → None. |
| AC-03 | Nazwany preset przetrwa restart w tym samym profilu. Działa przy nowym imporcie, po zmianie nazwy i po dalszej edycji źródła. Usunięcie presetu zachowuje edycje klatek. | Ponowne otwarcie desktopu i przeładowanie webu, zapis i zastosowanie po ponownym imporcie. |
| AC-04 | Pusta biblioteka, błędny zapisany rekord i nieudany zapis mają czytelne stany. Paste jest nieaktywne bez kopii. | Sprawdzenie pustego profilu, walidacji danych i błędu pamięci. |
| AC-05 | Nagłówek, stopka, rolka i panel zarządzania odtwarzają układ oraz interakcje FrameNote. Desktop tworzy katalog przy pierwszym załadowaniu biblioteki i zapisuje osobny plik dla każdego presetu. Import i eksport zachowują ustawienia w aktualnym formacie bez pola wersji. | Porównanie z FrameNote, uruchomienie na czystym profilu desktopu, eksport i ponowny import. |

Kopiowanie z rolki i stopki (AC-01) zaakceptowane przez użytkownika.
Etap 2 dodaje odświeżanie miniatur nieaktywnych klatek po wklejeniu oraz
bibliotekę presetów. Nagłówek używa oddzielnych grup dla presetów i eksportu,
z odstępem nagłówka takim jak w FrameNote. Wbudowany preset **Default**
przywraca domyślne wartości przenoszonych korekt.

Typecheck, kompilacja web/desktop, kontrola tokenów, lint zmienionych
plików TypeScript i `git diff --check` przeszły. Pełny lint nadal zgłasza
wcześniejsze błędy w kodzie metadanych, skryptach i głównym pliku Electron
poza zmienionymi liniami. AC-02–05 czekają na ręczny odbiór. Testów
automatycznych i kontroli wizualnej nie uruchamiano.

## Odbiór etapu 2

- Porównać nagłówki FrameLab i FrameNote, w tym odstęp między **Save preset**
  a **Export** przy szerokim i wąskim oknie.
- Zapisać korektę jako preset, ustawić go na innej klatce i sprawdzić podgląd
  oraz eksport. Wkleić korektę na nieaktywną klatkę i sprawdzić jej miniaturę.
- Na czystym profilu desktopu potwierdzić utworzenie katalogu presetów,
  potem zapisać preset i otworzyć aplikację ponownie. Na webie potwierdzić
  trwałość po przeładowaniu. Sprawdzić również import i eksport bez pola wersji.
