# FrameLab · przegląd aplikacji i ryzyk kolejnych iteracji

16 grudnia 2026 · `9b4f7fc` · [Analiza obrazu](photo-editing.md)

**Największe ryzyko kolejnych zmian to rozproszone reguły produktu.**
Pojedyncza zmiana potrafi wymagać zgodnych poprawek w formularzu, historii,
kopiowaniu, presecie, pliku i workerze. Przykład już widoczny w kodzie to
pominięcie próbki koloru przy ostrzeganiu przed zmianą presetu (A1).
Drugim priorytetem jest precyzja TIFF (F1). Oba przypadki mogą przejść
kontrolę typów i wyglądać poprawnie na zrzucie ekranu.

Przegląd statyczny objął punkty startowe, zależności edytora, wybrane ścieżki
React, modele core, granicę Electron, ustawienia, presety, budowanie i zakres
istniejących testów. Szczegółowy przepływ zdjęcia opisują F1–F7. To przegląd
przekrojowy bez wykonania testów, pomiarów, audytu bezpieczeństwa ani kontroli
każdego pliku. Opisane ryzyka dotyczą sposobu zmieniania projektu. Historia
Git nie pozwala przypisać przyczyny konkretnemu agentowi.

## Ocena zasad

| Zasada | Co już działa dobrze | Co wymaga uwagi |
| --- | --- | --- |
| DRY | Wspólny renderer, geometria kadru i schemat ustawień kolorystycznych wykorzystywany przez pliki edycji | Próbki i presety A1, limity A5, konfiguracja budowania A9 |
| KISS | Prosty start webu, sekwencyjny eksport, zwykłe funkcje obliczeniowe | Polecenia sterowane DOM A3, znaczenie zapisu ukryte w polu historii A4 |
| YAGNI | Ładowanie edytora zdjęć na żądanie, brak oddzielnego silnika dla każdej platformy | Start katalogu fontów i przeplatanie odziedziczonego kodu z aktywnym A6 |
| Jedna odpowiedzialność | Osobne moduły geometrii, kalibracji, próbek oraz zapisu | App, proces główny i hook renderera łączą reguły z zarządzaniem zasobami A7, F6 |
| Jawne kontrakty i zależności | PlatformServices, ścisły TypeScript, walidacja Zod i zachowanie danych przy błędzie odczytu | Zależności od kolejności tablic A2, niepełna walidacja relacji A8, typy platformy pobierane z hooków A7 |
| Czytelność i weryfikowalność | Diagram obrazu, opisy formatu, komentarze o własności danych, wspólne scenariusze importu | Brakuje opisu różnic między stanem trwałym i obliczonym oraz kontroli precyzji i nietypowych sekwencji A10 |

Skróty ścieżek poniżej to [edytor](../../packages/editor/src/),
[photo](../../packages/editor/src/features/photo/),
[presets](../../packages/editor/src/features/presets/),
[core](../../packages/core/src/) i [desktop](../../apps/desktop/).
Priorytety uwzględniają wpływ i prawdopodobieństwo. Scenariusze są propozycjami
weryfikacji wynikającymi z lektury kodu.

## Ustalenia

### A1 · P1 · Zmiana presetu może usunąć próbkę koloru bez ostrzeżenia

1. Na ustawieniach Default wybrać punkt neutralny w Color. W
   `photo/use-photo-samplers.ts:216–226` zapisywana jest współrzędna,
   a temperatura i odcień wracają do zera. Faktyczne wartości oblicza worker.
2. Przy pozostałych polach zgodnych z presetem
   `photo/negative-workspace.tsx:1004–1017` zwraca brak modyfikacji.
   Sprawdza parę neutralnych punktów inwersji, pomija `colorSample`.
3. `presets/preset-controls.tsx:177,223–225,577–593` uzależnia potwierdzenie
   od tej flagi. Preset z temperaturą lub odcieniem czyści współrzędną
   w `photo/use-frame-edits.ts:480–490`. Undo pozwala odzyskać poprzedni stan.

Rozdzielić pytania „czy wartości liczbowe presetu się różnią?” i „czy operacja
usunie próbkę?”. Samo dodanie flagi do dirty wpływa również na Save i Reset
(wiersze 302–310), choć format presetu nie przechowuje próbek. Reguła
zastępowania próbek jest powtórzona przy wklejaniu (434–439) i ręcznej zmianie.
Wspólny predykat powinien badać obecność pola, także gdy jego wartością jest zero.

### A2 · P2 · Zmiana kolejności może przepiąć sekcję pod obcy identyfikator

`photo/adjustment-sections.ts:9–44` nadaje sekcjom identyfikatory, jednak
`photo/copy-photo-settings.ts:31–73` i `photo/negative-workspace.tsx:713`
odczytują trzy pozycje według indeksu. Osobno istnieje `photo-sidebar-order.ts`.
Dziś kolejności są zgodne. Po zamianie dwóch wpisów kopiowanie może np.
przypisać opis Tone do klucza Color. Indeksować po module, kolejność wyświetlania
pobierać z istniejącej listy. Nie budować generatora całego sidebara.

