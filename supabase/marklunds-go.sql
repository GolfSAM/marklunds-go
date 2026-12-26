-- Marklunds GO: delning mellan familjens mobiler.
--
-- Så här gör du: klistra in ALLT i Supabase > SQL Editor och tryck på Run.
-- Längst ner visas familjekoden. Skriv aldrig in den i koden eller på GitHub.
--
-- Filen rör inget annat i projektet. Allt ligger i ett eget schema, marklunds_go,
-- utom en enda funktion: public.marklunds_go_synk.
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

-- Ingen kommer åt tabellerna direkt. Allt går genom funktionen, som kräver rätt kod.
alter table marklunds_go.familj enable row level security;
alter table marklunds_go.dokument enable row level security;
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

-- Skapar en familj med en slumpad kod, om det inte redan finns en.
insert into marklunds_go.familj (kod)
select replace(gen_random_uuid()::text, '-', '')
where not exists (select 1 from marklunds_go.familj);

-- Låt appen hitta den nya funktionen direkt.
notify pgrst, 'reload schema';

select kod as familjekod from marklunds_go.familj order by id limit 1;
