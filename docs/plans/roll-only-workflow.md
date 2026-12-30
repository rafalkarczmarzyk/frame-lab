# Praca wyłącznie na rolkach

Stan · 2026-12-30. Zaimplementowano trzy etapy na `codex/active-roll-workflow` po poleceniu kontynuacji i commitowania bez odbiorów pośrednich. Pozostaje weryfikacja działania w desktopie i webie.

FrameLab zapisuje rolki. Rolka ma od jednego skanu przy pierwszym otwarciu w edytorze, wspólny profil filmu i kalibrację bazy negatywu. W interfejsie i instrukcji angielskiej używamy **roll** dla zapisywanej rolki, **scan** dla pliku wejściowego i **frame** dla klatki w rolce. Akcje dotyczące zapisanej rolki używają **Open roll** i **Save roll**.

## Zakres i zgodność

- Wspólny przepływ na desktopie i w webie. Start pozwala utworzyć rolkę lub otworzyć zapisaną rolkę. Wybranie, upuszczenie lub ponowne otwarcie skanu z historii plików bez aktywnej rolki prowadzi do ustawień nowej rolki. Dodawanie skanów do aktywnej rolki zachowuje jej profil i bazę.
- Edytor wymaga profilu i kalibracji. **Default** oznacza wybór gotowej kalibracji dla zgodnego zestawu skanującego, **Custom** oznacza próbkę bazy. Usuwamy tryb niezależnej edycji skanu i jego automatyczną konwersję. Pomiar jasności po kalibracji rolki pozostaje odrębnym etapem.
- Istniejące pliki rolek zachowują zgodność i rozszerzenie `.framelab-roll.json`. Starsza rolka z brakującymi ustawieniami trafia do konfiguracji. Dawne zapisy edycji pojedynczych skanów nie są automatycznie przenoszone do nowej rolki. Zachowano pliki oraz istniejące polecenie importu dawnej geometrii i metadanych.
- Cofnij/Ponów obejmuje edycje klatek i zmiany w rolce w kolejności wykonania. Cofnięcie usunięcia przywraca skan, pozycję i edycje także po usunięciu ostatniej klatki. Historia dotyczy otwartej sesji rolki. Zapis ustala punkt odniesienia dla niezapisanych zmian.
- Robocza wersja produktu to 0.3.1-beta. Prognoza dla całości to 0.4.0-beta ze względu na zmianę obsługi pojedynczych skanów i nową historię rolki. Zakładamy zachowanie zapisanych formatów rolek i presetów.

## Zmiany architektury

- Oddzielić stan otwartej rolki od stanu dekodowania i widoku. Dziś `App` przechowuje listę klatek i źródła w `currentRoll`, a `usePhotoSession` ma równoległą listę klatek sesji. Kontekst konwersji jest dodatkowo wiązany z obiektem `File` przez `confirmed-roll.ts`. Stan rolki określa skład i kolejność, a sesja obrazu odwzorowuje klatki po ich stałych ID i zarządza podglądem. Historia przywraca stan rolki i aktualizuje sesję. Powiązanie konwersji z plikiem przez `confirmed-roll.ts` pozostaje używane przez podgląd i eksport.
- Przenieść operacje zmieniające rolkę na wspólną ścieżkę zapisu historii. Obecne Cofnij/Ponów odczytuje historię aktywnej klatki, a usunięcie klatki usuwa też jej wpis historii, cache dekodowania i URL miniatury. Wspólna historia musi zachować logiczne dane klatki i źródło potrzebne do odtworzenia. Podglądy i zasoby dekodera można odtworzyć po przywróceniu klatki. Pusta otwarta rolka nadal udostępnia Cofnij/Ponów.
- Rozdzielić **Apply roll settings** od zapisu na dysk. Obecnie zastosowanie ustawień od razu zapisuje rolkę. Proponowany przebieg dodaje zmianę do historii w pamięci, a **Save roll** ustala zapisany stan odniesienia. Cofnięcie zmiany po zapisie jest nową niezapisaną różnicą. Ten sam stan odniesienia obsługuje ostrzeżenia przy zamknięciu i zastąpieniu rolki.
- Zachować schemat rolek, dekodery, ścieżkę konwersji z profilem, kalibrację, podglądy i eksport. Usuwanie starej ścieżki konwersji poprzedzić sprawdzeniem wywołań współdzielonych funkcji w podglądzie, kalibracji i eksporcie oraz zgodności zapisanych danych.

## Interfejs

