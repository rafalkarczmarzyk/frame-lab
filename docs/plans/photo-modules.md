# Przełączniki modułów obróbki

**Stan:** opcjonalne Negative Conversion, widoczne Conversion Type i zapis
przełączników zaimplementowane. Odbiór działania w aplikacji otwarty.

Przełączniki przy nazwach modułów pozwalają porównywać obraz z korektą i bez
niej. Stan jest przypisany do klatki, zapisywany i uwzględniany w podglądzie
oraz eksporcie. Wyłączenie zachowuje wartości ustawień i wybraną konwersję.
Nowa klatka zaczyna z wyłączonymi modułami. Pierwsza zmiana włącza
nieużywany moduł, także po zapisaniu próbki lub zmianie metadanych.
Ręczne wyłączenie zachowuje stan również po zmianie ustawień. Przełącznik
steruje działaniem konwersji, a **Conversion Type** wybiera jej algorytm.
Wyłączenie przekazuje liniowy skan do pozostałych modułów. **Input Levels** wraca do automatycznych punktów
i neutralnej gammy. **Metadata** steruje opcjonalnymi danymi eksportu.
Diagram Mermaid w README pokazuje kolejność operacji i parametry.

Wersja pozostaje `0.1.2-beta`. Prognoza to `0.2.0-beta` razem z korekcją
winietowania. Wersja formatu `.framelab` pozostaje bez zmian. Nowe zapisy zawierają listę wyłączonych modułów. Brak listy oznacza włączone
moduły. Opcjonalna lista automatycznego włączenia zapamiętuje nieużywane moduły.
Format przyjmuje wyłącznie konwersję Color Negative.

| AC    | Zachowanie                                                                          | Weryfikacja                                                                                                                                |
| ----- | ----------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| AC-01 | Przełącznik działa przy zwiniętym module, a ponowne włączenie przywraca ustawienia. | Ustawić widoczny efekt, zwinąć moduł, wyłączyć i włączyć, a następnie użyć Undo. Sprawdzić, czy wybór **Conversion Type** się nie zmienia. |
| AC-02 | Podgląd, miniatura oraz eksport klatki i rolki uwzględniają stan modułów.           | Porównać obróconą, przyciętą i skorygowaną klatkę przed oraz po przełączeniu.                                                              |
| AC-03 | Zapis przywraca stan i zachowane ustawienia.                                        | Ponownie otworzyć klatkę w webie i desktopie z listą wyłączonych modułów oraz ze starszym zapisem bez listy.                               |
| AC-04 | README pokazuje kolejność renderowania i rozgałęzienia.                             | Porównać diagram z rendererem oraz eksportem i obejrzeć podgląd Markdown na GitHubie.                                                      |

Przeszły TypeScript, lint, kontrola tokenów, build webowy i kompilacja
desktopu. Kolejność diagramu sprawdzono w kodzie. Odbiór ręczny AC-01–AC-04
pozostaje otwarty.
