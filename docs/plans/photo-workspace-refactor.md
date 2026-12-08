# Refaktor widoku i logiki edytora zdjęć

**Stan:** pięć etapów zaimplementowanych na `codex/photo-workspace-refactor`.
Bazą porównania jest `14b2f48` z lokalną zmianą kolejności sidebara
i grup Copy settings, uwzględnioną w commicie etapu 1.

## Granice odpowiedzialności

- **Widok w `.tsx`.** Kompozycja JSX, dostępność, renderowanie kontrolek i
  nakładek, podpięcie hooka, przekazanie zdarzenia do nazwanej akcji oraz prosty
  stan interfejsu, np. otwarcie sekcji lub widoczność etykiety. Sekcja sidebara
  otrzymuje wartości, stan dostępności i akcje potrzebne jej kontrolkom.
- **Interakcje i stan w hookach `.ts`.** Koordynacja narzędzi klatki,
  konwersja zdarzeń na operacje edycji, historia gestów, efekty, anulowanie
  i zarządzanie cyklem życia podglądu. Rozszerzamy istniejące hooki lub
  wydzielamy hook danego narzędzia z własną odpowiedzialnością.
- **Przetwarzanie w modułach `.ts`.** Dekodowanie, dopasowanie RAW,
  próbkowanie, kalibracja, geometria, obliczanie histogramu, render pikseli
  i przygotowanie eksportu. Wspólne obliczenia bez Reacta, DOM i zależności
  od Electron pozostają w `packages/core`. Workery i adaptery plików lub
  dekoderów obsługują wykonanie oraz cykl życia zasobów we właściwej warstwie.
- **Typy, stałe i konfiguracja w `.ts`.** Wydzielamy współdzielone typy,
  rozbudowane konfiguracje i reguły domenowe do plików konkretnego modułu.
  Domyślne wartości i zakresy obróbki należą do modelu obróbki. Kolejność
  modułów i opisy kontrolek są konfiguracją edytora. Krótki typ propsów lub
  stała używana wyłącznie w jednym komponencie może zostać przy tym komponencie.
- Sidebar i dialog kopiowania czytają jedną uporządkowaną listę identyfikatorów
  sekcji edytora. Dialog definiuje własne pola dla kopiowalnych sekcji. Techniczną kolejność operacji dokumentuje diagram pipeline’u.

Zakres podstawowy obejmuje edytor zdjęć używany w webie i desktopie.
Zachowujemy zachowanie kontrolek, format oraz odczyt starych zapisów, historię
operacji i wynik renderowania. Refaktor sam w sobie nie wymaga podniesienia
wersji produktu. Wydanie `0.2.0-beta` ma osobny plan. Proponowana kolejność
zakłada osobną gałąź dla refaktoru i osobny odbiór kandydata wydania.

## Jak wykonać etap

Użytkownik zlecił wszystkie etapy, lokalny commit po każdym etapie oraz
testy automatyczne po etapie 5. Ręczny odbiór następuje po zakończeniu prac.

Wykonuj podpunkty jednego zleconego etapu po kolei. Przy przenoszeniu funkcji
najpierw zachowaj jej wejścia, wynik i wywołania. Po każdym wydzieleniu sprawdź
użycia przeniesionych symboli przez `rg` i uruchom `pnpm typecheck`.
Przed przekazaniem etapu sprawdź jego diff i uruchom `pnpm lint`, a przy zmianie UI
również `pnpm check:tokens`. Przed pracą nad UI przeczytaj
[design system](../DESIGN_SYSTEM.md), obejrzyj istniejące komponenty i stories.
Nowy wspólny komponent udokumentuj w Storybooku.

Po etapie wpisz stan implementacji i otwarte kwestie. Wyniki testów zbierz
po ostatnim etapie. Komendy opisuje [Development](../DEVELOPMENT.md).

## 1. Sidebar i kopiowanie ustawień

**Punkt wejścia.** W `packages/editor/src/features/photo/negative-workspace.tsx`
odszukaj `<ToolSidebar`, `renderAdjustmentSection`, `moduleSwitch` i
`settingsActions`. `PhotoSidebar` to komponent do utworzenia. Sąsiednie pliki
`adjustment-sections.ts`, `copy-photo-settings.ts`, `copy-settings-dialog.tsx`
i `use-frame-edits.ts` pokazują drogę od opisu kontrolki do wklejenia ustawień.

