# Obcięcie kanałów przy odwracaniu CR3

Stan: dekodowanie w kanałach aparatu zaakceptowane na IMG_4012.CR3.
Nowe mapowanie Auto i regulacja koloru według jasności czekają na odbiór.

LibRaw w liniowym sRGB zerował kanał niebieski w około 24% próbkowanych
pikseli wnętrza IMG_4012.CR3. Auto zamieniało te zera na intensywny błękit.
Dekodowanie w kanałach aparatu zachowuje dane do inwersji i przekazuje
je do wspólnego renderera dla podglądu oraz eksportu. Balans i krzywe
po inwersji nadal wyznacza renderer negatywów.

- AC-01. Domyślna konwersja IMG_4012.CR3 daje czytelny pozytyw także
  w pełnej rozdzielczości. Podgląd z osobnego uruchomienia LibRaw i renderera
  odzyskuje szczegóły. Renderer zwrócił bufor RGB 16-bit dla 6022 × 4024.
  Użytkownik potwierdził poprawę podglądu. Ocena eksportu w aplikacji otwarta.
- AC-02. Sprawdzić pozostałe klatki z rolki pod kątem niepożądanych zmian
  kolorów oraz źródłowy podgląd w trybie None. Porównanie sześciu skanów
  wykazało poprawę również dla IMG_4016.CR3 i zmianę balansu barw dla
  pozostałych klatek. Ścieżka podglądu źródła nadal używa sRGB. Ocena
  kolorów i trybu None w aplikacji otwarta.
- AC-03. Auto pogłębia cienie i zachowuje szczegóły w światłach. Porównanie
  sześciu skanów poza aplikacją pokazuje głębsze cienie na IMG_4012.CR3
  oraz zachowane szczegóły na kurtce. Odbiór całej rolki w aplikacji otwarty.
- AC-04. Color by tone reguluje temperaturę i tint osobno dla cieni i świateł.
  Podgląd i eksport korzystają z tego samego renderera. Sprawdzić zmianę
  zakresów, reset panelu i ponowne wczytanie zapisanego presetu.

Dekodowanie dotyczy desktopowego CR3. Wspólne mapowanie i panel korekt
działają na desktopie i w webie, także dla PNG i JPEG. Starsze presety
otrzymują neutralne wartości nowych pól przy odczycie. Starszy FrameLab
może odrzucić nowe presety ze względu na dodatkowe pola. Prognoza wersji
dla całości to 0.1.0-alpha ze względu na nową funkcję korekty koloru.
