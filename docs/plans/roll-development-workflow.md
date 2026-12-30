# FrameLab jako cyfrowa wywoływarka negatywów

Stan — implementacja workflow do odbioru na `codex/roll-development-workflow`.
Projekt rolki, wspólne wywołanie, siatka, zapis, ponowne otwarcie i eksport są
wdrożone. Dotychczasowy ekran jest ekranem startowym. Polecenie **File → New roll**
otwiera przygotowanie rolki. **Open roll** przekazuje klatki do tego samego
podglądu, paska klatek i narzędzi geometrii oraz eksportu. Dla zatwierdzonej
rolki moduły korekt klatki ustępują wspólnej konwersji. ColorPlus 200 ma profil wstępny. Strojenie i ocena koloru na tym
materiale oraz ręczny odbiór webu i paczek pozostają otwarte.

Punktem wyjścia są [kontekst produktu](../PRODUCT.md), [diagram pipeline’u](../../README.md#image-processing-pipeline) i [referencja przetwarzania](../IMAGE_PIPELINE.md). [Wcześniejszy plan procesu](color-negative-process.md) opisuje próbkowanie maski i wspólne parametry rolki. [Notatka o CR3](cr3-channel-clipping.md) dokumentuje utratę danych kanału przed inwersją. Plan opiera się na tej dokumentacji.

## Praca z rolką

1. Utwórz projekt, wybierz film i zaimportuj skany. Otwarty projekt można uzupełnić o kolejne klatki.
2. Wybierz gotową konfigurację dla filmu i stanowiska albo wskaż czysty, nienaświetlony fragment na jednym skanie. FrameLab zapisze pomiar maski i ustawienia referencyjne tego skanu. Próbkę można pobrać również z osobnego skanu nienaświetlonej taśmy. Własną kalibrację można zapisać do ponownego użycia.
3. Przelicz rolkę w tle i pokazuj gotowe pozytywy w siatce w kolejności projektu. Kliknięcie otwiera detal z podglądem, obrotem, odbiciem i kadrem. Zmiana profilu lub kalibracji aktualizuje całą siatkę. Klatki oczekujące i błędy mają własny stan. Błąd jednego pliku pozwala obejrzeć i wyeksportować pozostałe klatki pojedynczo.
4. Zapisz projekt i wyeksportuj wybraną klatkę lub całą rolkę. Zachowaj TIFF 16-bit do Lightrooma oraz obecne PNG, JPEG i ZIP rolki. Eksport całej rolki wskazuje brakujące lub błędne pliki przed zakończeniem i wymaga jawnego potwierdzenia, jeśli użytkownik wybierze eksport tylko dostępnych klatek.

Szybkie otwarcie pojedynczego skanu prosi o wybór profilu filmu. Używa tego samego modelu projektu z jedną klatką i tym samym renderowaniem. Zapis projektu jest opcjonalny. Zakres interfejsu obejmuje ustawienia wywołania, kontrolę wyniku, geometrię i eksport. Korekty fotograficzne trafiają do Lightrooma.

## Architektura i dane

`packages/core` przechowuje schematy, reguły zgodności i wyliczania kompensacji oraz wspólną funkcję renderującą pozytyw z przygotowanych parametrów. `packages/editor` obsługuje wspólny ekran projektu, próbnik, siatkę i eksport. Adaptery desktopu i webu odpowiadają za dostęp do plików, dekodowanie oraz lokalny zapis. Wystarczy kolejka z ograniczoną współbieżnością i cache podglądów. Klucz wyniku obejmuje źródło, parametry wywołania, geometrię i rozmiar. Po zmianie ustawień kolejka odrzuca spóźnione wyniki starego przeliczenia. Eksport przetwarza oryginały w pełnej rozdzielczości i zwalnia bufory kolejnych klatek.

| Dane                            | Minimalny zakres                                                                                                                                                                                                                                                                                                                                                                              |
| ------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Profil filmu                    | Identyfikator i rewizja, nazwa filmu, stałe parametry inwersji i oddania koloru oraz tonu, obsługiwana ścieżka wejściowa. Gotowy profil może zawierać referencyjną kalibrację dla opisanych warunków skanowania.                                                                                                                                                                              |
| Kalibracja stanowiska dla filmu | Identyfikator, nazwa, profil i jego rewizja, pomierzona baza RGB w przestrzeni wejściowej, identyfikator trybu dekodowania, referencja skanu oraz krótki opis stanowiska i oświetlenia. Referencja przechowuje dostępne EXIF aparatu i obiektywu, czasu skanowania w sekundach, ISO i przysłony. Użytkownik potwierdza zgodność oświetlenia i pozostałych warunków, których EXIF nie opisuje. |
| Projekt rolki                   | Wersja formatu, identyfikator, nazwa, wybrany film, uporządkowana lista klatek oraz zapisana kopia użytych parametrów profilu i kalibracji. Aktualizacja wpisu w bibliotece działa na wcześniej zapisany projekt dopiero po świadomej zmianie konfiguracji.                                                                                                                                   |
| Klatka                          | Identyfikator, odwołanie do oryginału, odczytane metadane skanu i geometria. Metadane analogowego zdjęcia, jeśli są używane w eksporcie, mają własne pola. Współczynnik ekspozycji można wyliczyć z zapisanej referencji i EXIF. Miniatury i status kolejki są danymi pochodnymi.                                                                                                             |

Proponowany zapis to jeden wersjonowany plik projektu z odwołaniami do źródeł. Na desktopie preferuj ścieżki względne tam, gdzie jest to możliwe. W webie otwarcie projektu umożliwia ponowne wskazanie folderu lub plików. Dobieraj źródła po dostępnej ścieżce względnej i metadanych pliku, a przy braku lub niejednoznacznym dopasowaniu poproś o wskazanie właściwego pliku. Zmiana położenia źródeł zachowuje kolejność i ustawienia projektu. Biblioteka kalibracji jest lokalna na obu platformach. Kopia parametrów w projekcie wystarcza do przeniesienia wywołania wraz z oryginałami.

Propozycja migracji ze starszych `.framelab` v1 obejmuje przeniesienie udokumentowanej geometrii i metadanych powiązanej klatki jednorazowo podczas importu. Wygląd zapisany za pomocą dawnych korekt pozostaje odtwarzalny w wersji, która go zapisała. Nowy projekt zapisuje osobny typ dokumentu, a import informuje o zakresie przenoszonych danych i zachowuje pliki v1 oraz presety kolorystyczne. Starszy FrameLab otwiera dotychczasowe pliki v1. Obsługa nowego formatu wymaga wersji z projektami rolki.

## Docelowy pipeline

```mermaid
flowchart LR
    S[Oryginalny skan] --> D[Decode do liniowego RGB]
    D --> E[Normalizacja czasu skanowania dla RAW]
    E --> I[Baza filmu i inwersja]
    P[Profil i kalibracja z projektu] --> E
    P --> I
    I --> K[Stałe oddanie koloru i tonu]
    P --> K
    K --> G[Kodowanie wyjścia i geometria]
    G --> M[Siatka i podgląd detalu]
    G --> X[Eksport z oryginału w pełnej rozdzielczości]
```

1. **Dekodowanie.** Wykorzystaj istniejące adaptery LibRaw i ścieżkę rastrową. Dla RAW ustal wspólny kontrakt liniowego sygnału po odjęciu poziomu czerni i ze stałymi ustawieniami dekodowania. Profil i próbka muszą pracować w tej samej przestrzeni wejściowej. Weryfikuj zachowanie kanałów przed inwersją na webie i desktopie, uwzględniając udokumentowany przypadek CR3. Osadzony JPEG może służyć do orientacyjnego podglądu źródła. Konwersja korzysta z RAW.
2. **Kompensacja EXIF.** Dla zgodnego RAW przemnóż liniowy sygnał przez `t_ref / t_scan`. Przy skanie `1/125 s` i referencji `1/60 s` daje to około `2,08×`. Mnożenie odbywa się przed porównaniem z bazą filmu i przed inwersją, z zapasem precyzji i zakresu. Baza zapisana z referencji pozostaje w skali referencyjnej. Zmiana próbki i referencji odbywa się razem. Kompensacja dotyczy czasu ekspozycji aparatu skanującego przy stałym ISO, przysłonie i oświetleniu. Niepełny EXIF oznacza współczynnik `1` i czytelny status w projekcie. Rozpoznana zmiana stanowiska, ISO lub przysłony wymaga wybrania zgodnej kalibracji albo ponownego skanowania. Prześwietlone kanały źródła pozostają utracone, więc próbkę maski z obciętym kanałem trzeba odrzucić.
3. **Próbka, inwersja i kolor.** Skalibruj rolkę raz z jednorodnego fragmentu nienaświetlonego filmu, poza perforacją i napisami, np. medianą RGB. Przy braku użytecznego marginesu zastosuj istniejącą zgodną kalibrację. Zacznij od istniejących krzywych inwersji z parametrami ustalonymi dla profilu. Stałe mapowanie tonu i koloru stosuj do każdej klatki jednakowo. W nowej ścieżce wyłącz dopasowanie RAW do osadzonego JPEG-a, automatyczne poziomy liczone z obrazu, analizę neutralnych punktów, balans zależny od sceny oraz moduły korekty koloru i tonu. Usunięcie starych modułów z aplikacji następuje wraz z przełączeniem workflow.
4. **JPEG i PNG.** Zachowaj import. Linearyzacja rastra przygotowuje go do wspólnego renderera. Profil lub kalibracja musi odpowiadać sposobowi przygotowania tych plików. Kompensacja czasu z EXIF dotyczy wyłącznie liniowego RAW. Obsługę wejść rastrowych potwierdź na zgodnych próbkach i pokaż stan przy braku właściwej kalibracji.
5. **Wynik.** Siatka, detal i eksport używają tych samych parametrów oraz reguł geometrii. Zmieniają się rozdzielczość i format wyjścia. Przeliczanie w pełnej rozdzielczości nie aktualizuje kalibracji z treści klatki. Zachowaj istniejące kodowanie sRGB i ścieżki eksportu jako punkt wyjścia.

## Pierwszy profil i etapy wdrożenia

1. **Ustalić konwersję na ColorPlus 200.** Przygotować rzeczywiste skany ze znanego stanowiska, w tym maskę i ten sam negatyw skanowany przy kilku czasach z tym samym ISO i przysłoną. Zweryfikować zgodność dekoderów i działanie kompensacji. Dobrać parametry inwersji, koloru i tonu podczas implementacji. Ocenić portrety w świetle dziennym i z lampą oraz zachody słońca. Strojenie wykonać na części materiału, a gotową konfigurację ocenić na odłożonych klatkach i drugiej rolce zeskanowanej w tych samych warunkach. Kryterium jakości obejmuje naturalną skórę, zachowanie ciepła zachodu i odmienności oświetlenia oraz spójność między klatkami. Od jakości odtworzenia zależy, dla jakich warunków można dostarczyć gotową kalibrację.
2. **Zbudować projekt rolki i siatkę.** Wprowadzić wybór filmu i gotowej konfiguracji, pobranie własnej próbki raz na rolkę, zapis kalibracji do biblioteki i automatyczny render siatki. Z tego samego wejścia obsłużyć ścieżkę jednej klatki. Zachować istniejące operacje geometrii oraz przejście z siatki do detalu. Na tym etapie ocenić użyteczność na całej rolce.
3. **Zapisać i ponownie otworzyć projekt, domknąć eksport i przełączyć workflow.** Obsłużyć przeniesione i brakujące skany, import zgodnych danych v1, eksport klatki i ZIP rolki. Po ręcznym odbiorze nowej ścieżki zastąpić główny ekran, usunąć dawne korekty z workflow i zaktualizować dokumentację produktu oraz diagram pipeline’u. Zweryfikować działanie w gotowych paczkach trzech systemów i w buildzie webowym.

Zakres zaakceptowany do wdrożenia obejmuje wszystkie etapy, ze wspólnym odbiorem na końcu. Przy implementacji pracę prowadzić na gałęzi `codex/`. Wspólna funkcjonalność obejmuje web oraz desktop na macOS, Windowsie i Linuksie. Różnice dotyczą dostępu do plików oraz wyboru miejsca zapisu lub pobierania w przeglądarce.

## Kryteria odbioru

| AC    | Zachowanie                                                                                                                                    | Weryfikacja                                                                                                                                                              |
| ----- | --------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| AC-01 | Jeden profil z jedną kalibracją wywołuje całą rolkę. Zmiana konfiguracji odświeża wszystkie pozytywy.                                         | Zaimportować rolkę ColorPlus 200, pobrać próbkę, obserwować siatkę i podmienić kalibrację w trakcie przeliczania.                                                        |
| AC-02 | Zgodne skany tej samej klatki z różnymi czasami dają porównywalny pozytyw. Brak EXIF i niezgodne warunki mają czytelny stan.                  | Porównać serię RAW o kilku czasach bez obcięcia kanałów. Osobno sprawdzić brak EXIF, zmianę ISO, przysłony i raster.                                                     |
| AC-03 | Wspólny profil daje naturalną skórę i zachowuje charakter oświetlenia. Ponowne użycie kalibracji w zgodnych warunkach daje powtarzalny wynik. | Obejrzeć portrety, zdjęcia z lampą i zachody słońca spoza zestawu strojenia oraz drugą zgodnie zeskanowaną rolkę.                                                        |
| AC-04 | Zapisany projekt odtwarza kolejność, parametry i geometrię. Brakujące źródła można wskazać ponownie.                                          | Wznowić projekt po zamknięciu aplikacji, zmianie wpisu biblioteki i przeniesieniu źródeł. Sprawdzić również niejednoznaczne dopasowanie.                                 |
| AC-05 | Pojedynczy skan i ta sama klatka w rolce dają zgodny wynik. Siatka, detal, eksport klatki i ZIP stosują tę samą konwersję oraz geometrię.     | Przy tych samych parametrach porównać jedno wejście w obu ścieżkach i TIFF 16-bit w Lightroomie. Sprawdzić ZIP z kompletem klatek i zachowanie przy niedostępnym źródle. |
| AC-06 | Import danych v1 przenosi geometrię i metadane, informuje o zakresie i zachowuje oryginalny plik.                                             | Zaimportować skan z zapisanym kadrem, orientacją, metadanymi i korektami, po czym otworzyć oraz porównać zapisany projekt.                                               |

Kryteria oczekują na ręczny odbiór. Dotychczasowe kompozycje i standardowa ścieżka importu służą do kontroli zachowanego interfejsu. Testy automatyczne i odbiór przygotowania rolki pozostają otwarte.

### Odbiór etapu 1

[Narzędzie do oceny profilu](../IMAGE_PIPELINE.md#film-profile-evaluation) korzysta ze wspólnej inwersji i zapisuje TIFF 16-bit. Obecny kandydat używa dotychczasowych potęg kanałów i jednej roboczej wartości punktu bieli dla całej rolki. Ustawienia są punktem startowym do strojenia.

Repozytorium zawiera dwa CR3 o niepotwierdzonym materiale filmowym. `avenue.cr3` ma czas 1/125 s przy ISO 125, a `park.cr3` ma czas 1/100 s przy ISO 100. Próba techniczna z jasną próbką z wnętrza `avenue.cr3` daje TIFF 16-bit. Zastosowanie tej samej kalibracji do `park.cr3` zgłasza niezgodność. Próbka z wnętrza obrazu służy wyłącznie do sprawdzenia przepływu danych.

Ocena profilu wymaga ColorPlus 200 z czystą maską, serii tego samego negatywu przy różnym czasie skanowania i stałym ISO, przysłonie oraz świetle, a do oceny wyglądu portretów, zdjęć z lampą i zachodów słońca. Aplikacja odczytuje ustawienia skanu z LibRaw. Narzędzie pomocnicze czyta EXIF przez ExifTool.

### Weryfikacja implementacji

Na dwóch skanach pustego filmu z Canon EOS RP (`IMG_7376.CR3` i
`IMG_7377.CR3`) EXIF wskazuje odpowiednio 1/160 s i 1/100 s przy ISO 100
i f/8. Bez obcięcia kanałów w centralnym obszarze 10% mediany RGB w
liniowym dekodzie wynoszą odpowiednio `[7815, 9022, 3616]` i
`[10066, 11619, 4668]`. Stosunek sygnału wynosi około 1,29× we wszystkich
kanałach i w trzech rozmiarach obszaru pomiaru. Narzędzie stosuje przewidziane
1,60×, po czym krótszy skan daje sygnał około 24% powyżej referencji.
Wynik utrzymuje się po wymuszeniu tego samego poziomu nasycenia LibRaw.
AC-02 pozostaje otwarte do porównania serii tego samego fragmentu filmu
bez zmiany jego położenia i przy stałym oświetleniu. Sam pomiar pustego
filmu nie rozstrzyga o jakości odwzorowania scen.

Przeszły kompilacja TypeScript, lint, kontrola tokenów, produkcyjny build webowy
i build renderera desktopowego. Gotowe paczki, testy automatyczne oraz odbiór
funkcjonalny i wizualny pozostają do weryfikacji.

### Diagnostyka jasnych klatek

Seria `IMG_7378.CR3`–`IMG_7383.CR3` przedstawia tę samą klatkę z kotem
zeskanowaną przy ISO 100 i f/8 w czasach 1/30, 1/60, 1/100, 1/160, 1/250
i 1/400 s. Każdy czas ma jedno ujęcie. Punktem odniesienia jest
`IMG_7380.CR3` (1/100 s). Pomiary wykonano na próbkach pełnego liniowego
dekodu LibRaw i środkowych 80% szerokości oraz wysokości kadru. W próbkach
nie stwierdzono obcięcia kanałów.

| Czas skanu | Mediana zielonego RAW względem 1/100 s | Odchylenie po kompensacji EXIF | Luminancja powyżej punktu bieli przed → po |
| --- | ---: | ---: | ---: |
| 1/30 s | 3,351× | +0,5% | 0,0% → 30,2% |
| 1/60 s | 1,594× | −4,3% | 3,8% → 34,7% |
| 1/100 s | 1,000× | 0,0% | 30,6% → 30,6% |
| 1/160 s | 0,627× | +0,3% | 80,6% → 30,3% |
| 1/250 s | 0,395× | −1,2% | 89,4% → 31,8% |
| 1/400 s | 0,247× | −1,2% | 99,8% → 31,8% |

Pozytywy z renderera FrameLab mają po kompensacji zbliżoną jasność. Jasne
futro traci separację także przy 1/100 s, gdzie mnożnik wynosi 1. Przy
kalibracji projektu `~/FrameLab/Rolls/Untitled roll.framelab-roll.json`
(baza RGB `[10128, 11570, 4674]`) zastąpienie mnożnika EXIF zmierzonym
stosunkiem sygnału sprowadza udział pikseli powyżej punktu bieli do
30,5–30,8%. Następny krok to ocena punktu bieli i kompresji świateł profilu
na kilku scenach ze wspólną kalibracją. Stały offset EV nie jest potrzebny
do wyrównania czasu skanowania tej serii.

We wcześniejszych pomiarach klatek `IMG_7325.CR3` i `IMG_7343.CR3`
(1/60 s) udział luminancji powyżej punktu bieli wzrósł odpowiednio z 9% do
70% i z 10% do 63% po kompensacji. Kontrolne `IMG_7342.CR3` (1/100 s)
pozostało na 11%. Wcześniejszy stosunek 1,29× z dwóch skanów maski nie
powtórzył się w tej serii. AC-02 ma potwierdzenie pomiaru dla tej klatki.
Pełny odbiór, w tym zachowanie dla niezgodnych ustawień i innych wejść,
pozostaje otwarty.

### Jasność pozytywu

Implementacja do odbioru w webie i na desktopie. Profil ColorPlus 200
przechowuje punkt bieli, wykładnik półtonów 1,5, początek kompresji świateł, percentyl 95 i cel
0,9 punktu bieli. Akcja **Estimate starting brightness** liczy jeden
poziom dla rolki, zapisany oddzielnie od ręcznej korekty EV. Istniejące
korekty sygnału skanu zachowują dawną interpretację. Przy otwarciu zgodnej rolki bez zapisanego poziomu FrameLab oblicza
oszacowanie przed wyświetleniem pozytywów. Wyczyszczenie zapisuje 0 EV. Starsze czytniki ścisłego
schematu mogą odrzucić projekty zapisane z nowymi polami.

- **AC-07:** Po oszacowaniu wspólny poziom i ręczne EV mają ten sam efekt
  w siatce, detalu i eksporcie. Ręczne 0 EV nie zmienia oszacowania.
- **AC-08:** Po ponownym otwarciu projektu zachowują się oszacowanie, EV rolki
  i EV klatki. Zmiana kalibracji czyści oszacowanie, a brak zgodnych danych
  pozostawia bieżący poziom i zgłasza błąd.

Pomiar na zdekodowanych próbkach sześciu dostarczonych CR3 dał −1,00 EV.
Renderer pokazał większą separację jasnego futra przy tym ustawieniu.
Przeszły TypeScript, lint, build webowy i build renderera desktopowego.
Odbiór AC-07 i AC-08 w interfejsie, kontrola gotowych paczek oraz testy
automatyczne pozostają otwarte.

## Prognoza wersji

Manifesty mają wersję `0.3.1-beta`. Prognoza dla wydania obejmującego ten zakres to `0.4.0-beta`, ze względu na projekt rolki, nowy format dokumentu i zmianę głównego sposobu pracy. Schemat projektu zaczyna się od własnej wersji `1`. Wersja aplikacji zostanie ustalona przy zleconym wydaniu na podstawie całego jego zakresu.
