# Portal szkoły

Interaktywna strona szkoły dla uczniów i nauczycieli. Wersja 1.

Stworzyli: [Cezary Łoński](https://kurczak.lonski.pl), [Czarek Zientek](https://gry.owczarek248.workers.dev), Mateusz Just.

## Uruchomienie

```bash
npm install
cp .env.example .env     # uzupełnij ADMIN_EMAIL i ADMIN_PASSWORD
npm start                # http://localhost:3000
```

Przy pierwszym starcie powstaje konto administratora z `.env`. Plik `.env` jest w `.gitignore` – **nie wrzucamy haseł do repozytorium**. Hasło administratora zmieńcie przed wdrożeniem na prawdziwy serwer.

## Rangi i uprawnienia

| Ranga | Co może |
|---|---|
| **Administrator** | wszystkie zakładki; akceptuje prośby o konta, dodaje użytkowników, nadaje rangi, zarządza klasami |
| **Nauczyciel** | ogłoszenia, projekty, generator quizów, generator sprawdzianów/kartkówek |
| **Wychowawca** | to samo co nauczyciel + zakładka **Klasa** (lista uczniów, oceny, ranking) |
| **Uczeń** | ogłoszenia, projekty, własna **Klasa** (lista, własne oceny, podium), generator quizów |

## Logowanie i konta

1. Wpisujesz e-mail → jeśli konto istnieje, podajesz hasło.
2. Jeśli nie ma konta → formularz (imię, nazwisko, klasa, e-mail, hasło).
3. Prośba trafia na listę **Oczekujące** u administratorów (dostają też e-mail).
4. Po akceptacji uczeń dostaje e-mail i może się zalogować.

## Generatory AI

Ustawiane w `.env` przez `AI_PROVIDER`:
- `mock` – dane testowe, bez klucza (do rozwijania strony),
- `openai` – wymaga `OPENAI_API_KEY`,
- `gemini` – wymaga `GEMINI_API_KEY`.

Kod w `server/ai.js` – żeby dodać kolejnego dostawcę, dopisz jedną funkcję `askXxx`.

## E-maile

Bez `SMTP_HOST` maile tylko wypisują się w konsoli serwera. Żeby wysyłać prawdziwe, uzupełnij sekcję SMTP w `.env`.

## Struktura

```
server/   index.js (start), db.js (tabele), auth.js, ai.js, mail.js, routes/ (API)
public/   index.html, css/style.css, js/app.js (router), js/views/ (każda zakładka)
data/     baza SQLite (tworzy się sama, poza gitem)
uploads/  zdjęcia profilowe (poza gitem)
```

## Pomysły na kolejne wersje

- Logowanie kontem Microsoft (szkolne `@…onmicrosoft.com`) przez Entra ID zamiast haseł
- Generowanie obrazów (po podpięciu płatnego API)
- Wpisywanie ocen przez zwykłych nauczycieli, nie tylko wychowawcę
- Import ocen z dziennika elektronicznego (patrz uwagi w rozmowie – brak oficjalnego API)
