# FrameLab UI — wdrażanie i rozwijanie

Ten dokument pomaga dodawać funkcje interfejsu bez kopiowania istniejących
kontrolek i wzorców. Kod komponentu jest źródłem bieżącego zachowania; Storybook
pokazuje jak używać komponentów, łączyć je i sprawdzać ich stany.

## Zanim dodasz element UI

1. Znajdź podobne zastosowanie w Storybooku i `packages/editor/src/components/ui` lub
   `packages/editor/src/components/layout`.
2. Sprawdź, czy istniejący komponent można rozszerzyć przez props, wariant lub
   kompozycję. Nie przepisuj jego klas Tailwinda do feature.
3. Kod specyficzny dla funkcji umieść w `packages/editor/src/features/<feature>`; współdzielony
   i niezależny od domeny komponent należy do `packages/editor/src/components/ui` albo
   `packages/editor/src/components/layout`.
4. Gdy dodajesz nowy wspólny komponent, dodaj API z uzasadnionymi wariantami,
   dostępne nazwy i stany oraz stronę Storybooka z użyciem i interakcją.
5. Aktualizuj najbliższy przykład kompozycji. Nie twórz podobnej kontrolki tylko
   po to, by nadać jej inną nazwę.

Nowy komponent jest uzasadniony, gdy powtarza się w kilku miejscach lub ma
zachowanie, które warto utrzymywać i testować w jednym miejscu. Jednorazowy układ
może pozostać w feature, ale powinien składać istniejące prymitywy.

## Wspólne komponenty

Używaj komponentu z kolumny „Wybierz”, a nie buduj równoważnej kontrolki klasami.

| Potrzeba                   | Wybierz                                          | Uwagi                                                                     |
| -------------------------- | ------------------------------------------------ | ------------------------------------------------------------------------- |
| Akcja tekstowa             | `Button`                                         | `primary` tylko dla głównej akcji; inne akcje używają `outline`.          |
| Akcja ikonowa              | `IconButton`                                     | Zawsze podaj zrozumiałą etykietę; tooltip może ją powtórzyć lub objaśnić. |
| Pole tekstowe              | `Field` + `Input` albo `Textarea`                | Label, opis i błąd wiąż przez `Field`; nie składaj ich ręcznie.           |
| Wartość z jednostką        | `NumberField` / `DimensionInput`                 | Używaj jawnej jednostki i istniejących reguł wartości domenowej.          |
| Kontrolki w jednym wierszu | `InlineInputGroup`                               | Dla powiązanych elementów, np. przełącznika/akcji i pola.                 |
| Krótka etykieta stanu      | `Badge`                                          | Semantyczny `tone`; badge nie jest przyciskiem.                           |
| Wybór z listy / zakresu    | `Select`, `SegmentedControl`, `Slider`, `Switch` | Wybierz zgodnie z liczbą opcji i sposobem zmiany wartości.                |
| Menu dodatkowych akcji     | `ActionMenu`                                     | Krótka lista poleceń dla konkretnego obiektu.                             |
| Postęp operacji            | `ProgressBar`                                    | Podaj dostępną nazwę operacji oraz liczbę ukończonych etapów.             |
| Modal blokujący            | `Modal`                                          | Natywny dialog z fokusem; Settings i About pokazują kompozycje.           |
| Panel dodatkowych narzędzi | `FloatingPanel`                                  | Większa zawartość, np. picker, wyszukiwanie lub lista.                    |
| Powtarzalna lista wyboru   | `PickerList`                                     | Utrzymuje wspólne zachowanie wyboru, fokusu i wierszy.                    |

Pełna lista komponentów i ich aktualnych propsów jest w Storybooku. Tabela jest
indeksem wyboru, nie drugim API. Jeśli opis różni się od kodu, popraw dokumentację
przy komponencie.

## Tokeny, style i wymiary

Kolory oraz semantyczne role są definiowane w `packages/editor/src/index.css`. W komponencie
używaj nazw ról (`bg-input-base`, `text-content-secondary` itd.), nie surowych
wartości HEX, arbitralnych opacity ani mieszanych lokalnie kolorów. Dodaj nową
rolę do CSS, gdy reprezentuje odrębne zastosowanie, a nie pojedynczy przypadek.
`pnpm check:tokens` kontroluje tę granicę.

Używaj poniższych kontekstów spacingu. Skala odpowiada najczęstszym wartościom
obecnego interfejsu; mniejsze wyjątki są dopuszczalne dla ikon, segmentów i
precyzyjnych diagramów.

