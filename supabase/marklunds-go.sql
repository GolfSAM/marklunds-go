-- Marklunds GO: delning mellan familjens mobiler.
--
-- Så här gör du: klistra in ALLT i Supabase > SQL Editor och tryck på Run.
-- Familjekoden är hemlig och visas aldrig. Mobiler går med genom tillfälliga inbjudningar.
--
-- Första mobilen (när ingen annan är med och kan bjuda in): kör den här raden i SQL Editor
-- och skriv siffrorna i appen under Dela med familjen > Gå med. De gäller i 10 minuter.
--   select marklunds_go.ny_inbjudan((select min(id) from marklunds_go.familj))->>'siffror' as siffror;
--
-- Filen rör inget annat i projektet. Allt ligger i ett eget schema, marklunds_go,
-- utom fyra funktioner i public som alla börjar på marklunds_go_.
-- Det går bra att köra filen flera gånger. Koden och spelen ändras inte då.

create schema if not exists marklunds_go;

create table if not exists marklunds_go.familj (
  id bigint generated always as identity primary key,
  kod text not null unique
);

create table if not exists marklunds_go.dokument (
  familj bigint not null references marklunds_go.familj (id),
  id text not null check (length(id) <= 80),
  data jsonb not null,
  rev bigint not null,
  primary key (familj, id)
);
create index if not exists dokument_rev on marklunds_go.dokument (familj, rev);

create sequence if not exists marklunds_go.rev;

-- En inbjudan gäller i 10 minuter och för en mobil. Siffrorna och länken hör till samma inbjudan.
-- forsok = felaktiga sifferkoder medan inbjudan har gällt. Vid 5 slutar siffrorna att gälla.
create table if not exists marklunds_go.inbjudan (
  id bigint generated always as identity primary key,
  familj bigint not null references marklunds_go.familj (id),
  siffror text not null unique check (siffror ~ '^[0-9]{6}$'),
  lank text not null unique,
  gar_ut timestamptz not null,
  forsok integer not null default 0,
  anvand_av text
);
create index if not exists inbjudan_familj on marklunds_go.inbjudan (familj);

-- Ingen kommer åt tabellerna direkt. Allt går genom funktionen, som kräver rätt kod.
alter table marklunds_go.familj enable row level security;
alter table marklunds_go.dokument enable row level security;
alter table marklunds_go.inbjudan enable row level security;
revoke all on schema marklunds_go from public, anon, authenticated;
revoke all on all tables in schema marklunds_go from public, anon, authenticated;
revoke all on all sequences in schema marklunds_go from public, anon, authenticated;

-- Tar emot ändringar och lämnar tillbaka allt som är nyare än p_sedan.
-- Ett dokument sparas bara om mobilen har sett den senaste versionen (rev).
-- Annars får mobilen tillbaka den nyaste, slår ihop och försöker igen.
create or replace function public.marklunds_go_synk(p_kod text, p_sedan bigint, p_dokument jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_familj bigint;
  d jsonb;
  v_nu bigint;
  v_sparade text[] := '{}';
  v_skickade text[] := '{}';
  v_svar jsonb;
  v_topp bigint;
begin
  select f.id into v_familj from marklunds_go.familj f where f.kod = p_kod;
  if v_familj is null then
    raise exception 'FEL_KOD';
  end if;
  if jsonb_typeof(p_dokument) is distinct from 'array'
     or jsonb_array_length(p_dokument) > 100
     or octet_length(p_dokument::text) > 1000000 then
    raise exception 'FOR_STORT';
  end if;

  -- En mobil i taget, så att ingen ändring hoppas över.
  perform pg_advisory_xact_lock(7461001, v_familj::integer);

  for d in select * from jsonb_array_elements(p_dokument) loop
    v_skickade := v_skickade || (d->>'id');
    v_nu := null;
    select x.rev into v_nu from marklunds_go.dokument x where x.familj = v_familj and x.id = d->>'id';
    if coalesce(v_nu, 0) = (d->>'rev')::bigint then
      insert into marklunds_go.dokument (familj, id, data, rev)
      values (v_familj, d->>'id', d->'data', nextval('marklunds_go.rev'))
      on conflict (familj, id) do update set data = excluded.data, rev = excluded.rev;
      v_sparade := v_sparade || (d->>'id');
    end if;
  end loop;

  select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'data', x.data, 'rev', x.rev) order by x.rev), '[]'::jsonb)
    into v_svar
    from marklunds_go.dokument x
    where x.familj = v_familj and (x.rev > p_sedan or x.id = any (v_skickade));
  select coalesce(max(x.rev), 0) into v_topp from marklunds_go.dokument x where x.familj = v_familj;

  return jsonb_build_object('dokument', v_svar, 'sparade', to_jsonb(v_sparade), 'rev', v_topp);
end
$$;

revoke all on function public.marklunds_go_synk(text, bigint, jsonb) from public;
grant execute on function public.marklunds_go_synk(text, bigint, jsonb) to anon, authenticated;

