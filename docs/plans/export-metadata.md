# Metadane analogowe w eksporcie

Stan: panel, lokalny katalog i historia wpisów gotowe do odbioru.
Zapis XMP w TIFF, JPG i PNG wdrożony, do odbioru w Lightroom Classic. Wspólny edytor web i desktop. Prognoza wydania
`0.2.0-beta`; wersja manifestów pozostaje bez zmian podczas prac.

## Interfejs i stan

- Sekcja **Metadata** bezpośrednio nad **Export settings**. Przełącznik
  **Override metadata** dotyczy aktywnej klatki i domyślnie jest wyłączony.
- Po włączeniu pokazać pola **Camera**, **Lens**, **Film** i **Author**. Pola startują
  puste. Zmiana klatki pokazuje jej własne ustawienia. Wyłączenie przełącznika
  zachowuje wpisane wartości w sesji na wypadek ponownego włączenia.
- Ustawianie wartości dla całej rolki pozostaje odłożone.
  [Wpis w NICE_TO_HAVE](../NICE_TO_HAVE.md#metadane-analogowe).

## Podpowiedzi

1. **Katalog lokalny.** Dołączyć plik JSON z trzema niezależnymi listami.
   Na start analogowe aparaty Canon, pełnoklatkowe Canon EF oraz wybór
   popularnych filmów. Każdy wpis ma kanoniczną nazwę i opcjonalne aliasy.
   Regionalne nazwy aparatu prowadzą do tego samego wpisu. Wersje obiektywu
   pozostają osobne. Ustalić źródła i warunki ponownego użycia katalogu przed
   dołączeniem danych, a pochodzenie zapisać obok pliku.
   [Aparaty Canon](https://global.canon/en/c-museum/camera-series.html) ·
   [Obiektywy Canon EF](https://global.canon/en/c-museum/product_search_result.html?s=ef&sort=old&t=lens).
2. **Pola z podpowiedziami.** Rozszerzyć pola Camera, Lens i Film w sekcji
   Metadata. Filtrować po nazwie i aliasach bez rozróżniania wielkości
   liter. Pokazać pasujące ostatnie wpisy przed wynikami katalogu i usunąć
   duplikaty. Wyboru dokonuje się myszą albo strzałkami i Enterem, Escape
   zamyka listę. Bez wybranej sugestii pole zachowuje własny tekst.
3. **Historia.** Zapamiętywać zatwierdzone niepuste wartości osobno dla
   każdego pola, także własne wpisy. Ograniczyć historię do 20 wartości na
   pole i przechowywać ją lokalnie między uruchomieniami. Otwarcie nowej
   klatki nadal pokazuje puste pola, dopóki użytkownik czegoś nie wpisze
   lub nie wybierze.

## Eksport

- **Date and time taken** to lokalna data i godzina zdjęcia, zapisywana
  bez zgadywania strefy czasowej. ISO pochodzi z nominalnej wartości filmu
  w katalogu. Dla własnego wpisu bez dopasowania eksport pomija ISO.

- Wyłączony przełącznik zachowuje dotychczasowe zachowanie eksportu bez
  metadanych źródłowych. Włączony zapisuje tylko uzupełnione pola analogowe
  w pliku wynikowym. Oryginał pozostaje bez zmian.
- Eksport rolki odczytuje przełącznik i wartości indywidualnie dla każdej
  klatki. Zmiana ustawień aktualizuje gotowy plik i jego rozmiar w sidebarze.
- Zacząć od TIFF i sprawdzić odczyt aparatu, obiektywu i filmu w Lightroom
  Classic. Ustalić mapowanie pola Film w XMP na podstawie odbioru. Następnie
  zweryfikować zapis i odczyt tych samych pól w JPG i PNG. Przed oddaniem
  funkcji jasno pokazać ewentualne ograniczenia wybranego formatu.

## Odbiór

1. Dwie klatki w jednej sesji mają niezależne wartości i stan przełącznika.
2. Eksport pojedynczy i ZIP honorują ustawienia każdej klatki. Puste pola
   oraz dane aparatu skanującego i MakerNotes nie pojawiają się w wyniku.
3. TIFF otwiera się w Lightroom Classic. Sprawdzić, które pola są widoczne
   dla użytkownika, i odnotować różnice dla JPG i PNG.
4. Podpowiedzi działają offline na webie i desktopie. Wyszukanie aliasu
   prowadzi do właściwego modelu, własny tekst można zatwierdzić, a ostatnie
   wpisy wracają po ponownym uruchomieniu i nie nadpisują innych klatek.
