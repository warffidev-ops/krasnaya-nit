-- «Алиби» (раньше «Красная нить»): аккаунты игроков. Прогресс в облаке и дневной лимит ИИ на человека.
-- База общая с «Сюда!», поэтому всё здесь начинается с knit_. Повторный запуск безопасен.

-- Прогресс: одна строка на профиль игрока и по строке на каждое дело.
create table if not exists public.knit_saves (
  user_id    uuid   not null default auth.uid() references auth.users(id) on delete cascade,
  key        text   not null check (key ~ '^(profile|case-[A-Za-z0-9_-]{1,40})$'),
  json       text   not null check (char_length(json) <= 300000),
  at         bigint not null default 0,
  updated_at timestamptz not null default now(),
  primary key (user_id, key)
);
alter table public.knit_saves enable row level security;
drop policy if exists "knit saves own" on public.knit_saves;
create policy "knit saves own" on public.knit_saves for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
revoke all on public.knit_saves from anon;
grant select, insert, update, delete on public.knit_saves to authenticated;

-- Не больше 400 сохранений на игрока: столько дел не наберётся и за годы игры.
create or replace function public.knit_saves_guard()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  new.updated_at := now();
  if (select count(*) from public.knit_saves where user_id = new.user_id and key <> new.key) >= 400 then
    raise exception 'too many saves' using errcode = '54000';
  end if;
  return new;
end $$;
drop trigger if exists knit_saves_guard on public.knit_saves;
create trigger knit_saves_guard before insert or update on public.knit_saves
  for each row execute function public.knit_saves_guard();

-- Счётчик запросов к ИИ за сутки (UTC). Читать и менять его напрямую нельзя: только через knit_ai_take.
create table if not exists public.knit_ai_use (
  user_id uuid not null references auth.users(id) on delete cascade,
  day     date not null,
  n       int  not null default 0,
  primary key (user_id, day)
);
alter table public.knit_ai_use enable row level security;
revoke all on public.knit_ai_use from anon, authenticated;

-- Засчитать один запрос вошедшего игрока и вернуть, сколько их уже было сегодня.
-- Зовёт сервер ИИ с токеном игрока; сам лимит проверяет сервер.
create or replace function public.knit_ai_take()
returns int language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); cnt int;
begin
  if uid is null then raise exception 'login required' using errcode = '28000'; end if;
  insert into public.knit_ai_use as u (user_id, day, n) values (uid, (now() at time zone 'utc')::date, 1)
  on conflict (user_id, day) do update set n = u.n + 1
  returning u.n into cnt;
  if random() < 0.02 then delete from public.knit_ai_use where day < (now() at time zone 'utc')::date - 30; end if;
  return cnt;
end $$;
revoke all on function public.knit_ai_take() from public, anon;
grant execute on function public.knit_ai_take() to authenticated;