1. Wydziel kolejno sekcje z obecnego JSX i złóż je w `PhotoSidebar`. Zacznij
   od Export settings, która już ma wyodrębnione akcje. Przekazuj sekcji
   jej wartości, stan dostępności i nazwane akcje. Podczas przenoszenia
   pozostaw wspólny stan narzędzi u dotychczasowego właściciela. Zachowaj
   identyfikatory sekcji, warunki wyświetlania, stan rozwinięcia, etykiety,
   obsługę resetu oraz początek, zatwierdzenie i anulowanie gestu suwaka.
2. Umieść kolejność w jednym module konfiguracji edytora w `.ts`. Sidebar
   przypisuje identyfikatorom komponenty, a dialog wybiera z tej samej listy
   grupy posiadające pola do kopiowania. Kolejność bazowa to Photo info →
   RAW Decoder → Negative Conversion → Color → Tone → Input Levels →
   Vignette Correction → Color by tone → Orientation → Crop → Metadata →
   Export settings. Photo info, Export settings i akcje stopki występują
   wyłącznie w sidebarze. Zachowaj istniejące warunki dla pustej sesji i rastra.
3. Prześledź `copySettingsSnapshot → CopySettingsDialog → pasteSettings`.
   `copySettingGroups` określa także, które moduły włączyć na klatce docelowej.
   Zachowaj powiązanie pola z modułem, filtr RAW, filtrowanie pól sterowanych
   próbkami i domyślny wybór grup. Wklejanie z menu rolki używa ID wskazanej
   klatki. Zakresy kontrolek porównaj ze schematem `core/src/color-presets.ts`
   i modelem danej korekty, w tym `core/src/vignette.ts`. Wartości resetu
   mają odtwarzać bieżące ustawienia domyślne.

**Odbiór AC-01.** Otwórz pustą sesję, JPEG i RAW. Porównaj widoczność oraz
kolejność sekcji i grup w Copy settings z bazą. Skopiuj tylko Exposure,
wklej z menu rolki do nieaktywnej klatki z wyłączonym Tone. Sprawdź włączenie
Tone, zachowanie pozostałych pól i pojedyncze Undo na klatce docelowej.
Wklejenie wyłącznie ustawień RAW do JPEG-a ma pokazać komunikat i pozostawić
edycje JPEG-a bez zmian.

## 2. Canvas, geometria i historia gestu

1. W `negative-workspace.tsx` odszukaj `data-photo-canvas`, `renderSource`,
   `selectionViewKey` i `historyCommand`. Wydziel widok canvasu z warstwami
   Konva i nakładkami. Zachowaj element hosta, kolejność warstw, obszar drop,
   atrybuty dostępności i `data-view-*`. `use-photo-view.ts` nadal zarządza
   zoomem i przesunięciem per klatka, z osobnymi kluczami dla Analysis area
   i Set Frame Bounds.
2. Przenieś obliczenia spod zdarzeń w `crop-overlay.tsx` i `vignette-guides.tsx`
   do funkcji przyjmujących liczby i geometrię. Odczyt prostokąta DOM i przejęcie
   wskaźnika pozostaw przy interakcji. Wykorzystaj `crop-preview.ts`,
   `navigator-geometry.ts` oraz istniejące `mapCrop`, `orientedCropGeometry`,
   `orientPoint` i `unorientPoint` z core. Zachowaj kotwicę przeciwległego
   uchwytu, proporcje kadru i ograniczenia obu promieni winiety.
3. Wydziel mapowanie kliknięcia używane przez próbniki w etapie 3. Zachowaj
   kolejność z obecnego `onClick` canvasu: pozycja względem hosta → cofnięcie
   pan/zoom → odwzorowanie obrotu i przesunięcia kadru → cofnięcie orientacji
   → znormalizowany punkt skanu. Zachowaj sprawdzanie granic i możliwość
   pobrania próbki bazy filmu z odsłoniętego marginesu.
4. Oddziel szkice Crop, Analysis area i Set Frame Bounds od zatwierdzonych
   edycji. Oprzyj operacje na dotychczasowych `beginEdit`, `commitEdit`,
   `cancelEdit` i akcjach z `use-frame-edits.ts`. Zachowaj blokady Undo
   podczas edycji szkicu oraz obsługę paska, skrótów i menu desktopowego,
   w tym natywne cofanie tekstu podczas pisania w polu.

