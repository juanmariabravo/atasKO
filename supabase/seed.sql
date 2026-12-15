-- Datos solo para el entorno local: se cargan con `npx supabase db reset`. Nunca se usan en la nube.

-- Desde el contenedor de la base de datos, las funciones se alcanzan a través de Kong.
select vault.create_secret('http://kong:8000/functions/v1', 'url_funciones');
-- Debe coincidir con CRON_SECRETO en supabase/functions/.env. Es un valor de desarrollo, no un secreto real.
select vault.create_secret('secreto-local-solo-para-desarrollo', 'cron_secreto');
