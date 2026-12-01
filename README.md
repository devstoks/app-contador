# Contador

Controle das suas faturas, de quem usa seus cartões e dos cartões dos outros que você usa.
App para celular (Android e iPhone) e Mac, com conta, sincronização e entrada por PIN ou digital.

## O que mudou na versão 2

- **Sem seletor de mês.** Cada valor diz a que se refere: "Ciclo de dezembro", "vence 10 dez",
  "fecha em 2 dias". Faturas atrasadas aparecem em vermelho, com o mês delas.
- **Início responde "quanto eu tenho que pagar e até quando"**, separado do que vão te pagar
  e do que sai do seu bolso. Embaixo, os próximos vencimentos por data.
- **Fatura de cada cartão** com os meses lado a lado e a situação de cada um (paga, aberta, próxima),
  quem usou o cartão e as compras.
- **Pessoa:** quanto ela te deve, quanto você deve a ela (cartão dela) e o acerto final.
  Cobrança no WhatsApp e "Recebi" num toque.
- **Novo gasto:** o app avisa antes de salvar em qual fatura o gasto entra e quem passa a te dever.
- **Conta com e-mail e senha (Supabase)**: os dados aparecem em todos os aparelhos.
- **PIN de 6 números e digital** para abrir o app, como num banco. O aparelho lembra o e-mail.
- Visual novo: fundo escuro, folhas brancas, verde-limão para o que volta para você
  e lilás para o que sai do seu bolso.

## Rodar no computador

```bash
npm install
npm run dev
```

Abra http://localhost:5173. Sem o `.env.local` (abaixo), o app funciona só neste navegador,
sem conta, igual à versão anterior.

## Ligar a conta e a sincronização (Supabase, grátis)

1. Crie um projeto em https://supabase.com (plano Free basta).
2. No projeto, abra **SQL Editor**, cole todo o conteúdo de [`supabase/schema.sql`](supabase/schema.sql)
   e clique em **Run**. Isso cria a tabela `records` com as regras de segurança: cada conta só
   enxerga as próprias linhas.
3. Em **Authentication → URL Configuration**:
   - **Site URL**: o endereço onde o app vai ficar (ex.: `https://contador-seunome.vercel.app`).
   - **Redirect URLs**: adicione o mesmo endereço e `http://localhost:5173`.
4. (Opcional, para uso pessoal) Em **Authentication → Sign In / Providers → Email**, desligue
   **Confirm email** para entrar direto depois de criar a conta. Se deixar ligado, o app pede para
   você tocar no link do e-mail antes de entrar.
5. Em **Settings → API Keys** copie a **URL do projeto** e a **Publishable key** (`sb_publishable_…`).
6. Copie `.env.example` para `.env.local` e cole os dois valores. Reinicie o `npm run dev`.

> A Publishable key pode ficar no app. A **Secret key** (`sb_secret_…`) e a antiga
> `service_role` **nunca** vão no app, no `.env.local` nem no chat: elas passam por cima das regras.

## Colocar no ar (Vercel) e instalar no celular

A digital e a instalação como app só funcionam em endereço **https**. O jeito mais simples:

1. Suba o projeto para o GitHub.
2. Em https://vercel.com → **Add New → Project** → escolha o repositório.
   Framework: **Vite**. Em **Environment Variables**, coloque `VITE_SUPABASE_URL` e
   `VITE_SUPABASE_PUBLISHABLE_KEY` (os mesmos do `.env.local`).
3. Depois do deploy, coloque o endereço da Vercel no passo 3 do Supabase.
4. No **Samsung A22**: abra o endereço no **Chrome** → menu ⋮ → **Instalar app**.
   No **Mac**: Chrome → ícone de instalar na barra de endereço (ou Safari → Arquivo → Adicionar ao Dock).

### Primeira vez em cada aparelho

