# NRG — Ewidencja Czasu Pracy (10–20 pracowników)

## Co zawiera paczka
- responsywny panel WWW na telefon i komputer,
- logowanie e-mail/hasło przez Supabase Auth,
- odzyskiwanie hasła przez link wysyłany e-mailem,
- role pracownik/kierownik,
- wspólną bazę wpisów czasu pracy,
- wpisy pracownika i wpisy dodawane przez kierownika,
- zatwierdzanie wpisów,
- raport miesięczny i eksport CSV do Excela,
- polityki RLS ograniczające dostęp do danych.

## Ważne: co oznacza „pełna wersja”
To gotowy szkielet aplikacji do podłączenia do infrastruktury firmy. Nie jest jeszcze opublikowany w internecie ani połączony z Twoją bazą. Nie mogę utworzyć konta Supabase/hostingu ani opublikować go bez dostępu do Twojego konta i konfiguracji.

## Uruchomienie
1. Utwórz projekt w Supabase.
2. Otwórz SQL Editor i uruchom cały plik `supabase/schema.sql`.
3. W Authentication → Providers włącz Email.
4. Skopiuj Project URL i anon/public key z Project Settings → API.
5. Wpisz je do `src/config.js`. Nie używaj `service_role`.
6. W Authentication → Users utwórz konta dla 10–20 osób (e-mail i hasło).
7. Dla każdego konta pobierz UUID użytkownika i dodaj profil w SQL Editor:
   `insert into public.profiles(id, full_name, role) values ('UUID', 'Jan Kowalski', 'employee');`
   Konto kierownika dodaj z rolą `manager`.
8. Opublikuj folder jako statyczną stronę (np. Netlify, Vercel lub firmowy hosting). Plik `index.html` ma być w katalogu głównym.

## Role i bezpieczeństwo
- Pracownik widzi tylko swoje wpisy i może dodawać własne wpisy oczekujące.
- Kierownik widzi wpisy zespołu i może zatwierdzać wpisy.
- Polityki RLS w bazie są obowiązkowe. Nie wyłączaj ich.
- Nie umieszczaj klucza `service_role` w kodzie przeglądarki.
- Użyj mocnych, indywidualnych haseł; włącz MFA dla kierownika, jeśli to możliwe.

## Zasady rozliczeń
W prototypie nadgodziny są liczone orientacyjnie jako czas netto ponad 8 godzin w danym wpisie. To nie zastępuje formalnego rozliczenia czasu pracy zgodnego z harmonogramem, okresem rozliczeniowym, odpoczynkami, pracą nocną i przepisami prawa pracy. Przed użyciem do płac należy ustalić reguły z kadrami/księgowością.

## Uwaga techniczna
Aplikacja zapisuje czas jako datę oraz godziny rozpoczęcia/zakończenia. Wpisy przechodzą przez status `pending` → `approved`. Jeśli potrzebujesz korekt zatwierdzonych wpisów, warto dodać oddzielny proces korekty z historią zmian i audytem.

## Dodawanie kont przez kierownika
Panel „Pracownicy” pozwala kierownikowi wpisać imię, nazwisko i e-mail nowej osoby. Funkcja Edge `create-employee` sprawdza sesję i rolę kierownika po stronie serwera, tworzy konto przez Supabase Admin API i dodaje profil pracownika. Wymaga wdrożenia funkcji:
- `supabase link --project-ref TWOJ_PROJECT_REF`
- `supabase secrets set SUPABASE_SERVICE_ROLE_KEY=TWÓJ_SERVICE_ROLE_KEY`
- `supabase functions deploy create-employee`

Klucz service_role przechowuj wyłącznie jako sekret funkcji, nigdy w plikach frontendu. Zaproszenia e-mail wymagają skonfigurowanej poczty SMTP w Supabase.
