# Obcięcie kanałów przy odwracaniu CR3

Stan: dekodowanie liniowe w kanałach aparatu wdrożone. Ocena na rolce otwarta.

LibRaw w liniowym sRGB zerował kanał niebieski w około 24% próbkowanych
pikseli wnętrza IMG_4012.CR3. Auto zamieniało te zera na intensywny błękit.
Dekodowanie w kanałach aparatu zachowuje dane do inwersji i przekazuje
je do wspólnego renderera dla podglądu oraz eksportu. Balans i krzywe
po inwersji nadal wyznacza renderer negatywów.

- AC-01. Domyślna konwersja IMG_4012.CR3 daje czytelny pozytyw także
  w pełnej rozdzielczości. Podgląd z osobnego uruchomienia LibRaw i renderera
  odzyskuje szczegóły. Renderer zwrócił bufor RGB 16-bit dla 6022 × 4024.
  Ocena podglądu i eksportu w aplikacji otwarta.
- AC-02. Sprawdzić pozostałe klatki z rolki pod kątem niepożądanych zmian
  kolorów oraz źródłowy podgląd w trybie None. Porównanie sześciu skanów
  wykazało poprawę również dla IMG_4016.CR3 i zmianę balansu barw dla
  pozostałych klatek. Ścieżka podglądu źródła nadal używa sRGB. Ocena
  kolorów i trybu None w aplikacji otwarta.

Zmiana dotyczy desktopowego dekodowania CR3. Wspólne modele, format presetów
i odczyt plików rastrowych pozostają zgodne. Samodzielna poprawka kwalifikuje
się do 0.0.2-alpha przy wydaniu. Narzędzia ręcznej korekcji będą oceniane
po odbiorze poprawki konwersji.
