# Import RAW na desktopie i w przeglądarce

Stan: import dostępny w kodzie. Poprawka pakowania jest lokalna, a odbiór
gotowych artefaktów i zakresu dekoderów pozostaje otwarty.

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
- Format plików `.framelab` pozostaje w v1, bez migracji i zmiany powiązań
  istniejących zdjęć.

## Kryteria i wynik

| AC | Obserwowalne zachowanie | Weryfikacja | Wynik |
| -- | ----------------------- | ----------- | ----- |
| AC-01 | Wybór plików, przeciąganie i import mieszanej rolki przyjmują RAW, JPEG i PNG. Desktop otwiera też RAW przez menu i historię. Skojarzenia plików wymagają oddzielnego potwierdzenia. Każda platforma obsługuje ten sam zakres RAW co pełna konfiguracja wybranej wersji LibRaw. | Porównanie wersji i opcji kompilacji z pełną konfiguracją LibRaw oraz import tych samych rzeczywistych próbek, w tym formatów wymagających opcjonalnych dekoderów, w przeglądarce i na trzech systemach desktopowych. | Użytkownik potwierdził CR3 na desktopie macOS i w Safari oraz zgłosił błąd importu z Windows portable 0.1.1-beta. Odbiór poprawionych paczek pozostaje otwarty. |
| AC-02 | Podgląd, orientacja, detal i eksport pojedynczy oraz ZIP działają dla RAW, również bez osadzonego podglądu. Konwersja korzysta z danych liniowych, a eksport zachowuje pełną rozdzielczość klatki z uwzględnieniem kadru. | Porównanie z dotychczasowym CR3, próbkami różnych aparatów i wariantów kompresji oraz odczyt wymiarów i głębi wynikowego TIFF. | Niewykonane |
| AC-03 | Uszkodzony lub nieobsługiwany RAW wyświetla czytelny błąd bez blokowania pozostałych zdjęć. Zmiana klatki i anulowanie eksportu nie pozostawiają aktywnego dekodowania. | Próbki błędów, duży RAW, mieszana rolka i anulowanie w trakcie pracy. | Niewykonane |
| AC-04 | Istniejące pliki .framelab dla CR3 i obrazów JPEG/PNG zachowują zapisane korekty; aplikacja działa bez wysyłania zdjęć do sieci. | Ponowne otwarcie zdjęć z istniejącymi korektami i obserwacja żądań sieciowych. | Niewykonane |

## Stan pakowania i pozostałe kontrole

- W wydaniu 0.1.1-beta katalog LibRaw był przypisany tylko do konfiguracji
  pakowania macOS. W uruchomieniu deweloperskim ścieżka do lokalnej kopii
  LibRaw była ustawiana przez launcher. To tłumaczy różnicę między
  działającym importem z terminala a błędem w pobranym Windows portable.
  Konfiguracja wydania pomijała ten katalog także w AppImage.
- Lokalna poprawka dołącza do każdej paczki komplet narzędzi LibRaw i ich
  plików towarzyszących przygotowanych dla danego systemu. Po spakowaniu
  aplikacji skrypt porównuje zawartość dołączonych plików z przygotowanym
  zestawem. Windows portable zawiera trzy biblioteki Visual C++ wymagane
  przez binaria LibRaw. AppImage zawiera wykryte biblioteki kodeków JPEG,
  Little CMS i zlib. Lokalnie potwierdzono identyfikację i dekodowanie
  syntetycznego DNG przez LibRaw. Próby gotowych artefaktów oraz pełny
  zapis z przenośnego EXE na czystym Windowsie pozostają otwarte.
- Desktop używa LibRaw 0.22.3, a web LibRaw 0.22.1 w WebAssembly. Wspólny komplet
  opcjonalnych dekoderów i obsługa większych RAW-ów pozostają do potwierdzenia.
  Dotychczasowe limity wejścia to 100 MB i 50 MP. Web wymaga nagłówków COOP i COEP.
- Zakres sprawdzania gotowych paczek i buildu webowego opisuje
  [instrukcja deweloperska](../DEVELOPMENT.md).
