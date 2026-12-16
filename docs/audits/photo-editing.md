# Przegląd edycji zdjęcia w FrameLab

16 grudnia 2026 · rewizja `9b4f7fc`

**Najpierw warto poprawić precyzję TIFF i decyzję o pobieraniu detalu RAW.**
Wspólny renderer i podział obliczeń w core warto zachować. Najwięcej zbędnej
pracy widać na granicach między stanem edytora, workerami i dekoderami.
Nie ma podstaw do przepisywania całego silnika.

To przegląd statyczny kodu wspólnego i adapterów, od otwarcia pliku po zapis.
Nie uruchamiano aplikacji, testów ani profilera. Liczby poniżej wynikają z kodu.
Nie ustalono, który etap dominuje w czasie wykonania ani ile wynosi szczyt pamięci.
P1 oznacza wpływ na dane wyjściowe lub potencjalnie kosztowne żądanie podczas
edycji, P2 powtarzalny koszt lub ryzyko niespójności, P3 utrzymanie kodu.
Ścieżki bez prefiksu odnoszą się do [features/photo](../../packages/editor/src/features/photo/),
a core do [packages/core/src](../../packages/core/src/).

## Przepływ i granice odpowiedzialności

| Etap | Gdzie czytać | Ocena |
| --- | --- | --- |
| Import i sesja | `use-photo-session.ts:265–380`, `load-photo.ts:45–89`, `raw-embedded-preview.ts:15–108` | Kopia zakodowanego źródła uniezależnia późniejszy eksport od pliku na dysku. Identyfikacja duplikatów następuje po przygotowaniu obrazu. RAW bez osadzonego podglądu może wymagać najpierw dekodu do wyświetlenia, potem liniowego. |
| Dokument i historia | `use-frame-edits.ts:72–145,211–305,471–522`, `edit-history.ts:155–191`, `core/photo-modules.ts:22–58` | Rozdział wartości zapisanych i efektywnych pozwala wyłączać moduły bez utraty ustawień. Historia grupuje gest. Koszt wyliczeń po każdej zmianie rośnie z rolką (F3). |
| Zapis i odczyt | `photo-edit-storage.ts:65–176`, `use-photo-edit-actions.ts:82–99,243–279`, `core/photo-edits.ts:155–211` | Walidacja schematu i skrótu źródła, zapis migawki i ponowne porównanie przed zamknięciem chronią edycje. Starsze pliki bez rawDecoder wyłączają dopasowanie, nowe RAW domyślnie je włączają. Zachować tę różnicę. |
| Dekod i kalibracja | `use-color-negative.ts:223–254`, `color-negative.worker.ts:97–151`, `core/negative-samples.ts:134–185,261–314` | Dopasowanie RAW poprzedza bazę filmu, obszar analizy, punkty neutralne i próbkę koloru. Kalibracja robocza pozwala zachować odniesienie dla różnych rozdzielczości. Koszty F4 i F5. |
| Render i pomiary | `core/negative-render.ts:105–255`, `photo-histogram-data.ts:1–50` | Jedna pętla dla obu głębi. Histogram Input Levels mierzy luminancję po ekspozycji. RGB mierzy skan lub wynik przed geometrią. Zachować różne punkty pomiaru. Precyzję ogranicza F1. |
| Podgląd, detal i rolka | `use-negative-preview.ts:23–101`, `use-raw-comparison.ts:70–96`, `use-roll-thumbnails.ts:150–233` | Jeden render w toku na instancję, ostatnie żądanie oczekuje, finalizacja po 150 ms. Miniatury tła powstają kolejno. Limit 3 obrazów i 48 MiB dotyczy oszacowania bitmap w cache podglądu, nie całej sesji. F2, F6. |
| Geometria i eksport | `core/frame-crop.ts:37–58`, `export-photo.ts:58–130`, `export.worker.ts:189–325` | Wspólny środek, rozmiar i znak kąta. TIFF używa własnej interpolacji, PNG i JPEG Canvas. Zachować osobne reguły alfy, czarny margines i XMP. F7. |
| Eksport rolki | `export-negative-roll.ts:34–79`, `use-roll-export.ts:25–54`, `../../lib/stored-zip.ts:14–53` | Sekwencyjny eksport ogranicza równoczesne rendery. ZIP zatrzymuje gotowe pliki do limitu 1 GB, CRC liczy porcjami w wątku wywołującym. Po błędzie jednej klatki zapisuje udane i raportuje błędy. |

