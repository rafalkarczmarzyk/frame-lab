# Postęp operacji na wielu skanach

Stan: etap 1 wdrożony, do oceny. Data: 2026-12-30.
Branch: `codex/active-roll-workflow`, zmiany lokalne.
Każda kompozycja pokazująca postęp otrzymuje przykład w Storybooku.

## Zakres i zgodność

- Użyć wspólnego `ProgressBar` z sekcji **Starting brightness**. W głównym
  wskaźniku ładowania zastosować go, gdy operacja podaje liczbę obsłużonych
  elementów i wielkość partii. Zachować angielski licznik i dostępne anulowanie.
- Procent oznacza udział obsłużonych elementów w bieżącym etapie. Duplikat
  lub błąd kończą próbę dla danego elementu. Istniejące podsumowania nadal
  informują o pominięciach i błędach. Loader sygnalizuje etapy bez mierzalnego
  postępu, w tym dekodowanie pojedynczego RAW-a i zapis gotowego ZIP-a.
- Zmiana wspólna dla webu i desktopu. Format projektu, presetów i eksportu
  pozostają bez zmian. Bieżąca wersja to `0.3.1-beta`. Zakres odpowiada
  PATCH jako ulepszenie istniejących funkcji. Wersja wydania zależy od
  całego zakresu Unreleased.

## Kryteria i weryfikacja

| AC    | Obserwowalne zachowanie                                                                                                                                                                                                                                                                                                                                               | Weryfikacja                                                                                                      | Wynik                           |
| ----- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- | ------------------------------- |
| AC-01 | Przy imporcie wielu plików do edytora pasek korzysta z istniejącego licznika. Zaczyna od zera i rośnie po obsłużeniu każdego pliku, także po duplikacie lub błędzie.                                                                                                                                                                                                  | Ręczny import partii mieszanej i anulowanie.                                                                     | Wdrożone, ocena ręczna oczekuje |
| AC-02 | Eksport rolki pokazuje postęp po zakończeniu każdej próby renderowania i dodawania klatki do ZIP-a. Po przejściu do zapisu gotowego archiwum pojawia się obecny status zapisu.                                                                                                                                                                                        | Ręczny eksport poprawnej partii i partii z niedostępnym źródłem oraz anulowanie.                                 | Wdrożone, ocena ręczna oczekuje |
| AC-03 | Przeliczanie podglądów pokazuje dyskretny licznik przy siatce ustawień rolki, a uzupełnianie brakujących miniatur po otwarciu rolki pokazuje go przy rolce w edytorze. Mianownik obejmuje elementy oczekujące na początku aktualnej kolejki. Trafienia w cache i klatki bez źródła są poza tym mianownikiem. Wyniki poprzedniej kolejki nie wpływają na nowy licznik. | Ręczna zmiana kalibracji, ponowne otwarcie rolki z częścią gotowych podglądów i zmiana ustawień w trakcie pracy. | Oczekuje                        |
| AC-04 | Pojedynczy RAW i pozostałe etapy bez licznika używają loadera. Anulowanie lub zakończenie operacji usuwa jej wskaźnik. Pasek zachowuje obsługę ograniczonego ruchu.                                                                                                                                                                                                   | Ręczne otwarcie RAW-a i sprawdzenie trybu ograniczonego ruchu w Storybooku.                                      | Wdrożone, ocena ręczna oczekuje |

## Kolejność

1. Podłączyć licznik importu i ustrukturyzować status eksportu rolki.
   Pokazać oba rodzaje wskaźnika w istniejących stories
   `PhotoLoadingIndicator`. Przekazać do oceny.
2. Po akceptacji pierwszego etapu i poleceniu kontynuacji udostępnić licznik
   z kolejki `useRollPreviews` w jej dwóch miejscach użycia i dodać przykład
   każdej kompozycji w Storybooku. Nie blokować
   edytora podczas uzupełniania miniatur. Przekazać do oceny.

Po implementacji każdego etapu sprawdzić TypeScript, lint i build Storybooka.
Ocenę zachowania przeprowadzić w webie i desktopie. Testy automatyczne
uruchomić wyłącznie na wyraźne polecenie.

## Przekazanie etapu 1

Storybook → **Photo session → Loading and cancellation** zawiera przykłady
**Import Progress**, **Roll Export Progress** i **Saving Roll**. Do ręcznej
oceny w webie i desktopie pozostają import partii, eksport rolki oraz loader
pojedynczego RAW-a. Testy automatyczne nie zostały uruchomione.
