# Obrazy testowe

W `negative-scans/` są dwa kolorowe negatywy zeskanowane Canonem EOS R6 Mark II.
`park.cr3` (IMG_4016) pokazuje park z pomnikiem, a `avenue.cr3` (IMG_4030)
pokazuje aleję. Oba RAW-y mają 6000 × 4000 px i osadzony podgląd JPEG.

JPG-i w tym katalogu pochodzą z osadzonych podglądów po odwróceniu negatywu.
Warianty pionowe i detal to wycinki. Warianty jasny i ciemny służą demonstracji
kontrastu. Testy importu, nawigacji i Storybook korzystają z tych pochodnych.
Pola EXIF i XMP w JPG-ach to dane testowe zachowane dla asercji metadanych.
Zasady użycia zdjęć opisuje [LICENSING.md](../../LICENSING.md#photographs-and-other-assets).

`synthetic-cfa.dng` zawiera wygenerowaną mozaikę Bayera 128 × 96 bez
osadzonego podglądu. Służy do sprawdzania dekodowania RAW i eksportu TIFF
w pełnej rozdzielczości. `synthetic-film-base.dng` ma te same metadane aparatu,
wymiary i układ Bayera oraz jednolite wartości kanałów CFA (3200, 3000, 3000,
1800). Służy jako oddzielny skan referencyjny do kalibracji syntetycznej klatki.
Oba pliki są objęte licencją repozytorium.

Scena pojedynczej klatki oraz test ponownego otwarcia i eksportu rolki używają
rzeczywistych CR3. Te skany mają różne ustawienia aparatu. Testowa rolka v1
pomija EXIF skanu referencyjnego, więc oba wejścia RAW można wywołać bez korekty
czasu ekspozycji.