| Kontekst                          |                             Odstęp / wymiar bazowy | Przykład                         |
| --------------------------------- | -------------------------------------------------: | -------------------------------- |
| Ikona obok etykiety, gęsty wiersz |                                             4–6 px | ikona w Button, komunikat        |
| Elementy tej samej grupy          |                                               8 px | Buttony, pola w InlineInputGroup |
| Pola i treści wewnątrz sekcji     |                                            8–12 px | stos pól, opis i kontrolka       |
| Między grupami ustawień           |                                           12–16 px | kolejne grupy w inspektorze      |
| Padding kontrolki                 | 8–12 px poziomo; pion wynika z wysokości kontrolki | Input, Button                    |
| Padding wiersza/listy             |                      8 px; 4–8 px między wierszami | PickerList, lista warstw         |
| Padding zawartości panelu         |                       12 px; nagłówek/stopka 16 px | FloatingPanel                    |
| Odstęp między sekcjami sidebara   |                                              12 px | SidebarSection                   |
| Główne odstępy kompozycji         |                                           16–24 px | ekran, obszary stories           |

Wartości w tabeli są regułami doboru, nie nakazem zastępowania każdej klasy
mechanicznie. Preferuj wspólne klasy/komponenty i istniejące tokeny. Przy
powtarzających się wartościach bez znaczenia kontekstowego uczyń je wspólną
regułą; nie dodawaj nowego wyjątku bez widocznej potrzeby. Wysokość głównych
kontrolek wynosi 36 px; elementy wewnątrz grup segmentowanych mają 28 px.

Radii: 8 px dla kontrolek, 12 px dla grup i menu, większe promienie dla
powierzchni ekranu lub nakładek. Zachowuj widoczny fokus, disabled i error;
preferuj semantyczne stany komponentu zamiast ręcznego formatowania w call-site.

## Wzorce FrameLab

### Platforma i About

`PlatformProvider` i `usePlatform()` udostępniają `web | macos | windows | linux`.
Nie wykrywaj platformy przez user agent ani API Electrona we wspólnym UI.
Usługi zapisu i pamięci udostępnia osobno `lib/platform.ts`.

macOS używa `MacOSTitleBar` z natywnymi przyciskami; tylko pasek okna jest
obszarem przeciągania. W webie osobna belka nad narzędziami grupuje polecenia
w menu FrameLab, File, Edit, View, Appearance i Window. Window jest dostępne,
gdy przeglądarka obsługuje pełny ekran. About oraz Settings są w menu FrameLab.
Wspólny `AboutSplash` i czytnik licencji zachowują geometrię, neutralny fokus
na otwarciu i powrót fokusu po zamknięciu. Szczegóły pokazują stories
`Sidebar & panels/AppHeader` i `Screens/AboutFrameLab`.

### Sidebar i dodatkowe opcje

Sidebar grupuje ustawienia według obiektu i zadania. `SidebarSection` zapewnia
zwijane sekcje. W edytorze zdjęć moduły są bezpośrednimi elementami
pionowego kontenera flex. Odstęp 12 px określa kontener. Pomocnicze narzędzia otwierają
się w `FloatingPanel`, gdy zawierają picker, wyszukiwanie lub większą listę.
`ActionMenu` służy do krótkich poleceń dotyczących jednego obiektu. Picker nie
powinien rozpychać sidebara ani zmieniać rozmiaru canvasu. Zamknięcie Escape,
obsługa fokusu i powrót do wyzwalacza są częścią wspólnego wzorca.

### Film Base i Emulsion

Film Base (`#D18B4C`) i Emulsion (`#653C29`) to kolory identyfikacji FrameLab.
Film Base jest głównym akcentem motywu Dark i bazą domyślnej etykiety kasetki.
Gradient etykiety korzysta też z Emulsion. Na etykiecie znajduje się wektorowy
logotyp FrameLab. Rolka ma własne odcienie obudowy kasetki i taśmy.

### Motywy interfejsu

Emulsion jest domyślnym motywem przy braku zapisanej preferencji.
Emulsion, Dark i Light współdzielą komponenty i role kolorów. Selektor
`data-theme` w `packages/editor/src/index.css` zmienia paletę powierzchni
i akcenty. W Emulsion od najciemniejszej powierzchni do najjaśniejszej
układają się obszar roboczy, tło sidebara, grupy kontrolek i panele sekcji.
Tła grup wynikają ze wspólnej receptury powierzchni kontrolek. Emulsion
rozróżnia miedziany akcent przycisków i bursztynowy tor suwaka. Light łączy jasne powierzchnie paneli z neutralnym tłem zdjęcia.
Storybook **Foundations → Film palette → Comparison** korzysta z tych samych
tokenów co edytor.
