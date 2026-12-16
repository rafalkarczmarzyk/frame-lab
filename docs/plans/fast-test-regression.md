# Szybka regresja FrameLab

## Stan

Commit `668b386` wprowadza skany negatywów CR3 i podglądy JPG do materiałów
testowych oraz usuwa przykłady FrameNote ze Storybooka. Sceny wizualne pojedynczej
klatki i rolki używają rzeczywistych skanów. Mały syntetyczny DNG nadal sprawdza
dekodowanie bez osadzonego podglądu.

Playwright ma cztery scenariusze funkcjonalne i sześć scen UI w Chromium.
W repozytorium brakuje wzorców UI. E2E rolki sprawdza zapis i odtworzenie edycji,
TIFF i ZIP oraz porównuje zdekodowany obraz z referencją. Zestawy E2E
i wizualny osobno budują web.

## 1. Uruchomienie i wzorce UI

- Na polecenie uruchomienia wykonać Vitest i E2E na obecnych materiałach, następnie
  sprawdzić sześć scen wizualnych w Chromium na macOS, 1440 × 900.
- Obejrzeć kandydatów wszystkich sześciu scen. W scenie pojedynczej klatki ma
  być widoczny rozwinięty pozytyw z `park.cr3`, a w scenie rolki wybrana pionowa
  klatka z cropem. Zatwierdzić wzorce przed zapisaniem ich jako referencji.
- Kryterium odbioru to sześć zgodnych porównań przy zwykłym przebiegu, bez zmiany
  liczby scen ani tolerancji. Przy kolejnych różnicach obejrzeć expected,
  actual i diff.

## 2. Scenariusz odbioru — wywołanie i zapis całej rolki

Użytkownik otwiera dwa zeskanowane negatywy, wywołuje je, zapisuje edycje,
zamyka rolkę i wraca do pracy w nowej sesji. Na koniec oddaje jeden
pełnorozdzielczy TIFF i ZIP całej rolki. Scenariusz powinien dać się przejść
ręcznie w webie i gotowej aplikacji desktopowej. Po uzgodnieniu dokładnych
ustawień na skanach stanowi podstawę reprezentatywnego E2E.

| Krok                         | Co robi użytkownik                                                                                                                                                         | Co sprawdzamy                                                                                                                                                                                                                                      |
| ---------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1. Otwiera rolkę             | Z pustego edytora dodaje razem `park.cr3` i `avenue.cr3`.                                                                                                                  | Dwie klatki są w kolejności importu, pierwsza jest aktywna, a skan osiąga gotowy podgląd w Fit. Klatki startują bez konwersji.                                                                                                                     |
| 2. Wywołuje park             | Włącza **Negative Conversion → Color Negative**. Ogląda wynik Auto, następnie pobiera próbkę z rzeczywiście nieeksponowanego brzegu filmu, jeżeli jest widoczny na skanie. | Podgląd i miniatura pokazują pozytyw tej samej klatki. Jeśli użyto próbki, jej pozycję można zobaczyć po ponownym otwarciu próbnika.                                                                                                               |
| 3. Obrabia park              | Kadruje obraz tak, aby usunąć brzeg skanu. Ustawia ekspozycję według obrazu. Robi **Undo** i **Redo** ostatniej korekty.                                                   | Zatwierdzony crop ma prawidłowe proporcje. Undo i Redo cofają i przywracają korektę, zachowując wcześniejszy crop. Oceniany widok to gotowy pozytyw z rolką.                                                                                       |
| 4. Wywołuje aleję            | Przechodzi do drugiej klatki, włącza konwersję, dobiera własną korektę tonalną i inny kadr. Wraca do parku i z powrotem do alei.                                           | Każda klatka zachowuje własną obróbkę i aktualną miniaturę. Zmiana drugiej klatki nie zmienia pierwszej.                                                                                                                                           |
| 5. Zapisuje i wraca do pracy | Zapisuje edycje obu klatek. Zamyka rolkę, otwiera nową sesję w tym samym profilu i ponownie importuje oba oryginalne skany.                                                | Po zapisie znaczniki niezapisanych zmian znikają. Po ponownym imporcie obie klatki samodzielnie odzyskują swoje ustawienia, crop i wygląd podglądu.                                                                                                |
| 6. Oddaje gotowe obrazy      | Po ponownym otwarciu wybiera park i eksportuje **TIFF 16-bit**, a następnie używa **Export all**.                                                                          | TIFF ma właściwą nazwę, wymiary wynikające z RAW i cropu oraz trzy kanały 16-bit. Jego piksele porównujemy z ocenionym wzorcem pozytywu. ZIP zawiera dwa obrazy. Park odpowiada eksportowi indywidualnemu, a aleja ma własne ustawienia i wymiary. |

