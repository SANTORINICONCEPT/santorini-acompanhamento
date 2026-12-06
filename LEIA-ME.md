# Santorini Concept · Acompanhamento de Tirzepatida

App para os pacientes que aplicam tirzepatida em casa. O paciente registra cada aplicação (dose, peso, fome, saciedade e efeitos colaterais) e as bioimpedâncias. A equipe (médico e nutri) acompanha tudo num painel com gráficos e alertas.

## Segurança dos dados

- **Cada paciente só vê os próprios dados.** Quem garante isso é o banco de dados (regras RLS do Supabase), não a tela. Mesmo que alguém mexa no código do navegador, o banco não entrega dados de outra pessoa.
- **A equipe vê todos os pacientes.** Só têm esse acesso os e-mails da tabela `equipe`.
- **Login sem senha:** um link vai para o e-mail da pessoa e vale por pouco tempo. Não existe senha para vazar ou adivinhar.
- **Só entra quem a clínica cadastrou.** Um bloqueio no cadastro (hook) recusa qualquer e-mail que não seja de paciente ativo ou da equipe.
- **Paciente desativado perde o acesso na hora.**
- **O link individual não expõe o paciente.** Ele mostra só o primeiro nome e o e-mail mascarado (ex.: an\*\*\*@gmail.com). Para entrar, a pessoa precisa digitar o e-mail completo e abrir o link que chega na caixa de entrada.
- **As observações internas da equipe** ficam numa tabela separada, que o paciente nunca acessa.
- **Saída automática:** a equipe é desconectada após 30 minutos sem uso, por causa dos computadores da recepção e dos consultórios.
- **Dados no Brasil:** o banco fica no servidor de São Paulo do Supabase, com conexão criptografada (HTTPS). No plano Pro do Supabase há backup diário automático, guardado por 7 dias. O plano gratuito não faz backup.
- **O site não aparece no Google:** está marcado para não ser indexado e bloqueia ser aberto dentro de outros sites.
- **Fotos protegidas:** ficam numa pasta privada, separada por paciente. Nenhuma foto tem link público. Cada uma só abre por um link que expira em 2 minutos, e apenas para o próprio paciente ou para a equipe. Antes do envio, o app remove a localização (GPS) e os dados do celular que vêm gravados na foto.
- **Termo de consentimento LGPD:** o paciente aceita no primeiro acesso, e a data do aceite fica registrada.

---

## Como colocar no ar (uma vez só, cerca de 30 minutos)

### 1. Supabase (banco de dados e login)
1. Acesse **supabase.com** e crie uma conta com **clinicasantoriniconcept@gmail.com**.
2. Clique em **New project**:
   - Name: `santorini-acompanhamento`
   - Database password: gere uma senha forte e **guarde num lugar seguro**.
   - Region: **South America (São Paulo)**.
3. O arquivo `supabase.sql` já vem com **administrativosantoriniconcept@gmail.com** como acesso da equipe. Para incluir o médico e a nutri depois, rode no SQL Editor (um por linha):
   ```sql
   insert into public.equipe (email, nome, papel) values
     ('medico@exemplo.com', 'Dr. Fulano', 'medico'),
     ('nutri@exemplo.com', 'Nutri Fulana', 'nutri');
   ```
   Para tirar alguém: `delete from public.equipe where email = 'email@exemplo.com';`
4. No Supabase, vá em **SQL Editor → New query**, cole o arquivo inteiro e clique em **Run**.
5. Vá em **Authentication → Hooks → Before User Created → Postgres**, escolha a função `hook_permitir_cadastro` e salve. É esse bloqueio que impede que estranhos criem login.
6. Vá em **Authentication → Sign In / Providers → Email** e deixe **Confirm email** ligado.
7. Vá em **Project Settings → API** e copie a **Project URL** e a **anon public key**. Cole as duas no arquivo `config.js`. Essa chave pode ficar no site: ela não dá acesso a nada sem as regras de segurança.

