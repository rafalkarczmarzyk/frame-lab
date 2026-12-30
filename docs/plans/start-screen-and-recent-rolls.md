# Ekran startowy, ostatnie pliki i ustawienia rolki

Stan · 2026-12-29. Wdrożone na gałęzi `codex/active-roll-workflow`, do ręcznego odbioru.

## Tryb pracy nad aktywną rolką

Otwarcie rolki zastępuje sesję pojedynczych zdjęć z potwierdzeniem przy
niezapisanych zmianach. Od tego momentu cały edytor pracuje na tej rolce.
W trybie rolki **Add photos** i przeciąganie skanów dodają klatki do bieżącego
projektu przez ten sam przepływ co ustawienia rolki. Edycje istniejących klatek
muszą przetrwać dodawanie. Akcja na miniaturze **Remove from roll** usuwa klatkę
z projektu i dolnej taśmy, zachowując plik źródłowy. Zmiany składu oznaczają
projekt jako zmieniony i trafiają do zapisu. Pusta rolka pozostaje aktywna
i pozwala ponownie dodać zdjęcia lub jawnie zamknąć projekt.

## Propozycja interfejsu

- Przy starcie bez otwartego pliku i po zamknięciu ostatniego pliku pokaż pełnoszerokościowy ekran z logo FrameLab i standardowym menu aplikacji. U góry umieść trzy akcje w kolejności **Create film roll**, **Open single scan…**, **Open film roll…**. Pierwsza jest główna. Na wąskim ekranie akcje układają się pionowo. Zachowaj przeciąganie plików na okno.
- Pod akcjami pokaż wspólną siatkę **Recent files** w kolejności historii. Rolka i skan mają tę samą kartę z ikoną typu, nazwą, lokalizacją, datą i przyciskiem usuwania z historii. Rolka pokazuje stos maksymalnie sześciu dostępnych miniatur w kolejności projektu i pełną etykietę w kolorze z ustawień rolki. Przy braku podglądu karta wyświetla **No thumbnail**. Otwieranie jest dostępne przez przyciski **Open roll** i **Open scan**.
- Przy kasecie po lewej stronie dolnej taśmy pokaż lokalne podświetlenie i koło zębate **Roll settings** po najechaniu lub przy fokusie klawiatury. Na urządzeniach bez hovera koło jest widoczne od razu. Przycisk otwiera istniejące ustawienia aktywnej rolki z bieżącymi edycjami. Przeciąganie taśmy nie uruchamia przycisku. Akcja pojawia się dla projektu rolki, a istniejący dostęp do ustawień z menu pozostaje dostępny po ukryciu taśmy.
- W **File → Open Recent** pokaż rolki z tej samej historii, z zachowaniem istniejącego dostępu do ostatnich zdjęć. W **Settings → Recent files** pokaż wpisy i akcje **Remove from recent** oraz **Clear recent files**. Otwarcie projektu z każdej powierzchni prowadzi przez ten sam przepływ i istniejące potwierdzenie niezapisanych zmian.

## Historia i dostęp do plików

Proponowany limit to 20 pozycji łącznie, z najnowszymi na górze. Aktualizuj wpis
po udanym otwarciu, w tym ponownym otwarciu, i po udanym zapisie projektu pod
nową ścieżką, gdy dostępny jest trwały identyfikator pliku. Pomijaj anulowane
i nieudane próby. Rozróżniaj pliki o tej samej nazwie w różnych lokalizacjach.
Usuwanie wpisów zmienia wyłącznie lokalną historię. Istniejące ostatnie zdjęcia
na desktopie wykorzystaj jako początkowe dane i unikaj drugiej niezależnej listy.

Desktop ponownie otwiera plik przez istniejące mechanizmy odczytu po stronie
aplikacji, wybierając zapisany wpis. Web zachowuje lokalną historię i używa
utrwalonych uchwytów tam, gdzie przeglądarka je obsługuje. Usuwaj automatycznie pozycje, których plik nie istnieje. Gdy przeglądarka
nie może zweryfikować pliku z powodu uprawnień lub braku uchwytu, pozostaw wpis
i pokaż **Locate file…** przy próbie otwarcia. Brakujące skany wewnątrz
projektu obsługuje istniejący przepływ odzyskiwania źródeł. Wyczyszczenie danych
witryny usuwa historię webową.