**Odbiór AC-02.** Na obróconej i odbitej klatce przeciągnij uchwyt kadru
z ustaloną proporcją. Zatwierdź i cofnij jednym Undo. Powtórz edycję i anuluj,
sprawdzając kadr i historię. Powtórz Apply/Cancel dla obszaru analizy i obrysu
winiety. Przeciągnij promień prowadnicy do granicy drugiego promienia. Po wyjściu
z narzędzia sprawdź pozycję prowadnic i przywrócenie widoku klatki.

## 3. Próbniki i porównanie RAW

1. Wydziel sterowanie próbnikami z `negative-workspace.tsx`. Zacznij od
   `filmBasePicker`, `neutralPickerScope`, `activeColorPicker` i obsługi
   Escape. Skorzystaj z mapowania punktu z etapu 2. Zachowaj ID dokumentu,
   zależności unieważniające pierwszą próbkę pary neutralnej, wzajemne
   wykluczanie narzędzi oraz zapis punktów w układzie źródła.
2. Wydziel sterowanie porównaniem od `comparisonFile` do `comparisonRaw`.
   Zachowaj rozróżnienie między osadzonym JPEG-iem, innym osadzonym obrazem
   i brakiem podglądu. Porównanie renderuje sam RAW Decoder na tych samych
   współrzędnych co obraz osadzony. Zachowaj obsługę uchwytu i zamknięcia.
3. Zachowaj dotychczasowy podział zasobów. `use-negative-preview.ts` wybiera
   szybki lub pełny render. `use-color-negative.ts` zarządza swoim workerem,
   bitmapą wyniku i URL-em podglądu. Kod porównania zamyka bitmapę, którą
   sam utworzył przez `createImageBitmap`, również po spóźnionym zakończeniu.
   Obraz `photo.image` otrzymuje od sesji do wyświetlenia. Przy przenoszeniu
   efektów zachowaj kontrolę aktualnego pliku i sprzątanie przy zmianie źródła.

**Odbiór AC-03.** Na przyciętej, obróconej i odbitej klatce wskaż rozpoznawalny
szczegół próbnikiem koloru. Otwórz próbnik ponownie i sprawdź pozycję znacznika.
Przerwij wybór dwóch neutralnych punktów po pierwszym kliknięciu. Sprawdź RAW
z osadzonym podglądem i bez niego. W trakcie przygotowywania porównania lub
pełnego detalu przełącz RAW → JPEG → RAW. JPEG ma pokazać własny obraz,
a powrót do RAW ma odtworzyć zoom i przesunięcie tej klatki.

## 4. Kalibracja i render

1. Zacznij od `packages/core/src/color-negative.ts`. Spisz jego eksporty i
   wyszukaj ich odbiorców, w tym `photo-modules.ts`, `photo-edits.ts` oraz
   `color-presets.ts`. Pozostaw dotychczasową ścieżkę importu jako punkt
   wejścia z re-eksportami. Przenoś po jednej grupie funkcji wraz z jej typami.
2. Wydziel ustawienia i zakresy, potem kalibrację klatki, rozwiązywanie próbek
   oraz render. Przed rozdzieleniem sprawdź `resolvePhotoSamples` i `render`:
   oba korzystają z `prepareInversion`. Wspólne przygotowanie krzywych umieść
   poniżej obu wywołujących modułów w grafie zależności. Moduły wewnętrzne
   importują bezpośrednio swoje zależności. Zachowaj wspólną pętlę dla
   `renderColorNegative` i `renderColorNegative16`, typy buforów, kolejność
   działań, zaokrąglenia, obsługę alfy i histogram wejściowy.