### A3 · P2 · Przebudowa przycisku może wyłączyć polecenie menu

`App.tsx:529–538` i `desktop/src/main.tsx:303–314` wyszukują pierwszy przycisk
eksportu tym samym selektorem. Otwarcie pliku na desktopie zależy od angielskiego
aria-label. Po zmianie etykiety, opakowania lub kolejności przycisków opcjonalne
wywołanie click może nic nie zrobić. Przekazywać polecenia przez istniejący
adapter, jak dla historii. Menu i przycisk powinny wywoływać tę samą akcję
z jedną regułą dostępności. Zachować blokadę podczas dialogu i eksportu.

### A4 · P2 · Zapis ustawień rozpoznawany po obecności historyLimit

`features/settings/settings-dialog.tsx:81–90` obecnie zawsze przesyła limit.
`desktop/src/main.tsx:221–225` na tej podstawie ustawia settingsSave.
`desktop/main.cjs:517–533` używa flagi do zaproponowania kopii i zastąpienia
uszkodzonej konfiguracji. Optymalizacja formularza do wysyłania jedynie
zmienionych pól odebrałaby tę możliwość przy zmianie samego motywu.
Przekazać jawnie źródło zapisu. Automatyczny zapis jakości JPEG nie powinien
uruchamiać odzyskiwania. Pozostawić potwierdzenie i kopię zapasową.

### A5 · P2 · Limity i rozmiar porcji IPC mogą się rozejść

`photo/limits.ts:3–29` i `desktop/main.cjs:132–155,205–207,256–258,338–340,451`
powtarzają limity wejścia w kilku miejscach. Rozmiar porcji 8 MiB jest wpisany
po obu stronach IPC (`desktop/main.cjs:27,388–401`, `desktop/src/main.tsx:191–202`).
Jednostronna zmiana kroku może powodować odrzucone offsety lub luki w obrazie.
Przekazać rozmiar razem z identyfikatorem i długością dekodu. Wydzielić wartości
wspólne dla tego samego kontraktu, zachować niezależną walidację po obu stronach.
Limit pliku zdjęcia i podobny liczbowo limit biblioteki presetów mają inne znaczenie.

### A6 · P2 · Koszt uruchomienia odziedziczonego kodu

Prześledzono lokalne importy przez TypeScript preProcessFile z obu plików
`apps/*/src/main.tsx`, z aliasem @/, importami typów i literalnymi wejściami
workerów. Spośród 232 śledzonych plików .ts i .tsx edytora po wyłączeniu
.test. i .stories. osiągalnych było 149 z webu i 150 z desktopu.
W obu grafach composer ma 0/4, layers 0/4, caption 4/57 (zasoby ikon i obrazów).
To przybliżenie zależności źródeł. Nie mierzy rozmiaru paczki, nie uwzględnia
wszystkich skryptów, Storybooka i konsumentów zewnętrznych. Dwa importy SVG
z sufiksem ?raw traktowano jako zasoby.

`desktop/src/main.tsx:105–111` przed montażem czeka na listę fontów systemowych.
`desktop/src/system-fonts.ts:7–20` rejestruje kroje dla podpisów, a
`desktop/main.cjs:624–654` pobiera katalog, w tym przez proces z limitem 15 s
na macOS. To limit, nie zaobserwowany czas uruchomienia. Konsumenci flagi
i błędu są w komponowaniu i wyborze fontów. Zweryfikować użycie przez CSS
i presety, potem odroczyć odczyt do pierwszego rzeczywistego konsumenta.
Oddzielić wspólne PresetLibraryControls od adaptera layoutu
(`presets/preset-controls.tsx:55–102`). [Format odziedziczony](../PRESET_FORMATS.md)
jest opisany celowo. Sam brak ścieżki z aplikacji nie uzasadnia kasowania modułów.

### A7 · P2 · Zbyt wiele powodów do edycji tych samych plików

`App.tsx:48–144,209–284,474–545` koordynuje aktualizacje, preferencje, ostatnie
pliki, kolejkę importu i menu. `desktop/main.cjs:181–404,431–547,605–695,706+`
łączy dekoder, zapis, konfigurację i okno. Równoległe poprawki różnych funkcji
dotykają tych samych miejsc. Wydzielać po jednym kompletnym cyklu życia,
zaczynając od kolejki importu i zasobów RAW. Zachować anulowanie oczekującego
Open Recent, obsługę błędu i release po przerwanym dekodzie.

`lib/platform.ts:1–8` pobiera typ komendy z hooka React i typ repozytorium
z magazynu layoutu. Są to importy typów bez kosztu wykonania. Przenieść kontrakty
na granicę adaptera przy pracy nad komendami. Nie wprowadzać kontenera usług.

### A8 · P2 · Odczyt danych z nietypowych wcześniejszych stanów

