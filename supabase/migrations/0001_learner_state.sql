-- Learner state synced across devices. Each row belongs to one authenticated user.
-- Row-level security makes every query filter by auth.uid(), so a client can never read or write
-- another learner's progress even if it sends a forged user_id.

create table if not exists public.learner_lesson_state (
  user_id      uuid        not null references auth.users (id) on delete cascade,
  lesson_id    text        not null check (lesson_id ~ '^L[0-9]{3}$'),
  completed    boolean     not null default false,
  bookmarked   boolean     not null default false,
  note         text        not null default '' check (char_length(note) <= 20000),
  updated_at   timestamptz not null default now(),
  primary key (user_id, lesson_id)
);

create index if not exists learner_lesson_state_user_updated
  on public.learner_lesson_state (user_id, updated_at desc);

alter table public.learner_lesson_state enable row level security;

create policy "learner reads own state"
  on public.learner_lesson_state for select
  using (auth.uid() = user_id);

create policy "learner inserts own state"
  on public.learner_lesson_state for insert
  with check (auth.uid() = user_id);

create policy "learner updates own state"
  on public.learner_lesson_state for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "learner deletes own state"
  on public.learner_lesson_state for delete
  using (auth.uid() = user_id);

-- Keep updated_at accurate for last-writer-wins sync.
create or replace function public.touch_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

drop trigger if exists learner_lesson_state_touch on public.learner_lesson_state;
create trigger learner_lesson_state_touch
  before update on public.learner_lesson_state
  for each row execute function public.touch_updated_at();
