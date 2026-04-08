-- Run this in Supabase SQL Editor (Dashboard → SQL Editor → New query)

-- Profiles (extends auth.users, auto-created on signup)
create table if not exists profiles (
  id uuid references auth.users on delete cascade primary key,
  email text,
  tier text not null default 'free' check (tier in ('free', 'pro', 'business')),
  message_count integer not null default 0,
  created_at timestamptz not null default now()
);

-- Auto-create profile on user signup
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer as $$
begin
  insert into public.profiles (id, email)
  values (new.id, new.email);
  return new;
end;
$$;

create or replace trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- Chat sessions
create table if not exists sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users on delete cascade not null,
  title text not null default 'New Chat',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Messages (role: user | assistant)
create table if not exists messages (
  id uuid primary key default gen_random_uuid(),
  session_id uuid references sessions on delete cascade not null,
  user_id uuid references auth.users on delete cascade not null,
  role text not null check (role in ('user', 'assistant')),
  content text,
  -- Stored as JSON array: [{name, input, result}]
  tool_calls jsonb,
  created_at timestamptz not null default now()
);

-- MCP server configurations (credentials stored encrypted)
create table if not exists mcp_servers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users on delete cascade not null,
  name text not null,
  command text not null,
  args text[] not null default '{}',
  -- AES-256-GCM encrypted JSON: {"iv":"...","tag":"...","data":"..."}
  env_encrypted text,
  enabled boolean not null default true,
  created_at timestamptz not null default now()
);

-- Row Level Security (users can only see/modify their own data)
alter table profiles enable row level security;
alter table sessions enable row level security;
alter table messages enable row level security;
alter table mcp_servers enable row level security;

create policy "Users own their profile" on profiles
  for all using (auth.uid() = id);

create policy "Users own their sessions" on sessions
  for all using (auth.uid() = user_id);

create policy "Users own their messages" on messages
  for all using (auth.uid() = user_id);

create policy "Users own their mcp_servers" on mcp_servers
  for all using (auth.uid() = user_id);
