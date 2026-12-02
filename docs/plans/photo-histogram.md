# Histogram RGB klatki

Stan: wdrożony, czeka na odbiór.

Przycisk Histogram na górnej belce włącza półprzezroczysty wykres
w lewym górnym rogu zdjęcia. Wykres jest domyślnie ukryty. Zwijane
Clipping details pokazuje szacowany odsetek pikseli na granicach każdego
kanału.
Obliczenia używają próbki całego podglądu i pomijają piksele z przezroczystością.

- AC-01. Przycisk pokazuje i ukrywa panel niezależnie od przewijania narzędzi.
  Obszar wykresu przepuszcza interakcje ze zdjęciem, a przełącznik źródła
  i Clipping details reagują na kliknięcia.
  Storybook zawiera stany z oboma źródłami, samym skanem i bez zdjęcia.
- AC-02. Scan mierzy liniowe wejście konwersji, w tym kanały aparatu dla CR3.
  Positive śledzi zmiany korekt w renderowanym podglądzie. Po wyborze None
  jest dostępny Scan. Po zmianie klatki wykres nie pokazuje poprzedniej klatki.
- AC-03. Wykres ma wspólną skalę pionową dla kanałów oraz osobne odsetki
  dla minimum i maksimum. W trybie None nie jest renderowany pozytyw.

Odbiór obejmuje import CR3 na desktopie, PNG lub JPEG w webie, zmianę klatki,
edycję koloru i przełączenie inwersji. Prognoza wersji to 0.1.0-alpha ze względu
na nową funkcję edytora. Histogram nie jest częścią eksportu ani presetów.

Pomiar poza aplikacją dla IMG_4012.CR3 objął 94 376 pikseli na źródło.
Na skanie 10 próbek miało niebieski na minimum, a na pozytywie 18 264
próbki miały niebieski na maksimum. Suma koszyków w każdym kanale
odpowiadała liczbie próbek. Kontrola wyglądu i interakcji pozostaje do odbioru.
