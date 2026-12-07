# Refaktor pipeline’u zdjęcia

**Stan:** dokumentacja, niezależność Input Levels wspólne wejście kalibracji, wydzielone przygotowanie korekt i wspólna geometria wdrożone. Użytkownik zlecił wszystkie etapy
i osobny lokalny commit po każdym etapie.

Zakres wspólnego edytora web i desktop obejmuje niezależność modułów,
spójną kalibrację, czytelne granice kodu i zgodność geometrii. Punktem
odniesienia jest [obecny pipeline](../IMAGE_PIPELINE.md). Kontrole wydajności
są odłożone. Wersja pozostaje `0.1.2-beta`. Przewidywane wydanie zmian
razem z modułami i winietą to `0.2.0-beta`; format `.framelab` pozostaje v1.

| AC    | Zachowanie                                                                               | Weryfikacja ręczna                                                                        |
| ----- | ---------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| AC-01 | Input Levels zachowuje kalibrację inwersji; ponowne włączenie przywraca ręczne wartości. | Porównać Auto z ręcznymi poziomami i cofnąć przełączenie.                                 |
| AC-02 | Podgląd, miniatura i eksport stosują tę samą kalibrację klatki.                          | Porównać RAW i duży JPEG w podglądzie, na miniaturze i w eksporcie.                       |
| AC-03 | Wspólne przygotowanie geometrii utrzymuje położenie kadru i winiety.                     | Porównać odwróconą, obróconą i przyciętą klatkę w podglądzie, TIFF, PNG i JPEG.           |
| AC-04 | Edycja promienia zachowuje drugi promień; wklejenie balansu usuwa nieaktualne próbki.    | Przeciągnąć promień do granicy w obu interfejsach i wkleić ustawienia na klatkę z próbką. |
| AC-05 | Formaty bez alfy jawnie kompozytują przezroczystość.                                     | Porównać półprzezroczystą krawędź PNG w podglądzie i trzech formatach eksportu.           |