Przy pierwszym przejściu odczytać z aplikacji rozmiary zdekodowanych RAW-ów
i ustalić współrzędne próbki, wartości korekt oraz różne kadry odpowiednie
dla zdjęć. W E2E używać tych samych ustawień i czekać na zakończenie
renderowania oraz zapisu. Nie ustalać docelowych wymiarów TIFF na podstawie
nominalnych wymiarów z metadanych aparatu. Do porównania wyglądu zachować obraz
wyeksportowanego parku i istniejącą scenę wizualną pokazującą obrobioną klatkę.

Bazowy scenariusz korzysta z zapisu natywnego dla platformy. W webie E2E
odświeża stronę i importuje skany ponownie w tym samym profilu. Odbiór gotowej
paczki desktopowej powinien sprawdzić powrót do edycji po ponownym uruchomieniu
aplikacji.

E2E korzysta z kalibracji automatycznej. Park otrzymuje crop 1:1, Shadows +35
i Exposure +1,25 EV, aleja crop 4:3 i Exposure −0,35 EV. Test porównuje piksele
pełnego TIFF parku z jego odpowiednikiem w ZIP. Referencja
`e2e/photo-export.spec.ts-snapshots/park-export.png` przedstawia obraz
z pobranego TIFF w rozmiarze 480 × 480 do porównania regresji i oceny.

Scenariusz zastępuje eksport syntetycznych PNG z cropem i ZIP oraz przejmuje
sprawdzenie miniatury cropu z testu rolki. Pozostałe trzy E2E sprawdzają
nawigację i pamięć widoku, niezależne parametry inwersji i ich reset oraz
dekodowanie i eksport małego DNG. Asercja metadanych Camera działa w nowym
przebiegu po ponownym otwarciu edycji.

## 3. Szybki przebieg

- Pomiar na macOS, Chromium, jeden worker i świeży build web w każdym
  uruchomieniu. Poprzednie E2E przeszły 4/4 w 14,7 s. Nowe E2E przeszły 4/4
  w 39,7 s bez aktualizacji referencji. Pełny przebieg na dwóch CR3 z eksportem
  pojedynczego TIFF i obu TIFF-ów w ZIP trwał 27,5 s.
- Zmierzyć osobno build web, Vitest, E2E i porównania UI. Użyć jednego świeżego
  buildu web do uruchamianych kolejno zestawów E2E i UI, zachowując możliwość
  uruchomienia każdego z nich osobno oraz dotychczasowe raporty.
- Szybki przebieg obejmuje Vitest, reprezentatywny E2E rolki, trzy przypadki
  techniczne i sześć kompozycji wizualnych.
- Jeśli regresja UI ma wejść do CI na Ubuntu, przygotować i ocenić osobne wzorce
  dla tego środowiska. Kontrole natywne i smoke z gotowych paczek pozostają na
  etap integracji desktopu i weryfikacji wydania.

Plan dotyczy testów i narzędzi. Wersja produktu pozostaje bez zmian.
Testy uruchamiamy na wyraźne polecenie, a obrazy referencyjne zapisujemy po
ocenie i akceptacji scen.
