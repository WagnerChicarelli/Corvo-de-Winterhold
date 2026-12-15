CREATE TABLE IF NOT EXISTS public.corvo_canais_avisos (
 guild_id text PRIMARY KEY,pt text NOT NULL,es text NOT NULL
);
CREATE TABLE IF NOT EXISTS public.corvo_comunicados (
 id uuid PRIMARY KEY,guild_id text NOT NULL,autor text NOT NULL,
 conteudo jsonb NOT NULL,canal_pt text NOT NULL,canal_es text NOT NULL,
 mensagem_pt text,mensagem_es text,criado_em timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.corvo_canais_avisos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.corvo_comunicados ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.corvo_canais_avisos,public.corvo_comunicados FROM PUBLIC,anon,authenticated;

ALTER TABLE public.corvo_canais_avisos
 ADD COLUMN IF NOT EXISTS welcome_pt text,
 ADD COLUMN IF NOT EXISTS welcome_es text;