- Entre com e-mail e senha → crie o PIN de 6 números → (se o aparelho tiver) ative a digital.
- Daí em diante o app pede só o PIN ou a digital: ao abrir e depois de 1 minuto em segundo plano.
- Errou o PIN 5 vezes? O app pede a senha de novo e você cria outro PIN.
- **Esqueci o PIN**: toque em "Esqueci o PIN" e entre com a senha.
- **Esqueci a senha**: na tela de entrar, "Esqueci a senha" manda um link para o e-mail.
  Abra o link no mesmo aparelho.

### Dados que já estavam no aparelho

Na primeira vez que você entra na conta num aparelho que já tinha dados da versão anterior,
eles vão para a sua conta (e daí para a nuvem) automaticamente, uma vez só.
O banco antigo fica guardado no aparelho, sem ser apagado. Por garantia, faça um backup
(Ajustes → Fazer backup) antes de atualizar.

## Como a sincronização funciona

- Tudo é salvo primeiro no aparelho (IndexedDB). O app abre e funciona sem internet.
- Cada mudança entra numa fila e sobe para o Supabase em segundo plano. Sem internet, a fila
  espera e sobe quando a conexão voltar. O ícone de nuvem no topo mostra a situação.
- Se dois aparelhos mexerem no mesmo lançamento, fica a edição mais recente.
- Apagar marca o registro como apagado (para sumir nos outros aparelhos também).

## Segurança

O que protege os dados de cada pessoa:

- **Cada conta só enxerga os próprios dados.** As regras do banco (RLS) barram ler, alterar ou gravar
  em nome de outra conta, e quem não está logado não acessa nada. Apagar de verdade também é barrado:
  o app só marca como apagado.
- **Limites no banco:** registro de no máximo ~300 KB, tipos de registro fixos, data de edição sem
  "futuro inventado" e uma versão antiga nunca passa por cima de uma mais nova.
- **Cabeçalhos de segurança no site** (`vercel.json`): CSP que só deixa rodar o código do próprio app
  e só conversar com o Supabase, proibição de abrir o app dentro de outro site, HTTPS obrigatório.
- **No aparelho:** PIN guardado só como hash (PBKDF2), 5 erros pedem a senha de novo, digital pelo
  próprio aparelho (WebAuthn). "Sair e apagar deste aparelho" (no Perfil) apaga a cópia local,
  para celular emprestado. A senha da conta precisa ter 8 caracteres, com letra e número.
- **Chaves:** só a chave pública vai no app. A secret key do Supabase nunca é usada.

Para conferir o banco a qualquer momento: rode [`supabase/tests/rls_test.sql`](supabase/tests/rls_test.sql)
no SQL Editor do Supabase. Ele cria duas contas de teste, tenta invadir uma pela outra e desfaz tudo
no fim. Cada item tem que dizer "bloqueado" ou "OK".

O que **não** tem: criptografia de ponta a ponta. Os dados ficam protegidos pelas regras do banco, mas
quem administra o projeto no Supabase consegue ler o conteúdo.

## Comandos

| Comando | O que faz |
|---|---|
| `npm run dev` | app em desenvolvimento |
| `npm run build` | confere os tipos e gera a versão final em `dist/` |
| `npm run preview` | abre a versão final localmente |
| `npm test` | testes (regras de fatura, acertos, sincronização, PIN) |
| `npm run lint` | confere o código |

Em desenvolvimento, abrir `http://localhost:5173/?demo` sem conta carrega dados de exemplo.

## Estrutura

```
src/
  auth/        login, PIN, digital (WebAuthn) e a "porta" do app
  sync/        sincronização com o Supabase (fila de envio, baixar novidades, migração)
  db/          banco local (Dexie), gravações e backup
  domain/      regras: faturas, parcelas, acertos com pessoas, o que pagar e quando (agenda.ts)
  pages/       Início, Faturas, Pessoas, Gastos, Ajustes
  components/  barra de abas, formulários, gráficos e peças do visual
supabase/
  schema.sql   tabela e regras de segurança do banco na nuvem
```

## Tecnologias

React 19, TypeScript, Vite, Tailwind CSS 4, Dexie (IndexedDB), Supabase (auth e banco),
WebAuthn (digital), vite-plugin-pwa (app instalável e offline), Vitest.
