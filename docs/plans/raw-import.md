# Import RAW na desktopie i w przeglądarce

Stan: implementacja · branch `codex/raw-import` · 2026-12-04.

## Zakres i zgodność

- Wspólny import na macOS, Windows, Linux i w przeglądarce. Wymaganie
  użytkownika obejmuje każdy fotograficzny plik RAW obsługiwany przez pełną
  konfigurację wybranej wersji LibRaw, w tym jej opcjonalne dekodery.
  Lista rozszerzeń w interfejsie pomaga wybierać pliki, a o zgodności pliku
  decyduje zawartość rozpoznana przez dekoder.
- Zgodność określa model aparatu i wariant zapisu (np. kompresja), obok
  rozszerzenia. Udokumentować wersję i opcje kompilacji dekodera oraz zakres
  potwierdzony próbkami. Źródło listy modeli: [LibRaw](https://www.libraw.org/supported-cameras).
- Desktop korzysta z natywnego LibRaw; web z kompilacji WebAssembly, uruchamianej
  w workerze i ładowanej przy pierwszym użyciu RAW. Sprawdzić dostęp do podglądu,
  liniowego RGB16 i metadanych orientacji, koszty pamięci oraz powtarzalność
  kompilacji i dystrybucję źródeł. Zweryfikować dostępność opcjonalnych
  dekoderów i ich zależności w WebAssembly. Brak zgodności któregokolwiek
  wariantu z pełną konfiguracją wymaga zgłoszenia i rozstrzygnięcia przed
  odbiorem. Zdjęcia są przetwarzane lokalnie.
- Obecna wersja to 0.0.1-alpha, a docelowa pierwsza beta to 0.1.0-beta.
  Warunkiem przejścia do bety jest potwierdzone działanie FrameLaba, w tym
  importu RAW w uzgodnionym zakresie, na Windowsie, macOS, Linuksie i w webie.
  Format plików .framelab pozostaje w v1,
  bez migracji i zmiany powiązań istniejących zdjęć.

## Kryteria i wynik

| AC | Obserwowalne zachowanie | Weryfikacja | Wynik |
| -- | ----------------------- | ----------- | ----- |
| AC-01 | Wybór plików, przeciąganie i import mieszanej rolki przyjmują RAW, JPEG i PNG. Desktop otwiera też RAW przez menu, historię i skojarzenie plików, gdzie jest dostępne. Każda platforma obsługuje ten sam zakres RAW co pełna konfiguracja wybranej wersji LibRaw. | Porównanie wersji i opcji kompilacji z pełną konfiguracją LibRaw oraz import tych samych rzeczywistych próbek, w tym formatów wymagających opcjonalnych dekoderów, w przeglądarce i na trzech systemach desktopowych. | Częściowo potwierdzone przez użytkownika: CR3 na desktopie macOS i w Safari. |
| AC-02 | Podgląd, orientacja, detal i eksport pojedynczy oraz ZIP działają dla RAW, również bez osadzonego podglądu. Konwersja korzysta z danych liniowych, a eksport zachowuje pełną rozdzielczość klatki z uwzględnieniem kadru. | Porównanie z dotychczasowym CR3, próbkami różnych aparatów i wariantów kompresji oraz odczyt wymiarów i głębi wynikowego TIFF. | Niewykonane |
| AC-03 | Uszkodzony lub nieobsługiwany RAW wyświetla czytelny błąd bez blokowania pozostałych zdjęć. Zmiana klatki i anulowanie eksportu nie pozostawiają aktywnego dekodowania. | Próbki błędów, duży RAW, mieszana rolka i anulowanie w trakcie pracy. | Niewykonane |
| AC-04 | Istniejące pliki .framelab dla CR3 i obrazów JPEG/PNG zachowują zapisane korekty; aplikacja działa bez wysyłania zdjęć do sieci. | Ponowne otwarcie zdjęć z istniejącymi korektami i obserwacja żądań sieciowych. | Niewykonane |

## Etapy

Użytkownik zlecił implementację wszystkich etapów RAW z lokalnym commitem po
każdym, bez czekania na odbiór między etapami.

1. **macOS.** Uogólnić identyfikację i dekodowanie CR3 do wspólnego interfejsu
   RAW: rozpoznanie po zawartości, podgląd, orientacja, liniowy RGB16 w pełnej
   rozdzielczości i anulowanie. Podłączyć go od importu do eksportu. Sprawdzić
   opcje używanej kompilacji LibRaw i zweryfikować reprezentatywne warianty,
   w tym dotychczasowe CR3.
   Implementacja ścieżki macOS gotowa; typecheck przeszedł, próby z aparatami
   i pełna zgodność kompilacji dekompresorów pozostają do potwierdzenia.
2. **Windows i Linux.** Dołączyć natywny LibRaw z tą samą wersją i zakresem
   dekoderów do obu paczek. Użyć interfejsu z etapu macOS. Sprawdzić gotowe
   paczki na tych samych plikach. Integracja paczek gotowa, typecheck przeszedł.
   Uruchomienie paczek Windows/Linux i dokładny zakres kompilacji do potwierdzenia.
3. **Web.** Podłączyć LibRaw w WebAssembly przez ten sam interfejs. Sprawdzić
   zgodność opcjonalnych dekoderów, limity pamięci, anulowanie i eksport dużych
   RAW-ów. Build web przechodzi i zawiera workery i plik WASM. Obecny web
   korzysta z LibRaw 0.22.1, desktop z 0.22.3. Wspólny komplet opcjonalnych
   dekoderów i obsługa większych RAW-ów pozostają otwarte. Dotychczasowe
   limity wejścia to 100 MB i 50 MP. Web wymaga nagłówków COOP i COEP.
4. Po potwierdzeniu działania na czterech platformach przygotować pierwszą
   betę na osobne polecenie. W ramach tego etapu odwzorować aktualny pipeline
   wydań FrameNote, w tym wyzwalacze i automatyczne buildy, sposób utrzymania
   changeloga i synchronizacji wersji oraz obsługę artefaktów wydań. Przed
   wdrożeniem porównać konfigurację obu repozytoriów. Użyć identyfikatorów,
   ścieżek i sekretów właściwych dla FrameLaba.

Weryfikację automatyczną uruchomić po wyraźnym zleceniu.
