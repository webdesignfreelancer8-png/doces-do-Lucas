# Cones Trufados do Lucas

Loja estática com catálogo, checkout via WhatsApp e painel administrativo conectado ao Supabase.

## Configuração do Supabase

1. Crie um projeto Supabase e configure `url` e `anonKey` em `JS/supabase-config.js`.
   Use apenas a URL do projeto e a chave publishable/anon. Nunca coloque uma chave `service_role` no site.
2. No SQL Editor do projeto correto, execute o conteúdo completo de `supabase-schema.sql`.
   O script cria as tabelas, funções, políticas RLS e permissões, incluindo o WhatsApp comercial
   nas configurações da loja.
3. No Supabase Auth, habilite o provedor de e-mail e defina a URL do site publicado e as URLs de
   redirecionamento permitidas.
4. Crie a conta do proprietário pela área do cliente da loja ou pelo Supabase Auth. Depois, atribua
   a função de administrador no SQL Editor, substituindo o e-mail:

   ```sql
   insert into public.user_roles (user_id, role)
   select id, 'admin'
     from auth.users
    where email = 'admin@seudominio.com'
   on conflict (user_id, role) do nothing;
   ```

5. Abra `admin.html`, entre com essa conta e salve as configurações da loja: taxa, antecedência
   mínima e WhatsApp com DDI e DDD, somente dígitos.

O painel administrativo verifica a função `admin` no banco; criar uma conta de cliente, por si só,
não concede acesso administrativo. O checkout exige que o cliente entre ou crie uma conta.

## Executar localmente

Sirva a pasta por HTTP em vez de abrir os arquivos diretamente:

```powershell
py -m http.server 8000
```

Abra `http://localhost:8000/`. Para produção, publique os arquivos em uma hospedagem estática com
HTTPS e adicione o domínio às URLs permitidas do Supabase Auth.

## Verificação rápida

- A loja mostra os produtos ativos do Supabase; se a consulta falhar, não oferece produtos de
  demonstração como se fossem reais.
- O pedido só é registrado quando o cliente está autenticado, as configurações foram carregadas
  e o WhatsApp está configurado.
- Se a API retornar `permission denied for table store_settings`, confirme que o schema completo
  foi executado no projeto correto. Como diagnóstico, o SQL Editor pode executar:

  ```sql
  grant select on public.store_settings to anon;
  ```