## Ustalenia według priorytetu

### F1 · P1 · TIFF traci część precyzji przed zapisem

[Renderer](../../packages/core/src/negative-render.ts) w wierszach 45, 92–103,
144–153 i 242–251 stosuje dla obu głębi tę samą siatkę 4096 liniowych wartości.
Indeks zaokrągla przed kodowaniem sRGB. Dla neutralnego skanu bez korekt
wartości RGB16 od 0 do 8 włącznie dają indeks 0, bo
`round(8 / 65535 × 4095) = 0`. Dokładna funkcja sRGB dla 8 dałaby
`round(12.92 × 8) = 103` w skali 16-bitowej.

[Enkoder](../../packages/editor/src/features/photo/export-tiff.ts) zapisuje prawidłowe
16 bitów na kanał. Ograniczenie do najwyżej 4096 kodów na kanał dotyczy
wyniku renderera przed interpolacją i kompozycją alfy. Może pogorszyć
gradienty w cieniach przy dalszej obróbce. Widoczności na zdjęciach nie oceniano.
Oddzielić transfer wyjściowy od tablicy korekty tonu. Dla TIFF porównać
bezpośrednią funkcję sRGB z interpolowaną tablicą o odpowiedniej dokładności.
Samo powiększenie tablicy bez zmiany indeksowania nie rozwiązuje problemu.

### F2 · P1 · Rozdzielczość szkicu steruje pobieraniem pełnego RAW

`negative-workspace.tsx:487–509` porównuje skalę z wymiarami
`previewPositive.image`. W trakcie zmiany suwaka
`color-negative.worker.ts:145–153` używa kroku 3. Dla źródła 6000 × 4000
i roboczego 3000 × 2000 szerokość szkicu wynosi 1000. Przy ręcznym zoomie
i `scale × pixelRatio = 0.30` próg zmienia się z 0.50 na 0.167.
Bez zmiany zoomu szkic kwalifikuje się do detalu, a wynik końcowy już nie.

Jeśli efekt zdąży wykonać się przed końcem gestu, może wystartować dekod
pełnego RAW, który za chwilę zostanie anulowany. Blokada szkicu w `pump`
nie blokuje startu dekodera (`use-color-negative.ts:121–143,223–258`).
Użyć stabilnych wymiarów roboczych z `previewPositive.sourceDimensions`
przekazywanych przy `ready`. Osobno zachować zachowanie przed pierwszym wynikiem.

### F3 · P2 · Zmiana jednej klatki przelicza całą rolkę

`use-frame-edits.ts:138–145,211–214,257–305` kopiuje mapę dokumentów,
odbudowuje cztery mapy wyjściowe i dla N klatek wywołuje 2N razy
serializację ze sortowaniem kluczy. Dla 36 klatek to 72 serializacje
na przeliczenie statusu zmian. `App.tsx:200–207` odbudowuje listę eksportową,
a `use-roll-thumbnails.ts:150–171` wyprowadza ponownie rewizje.
To koszt CPU na głównym wątku. Porównanie rewizji chroni przed renderem
wszystkich miniaturek.

Dodatkowo `renderSettings` jest indeksowane całym obiektem klatki.
Przy wyłączonym choć jednym module korekcji `enabledAdjustments` tworzy
nowy obiekt także po zmianie autora lub kadru. `use-color-negative.ts:75–78,134–144`
interpretuje zmianę referencji jako zmianę pikseli. Klucz porównania zapisu
należy zachować osobno od tożsamości parametrów renderera. W historii
`edit-history.ts:253–323` warto zmierzyć ponowne kodowanie JSON w UTF-8
przy przycinaniu historii po gestach.