Zakres wspólny dla webu, macOS, Windowsa i Linuksa. Podglądy JPEG 3:2 są opcjonalne. Zapisy z podglądami używają formatu wersji 2
plików edycji zdjęć oraz projektów rolek. Aktualny czytnik obsługuje wersję 1,
a starsze buildy wymagają plików wersji 1. Presety zachowują swój format.
Prognoza przyszłego wydania to **0.4.0-beta** z **0.3.1-beta** ze względu na
nową funkcję trwałej historii i ponownego otwierania rolek.

## Kryteria odbioru

| ID    | Obserwowalne zachowanie                                                                                                                                                                                                                                                             | Weryfikacja                                                                                       |
| ----- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| AC-01 | Start bez pliku pokazuje ekran bez sidebara. Trzy akcje otwierają właściwe przepływy. Anulowanie wyboru wraca do startu, a zamknięcie ostatniego pliku ponownie go pokazuje.                                                                                                        | Ręcznie w webie i desktopie, w szerokim i wąskim oknie. Storybook dla pustej i wypełnionej listy. |
| AC-02 | Kaseta reaguje na hover i fokus. Koło zębate działa myszą, klawiaturą i dotykiem, bez przypadkowego otwierania podczas przewijania. Ustawienia zawierają bieżący stan rolki.                                                                                                        | Ręcznie na taśmie z przewijaniem i z pojedynczym skanem. Storybook dla kasety z akcją.            |
| AC-03 | Rolka i skan pojawiają się po udanym otwarciu. Lista zachowuje kolejność i wpisy po restarcie, aktualizuje czas po ponownym otwarciu i rozróżnia pliki o tej samej nazwie.                                                                                                          | Ręcznie po restarcie desktopu i przeładowaniu webu.                                               |
| AC-04 | Menu, ekran startowy i ustawienia korzystają z tej samej historii. Usunięcie pozycji lub wyczyszczenie listy aktualizuje wszystkie powierzchnie. Anulowanie zmiany projektu chroni niezapisane edycje.                                                                              | Ręcznie w menu webowym, natywnym i w Settings.                                                    |
| AC-05 | Potwierdzony brak pliku usuwa wpis. Brak uprawnień pozwala wskazać plik. Brak skanów projektu uruchamia odzyskiwanie źródeł. Istniejące projekty nadal się otwierają.                                                                                                               | Ręcznie z przeniesionym projektem, brakującym skanem i w przeglądarce bez trwałych uchwytów.      |
| AC-06 | Po otwarciu rolki dodanie skanu przez Add photos lub przeciągnięcie dodaje klatkę do bieżącej rolki. Usunięcie miniatury usuwa klatkę z projektu. Po zapisie i ponownym otwarciu skład oraz wcześniejsze edycje są poprawne. Usunięcie ostatniej klatki pozostawia aktywny projekt. | Ręcznie w webie i desktopie, również po anulowaniu importu i przy niezapisanych zmianach.         |
| AC-07 | Rolki i skany są w jednej siatce w kolejności historii. Ikony rozróżniają typy, rolka ma stos maksymalnie trzech miniatur w obszarze podglądu i etykietę zgodną z ustawionym kolorem, a brak miniatury nie blokuje otwarcia.                                                        | Storybook z mieszaną historią i ręcznie w webie i desktopie w szerokim i wąskim oknie.            |

## Etapy

1. Uporządkować tryb pracy nad rolką, import i usuwanie klatek wraz z zapisem i ochroną niezapisanych zmian.
2. Ekran startowy i koło zębate. Podpiąć obecne akcje edytora, użyć Button,
   IconButton i Tooltip oraz uzupełnić najbliższe stories. Sprawdzić również
   przejście między ekranem startowym, oknem ustawień rolki i edytorem.
3. Wspólna historia, zapis i ponowne otwieranie. Podpiąć ekran, menu i Settings
   oraz obsługę utraconego dostępu do plików. Uzupełnić dokumentację użytkową.

