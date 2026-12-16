CREATE TABLE IF NOT EXISTS public.corvo_aulas (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 guild_id text NOT NULL, professor text NOT NULL,
 tema varchar(100) NOT NULL CHECK(length(trim(tema))>0),
 escola char(1) NOT NULL CHECK(escola IN ('D','C','R','I','A')),
 inicio timestamptz NOT NULL, versao integer NOT NULL DEFAULT 1,
 cancelada boolean NOT NULL DEFAULT false, alterado_por text NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS corvo_aula_escola ON public.corvo_aulas(guild_id,escola,inicio) WHERE NOT cancelada;
CREATE UNIQUE INDEX IF NOT EXISTS corvo_aula_prof ON public.corvo_aulas(guild_id,professor,inicio) WHERE NOT cancelada;
CREATE TABLE IF NOT EXISTS public.corvo_avisos (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 aula bigint NOT NULL REFERENCES public.corvo_aulas(id),
 versao integer NOT NULL, escola char(1) NOT NULL, tipo text NOT NULL,
 enviar timestamptz NOT NULL, dados jsonb NOT NULL, enviado timestamptz,
 UNIQUE(aula,versao,escola,tipo)
);
CREATE INDEX IF NOT EXISTS corvo_pendentes ON public.corvo_avisos(enviar) WHERE enviado IS NULL;
CREATE TABLE IF NOT EXISTS public.corvo_painel (canal text PRIMARY KEY, mensagem text NOT NULL);
ALTER TABLE public.corvo_aulas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.corvo_avisos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.corvo_painel ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.corvo_aulas,public.corvo_avisos,public.corvo_painel FROM anon, authenticated;

ALTER TABLE public.corvo_aulas ADD COLUMN IF NOT EXISTS versao_notificada integer NOT NULL DEFAULT 0;
ALTER TABLE public.corvo_aulas ADD COLUMN IF NOT EXISTS avisos_calendario text[] NOT NULL DEFAULT '{}';