### F4 · P2 · Web wykonuje dwie zbędne konwersje liniowego RAW

`apps/web/src/raw.ts:51–79` ma już Uint16Array, lecz w adapterze wywoływanym
z głównego wątku zapisuje każdą próbkę do PPM. Worker w
`read-negative-source.ts:3–17` odczytuje ją do kolejnej tablicy.
Dla 24 MP to 72 mln zapisów i 72 mln odczytów, po 144 MB na bufor RGB16.
To rozmiary danych, nie pomiar pamięci procesu. Transfer PPM do workera
już korzysta z listy transferowej.

Rozważyć typ rozłączny PPM lub RGB16 z wymiarami. Zachować ścieżkę PPM
dla adaptera desktopowego, w tym odczyt porcjami po 8 MiB
(`apps/desktop/src/main.tsx:180–206`). Przed transferem RGB16 sprawdzić
własność bufora po zwolnieniu LibRaw, przesunięcie widoku i możliwość transferu.

### F5 · P2 · Render powtarza obliczenia niezależne od suwaka

- `color-negative.worker.ts:115–151` i `export.worker.ts:236–254` przygotowują
  skalibrowaną klatkę również dla skanu bez inwersji. Bez referencji
  `core/negative-calibration.ts:158–188,245–279` zbiera próbki, liczy percentyle
  i tworzy trzy krzywe po 65 536 elementów. W trybie skanu renderer czyta
  liniowe RGB. Podgląd używa jednak analizy także do uruchomienia detalu.
  Rozdzielić gotowość źródła od gotowości kalibracji przed jej odroczeniem.
- Przy zapisanym punkcie bazy i obszarze `core/negative-samples.ts:150–167`
  liczy kalibrację całego wnętrza przed próbą obszaru. Poprawny obszar
  zastępuje ten wynik. Wyliczać wariant zapasowy dopiero po niepowodzeniu.
  Zmiana samego kontrastu nie zmienia próbek.
- `core/negative-render.ts:92–103,141–144` odbudowuje transfer sRGB zależny
  wyłącznie od głębi. Można zachować go przez czas życia workera.
  Zmiany tablicy dla TIFF rozliczać osobno w F1.

### F6 · P2 · Nawigator i miniatury mają kilka ścieżek tworzenia tego samego rodzaju obrazu

`color-negative.worker.ts:154–183` czeka na PNG do 320 px przed przekazaniem
bitmapy, również dla zadań tła. `use-roll-thumbnails.ts:58–80,196–216`
bierze bitmapę i koduje własny WebP przez synchroniczne `toDataURL`
w `render-photo-overview.ts:15–52`. Dla kadru `negative-workspace.tsx:617–632`
tworzy dodatkowy PNG. `photo-sidebar.tsx:354–370` wybiera go zamiast PNG workera.
Przy zmianie między kadrowanymi zdjęciami stan z adresem poprzedniej klatki
nie ma klucza źródła. Do czasu następnego requestAnimationFrame istnieje
ryzyko wyświetlenia poprzedniego kadru.

Zamawiać tylko potrzebne wyniki. Powiązać gotowy podgląd kadru ze źródłem,
geometrią i rewizją. W `use-photo-geometry-tools.ts:191–195` pełny prostokąt
jest rozpoznawany przez referencję. Po odtworzeniu z JSON identyczny pełny
kadr przy aktywnym module trafia na ścieżkę kadrowania. Porównać współrzędne.

### F7 · P2 · Eksport ma kilka pełnowymiarowych buforów

`export.worker.ts:41–75,102–175,253–269` po wyrenderowaniu TIFF może
alokować osobno obrócony obraz i wycinek. `export-tiff.ts:23–31`
kopiuje próbki do kolejnego bufora little-endian. Dla dopuszczonych
50 MP jeden pełny RGB16 to 300 MB. Brak obrotu i pełny kadr mają już
ścieżki bez kopiowania. Dla rastra z próbkami lub automatyczną inwersją
`export.worker.ts:203–205,229–233` może dwukrotnie wywołać createImageBitmap
na tym samym pliku. Zmierzyć osobno te przypadki. Dłuższe trzymanie jednej
bitmapy może zwiększyć szczyt pamięci. Przy potwierdzonym problemie TIFF
najpierw połączyć obrót i kadr w jedno mapowanie do bufora wynikowego.