-- Skapar en inbjudan. Går bara att köra inifrån databasen, aldrig från appen.
create or replace function marklunds_go.ny_inbjudan(p_familj bigint)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  v_siffror text;
  v_lank text := replace(gen_random_uuid()::text, '-', '');
begin
  perform pg_advisory_xact_lock(7461002, 0);
  delete from marklunds_go.inbjudan i where i.gar_ut < now() - interval '1 day';
  loop
    -- gen_random_uuid är säker slump. random() går att räkna ut.
    v_siffror := lpad(((('x' || left(replace(gen_random_uuid()::text, '-', ''), 8))::bit(32)::bigint) % 1000000)::text, 6, '0');
    exit when not exists (select 1 from marklunds_go.inbjudan i where i.siffror = v_siffror);
  end loop;
  insert into marklunds_go.inbjudan (familj, siffror, lank, gar_ut)
  values (p_familj, v_siffror, v_lank, now() + interval '10 minutes');
  return jsonb_build_object('siffror', v_siffror, 'lank', v_lank, 'sekunder', 600);
end
$$;

-- En mobil som redan är med bjuder in en till.
create or replace function public.marklunds_go_bjud_in(p_kod text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_familj bigint;
begin
  select f.id into v_familj from marklunds_go.familj f where f.kod = p_kod;
  if v_familj is null then
    raise exception 'FEL_KOD';
  end if;
  return marklunds_go.ny_inbjudan(v_familj);
end
$$;

-- Hur det har gått för en inbjudan: VANTAR, ANVAND, SPARRAD eller UTGANGEN.
create or replace function public.marklunds_go_inbjudan_lage(p_kod text, p_lank text)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((
    select case
      when i.anvand_av is not null then 'ANVAND'
      when i.gar_ut <= now() then 'UTGANGEN'
      when i.forsok >= 5 then 'SPARRAD'
      else 'VANTAR' end
    from marklunds_go.inbjudan i
    join marklunds_go.familj f on f.id = i.familj
    where f.kod = p_kod and i.lank = p_lank), 'UTGANGEN')
$$;

-- Går med, med 6 siffror eller med det långa i länken. Svarar { kod } eller { fel }.
-- Felen skickas som svar och inte som exception, för då skulle räkningen av försök ångras.
-- p_mobil är mobilens eget slumpade namn. Tappar den nätet mitt i kan den försöka igen med samma kod.
create or replace function public.marklunds_go_ga_med(p_inbjudan text, p_mobil text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_siffror boolean := coalesce(p_inbjudan ~ '^[0-9]{6}$', false);
  i marklunds_go.inbjudan;
begin
  if p_mobil is null or length(p_mobil) not between 16 and 64 then
    return jsonb_build_object('fel', 'FEL_INBJUDAN');
  end if;
  -- En i taget, så att ingen kan gissa många koder samtidigt och så att bara en mobil hinner.
  perform pg_advisory_xact_lock(7461002, 0);

  select x.* into i from marklunds_go.inbjudan x
    where case when v_siffror then x.siffror = p_inbjudan else x.lank = p_inbjudan end;

  if i.id is not null and i.gar_ut > now() and (i.anvand_av is null or i.anvand_av = p_mobil)
     and (not v_siffror or i.forsok < 5) then
    update marklunds_go.inbjudan x set anvand_av = p_mobil where x.id = i.id;
    return jsonb_build_object('kod', (select f.kod from marklunds_go.familj f where f.id = i.familj));
  end if;

  if v_siffror then
    update marklunds_go.inbjudan x set forsok = x.forsok + 1
      where x.gar_ut > now() and x.anvand_av is null and x.forsok < 5;
  end if;

  return jsonb_build_object('fel', case
    when i.id is not null and i.gar_ut <= now() then 'UTGANGEN'
    when i.anvand_av is not null then 'ANVAND'
    when v_siffror
      and exists (select 1 from marklunds_go.inbjudan x where x.gar_ut > now() and x.anvand_av is null and x.forsok >= 5)
      and not exists (select 1 from marklunds_go.inbjudan x where x.gar_ut > now() and x.anvand_av is null and x.forsok < 5)
      then 'FOR_MANGA'
    else 'FEL_INBJUDAN' end);
end
$$;

revoke all on function marklunds_go.ny_inbjudan(bigint) from public, anon, authenticated;
revoke all on function public.marklunds_go_bjud_in(text) from public;
revoke all on function public.marklunds_go_inbjudan_lage(text, text) from public;
revoke all on function public.marklunds_go_ga_med(text, text) from public;
grant execute on function public.marklunds_go_bjud_in(text) to anon, authenticated;
grant execute on function public.marklunds_go_inbjudan_lage(text, text) to anon, authenticated;
grant execute on function public.marklunds_go_ga_med(text, text) to anon, authenticated;

-- Skapar en familj med en slumpad kod, om det inte redan finns en.
insert into marklunds_go.familj (kod)
select replace(gen_random_uuid()::text, '-', '')
where not exists (select 1 from marklunds_go.familj);

-- Låt appen hitta den nya funktionen direkt.
notify pgrst, 'reload schema';