- `presets/color-preset-store.ts:30–54,61–82` zachowuje odrzucone wpisy po
  poprawnych. Dla dwóch poprawnych presetów webowych z tym samym ID drugi
  trafia do rejected. Po usunięciu pierwszego i ponownym otwarciu drugi staje się
  poprawny i wraca pod tym samym ID. Dotyczy już uszkodzonej biblioteki.
  Zablokować modyfikację konfliktowego ID do wyjaśnienia i zachować oryginał.
  Desktop odrzuca zduplikowane ID przy odczycie katalogu
  (`desktop/src/preset-files.ts:39–61`).
- `core/photo-edits.ts:104–111` kontroluje długości i wartości list modułów,
  ale przyjmuje powtórzenia. `photo/use-frame-edits.ts:138–145` sortuje klucze
  obiektów, zachowuje kolejność tablic. Dwa równoważne zestawy mogą dać różny
  status niezapisanych zmian. Normalizować wyłącznie listy będące zbiorami.
  Zachować znaczenie braku opcjonalnych pól starszego formatu.

### A9 · P3 · Dwie definicje budowania adaptera

`scripts/dev-desktop.mjs:30–48` i `scripts/build-desktop.mjs:17–25` duplikują
konfigurację esbuild dla preset-files. Wyciągnąć wspólne opcje przy następnej
zmianie adaptera. Zostawić obserwację źródeł w dev i zbieranie materiałów
licencyjnych w buildzie. Zmieniać źródło TypeScript, nie wygenerowany CJS.

### A10 · P3 · Test lub opis może pozostać poprawny formalnie po zmianie zachowania

`e2e/photo-export.spec.ts:26–60` sprawdza głębię i dekompresję TIFF, a obraz
porównawczy sprowadza do 8 bitów. Taki przegląd może pominąć F1.
`core/color-negative.test.ts:10–40` bada wykładnik i pivot. Do oceny głębi
potrzeba osobnej asercji liczbowej na danych 16-bitowych. W tekstach
`photo/limits.ts:14,28` pozostało pre-MVP, a `docs/PRESET_FORMATS.md:3–12`
mówi o alpha przy wersji 0.2.0-beta. Opisać rzeczywiste ograniczenia i zasady
zgodności niezależnie od etykiety wydania. Zachować historyczne dowody odbioru.

## Kontrola zmian iteracyjnych i pracy agentów

Najwięcej daje sprawdzenie przejścia między stanami, także w odwrotnej kolejności.
Poniższe pytania dotyczą tylko warstw zmienianych w danym zadaniu.

| Zmiana | Co łatwo przeoczyć | Najkrótszy scenariusz do sprawdzenia |
| --- | --- | --- |
| Nowy suwak lub moduł | Domyślna wartość, bypass, pierwsza edycja, wklejanie, reset, zapis i unieważnienie cache | Wyłączyć ręcznie, zmienić, włączyć, cofnąć, zapisać i otworzyć na nowo |
| Nowy rodzaj próbki | Różnica między współrzędną, zerem, brakiem pola i wartością obliczoną | Próbka → preset → anuluj → zastosuj → Undo → eksport |
| Zmiana React lub kolejki | Spóźniona odpowiedź, podwójna subskrypcja, zamknięta bitmapa | A → B → A przy trwającym dekodzie, potem zamknięcie rolki i ponowny import |
| Nowe pole formatu | Zmiana zachowania starszego pliku przez nową wartość domyślną | Stary RAW bez rawDecoder i nowy RAW, zapis i ponowny odczyt każdego |
| Zmiana menu lub portalu | Ukryty selektor DOM, różne blokady skrótu i przycisku | Dialog otwarty i zamknięty, pole tekstowe i canvas, menu i skrót |
| Zmiana adaptera | Zaktualizowany tylko jeden koniec IPC, inny build dev i paczki | Ostatnia niepełna porcja, anulowanie, ponowna próba, wydanie na wszystkich platformach |
| Poprawka regresji | Dopasowanie testu do błędu, pozostawiony stary wariant lub fallback | Wskazać oczekiwany wynik sprzed zmiany, sprawdzić różnicę w asercjach i wyszukać stare wywołania |

W opisie zmiany wystarczą konkretne informacje o zachowaniu przed i po,
zachowanej zgodności oraz faktycznie wykonanej weryfikacji. Przed scaleniem
sprawdzić łączny diff względem bazy zadania, również usunięte asercje,
obejścia błędów i pozostałości po etapach pośrednich. Zmiana selektora lub
wzorca powinna wynikać z zaakceptowanej zmiany działania. Nie ma potrzeby
dodawania kolejnego procesu, frameworka ani obowiązkowej warstwy abstrakcji.

## Wynik refaktoru

W FrameLab 0.3.0-beta zastosowanie i reset presetu ostrzegają o zastąpieniu
próbki. Ustawienia klatki zachowują kanoniczną kolejność modułów, sekcje
mają stałe identyfikatory, a konflikt identyfikatorów presetów blokuje zmianę
kolidującego wpisu. Menu korzysta ze wspólnych akcji, zapis Settings zgłasza
źródło jawnie, a desktop nie czeka podczas startu na katalog fontów.
Import i natywna obsługa RAW mają osobne moduły. Weryfikację i otwarte
kontrole obrazu opisuje [audyt pipeline’u](photo-editing.md).
