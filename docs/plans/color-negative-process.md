# Proces wywoływania kolorowego negatywu

Stan: etap gotowy i zamknięty. Orientacja klatki jest w `ae659fa`,
a eksport w `d6d0f5a`. Ręczny odbiór eksportu, pełna rozdzielczość
pozytywu w podglądzie oraz pomiary jakości i wydajności pozostają
otwartymi tematami poza tym etapem. Kalibracja rolki
[odłożona](../NICE_TO_HAVE.md#kalibracja-rolki).
Gałąź: `codex/progressive-cr3-import`.

## Zakres i zgodność

- Selektor **Process** dla rolki. Pierwsza opcja to **Color Negative**, dla
  typowego kolorowego negatywu skanowanego na białym świetle. Proces wybiera
  sposób przetwarzania obrazu, niezależnie od formatu pliku wejściowego.
- Desktop jest priorytetem. Pierwszy odbiór jakości i wydajności na macOS,
  z CR3 z Canon EOS R6 Mark II. Desktop i web współdzielą interfejs React,
  model ustawień i silnik konwersji. Web ma działać lokalnie z JPEG/PNG
  oraz z RAW po potwierdzeniu zgodności i wydajności adaptera WASM.
  Gotowość webowego RAW nie blokuje odbioru desktopu. Format presetów
  pozostaje poza zakresem.
- Obrót o 90° w lewo i w prawo, odbicie poziome i pionowe, reset orientacji.
  Edycje są niedestrukcyjne. Dane sprzętu rejestrującego skan i dane analogowego
  zdjęcia są osobnymi elementami modelu.
- Prognoza kolejnego wydania zawierającego tę funkcję: `0.2.0-beta`.
  W czasie implementacji wersja pozostaje `0.1.0-beta`, a zmiany trafiają
  pod Unreleased.

## Granica dekodowania i procesu

- Import rozpoznaje format pliku i dobiera dekoder. Jeden dekoder może
  obsługiwać wiele formatów RAW. Dopisanie formatu wymaga potwierdzenia
  obsługi aparatu i wariantu pliku przez dekoder.
- Dekoder oddaje piksele RGB, wymiary, informację o przestrzeni barw i
  orientacji oraz odczytane metadane. Przed procesem FrameLab normalizuje
  piksele do ustalonego liniowego RGB o wysokiej precyzji. Oryginał
  pozostaje w sesji. Obsługiwane JPEG i PNG przechodzą przez ten sam etap
  normalizacji.
- Proces dostaje znormalizowane piksele i parametry. Demosaikowanie
  oraz interpretacja danych konkretnego aparatu należą do dekodera.
  Kalibracja maski, odwrócenie i tonowanie należą do procesu.
  Metadane źródłowe i analogowe są obsługiwane obok potoku pikseli.
- Obecne `sips → PNG` obsługuje podgląd POC. W trakcie próbki jakości
  zweryfikować jego przydatność do konwersji i w razie potrzeby zastąpić
  adapter dekoderem dającym liniowe dane bez wcześniejszego tonowania.
  Podgląd roboczy przechowuje znormalizowane piksele w ograniczonej pamięci;
  późniejszy eksport użyje tych samych ustawień w pełnej rozdzielczości.
- Kandydat na wspólny dekoder: LibRaw skompilowany do WebAssembly i
  uruchamiany w Web Workerze. Porównać z POC czas do miniatury, czas do
  edytowalnego pozytywu i szczytowe użycie pamięci na tych samych CR3.
  Jeśli desktop potrzebuje natywnego dekodera, obsłużyć go osobnym
  adapterem z tym samym wyjściem liniowego RGB. Web używa adaptera
  działającego w przeglądarce, bez usług Electron.
  JPEG osadzony w RAW może zasilić szybką miniaturę, jeśli jest dostępny.
  Konwersja korzysta ze zdekodowanego liniowego RGB. Dla suwaków zacząć
  od podglądu w pamięci, a WebAssembly SIMD rozważyć po profilowaniu.
- Wspólny kontrakt obejmuje polecenia edytora, parametry procesu, reguły
  konwersji i wynik podglądu. Desktop i web mogą osobno realizować dostęp
  do plików, dekodowanie, kolejkę, cache i obliczenia pikselowe. Natywny
  backend desktopowy może trzymać pełne bufory przy dekoderze i przekazywać
  rendererowi gotowe podglądy. Nie ograniczać desktopu limitem pamięci,
  sposobem przechowywania ani dostępnością wielowątkowości w przeglądarce.
  Porównywać jakość obrazu na tych samych wejściach i parametrach; progi
  wydajności i limity zasobów dobierać osobno na każdej platformie.

## Etapy

### Wynik porównania dekoderów

Na Apple M1 Pro z macOS 27.2.1 wykonano po jednym pomiarze każdego
wariantu na dwóch lokalnych plikach C-RAW z Canon EOS R6 Mark II. Czas
obejmuje proces i zapis wyniku na dysk; dla `sips` także kopię wejścia.
RSS dotyczy procesu narzędzia. Pomiary nie obejmują IPC, renderowania
w Electronie ani całej sesji rolki.

| Ścieżka | Czas | Maks. RSS | Wynik |
| ------- | ---- | --------- | ----- |
| `sips → PNG` | 4,52 s na plik | 680–692 MiB | 6000 × 4000, 16-bitowy Display P3 |
| LibRaw 0.22.3, `dcraw_emu -4 -w -o 1 -T` | 0,96–0,99 s | 250 MiB | 6022 × 4024, liniowe sRGB 16-bit |
| LibRaw 0.22.3, te same opcje + `-h` | 0,31 s na plik | 105 MiB | 3011 × 2012, liniowe sRGB 16-bit |

Dekoder desktopu: natywny LibRaw w osobnym procesie. Pełny podgląd
używa RGB ze stdout i koduje JPEG do wyświetlenia; przy awarii wraca
do `sips`. Pozytyw w podglądzie korzysta z osobnego liniowego RGB16
z LibRaw w połowie rozdzielczości. JPEG i PNG korzystają z tego samego
silnika po linearyzacji w Web Workerze. Do odbioru otworzyć obie klatki
referencyjne, porównać **Negative / Positive** i przełączyć klatkę podczas
konwersji. Kontrola typów i kompilacja desktopu przeszły. Testy i próba
we wcześniejszym etapie pozostają niewykonane. Eksport renderuje pełną
rozdzielczość z liniowego RGB16 dla CR3 i pełnych pikseli dla JPEG/PNG;
potwierdzenie jakości wyniku CR3 pozostaje otwarte.
Połowa rozdzielczości jest kandydatem na szybki podgląd edycji.
Wersja pełna ma inny obszar obrazu niż wynik `sips`. Uzgodnić orientację
i kadr, zanim podmienimy podgląd. Porównać jakość pozytywów z
RawTherapee po wpięciu procesu, doprecyzować przestrzeń roboczą i
sprawdzić również zwykły RAW. WASM pozostaje kandydatem dla webu.
LibRaw zgłasza etap i iterację w callbacku. Przed zaprojektowaniem
paska 0–100% ustalić, które etapy raportują użyteczny postęp.

### Klatki odniesienia

Pary `IMG_4040.CR3` / `IMG_4040.tif` i `IMG_4041.CR3` /
`IMG_4041.tif` są lokalnymi próbkami użytkownika. TIFF-y to pozytywy
wyeksportowane z RawTherapee 5.13, RGB 16-bit, profil RTv4_sRGB,
3400 × 2270. Kadrowanie i odbicie poziome są już zapisane w referencjach,
więc do porównania należy odtworzyć geometrię na pochodnej CR3 i
porównywać ten sam fragment w tej samej przestrzeni barw. Użyć par
do oceny skóry, cieni i zachowania różnych dominant światła.
Pliki źródłowe i ich pochodne pozostają poza Git.

Próbka konwersji porównuje prototyp automatyczny z TIFF-ami w
`release/decoder-evaluation/negative-comparison.jpg`. Użyto liniowego
RGB LibRaw, estymacji bazy per kanał z wnętrza klatki i tej samej krzywej
dla obu zdjęć. W prototypie kadr jest przybliżony i odbity poziomo.
Pozytywy mają za jasne cienie. Druga klatka ma żółtą dominantę względem
referencji. Dopasowanie balansu i krzywej pozostaje częścią odbioru.

### Pozostałe prace

Pierwszy etap wdrożenia to desktopowy import progresywny. Pokazać rolkę
z osadzonych podglądów, gdy są dostępne, i nadać priorytet dekodowaniu
aktywnej klatki. Ograniczyć kolejkę, anulować zbędne zadania i utrzymywać
budżet pamięci cache. Jeżeli plik nie ma osadzonego podglądu, użyć
dekodera do przygotowania miniatury w tle. Dotychczasowy dekoder może
obsłużyć import podczas porównania z LibRaw. Wybór właściwego dekodera
do konwersji poprzedza wdrożenie pozytywu, żeby ocena koloru korzystała
z docelowych danych wejściowych.

Pomiary porównawcze wykonać na tej samej rolce i maszynie. Osobno
zanotować zimny import, pierwszy pozytyw, powrót do klatki z cache,
reakcję suwaka i szczyt pamięci. Proponowane cele do potwierdzenia po
pomiarze bazowym: pierwsza miniatura poniżej 1 s, pozytyw aktywnej
klatki poniżej 3 s, powrót z cache poniżej 150 ms, reakcja suwaka
poniżej 50 ms dla podglądu roboczego.

Import i widok klatki na macOS korzystają z osadzonego JPEG, jeśli
FrameLab znajduje rozpoznany podgląd Canon. Po wyświetleniu JPEG aktywna
klatka dekoduje RAW w tle i podmienia obraz z zachowaniem kadru. Wybór
klatki i zoom pozostają dostępne. Wynik nieaktualnego dekodowania jest
odrzucany. Pliki bez użytecznego JPEG korzystają z pełnego dekodowania
od razu. Cache trzyma do trzech klatek i ogranicza szacowane bufory do
160 MiB, z wyjątkiem aktywnej klatki. Odbiór i pomiary na rzeczywistej
rolce są otwarte.

1. **Próbka jakości.** Wybrać kilka CR3 z tej samej rolki, w tym klatkę z
   widoczną czystą maską, neutralne szarości, skórę i trudniejszą ekspozycję.
   Przygotować pozytywy z RawTherapee jako punkt odniesienia. Sprawdzić,
   jakiego profilu i głębi dostarcza obecna ścieżka `sips`, oraz ile trwa
   dekodowanie. Do docelowego przetwarzania CR3 uzyskać liniowy obraz o
   wysokiej precyzji. Dla JPEG/PNG respektować profil wejściowy i przeliczać
   wartości na liniową przestrzeń roboczą przed odwróceniem.
2. **Proces i rolka.** Dodać jeden silnik: normalizacja względem próbki
   czystej maski, odwrócenie per kanał, poziomy i balans pozytywu. Porównać
   krzywe potęgowe inspirowane RawTherapee z wynikami wzorcowymi. Dać
   automatyczny punkt startowy, **Sample film base** z obszaru maski,
   **Pick neutral** na pozytywie i podgląd **Negative / Positive**.
   Do estymacji zakresu używać obszaru obrazu, z pominięciem ramek i
   perforacji. Przy braku maski umożliwić regulację bez wymuszania próbki.
   Wspólne ustawienia procesu i maski na rolkę, ekspozycja, kontrast i
   balans jako korekty klatki. Trzymać ostatnio używane podglądy w
   ograniczonej pamięci i aktualizować je bez ponownego dekodowania RAW po
   każdej zmianie suwaka. Podczas ruchu suwaka przeliczać roboczy obraz
   o niższej rozdzielczości. Po zatrzymaniu ruchu wyrenderować dokładniejszy
   obraz w tle z najnowszymi parametrami i pominąć nieaktualne wyniki.
   Zmierzyć pierwszy podgląd, ponowne przełączenie
   klatki i aktualizację po zmianie ustawień.
3. **Orientacja.** Uwzględnić orientację źródłową raz, po czym stosować
   obroty i odbicia użytkownika w osiach aktualnie wyświetlanego obrazu.
   Uzgodnić transformację podglądu, miniatury, Navigatora i współrzędnych
   próbnika. Zmiany niezależne dla każdej klatki.
   Zaimplementowano obrót ±90°, odbicia w osiach wyświetlanego obrazu i
   reset. Ręczny odbiór obejmuje zestaw obrót → odbicie, zmianę klatki,
   podgląd Negative / Positive oraz reset. Oryginał pozostaje bez zmian.
   Kontrola typów i kompilacja desktopu przeszły. Ręczny odbiór otwarty.
4. **Pełna rozdzielczość i eksport.** Renderować pozytyw ze źródłowych
   pikseli po zastosowaniu korekt oraz orientacji klatki. Umożliwić eksport
   aktualnej klatki lub całej rolki jako 16-bitowy TIFF, PNG albo JPEG.
   Eksport rolki pobiera jeden ZIP z osobnym plikiem na klatkę. W desktopie
   wskazanie miejsca zapisu obsługuje natywne okno, a web pobiera plik.
   Pokazywać postęp przetwarzania rolki i błędy z nazwą klatki. Oryginały
   pozostają nietknięte. TIFF jest przeznaczony do dalszej edycji w
   Lightroom Classic. W tej iteracji eksport zapisuje piksele bez edycji ani
   przenoszenia metadanych źródłowych; edycja
   [metadanych analogowych](../NICE_TO_HAVE.md#metadane-analogowe) pozostaje
   odłożona.

   CR3 do eksportu dekodować LibRaw w pełnej rozdzielczości do liniowego RGB16.
   JPEG/PNG dekodować w pełnej rozdzielczości w workerze przeglądarki. TIFF
   zapisuje 16-bitowe kanały RGB; PNG i JPEG zapisują 8 bitów na kanał przy
   użyciu kodera przeglądarki.
   Przy eksporcie całej rolki renderować klatki kolejno i zwalniać bufory po
   dodaniu każdej do ZIP-a.

## Kryteria odbioru

### Algorytm pierwszej wersji

1. Zdekodować skan z uwzględnieniem profilu wejściowego i pracować w liniowym
   RGB. Dla CR3 najpierw sprawdzić, jaki materiał daje dekoder.
2. Próbkować wnętrze klatki, przy estymacji pomijając obrzeża i piksele ze
   sklipowanym kanałem. W trybie Auto oszacować punkt startowy z jasnych
   obszarów negatywu, odporną statystyką per kanał. To przybliżenie,
   które przy skanach bez marginesu może zależeć od sceny. Jeśli użytkownik
   wskaże czystą maskę, zastąpić estymatę medianą RGB z próbki.
3. Względem tej bazy obliczyć gęstość per kanał:
   `D = -log10(max(epsilon, RGB / baza))`. Zastosować monotoniczną krzywą
   pozytywu z ustalonymi proporcjami kanałów i wspólną korektą zakresu
   tonalnego. Unikać niezależnego rozciągania histogramu każdego kanału
   na każdej klatce, żeby ograniczyć skoki koloru w obrębie rolki.
4. Zastosować ustawienia klatki i dopiero potem przeliczyć obraz do
   przestrzeni podglądu. Porównać wariant z pełnym marginesem i tym samym
   skanem przyciętym do obrazu. Scena z silną dominantą jest osobnym
   przypadkiem odbioru. Progi auto i przebieg krzywej dobrać na próbkach.

### Interfejs

- **Process**: `Color Negative`, przełącznik **Negative / Positive**
  i podgląd pozytywu od razu po imporcie.
- **Film Base**: `Auto` domyślnie, opcjonalne **Sample film base** z widoku
  negatywu i powrót do `Auto`. Wspólna próbka dotyczy zgodnie zeskanowanej
  rolki. Pierwsze ustawienie auto można skopiować na rolkę po ocenie klatki.
- **Tone**: **Exposure**, **Contrast**, **Highlights**, **Shadows**,
  **Whites**, **Blacks**. **Color**: **Temperature**, **Tint**,
  **Saturation**, **Pick neutral**. Regulacje dotyczą aktualnego pozytywu.
  Suwaki startują od zera i mają reset do automatycznego pozytywu.

Podczas zmiany suwaka worker renderuje obraz roboczy co trzeci piksel,
a po 150 ms bez zmian renderuje aktualny podgląd w jakości źródła
roboczego. Dane klatki i kalibracja pozostają w workerze podczas
edycji. W odbiorze porównać ustawienia dwóch klatek, reset i próbnik
neutralnego szarego obszaru. Kontrola typów i kompilacja desktopu przeszły.
Odbiór w aplikacji i pomiary responsywności pozostają otwarte.

### Odbiór etapów

| AC | Obserwowalne zachowanie | Weryfikacja |
| -- | ----------------------- | ----------- |
| AC-01 | Rolka ma selektor procesu i domyślną opcję Color Negative. | Ręczny odbiór importu i zmiany widoku pozytyw/negatyw. |
| AC-02 | Jedna próbka maski działa dla zgodnej rolki, a korekta klatki dotyczy tylko tej klatki. | Porównanie CR3 z pozytywami RawTherapee, także przy braku widocznej maski. |
| AC-03 | Zmiana ustawień i powrót do klatki z podglądem w pamięci nie powtarzają dekodowania RAW. | Pomiar na rolce CR3; próg ustalić po pomiarze bazowym. |
| AC-04 | Obrót, oba odbicia i reset są spójne w podglądzie, miniaturze i Navigatorze. | Ręczna weryfikacja na asymetrycznym zdjęciu z orientacją EXIF. |
| AC-05 | Można wyeksportować bieżącą klatkę jako 16-bitowy TIFF, PNG albo JPEG z korektami i orientacją. | Ręczny eksport każdego formatu; porównać wymiary, orientację i wygląd. |
| AC-06 | Eksport całej rolki tworzy jeden ZIP z osobnym pozytywem każdej klatki i widocznym postępem. | Ręczny eksport wieloklatkowej rolki i inspekcja zawartości ZIP. |
| AC-07 | Eksport nie modyfikuje źródeł; wyjście nie przenosi metadanych źródłowych. Błąd wskazuje klatkę, która go spowodowała. | Porównać źródłowe pliki przed i po eksporcie oraz sprawdzić wynik i komunikat błędu. |

AC-03 ma zaimplementowany cache podglądów. Pomiary i przeliczanie
ustawień procesu pozostają otwarte. Pozostałe kryteria oczekują na
implementację. Testy uruchamiać jedynie na wyraźne polecenie użytkownika.

## Źródła

- [RawPedia: Film Negative](https://rawpedia.rawtherapee.com/Film_Negative)
- [RawTherapee: parametry i podpowiedzi narzędzia Film Negative](https://github.com/RawTherapee/RawTherapee/blob/dev/rtdata/languages/default)