## Czytelność, podział i opis · P3

[Opis pipeline’u](../IMAGE_PIPELINE.md) i diagram README dobrze pokazują
kolejność operacji. Nazwy funkcji core opisują etapy. Komentarze przy
zachowaniu luminancji, współrzędnych próbki i własności pliku wyjaśniają
decyzje. Pętlę pikselową warto zostawić razem. Najtrudniej prześledzić
zależności czasowe i ustalić, które dane wolno ponownie wykorzystać.

- `use-color-negative.ts:80–283` łączy kolejkę, cache, timery, protokół
  wiadomości i zwalnianie zasobów. Udokumentować, dlaczego starszy szkic
  może zostać pokazany, a starszy wynik końcowy jest odrzucany (189–215).
  Wskazać właściciela ImageBitmap i moment zwolnienia URL.
- `use-negative-preview.ts:28–99` ręcznie porównuje część parametrów.
  `NegativeAdjustments` zawiera ustawienia, współrzędne i wyniki analizy.
  Wydzielić wynik przygotowania klatki współdzielony przez preview, detal
  i eksport. Opisać, że próbki są rozwiązywane na wejściu roboczym i kiedy
  wyniki tracą ważność. Obecne ścieżki nie dowodzą rozbieżności kolorów.
- `negative-workspace.tsx:329–368,487–530,617–646` nadal decyduje o poziomach,
  detalu i obrazach nawigatora. Przenieść te reguły do odpowiednich hooków.
  `use-photo-samplers.ts:12–77` powtarza typ geometrii i wiele parametrów
  widoku. Użyć wspólnego typu wyniku geometrii i nazwanego zestawu danych
  do mapowania punktu. Sama liczba wierszy nie uzasadnia podziału JSX.
- W opisie technicznym doprecyzować precyzję transferu, próg detalu,
  rozdzielczości robocze, limit ZIP i zgodność starszych plików. Wskazać
  wyjątek RAW Decoder od ogólnego stwierdzenia o wyłączonych modułach.
  JPEG i PNG przechodzą przez 8-bitowe ImageData przed linearyzacją
  (`read-negative-source.ts:40–78`). Zapis RGB16 nie odzyskuje utraconych bitów wejścia.

## Wynik refaktoru

Zmiany włączone do FrameLab 0.3.0-beta. TIFF stosuje transfer sRGB przed
zaokrągleniem do 16 bitów. Detal RAW korzysta ze stabilnego progu, kolejka
odrzuca spóźnione wyniki końcowe, a nawigator wiąże kadr z bieżącym obrazem.
Workery współdzielą przygotowanie klatki liniowej. Szczegóły działania
opisuje [referencja pipeline’u](../IMAGE_PIPELINE.md).

Na gałęzi refaktoru przeszło 583 testów jednostkowych, pięć scenariuszy
Chromium na buildzie produkcyjnym i test Electron na macOS z natywnym
LibRaw oraz zapisem obróconego TIFF przez polecenie menu. Przeszły też
TypeScript, lint, kontrola tokenów i kompilacja desktopu.

Otwarte kontrole ręczne obejmują próg detalu podczas ruchu suwaka na dużym
RAW, przełączanie między kadrowanymi klatkami oraz odczyt dawnych plików
na rzeczywistych zdjęciach. Zachowano wcześniejsze kryteria odbioru
[pipeline’u](../plans/photo-pipeline-refactor.md) i
[widoku](../plans/photo-workspace-refactor.md). Gotowe paczki wymagają
osobnej weryfikacji. Pomiary wydajności i optymalizacje od nich zależne
pozostają [odłożone](../NICE_TO_HAVE.md).