3. Prześledź trzy drogi od tych wejść. Podgląd używa
   `color-negative.worker.ts` i `use-negative-preview.ts`. Miniatury aktywnej
   i pozostałych klatek obsługuje `use-roll-thumbnails.ts`. Eksport przez
   `export-photo.ts` i `export.worker.ts` może odczytać podgląd RAW do
   kalibracji, rozwiązać próbki i zastosować wynik do pełnej rozdzielczości.
   Zachowaj te źródła danych i dotychczasową kolejność obróbki. Przy zmianie
   opisanego przepływu zaktualizuj [diagram README](../../README.md#image-processing-pipeline)
   i [referencję pipeline’u](../IMAGE_PIPELINE.md) w tej samej zmianie.

**Odbiór AC-04.** Do porównania użyj zaakceptowanej bazy sprzed etapu 1. Odnotuj
identyfikator buildu, pliki wejściowe i zapisane ustawienia. Na bazie i kandydacie użyj tego samego
pionowego RAW z ręczną próbką bazy filmu i półprzezroczystego PNG. Porównaj
osobno podgląd, miniaturę po przełączeniu klatki oraz eksporty TIFF 16-bit,
PNG i JPEG z ich odpowiednikami z bazy. Sprawdź wymiary, orientację, położenie
kadru i winiety, kolor oraz krawędź z alfą. Dla TIFF sprawdź też głębię.
Zestaw uzupełnia [otwarte kryteria wcześniejszego refaktoru](photo-pipeline-refactor.md).

## 5. Powłoka, eksport rolki i presety

1. W `packages/editor/src/App.tsx` wydziel koordynację `exportAll`: kontroler
   anulowania, postęp, zapis wyniku, błędy i zakończenie operacji. Sprawdź
   użycia `batchAbort` w kolejce importu, anulowaniu i sprzątaniu po odmontowaniu.
   Zachowaj natychmiastową blokadę równoległego startu i importu.
   `export-negative-roll.ts` nadal przygotowuje ZIP i wynik dla każdej klatki.
   `use-photo-export.ts` prowadzi eksport pojedynczego zdjęcia.
2. W `presets/preset-controls.tsx` zacznij od `PresetLibraryControls`.
   Wydziel stan i akcje biblioteki, korzystając z istniejącego interfejsu
   kolekcji i `color-preset-store.ts`. Zachowaj ładowanie, blokadę zapisu,
   potwierdzenia, obsługę błędu, wybór kontrolowany przez rodzica i lokalny.
   Sprawdź oba miejsca użycia: edytor zdjęć używa biblioteki bezpośrednio,
   a kompozytor w Storybooku przez `PresetControls`. Osobny refaktor
   kompozytora i procesu głównego desktopu pozostaje do późniejszej oceny.

**Odbiór AC-05 — zgodność danych.** Otwórz starszy i bieżący zapis
`.framelab` oraz preset koloru, zastosuj zmianę, zapisz i odczytaj ponownie.
Porównaj wartości, pozycje próbek i stan modułów z zachowaniem bazy. Zastosowanie
presetu ma tworzyć jeden krok Undo. Sprawdź również wybór i zapis presetu
z istniejącego widoku kompozytora.

**Odbiór AC-06 — eksport rolki.** Wyeksportuj dwie różnie edytowane klatki
i sprawdź nazwy oraz zawartość ZIP. Anuluj kolejny eksport w trakcie
renderowania i rozpocznij następny. Sprawdź odblokowanie importu po zakończeniu.
Dla błędu jednej klatki sprawdź ZIP z udanymi plikami oraz komunikat z nazwą
nieudanej klatki. Gdy wszystkie klatki zawiodą, aplikacja ma wyświetlić błędy
bez zapisywania pustego ZIP.

## Stan odbioru

- Etap 1 zaimplementowany. TypeScript przeszedł. AC-01 czeka na odbiór ręczny.
- Etap 2 zaimplementowany. TypeScript, lint zmienionych plików i kontrola
  tokenów przeszły. AC-02 czeka na odbiór ręczny.
- Etap 3 zaimplementowany. TypeScript i lint zmienionych plików przeszły.
  AC-03 czeka na odbiór ręczny.
- Etap 4 zaimplementowany. TypeScript i lint zmienionych plików przeszły.
  AC-04 czeka na porównanie obrazów z bazą.
- Etap 5 zaimplementowany. TypeScript, lint całego repozytorium i kontrola
  tokenów przeszły. AC-05 i AC-06 czekają na odbiór ręczny.

Przy odbiorze etapów 2–4 sprawdź też granice zależności w diffie: widok
rysuje wykres z gotowych danych i przekazuje zdarzenia, hook koordynuje pracę,
a pomiar histogramu, przeliczanie punktów obrazu, kalibracja i render pikseli
mają wejścia w modułach TS.
Ręczny odbiór wspólnych interakcji obejmuje web i desktop. Odbiór bieżącego kandydata
`0.2.0-beta` ma [osobny plan](release-0.2.0-beta.md). Przy weryfikacji wydania
z refaktorem sprawdź jego konkretny build webowy i gotowe paczki macOS, Windows
i Linux. Brak pliku referencyjnego, możliwości
odtworzenia błędu lub środowiska odnotuj przy odpowiednim AC jako zakres
oczekujący na sprawdzenie.
