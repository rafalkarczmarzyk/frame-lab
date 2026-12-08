# Lupa przy próbkowaniu zdjęcia

**Stan:** zaakceptowana do commita · 2026-12-08. Celem jest precyzyjne celowanie próbnikiem
przy zachowaniu bieżącego zoomu i położenia klatki. Baza planu obejmuje
wspólne pola próbników z commita `0262524`. Zlecono implementację w edytorze wspólnym.

## Zachowanie

- Gdy zoom widoku jest mniejszy niż 200% i aktywny jest **Pick film base**,
  **Pick neutral spots**, **Pick neutral** lub **Pick skin tone**, obok kursora
  pojawia się lupa z powiększonym fragmentem zdjęcia. Próg korzysta z tej samej
  skali co kontrolka zoomu. Tryb Fit również pokazuje lupę, gdy spełnia próg.
  Przy dokładnie 200% i powyżej kursor działa jak dotychczas.
- Lupa pokazuje obraz aktualnie widoczny pod kursorem. Przy **Pick film base**
  obejmuje odsłonięty brzeg skanu. Przy pozostałych próbnikach uwzględnia
  bieżący wygląd, orientację i kadr. Środek lupy wskazuje punkt, który zapisze
  kliknięcie. Przy dwóch neutralnych punktach lupa działa przy obu kliknięciach.
- Lupa ma średnicę 144 px, efektywne powiększenie 300% w skali widoku i mały
  celownik. W małym obszarze roboczym średnica dostosowuje się do miejsca. Lupa przesuwa się razem z kursorem. Przy
  krawędzi obszaru zdjęcia przechodzi na drugą stronę lub dostosowuje położenie
  do dostępnego miejsca, z zachowaniem odstępu od kursora.
- Lupa znika po wyjściu poza obszar poprawnego próbkowania, wyłączeniu próbnika,
  naciśnięciu Escape, zmianie klatki i podczas przesuwania zdjęcia. Przechodzi
  z szybkim podglądem do detalu RAW razem z głównym widokiem.
- Wspólny edytor udostępnia lupę na webie i desktopie. Używa istniejącego zapisu
  współrzędnych próbki. Format `.framelab`, presety i wynik eksportu zachowują
  obecne zachowanie. Zmianę odnotowuje `Unreleased` przy autoryzowanym commicie.
  To nowa funkcja. Decyzję o wydaniu i jego numerze podejmuje się dla całego
  zakresu wydania.

## Implementacja

1. W `use-photo-samplers.ts` udostępnij podgląd poprawnego punktu na podstawie
   `photoSamplePoint` z `photo-sample-point.ts`. Wskaźnik i kliknięcie mają
   współdzielić sprawdzanie granic, cofanie zoomu i przesunięcia, kadr, obrót
   i odbicie. Zachowaj istniejący wyjątek odsłoniętego marginesu bazy filmu.
2. Przy `photo-canvas.tsx` wydziel prezentację lupy. Użyj aktualnej bitmapy
   widoku i tej samej geometrii co płótno. Renderuj tylko mały fragment
   obrazu, skalując go w zakresie potrzebnym dla lupy. Ruch kursora odświeża
   lupę najwyżej raz na klatkę animacji. Zmiana zdjęcia i wyjście z próbnika
   czyszczą pozycję i anulują zaplanowane odświeżenie. Nakładka przepuszcza
   zdarzenia wskaźnika i jest dekoracyjna dla czytników ekranu.
3. Pokaż lupę w historii pełnej sesji zdjęć w Storybooku i opisz jej użycie
   przy próbnikach w przewodniku. Poniższe kryteria sprawdź na webie i desktopie.
   Testy automatyczne i kontrolę wizualną uruchom na wyraźne polecenie.

## Odbiór

| Kryterium | Sprawdzenie |
| --- | --- |
| AC-01 Próg i tryby | Włącz kolejno cztery próbniki. Sprawdź Fit poniżej progu, 100%, 199%, 200% i powyżej. Lupa pojawia się wyłącznie poniżej 200%. |
| AC-02 Pozycja i próbka | Obróć, odbij i przytnij klatkę. Wskaż rozpoznawalny detal, kliknij i sprawdź, czy znacznik pokrywa się z punktem widocznym pośrodku lupy. Powtórz dla obu punktów Neutral spots. |
| AC-03 Brzegi | Pobierz próbkę z odsłoniętej krawędzi filmu. Zbliż kursor do czterech rogów obszaru roboczego i sprawdź, czy lupa pozostaje widoczna i odsunięta od kursora. |
| AC-04 Cykl życia | Przełącz RAW na JPEG w trakcie próbkowania, wyjdź kursorem z obrazu, naciśnij Escape i przesuń obraz. Sprawdź znikanie lupy i brak obrazu poprzedniej klatki. |

Użytkownik zaakceptował działanie lupy i zlecił lokalny commit. TypeScript,
lint zmienionych plików i kontrola tokenów przeszły. Szczegółowe wyniki
AC-01–AC-04 i środowisko ręcznego odbioru pozostają nieodnotowane.