### 2. Netlify (hospedagem do app, mesma conta do site)
1. Entre no **Netlify** com a conta que já hospeda o site da clínica.
2. Clique em **Add new site → Deploy manually** e arraste a pasta do app. O app vira um site **separado** do site institucional, que continua como está.
3. Em **Domain management → Add a domain**, digite `app.santoriniconcept.com.br`. O Netlify vai mostrar o endereço de destino, algo como `nome-do-site.netlify.app`.
4. As proteções de segurança já estão no arquivo `_headers` e o Netlify as aplica sozinho.

### 3. Registro.br (endereço app.santoriniconcept.com.br)
1. Entre em **registro.br** → domínio **santoriniconcept.com.br** → **DNS → Editar zona**.
2. **Não altere** os dois registros que já existem (@ → 75.2.60.5 e www → delightful-cascaron-519c84.netlify.app). Eles mantêm o site no ar.
3. Clique em **Nova entrada** e crie:
   - Tipo: **CNAME**
   - Nome: **app**
   - Dados: o endereço que o Netlify mostrou (ex.: `nome-do-site.netlify.app.`)
4. Salve. Em até 1 hora o endereço passa a funcionar, com cadeado (HTTPS) automático.
5. No Supabase, em **Authentication → URL Configuration**:
   - Site URL: `https://app.santoriniconcept.com.br`
   - Redirect URLs: o mesmo endereço.

### 4. E-mail de acesso em português
Em **Authentication → Emails → Magic Link**, troque o texto por:

- **Assunto:** Seu acesso ao acompanhamento · Santorini Concept
- **Corpo:**
  ```html
  <h2>Olá!</h2>
  <p>Toque no botão abaixo para entrar no seu acompanhamento da Santorini Concept.</p>
  <p><a href="{{ .ConfirmationURL }}">Entrar no acompanhamento</a></p>
  <p>Se você não pediu este acesso, ignore este e-mail.</p>
  ```
Faça o mesmo em **Confirm signup**.

> O envio de e-mails que vem com o Supabase tem limite baixo, de poucos por hora. Com mais pacientes, configure um SMTP próprio em **Project Settings → Authentication → SMTP** (o Resend ou o Brevo têm plano gratuito).

### 5. Logo
O app usa o logo oficial do site (santoriniconcept.com.br/fotos/logo.webp e logo-escura.webp). Se o logo do site mudar, o app muda junto.

### 6. Botão no site
No site da clínica, adicione um botão **"Área do paciente"** com o link `https://app.santoriniconcept.com.br`.

---

## Uso no dia a dia

**Equipe**
1. Entra no endereço com o próprio e-mail.
2. Clica em **+ Novo paciente** e preenche nome, **e-mail** (é o login do paciente), celular, peso inicial e dose prescrita.
3. Clica em **Enviar no WhatsApp**. A mensagem sai pronta, com o link individual.
4. Acompanha o painel. Os pacientes com alerta aparecem primeiro.

**Alertas automáticos**
- Mais de 10 dias sem registrar aplicação.
- Mais de 25% do peso perdido vindo de massa magra (compara a primeira e a última bioimpedância).
- Efeito colateral forte nos últimos 14 dias (moderado aparece em amarelo).
- Peso parado ou subindo nas últimas 4 semanas.
- Nenhuma bioimpedância registrada depois de 4 aplicações.

**Paciente**
1. Abre o link, digita o e-mail e toca no link que chega na caixa de entrada.
2. Aceita o termo no primeiro acesso.
3. Toca em **Registrar aplicação** a cada dose. Quando fizer bioimpedância, toca em **Bioimpedância**.
4. Na aba **Fotos**, envia fotos de frente, de perfil e de costas, a cada 4 semanas. O app monta o "antes e agora" sozinho.
5. Dica: no celular, **Compartilhar → Adicionar à Tela de Início** deixa o app com ícone, como um aplicativo.

## Arquivos
- `index.html`, `styles.css`, `app.js`: o app
- `config.js`: endereço e chave do Supabase
- `supabase.sql`: banco de dados e regras de segurança
- `_headers`: proteções do site (cabeçalhos de segurança, lidos pelo Netlify)
- `vendor/`: bibliotecas de gráficos e do Supabase, guardadas dentro do app (não dependem de sites de terceiros)
