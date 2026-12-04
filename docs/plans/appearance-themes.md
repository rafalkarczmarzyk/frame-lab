# Motywy FrameLab

Stan: do oceny · 2026-12-04 · `codex/appearance-themes`.

## Zakres i zgodność

- Dark zachowuje dotychczasową paletę i jest domyślny. Emulsion rozwija paletę emulsji ze Storybooka. Light ma jasne panele i neutralne tło zdjęcia.
- Settings → Appearance działa na webie i desktopie. Natywne menu desktopowe Appearance stosuje tę samą preferencję.
- Desktopowe View → Show Film Roll przełącza widoczność rolki, zachowuje otwartą sesję oraz zapamiętuje wybór.
- Web przechowuje wybór w profilu przeglądarki. Desktop rozszerza konfigurację v1 o motyw i widoczność rolki. Ustawienia są opcjonalne przy odczycie. Zapis przejściowej nazwy `retro` jest odczytywany jako Emulsion. Format presetów i plików edycji pozostaje bez zmian.
- Bieżąca wersja to 0.0.1-alpha. Nowa funkcja uzasadnia 0.1.0-alpha przy wydaniu.

## Kryteria i wynik

| AC    | Zachowanie                                                                               | Weryfikacja                                        |
| ----- | ---------------------------------------------------------------------------------------- | -------------------------------------------------- |
| AC-01 | Trzy palety obejmują wspólne kontrolki, panele i ich stany. Dark jest domyślny.       | Porównanie w Storybooku i ręczny przegląd edytora. |
| AC-02 | Settings zapisuje motyw. Ponowne otwarcie lub odświeżenie przywraca wybór.               | Ręcznie na webie i desktopie.                      |
| AC-03 | Desktopowe Appearance zmienia motyw i odzwierciedla wybór z Settings.                    | Ręcznie na desktopie w obie strony.                |
| AC-04 | Desktopowe View przełącza rolkę, zachowuje aktywną klatkę i odtwarza wybór po restarcie. | Ręcznie na desktopie.                              |

## Przekazanie

Implementacja lokalna na `codex/appearance-themes`, wersja `0.0.1-alpha`.
Do ręcznej oceny pozostają palety, zapis motywu oraz synchronizacja menu
po restarcie i podczas pracy na rolce. Sesja przeglądarkowa była niedostępna.
Testy automatyczne nie były zlecane.
