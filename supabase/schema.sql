create table lessons (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  topic text not null,
  title text,
  audience text not null check (audience in ('school', 'high_school', 'college')),
  status text not null default 'queued' check (status in ('queued', 'generating', 'ready', 'failed')),
  step int not null default 0,
  error text,
  created_at timestamptz not null default now(),
  -- When the lesson became ready or failed; used to estimate the wait.
  finished_at timestamptz,
  -- Hidden at once, removed a day later: until then a deleted lesson still counts toward the daily limit.
  deleted_at timestamptz
);
create index lessons_user_created on lessons (user_id, created_at desc);
create index lessons_created on lessons (created_at);

create table scenes (
  id uuid primary key default gen_random_uuid(),
  lesson_id uuid not null references lessons on delete cascade,
  position int not null,
  title text not null,
  narration text not null,
  manim_code text,
  video_path text,
  -- The video's length, saved with its thumbnail so pages need not open the video.
  duration_seconds real,
  -- When each narration word starts, one per space-separated word, so the page lights words as they are spoken.
  word_starts_ms int[],
  mcq_question text not null,
  mcq_choices jsonb not null,
  mcq_correct_index int not null,
  fr_question text not null,
  fr_answer text not null,
  unique (lesson_id, position)
);

-- A scene's narration in another language, made the first time a student picks it: the same video with a new voice.
create table scene_voices (
  id uuid primary key default gen_random_uuid(),
  lesson_id uuid not null references lessons on delete cascade,
  -- Kept here so the daily limit is one simple count, like notes and tutor messages.
  user_id uuid not null references auth.users on delete cascade,
  position int not null,
  language text not null check (language in ('hi', 'ta', 'bn')),
  status text not null default 'making' check (status in ('making', 'ready', 'failed')),
  narration text,
  word_starts_ms int[],
  video_path text,
  created_at timestamptz not null default now(),
  unique (lesson_id, position, language)
);
create index scene_voices_user_created on scene_voices (user_id, created_at);

create table notes (
  id uuid primary key default gen_random_uuid(),
  lesson_id uuid not null references lessons on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  -- Where in the lesson the note was taken: which scene, and how far into its video.
  scene_position int not null check (scene_position between 1 and 3),
  time_seconds real not null check (time_seconds >= 0),
  content text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index notes_lesson_moment on notes (lesson_id, scene_position, time_seconds);

create table tutor_messages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  created_at timestamptz not null default now()
);
create index tutor_messages_user_created on tutor_messages (user_id, created_at);

create table topic_checks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  created_at timestamptz not null default now()
);
create index topic_checks_user_created on topic_checks (user_id, created_at);

-- Accounts the student deleted. Sign-in is blocked at once; the clean-up removes the account and its data a day later.
create table account_deletions (
  user_id uuid primary key references auth.users on delete cascade,
  created_at timestamptz not null default now()
);

-- Only the backend (service key) may touch these tables.
alter table lessons enable row level security;
alter table scenes enable row level security;
alter table scene_voices enable row level security;
alter table notes enable row level security;
alter table tutor_messages enable row level security;
alter table topic_checks enable row level security;
alter table account_deletions enable row level security;
grant select, insert, update, delete on lessons, scenes, scene_voices, notes, tutor_messages, topic_checks, account_deletions
  to service_role;

insert into storage.buckets (id, name, public) values ('videos', 'videos', false);
-- Public so browsers can cache the thumbnails by a fixed link. Paths are lesson ids, which can't be guessed; listing and
-- writing still need the service key.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('thumbnails', 'thumbnails', true, 524288, array['image/webp']);