| Obszar                      | Zmiana                                                                                                                                                                                                                                                                     |
| --------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Start, menu plików i skróty | Zostawić **Create roll** i **Open roll**. Usunąć **Open single scan**. Przebudować ogólne **Open photos** oraz otwieranie ostatniego skanu i przeciąganie plików, by bez aktywnej rolki uruchamiały konfigurację ze skanami.                                               |
| Import                      | Usunąć wybór między utworzeniem rolki a importem niezależnych skanów. W aktywnej rolce używać **Add scans**. Ścieżki natywnego menu i webu mają korzystać z tych samych reguł.                                                                                             |
| Konfiguracja rolki          | Usunąć osobną akcję **Open single scan**. Pokazać wspólny profil, bazę i listę skanów. Przy zmianie ustawień zachować bieżącą klatkę i odświeżyć podglądy, których dotyczy zmiana.                                                                                         |
| Edytor klatki               | Usunąć wariant `SingleFilmSettings` dla samodzielnego skanu oraz kontrolki starej automatycznej konwersji. Zachować regulację jasności klatki i korekty wyglądu, które obsługuje konwersja rolki.                                                                          |
| Zapis, zamykanie i historia | Pokazać **Save roll** i **Close roll**. Usunąć **Dispose roll** i polecenia niezależnej sesji, w tym zapis i import/eksport edycji pojedynczego skanu, po ustaleniu obsługi starych zapisów. Pasek, menu i skróty Cofnij/Ponów działają też po usunięciu ostatniej klatki. |
| Sidebar i pasek klatek      | Przywrócić **Copy settings** i **Paste settings** między klatkami, używając istniejącego dialogu wyboru ustawień.                                                                                                                                                          |

## Kopiowanie ustawień

- Obecna implementacja wyłącza obie akcje dla klatek powiązanych z rolką. Mechanizm wyboru i wklejania już obejmuje m.in. temperaturę, tint, nasycenie, ton, kolory według zakresu tonalnego i korekcję winiety. Ograniczyć dialog do ustawień klatki obsługiwanych przez rolkę. Uzupełnić wybór o jasność klatki, jeśli ma być przenoszona osobno.
- Profil filmu i baza negatywu pozostają ustawieniami rolki. Przy winiecie obecna opcja kopiuje także obrys klatki. Proponowany wybór to osobne opcje dla obrysu i parametrów korekcji, aby skopiowanie siły i promieni nie przesuwało obrysu klatki docelowej.
- Kopia nie zmienia klatki źródłowej. Wklejenie zmienia tylko wybrane pola klatki docelowej i tworzy jeden wpis historii. Sprawdzić wynik na podglądzie, w eksporcie i po ponownym otwarciu rolki.

## Kryteria i wynik

| AC    | Obserwowalne zachowanie                                                                                                                                                                            | Weryfikacja                                                                  | Wynik                            |
| ----- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- | -------------------------------- |
| AC-01 | Pojedynczy skan i wiele skanów trafiają do konfiguracji rolki przez dialog pliku, przeciąganie i wpis ostatniego skanu. Anulowanie wraca do poprzedniego widoku.                                   | Ręcznie w webie i desktopie                                                  | Wdrożone, do ręcznej weryfikacji |
| AC-02 | Przed otwarciem nowej rolki trzeba dodać skan, ustawić profil i kalibrację. Zapisane skalibrowane rolki nadal się otwierają. Edytor nie oferuje automatu pojedynczego skanu.                       | Ręcznie z jedną klatką, wieloma klatkami i starszą rolką                     | Wdrożone, do ręcznej weryfikacji |
| AC-03 | Cofnij/Ponów obsługuje edycję i usunięcie klatki w kolejności wykonania. Usunięcie ostatniej klatki da się cofnąć. Przywracają się kolejność, źródła i edycje.                                     | Ręcznie z edytowaną klatką, ostatnią klatką i zapisem pomiędzy zmianami      | Wdrożone, do ręcznej weryfikacji |
| AC-04 | Menu, ekran startowy, zapis, ostatnie pliki i instrukcja rozróżniają roll, scan i frame.                                                                                                           | Przegląd UI desktopu/webu i dokumentacji                                     | Wdrożone, do ręcznej weryfikacji |
| AC-05 | Z jednej klatki można skopiować wybrane korekty koloru, nasycenia, tonu i winiety do innej klatki. Profil i baza pozostają wspólne. Cofnij wycofuje wklejenie, a zapis zachowuje wklejone korekty. | Ręcznie z różnymi obrysami klatek, podglądem, eksportem i ponownym otwarciem | Wdrożone, do ręcznej weryfikacji |

## Etapy

1. Ujednolicić wejścia i nazewnictwo oraz wymusić kalibrację w konfiguracji rolki. Sprawdzić starsze zapisane rolki i rozstrzygnąć obsługę zapisów pojedynczych skanów przed usunięciem ich ścieżki.
2. Wprowadzić historię zmian rolki i spiąć ją z Cofnij/Ponów w menu, pasku i skrótach. Objąć usuwanie i dodawanie skanów oraz zmiany ustawień rolki. Ocenić potwierdzenie usunięcia po zweryfikowaniu odzyskiwania klatek.
3. Przywrócić selektywne kopiowanie między klatkami i podpiąć wklejanie do wspólnej historii. Sprawdzić zgodność podglądu, zapisu i eksportu.

Wykonano etapy kolejno w commitach `d76d986`, `a57fafb` i `ad22da5`. Testy i kontrola wzorców wizualnych pozostają do wykonania na wyraźne polecenie.