Po każdym etapie przewidziano odbiór. Implementacja funkcji na gałęzi
`codex/`. Na etapie implementacji wykonać kontrole statyczne, a testy
automatyczne uruchomić na wyraźne polecenie. Przy wydaniu sprawdzić wspólne
przepływy w gotowych paczkach trzech systemów i w buildzie webowym.
AC-01–AC-07 oczekują na ręczny odbiór. Testów automatycznych nie uruchamiano.

## Odbiór ustawień rolki i stosu miniatur

Zakres wdrożony w lokalnej wersji **0.3.1-beta**. Prognoza wspólnego wydania
pozostaje **0.4.0-beta**. Kopia skanu referencyjnego, miniatura i punkt są danymi
lokalnymi. Format projektu zachowuje zgodność ze starszymi zapisami.

- **AC-01** · Sekcje **Calibration** i **Starting brightness** są zwijane. Pasek
  jasności pokazuje liczbę sprawdzonych skanów, a po anulowaniu wraca do akcji pomiaru.
- **AC-02** · **Default** chowa próbnik. **Custom** pokazuje dodawanie próbki albo
  miniaturę z punktem. Sprawdź ponowne otwarcie zapisanej rolki, otwarcie próbnika
  z miniatury i ponowny wybór punktu.
- **AC-03** · Po potwierdzeniu **Remove calibration** aplikacja usuwa lokalną kopię,
  zachowując plik źródłowy. Sprawdź folder danych desktopu i lokalny zapis w webie.
- **AC-04** · Karta rolki z sześcioma dostępnymi podglądami pokazuje mniejszy stos
  od lewego górnego do prawego dolnego rogu.

Typecheck, ESLint, kontrola tokenów, składnia kodu Electron i `git diff --check`
przeszły. Do odbioru ręcznego na desktopie i w webie pozostają wszystkie
powyższe punkty.

## Redesign ekranu startowego · wariant A

Stan · wdrożony na `codex/active-roll-workflow`, do ręcznego odbioru. Poniższe
kryteria dotyczą nowego układu. Odbiory wcześniejszych zmian pozostają otwarte. Wariant A zastępuje wcześniejszy
wymóg mieszanej siatki na ekranie startowym (AC-07).

### Zakres

- W nagłówku logo oraz **Create roll** i **Open roll…**. Obok karty
  **Continue editing** widoczny panel
  **Drop scans anywhere on this screen to create a roll**,
  a w wąskim oknie pod kartą. **Choose files…** otwiera wybór skanów
  i rozpoczyna z nimi tworzenie rolki. Podczas przeciągania podświetla
  się obecny obszar upuszczania. Skan lub grupa skanów otwiera ustawienia nowej
  rolki z tymi plikami. Zachowaj istniejące otwieranie upuszczonego projektu.
- **Continue editing** wyróżnia ostatnią rzeczywiście otwartą rolkę, również
  po ponownym uruchomieniu. Karta pokazuje nazwę, kolor, datę otwarcia,
  siatkę wszystkich dostępnych miniatur w kolejności projektu i widoczną
  akcję **Open roll**. Obie sekcje używają tej samej siatki podglądów.
  Przy braku miniatur pokaż stan zastępczy. Przy dostępnych metadanych
  projektu obie sekcje pokazują pełną liczbę skanów.
- **Recent rolls** pokazuje wyłącznie projekty rolek w kolejności historii,
  z siatką dostępnych miniatur 3:2 oraz akcjami otwarcia i usunięcia wpisu.
  Menu przy nagłówku udostępnia istniejącą akcję **Clear Recent**.
  Liczba kolumn i wierszy miniatur zależy od liczby podglądów. Wyróżniona rolka może wystąpić
  również w siatce. Wcześniejsze wpisy pojedynczych skanów filtruj przy
  wyświetlaniu ekranu startowego. Gdy historia nie zawiera znacznika otwarcia,
  wyróżnij pierwszą rolkę z historii z opisem **Last opened or saved**.
  Przy pustej historii wyświetl strefę upuszczania bez karty.
- Pod **Recent rolls** jest oddzielny wiersz akcji **Settings** i **User guide**.

### Implementacja i zgodność

1. Rozszerzyć istniejącą historię desktopową i webową o opcjonalny znacznik
   udanego otwarcia rolki. Ustawiać go po otwarciu z każdego wspólnego
   punktu wejścia, zachować przy zapisie tego samego projektu i wybierać
   najnowszy znacznik wśród rolek w historii. Obecny znacznik aktywności
   obsługuje też zapis i nadal określa kolejność **Recent rolls**. Starsze
   wpisy pozostają w historii i zyskują znacznik po następnym udanym
   otwarciu. Usunięcie wyróżnionej pozycji odsłania następną kwalifikującą się
   rolkę, używa pierwszej pozostałej rolki jako pozycji zastępczej lub chowa
   sekcję przy pustej historii.
2. Złożyć wspólny ekran z istniejących kontrolek i tokenów motywu. Ponownie
   użyć mechanizmu pobierania podglądów i akcji otwierania z historii,
   współdzieląc wynik pobierania, gdy ta sama rolka jest widoczna dwa razy.
   W wąskim oknie ułożyć elementy pionowo. Rozszerzyć istniejące story
   ekranu startowego o nowe stany.
3. Sprawdzić kryteria i przekazać oba etapy jako jeden spójny widok do odbioru
   po implementacji. Zaktualizować opis ekranu w przewodniku użytkownika
   i wpis pod Unreleased, gdy funkcja będzie wdrożona.

Zakres wspólny dla macOS, Windowsa, Linuksa i webu. W webie otwarcie nadal
korzysta z istniejącej ścieżki ponownego wskazania pliku w razie utraty
dostępu. Dodatkowe pole dotyczy lokalnej historii. Formaty rolek, edycji
i presetów pozostają zgodne. Bieżące manifesty mają wersję **0.3.1-beta**.
Prognoza łącznego wydania to **0.4.0-beta** ze względu na trwałą historię
i ponowne otwieranie rolek. Redesign mieści się w tym wydaniu. Sam plan
nie tworzy nowej wersji ani wpisu w changelogu.

### Kryteria odbioru wariantu A

| ID | Zachowanie | Weryfikacja |
| --- | --- | --- |
| A-01 | Pusta historia pokazuje obie akcje i strefę upuszczania. Upuszczenie lub wybranie skanów przez **Choose files…** otwiera tworzenie rolki, a upuszczenie projektu otwiera projekt. | Ręcznie w webie i desktopie. Storybook dla pustej historii. |
| A-02 | Po otwarciu rolki B i zapisaniu wcześniej otwartej A karta nadal wskazuje B. Kolejne udane otwarcie A zmienia kartę. Wynik przetrwa restart. Anulowana lub nieudana próba go nie zmienia. | Ręcznie w webie i desktopie. Sprawdzić też wpisy sprzed zmiany oraz usuwanie i czyszczenie historii. |
| A-03 | Karta pokazuje wszystkie dostępne podglądy w siatce w kolejności klatek. Bez podglądów przycisk działa. Utrata dostępu w webie prowadzi do ponownego wskazania pliku. | Storybook z pełnymi i brakującymi miniaturami, ręczne otwarcie z karty. |
| A-04 | **Recent rolls** pokazuje wyłącznie rolki, także gdy starsza historia zawiera wpisy pojedynczych skanów. Wyróżniona rolka jest dostępna również w siatce; działają akcje otwarcia i usunięcia wpisu. Cały ekran daje się obsłużyć klawiaturą w szerokim i wąskim oknie oraz w każdym motywie. | Storybook i ręczny odbiór webu oraz desktopu. |
| A-05 | **Settings** otwiera okno ustawień, **User guide** otwiera przewodnik, a **Clear Recent** czyści historię. Przy pustej historii polecenie czyszczenia jest nieaktywne. | Ręczny odbiór webu oraz desktopu. |

Po wdrożeniu wykonać kontrole statyczne. Testy automatyczne, w tym wizualne,
uruchamiać na wyraźne polecenie. Przy wydaniu sprawdzić build webowy i gotowe
paczki dla trzech systemów. Typecheck, ESLint zmienionych plików, kontrola tokenów, składnia Electron
i `git diff --check` przeszły. A-01–A-05 oczekują na ręczny odbiór.
Testów automatycznych nie uruchamiano.
