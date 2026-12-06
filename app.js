/* Santorini Concept · Acompanhamento de Tirzepatida
   App estático (HTML/CSS/JS) + Supabase (login, banco e segurança).
   Sem configuração em config.js, roda em modo demonstração (dados fictícios no navegador). */
(function () {
  "use strict";

  const CFG = window.SANTORINI_CONFIG || {};
  const DEMO = !(CFG.supabaseUrl && CFG.supabaseAnonKey);
  const $app = document.getElementById("app");
  const DOSES = [2.5, 5, 7.5, 10, 12.5, 15];
  const EFEITOS = ["Náusea", "Vômito", "Prisão de ventre", "Diarreia", "Azia / refluxo", "Dor abdominal", "Dor de cabeça", "Cansaço", "Tontura", "Reação no local", "Queda de cabelo"];
  const DIAS_SEM_REGISTRO = 10;
  const LOGO_CLARO = CFG.logoClaro || "https://santoriniconcept.com.br/fotos/logo.webp";   // para fundo azul
  const LOGO_ESCURO = CFG.logoEscuro || "https://santoriniconcept.com.br/fotos/logo-escura.webp"; // para fundo branco
  const ANGULOS = [["frente", "Frente"], ["perfil", "Perfil"], ["costas", "Costas"], ["outro", "Outro"]];
  const LIMITE_MAGRA = 0.25; // >25% do peso perdido vindo de massa magra gera alerta

  /* ------------------------------------------------------------ utilidades */
  const esc = (v) => String(v == null ? "" : v).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const hoje = () => new Date().toLocaleDateString("sv-SE");
  const parseD = (s) => { const [y, m, d] = String(s).slice(0, 10).split("-").map(Number); return new Date(y, m - 1, d); };
  const fmtD = (s) => (s ? parseD(s).toLocaleDateString("pt-BR") : "—");
  const fmtDCurta = (s) => parseD(s).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
  const addDias = (s, n) => { const d = parseD(s); d.setDate(d.getDate() + n); return d.toLocaleDateString("sv-SE"); };
  const diasEntre = (a, b) => Math.round((parseD(b) - parseD(a)) / 86400000);
  const num = (v) => (v === "" || v == null || isNaN(Number(v)) ? null : Number(v));
  const n1 = (v, casas = 1) => (v == null || isNaN(v) ? "—" : Number(v).toLocaleString("pt-BR", { minimumFractionDigits: casas, maximumFractionDigits: casas }));
  const mg = (v) => (v == null ? "—" : Number(v).toLocaleString("pt-BR", { maximumFractionDigits: 2 }) + " mg");
  const uid = () => (crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random().toString(16).slice(2));
  const primeiroNome = (n) => String(n || "").trim().split(/\s+/)[0] || "";
  function toast(msg) { const t = document.getElementById("toast"); t.textContent = msg; t.classList.add("on"); clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove("on"), 2600); }

  /* ------------------------------------------------------------ cálculos */
  function gordKg(b) { if (b.massa_gorda_kg != null) return Number(b.massa_gorda_kg); if (b.gordura_pct != null && b.peso_kg != null) return (b.peso_kg * b.gordura_pct) / 100; return null; }
  function magraKg(b) { if (b.massa_magra_kg != null) return Number(b.massa_magra_kg); const g = gordKg(b); return g != null && b.peso_kg != null ? b.peso_kg - g : null; }

  function resumo(p, apls, bios) {
    const A = [...apls].sort((a, b) => a.data.localeCompare(b.data) || String(a.criado_em || "").localeCompare(String(b.criado_em || "")));
    const Btodas = [...bios].sort((a, b) => a.data.localeCompare(b.data));
    const temValores = (b) => b.gordura_pct != null || b.massa_gorda_kg != null || b.massa_magra_kg != null;
    const B = Btodas.filter(temValores);
    const bioPendentes = Btodas.filter((b) => !temValores(b));
    const pesos = [];
    A.forEach((a) => a.peso_kg != null && pesos.push({ data: a.data, peso: Number(a.peso_kg) }));
    Btodas.forEach((b) => b.peso_kg != null && pesos.push({ data: b.data, peso: Number(b.peso_kg) }));
    pesos.sort((a, b) => a.data.localeCompare(b.data));
    const pesoIni = p.peso_inicial != null ? Number(p.peso_inicial) : pesos[0] ? pesos[0].peso : null;
    const pesoAtual = pesos.length ? pesos[pesos.length - 1].peso : pesoIni;
    const perdido = pesoIni != null && pesoAtual != null ? pesoIni - pesoAtual : null;
    const perdidoPct = perdido != null && pesoIni ? (perdido / pesoIni) * 100 : null;
    const ultApl = A[A.length - 1] || null;
    const doseAtual = ultApl ? Number(ultApl.dose_mg) : p.dose_atual != null ? Number(p.dose_atual) : null;
    const proxima = ultApl ? addDias(ultApl.data, 7) : null;
    const diasSem = ultApl ? diasEntre(ultApl.data, hoje()) : p.inicio ? diasEntre(p.inicio, hoje()) : null;
    let comp = null;
    if (B.length >= 2) {
      const b0 = B[0], b1 = B[B.length - 1];
      const g0 = gordKg(b0), g1 = gordKg(b1), m0 = magraKg(b0), m1 = magraKg(b1);
      const dPeso = b0.peso_kg - b1.peso_kg;
      comp = { de: b0.data, ate: b1.data, gordPerdida: g0 != null && g1 != null ? g0 - g1 : null, magraPerdida: m0 != null && m1 != null ? m0 - m1 : null, pesoPerdido: dPeso };
      comp.fracMagra = comp.magraPerdida != null && dPeso > 0.5 ? comp.magraPerdida / dPeso : null;
    }
    const ultBio = B[B.length - 1] || null;
    const alertas = [];
    if (p.ativo !== false && diasSem != null && diasSem > DIAS_SEM_REGISTRO) alertas.push({ t: "r", txt: ultApl ? `Sem registrar aplicação há ${diasSem} dias` : `Ainda não registrou nenhuma aplicação (${diasSem} dias desde o início)` });
    if (comp && comp.fracMagra != null && comp.fracMagra > LIMITE_MAGRA) alertas.push({ t: "r", txt: `Perda de massa magra alta: ${n1(comp.magraPerdida)} kg (${Math.round(comp.fracMagra * 100)}% do peso perdido)` });
    const recentes = A.filter((a) => diasEntre(a.data, hoje()) <= 14);
    const forte = recentes.find((a) => a.intensidade === "forte");
    if (forte) alertas.push({ t: "r", txt: `Efeito colateral forte em ${fmtD(forte.data)}: ${(forte.efeitos || []).join(", ") || "ver observação"}` });
    else { const mod = recentes.find((a) => a.intensidade === "moderado" && (a.efeitos || []).length); if (mod) alertas.push({ t: "a", txt: `Efeito moderado em ${fmtD(mod.data)}: ${mod.efeitos.join(", ")}` }); }
    const ult4 = pesos.filter((x) => diasEntre(x.data, hoje()) <= 28);
    if (ult4.length >= 3 && ult4[ult4.length - 1].peso >= ult4[0].peso && A.length >= 4) alertas.push({ t: "a", txt: "Peso parado ou subindo nas últimas 4 semanas" });
    if (bioPendentes.length) alertas.push({ t: "a", txt: `Bioimpedância enviada por foto aguardando valores (${bioPendentes.length})` });
    if (!Btodas.length && A.length >= 4) alertas.push({ t: "a", txt: "Sem bioimpedância registrada" });
    return { A, B, Btodas, bioPendentes, pesos, pesoIni, pesoAtual, perdido, perdidoPct, ultApl, doseAtual, proxima, diasSem, comp, ultBio, alertas };
  }

  /* ------------------------------------------------------------ camada de dados */
  const api = DEMO ? demoApi() : supaApi();

  function supaApi() {
    const sb = window.supabase.createClient(CFG.supabaseUrl, CFG.supabaseAnonKey, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } });
    const ok = ({ data, error }) => { if (error) throw error; return data; };
    return {
      sb,
      async sessao() { return ok(await sb.auth.getSession()).session; },
      onAuth(cb) { sb.auth.onAuthStateChange((_e, s) => cb(s)); },
      async enviarLink(email) { ok(await sb.auth.signInWithOtp({ email, options: { emailRedirectTo: location.origin + location.pathname } })); },
      async sair() { await sb.auth.signOut(); },
      async conviteEmail(token) { return ok(await sb.rpc("convite_email", { token })); },
      async souEquipe() { return ok(await sb.rpc("is_equipe")); },
      async vincular() { return ok(await sb.rpc("vincular_paciente")); },
      async consentir() { ok(await sb.rpc("registrar_consentimento")); },
      async paciente(id) { return ok(await sb.from("pacientes").select("*").eq("id", id).single()); },
      async pacientes() { return ok(await sb.from("pacientes").select("*").order("nome")); },
      async salvarPaciente(p) {
        const { id, observacoes, ...rest } = p;
        const salvo = id ? ok(await sb.from("pacientes").update(rest).eq("id", id).select().single()) : ok(await sb.from("pacientes").insert(rest).select().single());
        if (observacoes !== undefined) ok(await sb.from("notas_internas").upsert({ paciente_id: salvo.id, observacoes, atualizado_em: new Date().toISOString() }));
        return salvo;
      },
      async notas(pid) { const r = ok(await sb.from("notas_internas").select("observacoes").eq("paciente_id", pid).maybeSingle()); return r ? r.observacoes : null; },
      async aplicacoes(pid) { let q = sb.from("aplicacoes").select("*").order("data"); if (pid) q = q.eq("paciente_id", pid); return ok(await q); },
      async bios(pid) { let q = sb.from("bioimpedancias").select("*").order("data"); if (pid) q = q.eq("paciente_id", pid); return ok(await q); },
      async addAplicacao(a) { return ok(await sb.from("aplicacoes").insert(a).select().single()); },
      async addBio(b, blob) {
        let foto_caminho = null;
        if (blob) { foto_caminho = `${b.paciente_id}/bio-${uid()}.jpg`; ok(await sb.storage.from("fotos").upload(foto_caminho, blob, { contentType: "image/jpeg", upsert: false })); }
        try { return ok(await sb.from("bioimpedancias").insert({ ...b, foto_caminho }).select().single()); }
        catch (e) { if (foto_caminho) await sb.storage.from("fotos").remove([foto_caminho]); throw e; }
      },
      async editBio(id, campos) { return ok(await sb.from("bioimpedancias").update(campos).eq("id", id).select().single()); },
      async delAplicacao(id) { ok(await sb.from("aplicacoes").delete().eq("id", id)); },
      async delBio(id) {
        const r = ok(await sb.from("bioimpedancias").select("foto_caminho").eq("id", id).maybeSingle());
        ok(await sb.from("bioimpedancias").delete().eq("id", id));
        if (r && r.foto_caminho) await sb.storage.from("fotos").remove([r.foto_caminho]);
      },
      async fotos(pid) { return ok(await sb.from("fotos").select("*").eq("paciente_id", pid).order("data")); },
      async addFoto(f, blob) {
        const caminho = `${f.paciente_id}/${uid()}.jpg`;
        ok(await sb.storage.from("fotos").upload(caminho, blob, { contentType: "image/jpeg", upsert: false }));
        try { return ok(await sb.from("fotos").insert({ ...f, caminho }).select().single()); }
        catch (e) { await sb.storage.from("fotos").remove([caminho]); throw e; }
      },
      async delFoto(f) { ok(await sb.storage.from("fotos").remove([f.caminho])); ok(await sb.from("fotos").delete().eq("id", f.id)); },
      async urlsFotos(lista) {
        if (!lista.length) return {};
        const r = ok(await sb.storage.from("fotos").createSignedUrls(lista.map((f) => f.caminho), 120));
        const m = {}; r.forEach((x) => { if (x.signedUrl) m[x.path] = x.signedUrl; }); return m;
      },
    };
  }

  function demoApi() {
    const KEY = "santorini-tirze-demo-v1";
    let db;
    try { db = JSON.parse(localStorage.getItem(KEY) || "null"); } catch (e) { db = null; }
    if (!db) db = seed();
    const save = () => { try { localStorage.setItem(KEY, JSON.stringify(db)); } catch (e) {} };
    save();
    let quem = (() => { try { return localStorage.getItem(KEY + "-quem") || "equipe"; } catch (e) { return "equipe"; } })();
    const clone = (x) => JSON.parse(JSON.stringify(x));
    return {
      demo: true,
      get quem() { return quem; },
      setQuem(q) { quem = q; try { localStorage.setItem(KEY + "-quem", q); } catch (e) {} },
      reset() { db = seed(); save(); },
      listaPacientesDemo() { return clone(db.pacientes); },
      async sessao() { return quem ? { user: { email: quem === "equipe" ? "equipe@santoriniconcept.com.br" : (db.pacientes.find((p) => p.id === quem) || {}).email } } : null; },
      onAuth() {},
      async enviarLink() {},
      async sair() { this.setQuem(""); },
      async conviteEmail(token) { const p = db.pacientes.find((x) => x.convite_token === token); if (!p) return null; const [u, d] = p.email.split("@"); return primeiroNome(p.nome) + "|" + u.slice(0, 2) + "***@" + d; },
      async notas(pid) { const p = db.pacientes.find((x) => x.id === pid); return p ? p.observacoes || null : null; },
      async souEquipe() { return quem === "equipe"; },
      async vincular() { return quem !== "equipe" ? quem : null; },
      async consentir() { const p = db.pacientes.find((x) => x.id === quem); if (p && !p.consentimento_em) { p.consentimento_em = new Date().toISOString(); save(); } },
      async paciente(id) { return clone(db.pacientes.find((p) => p.id === id)); },
      async pacientes() { return clone(db.pacientes).sort((a, b) => a.nome.localeCompare(b.nome)); },
      async salvarPaciente(p) { if (p.id) { const i = db.pacientes.findIndex((x) => x.id === p.id); db.pacientes[i] = { ...db.pacientes[i], ...p }; save(); return clone(db.pacientes[i]); } const n = { ...p, id: uid(), convite_token: uid(), ativo: p.ativo !== false, criado_em: new Date().toISOString() }; db.pacientes.push(n); save(); return clone(n); },
      async aplicacoes(pid) { return clone(db.aplicacoes.filter((a) => !pid || a.paciente_id === pid)); },
      async bios(pid) { return clone(db.bios.filter((a) => !pid || a.paciente_id === pid)); },
      async addAplicacao(a) { const n = { ...a, id: uid(), criado_em: new Date().toISOString() }; db.aplicacoes.push(n); save(); return n; },
      async addBio(b, blob) {
        const foto_caminho = blob ? await new Promise((res) => { const r = new FileReader(); r.onload = () => res(r.result); r.readAsDataURL(blob); }) : null;
        const n = { ...b, foto_caminho, id: uid(), criado_em: new Date().toISOString() }; db.bios.push(n);
        try { localStorage.setItem(KEY, JSON.stringify(db)); } catch (e) { db.bios.pop(); throw new Error("Sem espaço no navegador para a demonstração"); }
        return n;
      },
      async editBio(id, campos) { const i = db.bios.findIndex((x) => x.id === id); db.bios[i] = { ...db.bios[i], ...campos }; save(); return clone(db.bios[i]); },
      async delAplicacao(id) { db.aplicacoes = db.aplicacoes.filter((a) => a.id !== id); save(); },
      async delBio(id) { db.bios = db.bios.filter((a) => a.id !== id); save(); },
      async fotos(pid) { return clone((db.fotos || []).filter((f) => f.paciente_id === pid)); },
      async addFoto(f, blob) {
        const url = await new Promise((res) => { const r = new FileReader(); r.onload = () => res(r.result); r.readAsDataURL(blob); });
        const n = { ...f, id: uid(), caminho: url, criado_em: new Date().toISOString() };
        db.fotos = db.fotos || []; db.fotos.push(n);
        try { localStorage.setItem(KEY, JSON.stringify(db)); } catch (e) { db.fotos.pop(); throw new Error("Sem espaço no navegador para a demonstração"); }
        return n;
      },
      async delFoto(f) { db.fotos = (db.fotos || []).filter((x) => x.id !== f.id); save(); },
      async urlsFotos(lista) { const m = {}; lista.forEach((f) => (m[f.caminho] = f.caminho)); return m; },
    };

    function seed() {
      const P = [], A = [], B = [];
      const mk = (nome, email, cel, sexo, alt, semanas, peso0, perdaSem, doses, bioCfg, extra = {}) => {
        const id = uid();
        const inicio = addDias(hoje(), -7 * semanas - (extra.atraso || 0));
        P.push({ id, nome, email, celular: cel, sexo, altura_cm: alt, inicio, peso_inicial: peso0, dose_atual: doses[0], medico: "Dr. Médico Responsável", nutri: "Nutri Responsável", ativo: true, convite_token: uid(), consentimento_em: new Date().toISOString(), criado_em: new Date().toISOString(), observacoes: extra.obs || "" });
        let peso = peso0;
        for (let s = 0; s < semanas; s++) {
          const data = addDias(inicio, 7 * s);
          const dose = doses[Math.min(doses.length - 1, Math.floor(s / 4))];
          peso = peso - perdaSem * (0.7 + ((s * 37) % 10) / 16);
          const ef = s < 3 && s % 2 === 0 ? ["Náusea"] : s === 5 ? ["Prisão de ventre"] : [];
          const intens = extra.forte && s === semanas - 1 ? "forte" : ef.length ? "leve" : null;
          A.push({ id: uid(), paciente_id: id, data, dose_mg: dose, peso_kg: Math.round(peso * 10) / 10, fome: Math.max(1, 7 - Math.floor(s / 2)), saciedade: Math.min(9, 4 + Math.floor(s / 2)), efeitos: extra.forte && s === semanas - 1 ? ["Vômito", "Dor abdominal"] : ef, intensidade: intens, obs: "", criado_em: data + "T10:00:00Z" });
        }
        bioCfg.forEach(([sem, gpct, magraFrac]) => {
          const data = addDias(inicio, 7 * sem);
          const reg = A.filter((a) => a.paciente_id === id && a.data <= data).pop();
          const pk = sem === 0 ? peso0 : reg ? reg.peso_kg : peso0;
          const gord = (pk * gpct) / 100;
          B.push({ id: uid(), paciente_id: id, data, peso_kg: pk, gordura_pct: gpct, massa_gorda_kg: Math.round(gord * 10) / 10, massa_magra_kg: Math.round((pk - gord) * 10) / 10, massa_muscular_kg: Math.round((pk - gord) * magraFrac * 10) / 10, gordura_visceral: Math.round((gpct / 3.2) * 10) / 10, agua_pct: 50, obs: "" });
        });
      };
      mk("Ana Beatriz Moura", "ana.demo@exemplo.com", "41999990001", "F", 165, 12, 92.4, 0.85, [2.5, 5, 7.5], [[0, 41.2, 0.56], [6, 38.9, 0.56], [12, 36.1, 0.56]]);
      mk("Carlos Eduardo Lima", "carlos.demo@exemplo.com", "41999990002", "M", 178, 10, 118.0, 1.1, [2.5, 5, 7.5], [[0, 34.0, 0.6], [10, 34.6, 0.6]], { obs: "Treina 2x por semana" });
      mk("Fernanda Rocha", "fernanda.demo@exemplo.com", "41999990003", "F", 160, 6, 78.5, 0.6, [2.5, 5], [[0, 38.0, 0.55]], { atraso: 13 });
      mk("Juliana Alves", "juliana.demo@exemplo.com", "41999990004", "F", 170, 8, 86.0, 0.7, [2.5, 5], [[0, 39.0, 0.55], [8, 36.8, 0.55]], { forte: true });
      return { pacientes: P, aplicacoes: A, bios: B, fotos: [] };
    }
  }

  /* ------------------------------------------------------------ estado e roteamento */
  const S = { sessao: null, equipe: false, meuPid: null, view: "home", pid: null, filtro: "", ordem: "alerta", charts: [], aba: "resumo" };

  function marcaHTML(sub, fundoClaro) {
    return `<div class="marca"><img class="logo-img" src="${fundoClaro ? LOGO_ESCURO : LOGO_CLARO}" alt="Santorini Concept"><div class="sym"><span>S</span></div><div class="nome">Santorini Concept<small>${esc(sub || "Saúde & Estética")}</small></div>${sub && sub !== "Saúde & Estética" ? `<span class="marca-sub">${esc(sub)}</span>` : ""}</div>`;
  }
  function topo(sub) {
    return `<header class="topo"><div class="topo-in">${marcaHTML(sub)}<button class="sair" data-a="sair">Sair</button></div></header>`;
  }
  function limparCharts() { S.charts.forEach((c) => c.destroy()); S.charts = []; }

  async function iniciar() {
    const logo = new Image(); logo.onload = () => document.body.classList.add("tem-logo"); logo.src = LOGO_CLARO;
    if (DEMO) montarDemoBar();
    try {
      S.sessao = await api.sessao();
      if (!DEMO) api.onAuth((s) => { const antes = !!S.sessao; S.sessao = s; if (!!s !== antes) rotear(); });
      await rotear();
    } catch (e) { erroFatal(e); }
  }

  async function rotear() {
    limparCharts();
    if (!S.sessao) return telaLogin();
    S.equipe = await api.souEquipe();
    vigiarInatividade();
    if (S.equipe) return S.pid ? telaEquipePaciente(S.pid) : telaEquipe();
    S.meuPid = await api.vincular();
    if (!S.meuPid) return telaSemCadastro();
    const p = await api.paciente(S.meuPid);
    if (!p.consentimento_em) return telaConsentimento(p);
    return telaPaciente(p);
  }

  function erroFatal(e) {
    console.error(e);
    $app.innerHTML = `<div class="wrap"><div class="card"><h2>Não foi possível carregar</h2><p>Tente novamente em instantes. Se continuar, fale com a clínica pelo WhatsApp.</p><p class="nota">${esc(e && e.message)}</p><button class="btn btn-pri" id="b-reload">Tentar de novo</button></div></div>`;
    document.getElementById("b-reload").onclick = () => location.reload();
  }

  /* Equipe: sai sozinho após 30 min sem uso (computador da recepção, consultório). */
  let _inat = null, _vig = false;
  function vigiarInatividade() {
    if (!S.equipe || DEMO) return;
    const reset = () => { clearTimeout(_inat); _inat = setTimeout(async () => { await api.sair(); S.sessao = null; S.pid = null; rotear(); toast("Sessão encerrada por inatividade"); }, 30 * 60 * 1000); };
    if (!_vig) { ["click", "keydown", "touchstart", "scroll"].forEach((ev) => addEventListener(ev, reset, { passive: true })); _vig = true; }
    reset();
  }

  /* ------------------------------------------------------------ demo bar */
  function montarDemoBar() {
    const bar = document.getElementById("demo-bar");
    bar.hidden = false;
    const pacs = api.listaPacientesDemo();
    bar.innerHTML = `<b>Modo demonstração</b> dados fictícios · Ver como:
      <select id="demo-quem"><option value="equipe">Equipe (médico / nutri)</option>${pacs.map((p) => `<option value="${esc(p.id)}">Paciente: ${esc(p.nome)}</option>`).join("")}<option value="">Tela de login</option></select>
      <button id="demo-reset">Restaurar dados</button>`;
    const sel = bar.querySelector("#demo-quem");
    sel.value = api.quem;
    sel.onchange = async () => { api.setQuem(sel.value); S.pid = null; S.sessao = await api.sessao(); rotear(); };
    bar.querySelector("#demo-reset").onclick = async () => { api.reset(); api.setQuem("equipe"); location.reload(); };
  }

  /* ------------------------------------------------------------ login */
  async function telaLogin() {
    const token = new URLSearchParams(location.search).get("convite");
    let conv = null;
    if (token) { try { const r = await api.conviteEmail(token); if (r) { const [nome, mask] = r.split("|"); conv = { nome, mask }; } } catch (e) {} }
    $app.innerHTML = `<section class="login"><div class="box">
      ${marcaHTML("Saúde & Estética", true)}
      <h1>${conv ? "Olá, " + esc(conv.nome) + "!" : "Seu acompanhamento"}</h1>
      <p class="sub">Registre suas aplicações e acompanhe sua evolução com a nossa equipe.</p>
      <form id="f-login">
        <label class="f">Seu e-mail ${conv ? `<small>(o cadastrado na clínica: ${esc(conv.mask)})</small>` : ""}<input type="email" name="email" required autocomplete="email" placeholder="voce@email.com"></label>
        <button class="btn btn-pri" type="submit">Receber link de acesso</button>
        <div id="login-msg"></div>
      </form>
      <p class="legal">Enviamos um link para o seu e-mail. É só tocar nele para entrar, sem precisar de senha.</p>
    </div></section>`;
    document.getElementById("f-login").onsubmit = async (ev) => {
      ev.preventDefault();
      const email = ev.target.email.value.trim().toLowerCase();
      const btn = ev.target.querySelector("button"); btn.disabled = true; btn.textContent = "Enviando…";
      const msg = document.getElementById("login-msg");
      try {
        if (DEMO) { msg.innerHTML = `<div class="ok-box">No modo demonstração não enviamos e-mail. Use o seletor no topo para entrar como equipe ou paciente.</div>`; }
        else { await api.enviarLink(email); msg.innerHTML = `<div class="ok-box">Pronto! Enviamos o link para <b>${esc(email)}</b>. Abra seu e-mail neste aparelho e toque em <b>Entrar</b>. Se não aparecer, veja a caixa de spam.</div>`; }
      } catch (e) {
        const m = String((e && e.message) || "");
        msg.innerHTML = /cadastrad|403|not allowed|signups/i.test(m)
          ? `<p class="erro">Este e-mail não está cadastrado no acompanhamento. Confira se digitou o mesmo e-mail que informou à clínica ou fale com a gente pelo WhatsApp.</p>`
          : /rate|seconds|too many/i.test(m) ? `<p class="erro">Por segurança, aguarde um minuto antes de pedir outro link.</p>`
          : `<p class="erro">Não foi possível enviar agora. Aguarde um minuto e tente de novo.</p>`;
      }
      btn.disabled = false; btn.textContent = "Receber link de acesso";
    };
  }

  function telaSemCadastro() {
    const wa = CFG.whatsappClinica ? `https://wa.me/${CFG.whatsappClinica}?text=${encodeURIComponent("Olá! Quero liberar meu acesso ao acompanhamento da tirzepatida.")}` : "#";
    $app.innerHTML = `${topo()}<div class="wrap"><div class="card consent"><h2>Acesso ainda não liberado</h2>
      <p>Não encontramos um acompanhamento ligado a <b>${esc(S.sessao.user.email)}</b>. A equipe da Santorini Concept precisa cadastrar você com este e-mail.</p>
      <a class="btn btn-pri" href="${esc(wa)}" target="_blank" rel="noopener">Falar com a clínica no WhatsApp</a></div></div>`;
  }

  function telaConsentimento(p) {
    $app.innerHTML = `${topo()}<div class="wrap"><div class="card consent">
      <h2>Olá, ${esc(primeiroNome(p.nome))}!</h2>
      <p>Antes de começar, veja como cuidamos dos seus dados:</p>
      <ul>
        <li>Seus registros (aplicações, peso, sintomas, bioimpedância e fotos) são vistos só por você e pela equipe que acompanha seu tratamento na Santorini Concept.</li>
        <li>Usamos essas informações apenas para acompanhar sua evolução e ajustar seu cuidado.</li>
        <li>Você pode pedir a correção ou a exclusão dos seus dados a qualquer momento, conforme a LGPD.</li>
        <li>Este app não substitui as orientações do seu médico. A dose é sempre a que ele prescreveu.</li>
      </ul>
      <label class="check"><input type="checkbox" id="ok-cons"> Li e concordo com o uso dos meus dados para o meu acompanhamento.</label>
      <button class="btn btn-pri" id="b-cons" disabled style="margin-top:16px;width:100%">Começar</button></div></div>`;
    const cb = document.getElementById("ok-cons"), b = document.getElementById("b-cons");
    cb.onchange = () => (b.disabled = !cb.checked);
    b.onclick = async () => { b.disabled = true; await api.consentir(); rotear(); };
  }

  /* ------------------------------------------------------------ paciente */
  async function telaPaciente(p) {
    const [apls, bios] = await Promise.all([api.aplicacoes(p.id), api.bios(p.id)]);
    const R = resumo(p, apls, bios);
    let prox = "Registre sua primeira aplicação", proxSub = "Depois a gente lembra a data da próxima";
    if (R.proxima) {
      const d = diasEntre(hoje(), R.proxima);
      prox = d > 1 ? `${parseD(R.proxima).toLocaleDateString("pt-BR", { weekday: "long", day: "2-digit", month: "2-digit" })}` : d === 1 ? "Amanhã" : d === 0 ? "Hoje" : `Atrasada há ${-d} dia${-d > 1 ? "s" : ""}`;
      proxSub = `Última aplicação: ${fmtD(R.ultApl.data)} · ${mg(R.ultApl.dose_mg)}`;
    }
    $app.innerHTML = `${topo()}<div class="wrap">
      <div class="saud"><h1>Olá, ${esc(primeiroNome(p.nome))}</h1><p>Seu acompanhamento com a tirzepatida</p></div>
      <div class="card proxima"><div class="rot">Próxima aplicação</div><div class="val">${esc(prox)}</div><div class="sub">${esc(proxSub)}</div></div>
      <div class="acoes"><button class="btn btn-ouro" data-a="nova-apl">+ Registrar aplicação</button><button class="btn btn-sec" data-a="nova-bio">+ Bioimpedância</button></div>
      ${abasHTML()}
      <div id="aba-corpo">${S.aba === "fotos" ? `<div class="vazio">Carregando fotos…</div>` : `${tilesHTML(R)}${graficosHTML(R)}<div class="sec card"><h3>Seus registros</h3>${historicoHTML(R, true)}</div>`}</div>
      <p class="rodape">Dúvidas sobre dose ou sintomas? Fale com a equipe pelo WhatsApp da clínica.</p>
    </div>`;
    if (S.aba === "fotos") await abaFotos(p.id, false); else desenharGraficos(R);
    ligar({ pid: p.id, p });
  }

  function abasHTML() {
    return `<nav class="abas" role="tablist"><button role="tab" data-a="aba" data-v="resumo" class="${S.aba !== "fotos" ? "on" : ""}">Evolução</button><button role="tab" data-a="aba" data-v="fotos" class="${S.aba === "fotos" ? "on" : ""}">Fotos</button></nav>`;
  }

  /* ------------------------------------------------------------ fotos */
  async function abaFotos(pid, equipe) {
    const corpo = document.getElementById("aba-corpo");
    let lista = [], urls = {};
    try { lista = await api.fotos(pid); urls = await api.urlsFotos(lista); }
    catch (e) { console.error(e); corpo.innerHTML = `<div class="card"><p class="erro">Não foi possível carregar as fotos.</p></div>`; return; }
    lista.sort((a, b) => a.data.localeCompare(b.data) || String(a.criado_em).localeCompare(String(b.criado_em)));
    const src = (f) => esc(urls[f.caminho] || "");
    const nomeAng = (a) => (ANGULOS.find((x) => x[0] === a) || [a, a])[1];
    // comparativo: primeira x mais recente de cada ângulo
    const comps = ANGULOS.map(([k, nome]) => { const fs = lista.filter((f) => f.angulo === k); return fs.length >= 2 ? { nome, a: fs[0], b: fs[fs.length - 1] } : null; }).filter(Boolean);
    const datas = [...new Set(lista.map((f) => f.data))].sort().reverse();
    corpo.innerHTML = `
      <div class="card">
        <div class="sec-tit"><h3>Fotos de evolução</h3><button class="btn btn-ouro btn-peq" data-f="nova">+ Adicionar foto</button></div>
        <p class="nota" style="margin-top:0">${equipe ? "Fotos enviadas pelo paciente ou pela equipe." : "Para comparar bem: mesma luz, mesmo lugar, roupa parecida e o celular na altura do umbigo. Tire de frente, de perfil e de costas, a cada 4 semanas."} As fotos ficam guardadas com segurança e só ${equipe ? "o paciente e a equipe" : "você e a equipe da clínica"} podem ver.</p>
      </div>
      ${comps.length ? `<div class="sec card"><h3>Antes e agora</h3>${comps.map((c) => `
        <div class="comp"><div class="comp-tit">${esc(c.nome)}</div><div class="comp-par">
          <figure><img src="${src(c.a)}" alt="${esc(c.nome)} em ${esc(fmtD(c.a.data))}" data-f="ver" data-id="${esc(c.a.id)}"><figcaption>${esc(fmtD(c.a.data))}</figcaption></figure>
          <figure><img src="${src(c.b)}" alt="${esc(c.nome)} em ${esc(fmtD(c.b.data))}" data-f="ver" data-id="${esc(c.b.id)}"><figcaption>${esc(fmtD(c.b.data))} · ${diasEntre(c.a.data, c.b.data)} dias depois</figcaption></figure>
        </div></div>`).join("")}</div>` : ""}
      <div class="sec card"><h3>Todas as fotos</h3>${datas.length ? datas.map((d) => `
        <div class="galeria-dia"><div class="galeria-data">${esc(fmtD(d))}</div><div class="galeria">${lista.filter((f) => f.data === d).map((f) => `
          <figure><img loading="lazy" src="${src(f)}" alt="${esc(nomeAng(f.angulo))}" data-f="ver" data-id="${esc(f.id)}"><figcaption>${esc(nomeAng(f.angulo))}</figcaption></figure>`).join("")}</div></div>`).join("") : `<div class="vazio">Nenhuma foto ainda. Toque em “+ Adicionar foto”.</div>`}</div>`;
    corpo.querySelectorAll("[data-f]").forEach((el) => (el.onclick = () => {
      if (el.dataset.f === "nova") return formFoto(pid, () => abaFotos(pid, equipe));
      const f = lista.find((x) => x.id === el.dataset.id); if (!f) return;
      abrirModal(`<h2>${esc(nomeAng(f.angulo))} · ${esc(fmtD(f.data))}</h2><img class="foto-grande" src="${src(f)}" alt="">${f.obs ? `<p class="nota">“${esc(f.obs)}”</p>` : ""}
        <div class="form-acoes"><button class="btn btn-sec" data-fechar>Fechar</button><button class="btn btn-sec" id="del-foto" style="color:var(--vermelho)">Apagar foto</button></div>`);
      document.getElementById("del-foto").onclick = async () => {
        if (!(await confirmar("Apagar esta foto?", "Ela será excluída de vez, para você e para a equipe."))) return;
        try { await api.delFoto(f); toast("Foto apagada"); abaFotos(pid, equipe); } catch (e) { toast("Não foi possível apagar"); }
      };
    }));
  }

  async function prepararFoto(file) {
    // Redimensiona e regrava em JPEG: reduz o tamanho e REMOVE os metadados (localização GPS, modelo do celular).
    const bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
    const max = 1600, k = Math.min(1, max / Math.max(bmp.width, bmp.height));
    const c = document.createElement("canvas"); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
    c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
    return await new Promise((res) => c.toBlob(res, "image/jpeg", DEMO ? 0.6 : 0.85));
  }

  function formFoto(pid, depois) {
    abrirModal(`<h2>Adicionar foto</h2>
      <form id="f-foto">
        <label class="f">Data<input type="date" name="data" value="${hoje()}" max="${hoje()}" required></label>
        <label class="f">Posição<div class="chips-sel" id="angs">${ANGULOS.map(([k, n], i) => `<button type="button" data-v="${k}" class="${i === 0 ? "on" : ""}">${n}</button>`).join("")}</div></label>
        <label class="f">Foto<input type="file" name="arq" accept="image/*" required></label>
        <div id="prev" class="prev"></div>
        <label class="f">Observação <small>opcional</small><input type="text" name="obs" maxlength="200"></label>
        <p class="erro" id="foto-erro" hidden></p>
        <div class="form-acoes"><button type="button" class="btn btn-sec" data-fechar>Cancelar</button><button class="btn btn-pri" type="submit">Enviar foto</button></div>
        <p class="nota">A foto é guardada sem a localização e os dados do celular.</p>
      </form>`);
    const f = document.getElementById("f-foto");
    let ang = "frente", blob = null;
    f.querySelectorAll("#angs button").forEach((b) => (b.onclick = () => { f.querySelectorAll("#angs button").forEach((x) => x.classList.remove("on")); b.classList.add("on"); ang = b.dataset.v; }));
    f.arq.onchange = async () => {
      const prev = document.getElementById("prev"); prev.textContent = ""; blob = null;
      const file = f.arq.files[0]; if (!file) return;
      try { blob = await prepararFoto(file); const img = document.createElement("img"); img.src = URL.createObjectURL(blob); prev.appendChild(img); }
      catch (e) { const er = document.getElementById("foto-erro"); er.textContent = "Não conseguimos abrir esta imagem. Tente outra foto."; er.hidden = false; }
    };
    f.onsubmit = async (ev) => {
      ev.preventDefault();
      const er = document.getElementById("foto-erro"); er.hidden = true;
      if (!blob) { er.textContent = "Escolha uma foto."; er.hidden = false; return; }
      const btn = f.querySelector("button[type=submit]"); btn.disabled = true; btn.textContent = "Enviando…";
      try { await api.addFoto({ paciente_id: pid, data: f.data.value, angulo: ang, obs: f.obs.value.trim() || null }, blob); modal.close(); toast("Foto enviada ✓"); depois(); }
      catch (e) { console.error(e); er.textContent = (e && e.message && DEMO) ? e.message : "Não foi possível enviar. Verifique a conexão e tente de novo."; er.hidden = false; btn.disabled = false; btn.textContent = "Enviar foto"; }
    };
  }

  function tilesHTML(R) {
    const t = [];
    t.push(`<div class="tile ${R.perdido > 0 ? "bom" : ""}"><div class="rot">Peso perdido</div><div class="val">${R.perdido != null ? n1(R.perdido) + " <small>kg</small>" : "—"}</div><div class="det">${R.perdidoPct != null ? n1(R.perdidoPct) + "% · " : ""}atual ${R.pesoAtual != null ? n1(R.pesoAtual) + " kg" : "—"}</div></div>`);
    t.push(`<div class="tile"><div class="rot">Dose atual</div><div class="val">${R.doseAtual != null ? esc(mg(R.doseAtual)) : "—"}</div><div class="det">${R.A.length} aplicaç${R.A.length === 1 ? "ão" : "ões"} registrada${R.A.length === 1 ? "" : "s"}</div></div>`);
    if (R.comp) {
      t.push(`<div class="tile ${R.comp.gordPerdida > 0 ? "bom" : ""}"><div class="rot">Gordura perdida</div><div class="val">${R.comp.gordPerdida != null ? n1(R.comp.gordPerdida) + " <small>kg</small>" : "—"}</div><div class="det">bioimpedância ${esc(fmtDCurta(R.comp.de))} → ${esc(fmtDCurta(R.comp.ate))}</div></div>`);
      const alto = R.comp.fracMagra != null && R.comp.fracMagra > LIMITE_MAGRA;
      t.push(`<div class="tile ${alto ? "alerta" : ""}"><div class="rot">Massa magra</div><div class="val">${R.comp.magraPerdida != null ? (R.comp.magraPerdida > 0 ? "−" : "+") + n1(Math.abs(R.comp.magraPerdida)) + " <small>kg</small>" : "—"}</div><div class="det">${R.comp.fracMagra != null ? Math.round(R.comp.fracMagra * 100) + "% do peso perdido" : "preservada"}</div></div>`);
    } else {
      t.push(`<div class="tile"><div class="rot">% de gordura</div><div class="val">${R.ultBio && R.ultBio.gordura_pct != null ? n1(R.ultBio.gordura_pct) + " <small>%</small>" : "—"}</div><div class="det">${R.ultBio ? "bio de " + esc(fmtD(R.ultBio.data)) : "sem bioimpedância"}</div></div>`);
      t.push(`<div class="tile"><div class="rot">Massa magra</div><div class="val">${R.ultBio && magraKg(R.ultBio) != null ? n1(magraKg(R.ultBio)) + " <small>kg</small>" : "—"}</div><div class="det">${R.B.length < 2 ? "precisa de 2 bioimpedâncias para comparar" : ""}</div></div>`);
    }
    return `<div class="tiles">${t.join("")}</div>`;
  }

  function graficosHTML(R) {
    return `<div class="sec graficos">
      <div class="card"><h3>Peso e dose</h3>${R.pesos.length ? `<div class="graf"><canvas id="g-peso"></canvas></div>` : `<div class="vazio">O gráfico aparece quando você registrar seu peso.</div>`}</div>
      <div class="card"><h3>Composição corporal</h3>${R.B.length ? `<div class="graf"><canvas id="g-comp"></canvas></div>` : `<div class="vazio">Registre uma bioimpedância para ver gordura e massa magra.</div>`}</div>
    </div>`;
  }

  function desenharGraficos(R) {
    if (!window.Chart) return;
    Chart.defaults.font.family = "Inter, system-ui, sans-serif";
    Chart.defaults.color = "#667085";
    const base = { responsive: true, maintainAspectRatio: false, interaction: { mode: "index", intersect: false }, plugins: { legend: { position: "bottom", labels: { boxWidth: 10, boxHeight: 10, usePointStyle: true } } } };
    const cp = document.getElementById("g-peso");
    if (cp && R.pesos.length) {
      const datas = [...new Set([...R.pesos.map((x) => x.data), ...R.A.map((a) => a.data)])].sort();
      const pesoPor = {}; R.pesos.forEach((x) => (pesoPor[x.data] = x.peso));
      const dosePor = {}; R.A.forEach((a) => (dosePor[a.data] = Number(a.dose_mg)));
      S.charts.push(new Chart(cp, {
        data: { labels: datas.map(fmtDCurta), datasets: [
          { type: "line", label: "Peso (kg)", data: datas.map((d) => pesoPor[d] ?? null), borderColor: "#0E2A4F", backgroundColor: "#0E2A4F", tension: 0.3, spanGaps: true, pointRadius: 3, yAxisID: "y" },
          { type: "bar", label: "Dose (mg)", data: datas.map((d) => dosePor[d] ?? null), backgroundColor: "rgba(184,149,90,.35)", borderRadius: 4, yAxisID: "y2", barPercentage: 0.5 },
        ] },
        options: { ...base, scales: { y: { position: "left", grid: { color: "#EEE9DF" }, ticks: { callback: (v) => v + " kg" } }, y2: { position: "right", min: 0, max: 16, grid: { display: false }, ticks: { stepSize: 2.5, callback: (v) => v + " mg" } }, x: { grid: { display: false } } } },
      }));
    }
    const cc = document.getElementById("g-comp");
    if (cc && R.B.length) {
      S.charts.push(new Chart(cc, {
        type: "line",
        data: { labels: R.B.map((b) => fmtDCurta(b.data)), datasets: [
          { label: "Massa gorda (kg)", data: R.B.map(gordKg), borderColor: "#B8955A", backgroundColor: "#B8955A", tension: 0.3, pointRadius: 4 },
          { label: "Massa magra (kg)", data: R.B.map(magraKg), borderColor: "#0E2A4F", backgroundColor: "#0E2A4F", tension: 0.3, pointRadius: 4 },
          { label: "Massa muscular (kg)", data: R.B.map((b) => (b.massa_muscular_kg != null ? Number(b.massa_muscular_kg) : null)), borderColor: "#5B7FAE", backgroundColor: "#5B7FAE", borderDash: [5, 4], tension: 0.3, pointRadius: 3, hidden: !R.B.some((b) => b.massa_muscular_kg != null) },
        ] },
        options: { ...base, scales: { y: { grid: { color: "#EEE9DF" }, ticks: { callback: (v) => v + " kg" } }, x: { grid: { display: false } } } },
      }));
    }
  }

  function historicoHTML(R, podeApagar) {
    const itens = [
      ...R.A.map((a) => ({ k: "a", data: a.data, o: a })),
      ...R.Btodas.map((b) => ({ k: "b", data: b.data, o: b })),
    ].sort((x, y) => y.data.localeCompare(x.data) || (x.k === "b" ? -1 : 1));
    if (!itens.length) return `<div class="vazio">Nenhum registro ainda.</div>`;
    return `<ul class="hist">${itens.map(({ k, o }) => {
      const d = parseD(o.data);
      const dia = `<div class="dia ${k === "b" ? "bio" : ""}"><b>${String(d.getDate()).padStart(2, "0")}</b><span>${d.toLocaleDateString("pt-BR", { month: "short" }).replace(".", "")}</span></div>`;
      const del = podeApagar ? `<button class="btn-txt" data-a="del-${k}" data-id="${esc(o.id)}" title="Apagar">Apagar</button>` : "";
      if (k === "a") {
        const ef = (o.efeitos || []).map((e) => `<span class="chip ${o.intensidade === "forte" ? "forte" : o.intensidade === "moderado" ? "moderado" : ""}">${esc(e)}</span>`).join("");
        return `<li>${dia}<div class="info"><div class="linha1">Aplicação · ${esc(mg(o.dose_mg))}${o.peso_kg != null ? ` · ${esc(n1(o.peso_kg))} kg` : ""}</div>
          <div class="linha2">${o.fome != null ? `Fome ${esc(o.fome)}/10` : ""}${o.saciedade != null ? ` · Saciedade ${esc(o.saciedade)}/10` : ""}${o.intensidade ? ` · efeitos ${esc(o.intensidade)}s` : ""}</div>
          ${ef ? `<div>${ef}</div>` : ""}${o.obs ? `<div class="linha2">“${esc(o.obs)}”</div>` : ""}</div>${del}</li>`;
      }
      const semValores = o.gordura_pct == null && o.massa_gorda_kg == null && o.massa_magra_kg == null;
      const botoesBio = `${o.foto_caminho ? `<button class="btn btn-sec btn-peq" data-a="ver-bio" data-id="${esc(o.id)}">Ver relatório</button>` : ""}${o.foto_caminho && (S.equipe || semValores) ? ` <button class="btn btn-sec btn-peq" data-a="edit-bio" data-id="${esc(o.id)}">${semValores ? "Preencher valores" : "Corrigir valores"}</button>` : ""}`;
      return `<li>${dia}<div class="info"><div class="linha1">Bioimpedância${o.peso_kg != null ? ` · ${esc(n1(o.peso_kg))} kg` : ""}${o.foto_caminho ? ` <span class="chip">por foto</span>` : ""}</div>
        ${semValores ? `<div class="linha2">${S.equipe ? "Relatório enviado por foto. Abra e preencha os valores." : "Relatório enviado. A equipe vai lançar os valores."}</div>` : ""}
        ${botoesBio ? `<div style="margin-top:6px">${botoesBio}</div>` : ""}
        <div class="linha2">${o.gordura_pct != null ? `Gordura ${esc(n1(o.gordura_pct))}%` : ""}${gordKg(o) != null ? ` · Massa gorda ${esc(n1(gordKg(o)))} kg` : ""}${magraKg(o) != null ? ` · Massa magra ${esc(n1(magraKg(o)))} kg` : ""}${o.massa_muscular_kg != null ? ` · Músculo ${esc(n1(o.massa_muscular_kg))} kg` : ""}${o.gordura_visceral != null ? ` · Visceral ${esc(n1(o.gordura_visceral))}` : ""}</div>
        ${o.obs ? `<div class="linha2">“${esc(o.obs)}”</div>` : ""}</div>${del}</li>`;
    }).join("")}</ul>`;
  }

  /* ------------------------------------------------------------ formulários */
  const modal = document.getElementById("modal"), modalBody = document.getElementById("modal-body");
  function abrirModal(html) { modalBody.innerHTML = html; modal.showModal(); modalBody.querySelectorAll("[data-fechar]").forEach((b) => (b.onclick = () => modal.close())); }

  function confirmar(tit, txt) {
    return new Promise((res) => {
      abrirModal(`<h2>${esc(tit)}</h2><p>${esc(txt)}</p><div class="form-acoes"><button class="btn btn-sec" id="c-nao">Cancelar</button><button class="btn btn-pri" id="c-sim" style="background:var(--vermelho)">Apagar</button></div>`);
      const fim = (v) => { modal.close(); res(v); };
      document.getElementById("c-nao").onclick = () => fim(false);
      document.getElementById("c-sim").onclick = () => fim(true);
      modal.addEventListener("cancel", () => res(false), { once: true });
    });
  }

  function formAplicacao(pid, doseSug, recarregar) {
    abrirModal(`<h2>Registrar aplicação</h2>
      <form id="f-apl">
        <label class="f">Data da aplicação<input type="date" name="data" value="${hoje()}" max="${hoje()}" required></label>
        <label class="f">Dose aplicada <small>(a que seu médico prescreveu)</small>
          <div class="chips-sel" id="doses">${DOSES.map((d) => `<button type="button" data-v="${d}" class="${d === doseSug ? "on" : ""}">${mg(d)}</button>`).join("")}<button type="button" data-v="outra" class="${doseSug != null && !DOSES.includes(doseSug) ? "on" : ""}">Outra</button></div>
          <input type="number" name="dose_outra" step="0.05" min="0.1" max="20" placeholder="Dose em mg" style="display:${doseSug != null && !DOSES.includes(doseSug) ? "block" : "none"}" value="${doseSug != null && !DOSES.includes(doseSug) ? doseSug : ""}">
        </label>
        <label class="f">Peso hoje (kg) <small>de preferência em jejum, na mesma balança</small><input type="number" name="peso" step="0.1" min="30" max="350" inputmode="decimal" placeholder="Ex.: 82,4"></label>
        <label class="f">Fome nesta semana <small>0 = nenhuma · 10 = muita</small><div class="escala" data-n="fome">${[...Array(11).keys()].map((i) => `<button type="button" data-v="${i}">${i}</button>`).join("")}</div></label>
        <label class="f">Saciedade <small>0 = nunca satisfeito(a) · 10 = satisfeito(a) com pouco</small><div class="escala" data-n="saciedade">${[...Array(11).keys()].map((i) => `<button type="button" data-v="${i}">${i}</button>`).join("")}</div></label>
        <label class="f">Efeitos colaterais na última semana <small>toque em todos que sentiu</small><div class="chips-sel" id="efeitos"><button type="button" data-v="__nenhum" class="on">Nenhum</button>${EFEITOS.map((e) => `<button type="button" data-v="${esc(e)}">${esc(e)}</button>`).join("")}</div></label>
        <label class="f" id="int-wrap" style="display:none">Intensidade<div class="chips-sel" id="intens"><button type="button" data-v="leve" class="on">Leve</button><button type="button" data-v="moderado">Moderado</button><button type="button" data-v="forte">Forte</button></div></label>
        <label class="f">Observações <small>opcional</small><textarea name="obs" maxlength="600" placeholder="Algo que a equipe deva saber?"></textarea></label>
        <p class="erro" id="apl-erro" hidden></p>
        <div class="form-acoes"><button type="button" class="btn btn-sec" data-fechar>Cancelar</button><button class="btn btn-pri" type="submit">Salvar</button></div>
        <p class="nota">Sentiu algo forte, como vômitos persistentes ou dor abdominal intensa? Não espere: fale com a clínica ou procure atendimento.</p>
      </form>`);
    const f = document.getElementById("f-apl");
    let dose = doseSug != null && DOSES.includes(doseSug) ? doseSug : doseSug != null ? "outra" : null;
    const vals = { fome: null, saciedade: null };
    let efeitos = new Set(), intens = "leve";
    f.querySelectorAll("#doses button").forEach((b) => (b.onclick = () => {
      f.querySelectorAll("#doses button").forEach((x) => x.classList.remove("on")); b.classList.add("on");
      dose = b.dataset.v === "outra" ? "outra" : Number(b.dataset.v);
      f.dose_outra.style.display = dose === "outra" ? "block" : "none"; if (dose === "outra") f.dose_outra.focus();
    }));
    f.querySelectorAll(".escala").forEach((esc_) => esc_.querySelectorAll("button").forEach((b) => (b.onclick = () => {
      esc_.querySelectorAll("button").forEach((x) => x.classList.remove("on")); b.classList.add("on"); vals[esc_.dataset.n] = Number(b.dataset.v);
    })));
    const efBtns = f.querySelectorAll("#efeitos button");
    efBtns.forEach((b) => (b.onclick = () => {
      if (b.dataset.v === "__nenhum") { efeitos.clear(); }
      else { efeitos.has(b.dataset.v) ? efeitos.delete(b.dataset.v) : efeitos.add(b.dataset.v); }
      efBtns.forEach((x) => x.classList.toggle("on", x.dataset.v === "__nenhum" ? efeitos.size === 0 : efeitos.has(x.dataset.v)));
      document.getElementById("int-wrap").style.display = efeitos.size ? "block" : "none";
    }));
    f.querySelectorAll("#intens button").forEach((b) => (b.onclick = () => { f.querySelectorAll("#intens button").forEach((x) => x.classList.remove("on")); b.classList.add("on"); intens = b.dataset.v; }));
    f.onsubmit = async (ev) => {
      ev.preventDefault();
      const err = document.getElementById("apl-erro"); err.hidden = true;
      const d = dose === "outra" ? num(f.dose_outra.value) : dose;
      if (!d || d <= 0 || d > 20) { err.textContent = "Escolha a dose aplicada."; err.hidden = false; return; }
      const peso = num(String(f.peso.value).replace(",", "."));
      const btn = f.querySelector("button[type=submit]"); btn.disabled = true;
      try {
        await api.addAplicacao({ paciente_id: pid, data: f.data.value, dose_mg: d, peso_kg: peso, fome: vals.fome, saciedade: vals.saciedade, efeitos: [...efeitos], intensidade: efeitos.size ? intens : null, obs: f.obs.value.trim() || null });
        modal.close(); toast("Aplicação registrada ✓"); recarregar();
      } catch (e) { console.error(e); err.textContent = "Não foi possível salvar. Verifique sua conexão e tente de novo."; err.hidden = false; btn.disabled = false; }
    };
  }

  async function verRelatorio(bio) {
    const urls = await api.urlsFotos([{ caminho: bio.foto_caminho }]);
    const u = urls[bio.foto_caminho];
    abrirModal(`<h2>Relatório · ${esc(fmtD(bio.data))}</h2>${u ? `<img class="foto-grande" src="${esc(u)}" alt="Relatório de bioimpedância">` : `<p class="erro">Não foi possível abrir a foto.</p>`}<div class="form-acoes"><button class="btn btn-sec" data-fechar>Fechar</button></div>`);
  }

  async function formBio(pid, recarregar, bio) {
    const edit = !!bio;
    const v = (k) => (bio && bio[k] != null ? esc(bio[k]) : "");
    let fotoUrl = null;
    if (edit && bio.foto_caminho) { try { fotoUrl = (await api.urlsFotos([{ caminho: bio.foto_caminho }]))[bio.foto_caminho]; } catch (e) {} }
    abrirModal(`<h2>${edit ? "Valores da bioimpedância" : "Registrar bioimpedância"}</h2>
      ${edit ? "" : `<nav class="abas" style="margin:12px 0 4px"><button type="button" class="on" data-modo="foto">Enviar foto do relatório</button><button type="button" data-modo="digitar">Digitar valores</button></nav>`}
      ${fotoUrl ? `<img class="foto-grande" src="${esc(fotoUrl)}" alt="Relatório de bioimpedância" style="max-height:45vh">` : ""}
      <form id="f-bio">
        <div id="bloco-foto" ${edit ? "hidden" : ""}>
          <p class="nota" style="margin-top:4px">Tire uma foto do relatório impresso ou faça um print do app da balança. A equipe confere e lança os valores para você.</p>
          <label class="f">Foto do relatório<input type="file" name="arq" accept="image/*"></label>
          <div id="prev-bio" class="prev"></div>
        </div>
        <label class="f">Data<input type="date" name="data" value="${v("data") || hoje()}" max="${hoje()}" required></label>
        <div id="bloco-valores" ${edit ? "" : "hidden"}>
          ${edit ? "" : `<p class="nota" style="margin-top:8px">Copie os valores do relatório. Se não tiver algum, deixe em branco.</p>`}
          <div class="grid2">
            <label class="f">Peso (kg)<input type="number" name="peso_kg" step="0.1" min="30" max="350" inputmode="decimal" value="${v("peso_kg")}"></label>
            <label class="f">Gordura corporal (%)<input type="number" name="gordura_pct" step="0.1" min="3" max="75" inputmode="decimal" value="${v("gordura_pct")}"></label>
            <label class="f">Massa gorda (kg)<input type="number" name="massa_gorda_kg" step="0.1" min="1" max="250" inputmode="decimal" value="${v("massa_gorda_kg")}"></label>
            <label class="f">Massa magra (kg)<input type="number" name="massa_magra_kg" step="0.1" min="10" max="200" inputmode="decimal" value="${v("massa_magra_kg")}"></label>
            <label class="f">Massa muscular (kg)<input type="number" name="massa_muscular_kg" step="0.1" min="5" max="150" inputmode="decimal" value="${v("massa_muscular_kg")}"></label>
            <label class="f">Gordura visceral<input type="number" name="gordura_visceral" step="0.5" min="1" max="60" inputmode="decimal" value="${v("gordura_visceral")}"></label>
            <label class="f">Água corporal (%)<input type="number" name="agua_pct" step="0.1" min="20" max="80" inputmode="decimal" value="${v("agua_pct")}"></label>
          </div>
        </div>
        <label class="f">Observações <small>opcional</small><textarea name="obs" maxlength="600">${v("obs")}</textarea></label>
        <p class="erro" id="bio-erro" hidden></p>
        <div class="form-acoes"><button type="button" class="btn btn-sec" data-fechar>Cancelar</button><button class="btn btn-pri" type="submit">${edit ? "Salvar valores" : "Enviar"}</button></div>
      </form>`);
    const f = document.getElementById("f-bio");
    let modo = edit ? "digitar" : "foto", blob = null;
    modalBody.querySelectorAll("[data-modo]").forEach((b) => (b.onclick = () => {
      modo = b.dataset.modo;
      modalBody.querySelectorAll("[data-modo]").forEach((x) => x.classList.toggle("on", x === b));
      document.getElementById("bloco-foto").hidden = modo !== "foto";
      document.getElementById("bloco-valores").hidden = modo !== "digitar";
    }));
    if (!edit) f.arq.onchange = async () => {
      const prev = document.getElementById("prev-bio"); prev.textContent = ""; blob = null;
      const file = f.arq.files[0]; if (!file) return;
      try { blob = await prepararFoto(file); const img = document.createElement("img"); img.src = URL.createObjectURL(blob); prev.appendChild(img); }
      catch (e) { const er = document.getElementById("bio-erro"); er.textContent = "Não conseguimos abrir esta imagem. Tente outra foto."; er.hidden = false; }
    };
    f.onsubmit = async (ev) => {
      ev.preventDefault();
      const g = (n) => num(String(f[n].value).replace(",", "."));
      const err = document.getElementById("bio-erro"); err.hidden = true;
      const valores = { data: f.data.value, peso_kg: g("peso_kg"), gordura_pct: g("gordura_pct"), massa_gorda_kg: g("massa_gorda_kg"), massa_magra_kg: g("massa_magra_kg"), massa_muscular_kg: g("massa_muscular_kg"), gordura_visceral: g("gordura_visceral"), agua_pct: g("agua_pct"), obs: f.obs.value.trim() || null };
      const semValores = valores.gordura_pct == null && valores.massa_gorda_kg == null && valores.massa_magra_kg == null;
      if (modo === "foto" && !blob) { err.textContent = "Escolha a foto do relatório."; err.hidden = false; return; }
      if (modo === "digitar" && semValores) { err.textContent = "Preencha pelo menos o % de gordura, a massa gorda ou a massa magra."; err.hidden = false; return; }
      const btn = f.querySelector("button[type=submit]"); btn.disabled = true; btn.textContent = "Enviando…";
      try {
        if (edit) await api.editBio(bio.id, valores);
        else if (modo === "foto") await api.addBio({ paciente_id: pid, data: valores.data, obs: valores.obs }, blob);
        else await api.addBio({ paciente_id: pid, ...valores }, null);
        modal.close(); toast(edit ? "Valores salvos ✓" : modo === "foto" ? "Relatório enviado ✓" : "Bioimpedância registrada ✓"); recarregar();
      } catch (e) { console.error(e); err.textContent = (e && e.message && DEMO) ? e.message : "Não foi possível salvar. Tente de novo."; err.hidden = false; btn.disabled = false; btn.textContent = edit ? "Salvar valores" : "Enviar"; }
    };
  }

  function formPaciente(p, aoSalvar) {
    const v = (k) => esc(p && p[k] != null ? p[k] : "");
    abrirModal(`<h2>${p ? "Editar paciente" : "Novo paciente"}</h2>
      <form id="f-pac">
        <label class="f">Nome completo<input type="text" name="nome" required value="${v("nome")}"></label>
        <div class="grid2">
          <label class="f">E-mail <small>(é o login)</small><input type="email" name="email" required value="${v("email")}"></label>
          <label class="f">Celular (WhatsApp)<input type="tel" name="celular" value="${v("celular")}" placeholder="41 99999-9999"></label>
          <label class="f">Data de nascimento<input type="date" name="data_nascimento" value="${v("data_nascimento")}"></label>
          <label class="f">Sexo<select name="sexo"><option value="">—</option><option value="F" ${p && p.sexo === "F" ? "selected" : ""}>Feminino</option><option value="M" ${p && p.sexo === "M" ? "selected" : ""}>Masculino</option></select></label>
          <label class="f">Altura (cm)<input type="number" name="altura_cm" step="0.5" value="${v("altura_cm")}"></label>
          <label class="f">Início do tratamento<input type="date" name="inicio" value="${v("inicio") || hoje()}"></label>
          <label class="f">Peso inicial (kg)<input type="number" name="peso_inicial" step="0.1" value="${v("peso_inicial")}"></label>
          <label class="f">Dose prescrita (mg)<input type="number" name="dose_atual" step="0.05" value="${v("dose_atual")}"></label>
          <label class="f">Médico(a)<input type="text" name="medico" value="${v("medico")}"></label>
          <label class="f">Nutricionista<input type="text" name="nutri" value="${v("nutri")}"></label>
        </div>
        <label class="f">Observações internas <small>(o paciente não vê)</small><textarea name="observacoes">${v("observacoes")}</textarea></label>
        ${p ? `<label class="check"><input type="checkbox" name="ativo" ${p.ativo !== false ? "checked" : ""}> Acompanhamento ativo</label>` : ""}
        <p class="erro" id="pac-erro" hidden></p>
        <div class="form-acoes"><button type="button" class="btn btn-sec" data-fechar>Cancelar</button><button class="btn btn-pri" type="submit">Salvar</button></div>
      </form>`);
    const f = document.getElementById("f-pac");
    f.onsubmit = async (ev) => {
      ev.preventDefault();
      const err = document.getElementById("pac-erro"); err.hidden = true;
      const n = (k) => num(String(f[k].value).replace(",", "."));
      const dados = { nome: f.nome.value.trim(), email: f.email.value.trim().toLowerCase(), celular: f.celular.value.trim() || null, data_nascimento: f.data_nascimento.value || null, sexo: f.sexo.value || null, altura_cm: n("altura_cm"), inicio: f.inicio.value || null, peso_inicial: n("peso_inicial"), dose_atual: n("dose_atual"), medico: f.medico.value.trim() || null, nutri: f.nutri.value.trim() || null, observacoes: f.observacoes.value.trim() || null };
      if (p) { dados.id = p.id; dados.ativo = f.ativo.checked; }
      const btn = f.querySelector("button[type=submit]"); btn.disabled = true;
      try { const salvo = await api.salvarPaciente(dados); modal.close(); toast("Paciente salvo ✓"); aoSalvar(salvo); }
      catch (e) { console.error(e); err.textContent = /duplicate|unique/i.test(e.message || "") ? "Já existe um paciente com este e-mail." : "Não foi possível salvar."; err.hidden = false; btn.disabled = false; }
    };
  }

  /* ------------------------------------------------------------ equipe */
  async function telaEquipe() {
    const [pacs, apls, bios] = await Promise.all([api.pacientes(), api.aplicacoes(), api.bios()]);
    const linhas = pacs.map((p) => ({ p, R: resumo(p, apls.filter((a) => a.paciente_id === p.id), bios.filter((b) => b.paciente_id === p.id)) }));
    const ativos = linhas.filter((l) => l.p.ativo !== false);
    const semana = apls.filter((a) => diasEntre(a.data, hoje()) <= 7).length;
    const comAlerta = ativos.filter((l) => l.R.alertas.some((a) => a.t === "r")).length;
    const perdas = ativos.map((l) => l.R.perdidoPct).filter((x) => x != null);
    const media = perdas.length ? perdas.reduce((a, b) => a + b, 0) / perdas.length : null;
    $app.innerHTML = `${topo("Painel da equipe")}<div class="wrap">
      <div class="saud"><h1>Tirzepatida · acompanhamento</h1><p>Pacientes que aplicam em casa</p></div>
      <div class="tiles">
        <div class="tile"><div class="rot">Pacientes ativos</div><div class="val">${ativos.length}</div><div class="det">${pacs.length - ativos.length} inativo(s)</div></div>
        <div class="tile"><div class="rot">Aplicações em 7 dias</div><div class="val">${semana}</div><div class="det">registradas pelos pacientes</div></div>
        <div class="tile ${comAlerta ? "alerta" : "bom"}"><div class="rot">Precisam de atenção</div><div class="val">${comAlerta}</div><div class="det">com alerta importante</div></div>
        <div class="tile"><div class="rot">Perda média</div><div class="val">${media != null ? n1(media) + " <small>%</small>" : "—"}</div><div class="det">do peso inicial</div></div>
      </div>
      <div class="sec card">
        <div class="sec-tit"><h3>Pacientes</h3><div style="display:flex;gap:8px"><button class="btn btn-sec btn-peq" data-a="backup">Baixar backup</button><button class="btn btn-pri btn-peq" data-a="novo-pac">+ Novo paciente</button></div></div>
        <div class="busca"><input type="text" id="busca" placeholder="Buscar por nome, e-mail ou celular" value="${esc(S.filtro)}">
          <select id="ordem"><option value="alerta">Ordenar: atenção primeiro</option><option value="nome">Ordenar: nome</option><option value="perda">Ordenar: maior perda</option><option value="ult">Ordenar: último registro</option></select></div>
        <div class="tabela-wrap"><table><thead><tr><th>Paciente</th><th>Dose</th><th>Último registro</th><th>Peso</th><th>Perda</th><th>Composição</th><th>Alertas</th></tr></thead><tbody id="tb"></tbody></table></div>
      </div>
    </div>`;
    const sel = document.getElementById("ordem"); sel.value = S.ordem;
    const desenhar = () => {
      const q = S.filtro.trim().toLowerCase();
      let L = linhas.filter((l) => !q || [l.p.nome, l.p.email, l.p.celular].some((x) => String(x || "").toLowerCase().includes(q)));
      const peso = (l) => l.R.alertas.reduce((s, a) => s + (a.t === "r" ? 10 : 1), 0) + (l.p.ativo === false ? -100 : 0);
      if (S.ordem === "alerta") L.sort((a, b) => peso(b) - peso(a) || a.p.nome.localeCompare(b.p.nome));
      if (S.ordem === "nome") L.sort((a, b) => a.p.nome.localeCompare(b.p.nome));
      if (S.ordem === "perda") L.sort((a, b) => (b.R.perdidoPct ?? -99) - (a.R.perdidoPct ?? -99));
      if (S.ordem === "ult") L.sort((a, b) => (a.R.diasSem ?? 999) - (b.R.diasSem ?? 999));
      document.getElementById("tb").innerHTML = L.length ? L.map(({ p, R }) => `<tr class="lin" data-pid="${esc(p.id)}">
        <td><div class="nm">${esc(p.nome)}</div><div class="sb">${p.ativo === false ? "inativo · " : ""}${esc(p.celular || p.email)}</div></td>
        <td>${esc(mg(R.doseAtual))}</td>
        <td>${R.ultApl ? `${esc(fmtD(R.ultApl.data))}<div class="sb">há ${R.diasSem} dia${R.diasSem === 1 ? "" : "s"}</div>` : `<span class="sb">nenhum</span>`}</td>
        <td>${R.pesoAtual != null ? esc(n1(R.pesoAtual)) + " kg" : "—"}<div class="sb">início ${R.pesoIni != null ? esc(n1(R.pesoIni)) : "—"}</div></td>
        <td class="${R.perdido > 0 ? "pos" : R.perdido < 0 ? "neg" : ""}">${R.perdido != null ? esc(n1(R.perdido)) + " kg" : "—"}<div class="sb">${R.perdidoPct != null ? esc(n1(R.perdidoPct)) + "%" : ""}</div></td>
        <td>${R.comp ? `<div>Gordura ${R.comp.gordPerdida != null ? "−" + esc(n1(R.comp.gordPerdida)) : "—"} kg</div><div class="sb">Magra ${R.comp.magraPerdida != null ? (R.comp.magraPerdida > 0 ? "−" : "+") + esc(n1(Math.abs(R.comp.magraPerdida))) : "—"} kg</div>` : `<span class="sb">${R.B.length ? "1 bio" : "sem bio"}</span>`}</td>
        <td>${R.alertas.length ? R.alertas.map((a) => `<span class="badge ${a.t}">${esc(rotuloCurto(a.txt))}</span>`).join("") : `<span class="badge v">Em dia</span>`}</td>
      </tr>`).join("") : `<tr><td colspan="7"><div class="vazio">${pacs.length ? "Nenhum paciente encontrado." : "Nenhum paciente cadastrado. Comece em “+ Novo paciente”."}</div></td></tr>`;
      document.querySelectorAll("tr.lin").forEach((tr) => (tr.onclick = () => { S.pid = tr.dataset.pid; S.aba = "resumo"; rotear(); window.scrollTo(0, 0); }));
    };
    document.getElementById("busca").oninput = (e) => { S.filtro = e.target.value; desenhar(); };
    sel.onchange = () => { S.ordem = sel.value; desenhar(); };
    desenhar();
    ligar({});
  }

  function rotuloCurto(t) {
    if (t.startsWith("Sem registrar")) return t.replace("Sem registrar aplicação há ", "Sem registro: ").replace(" dias", "d");
    if (t.startsWith("Ainda não registrou")) return "Nunca registrou";
    if (t.startsWith("Perda de massa magra")) return "Massa magra ↓";
    if (t.startsWith("Efeito colateral forte")) return "Efeito forte";
    if (t.startsWith("Efeito moderado")) return "Efeito moderado";
    if (t.startsWith("Peso parado")) return "Peso estagnado";
    if (t.startsWith("Sem bioimpedância")) return "Sem bio";
    if (t.startsWith("Bioimpedância enviada por foto")) return "Bio por foto: preencher";
    return t;
  }

  function linkConvite(p) { return `${location.origin}${location.pathname}?convite=${p.convite_token}`; }

  async function telaEquipePaciente(pid) {
    const p = await api.paciente(pid);
    if (!p) { S.pid = null; return telaEquipe(); }
    const [apls, bios, notas] = await Promise.all([api.aplicacoes(pid), api.bios(pid), api.notas(pid)]);
    p.observacoes = notas;
    const R = resumo(p, apls, bios);
    const link = linkConvite(p);
    const cel = String(p.celular || "").replace(/\D/g, "");
    const waNum = cel ? (cel.startsWith("55") ? cel : "55" + cel) : "";
    const msg = `Olá, ${primeiroNome(p.nome)}! Aqui é da Santorini Concept. Este é o seu acesso ao acompanhamento da tirzepatida, onde você registra cada aplicação e acompanha sua evolução com a nossa equipe:\n${link}\n\nÉ só abrir, tocar em "Receber link de acesso" e entrar pelo seu e-mail. Dica: salve na tela inicial do celular.`;
    const idade = p.data_nascimento ? Math.floor(diasEntre(p.data_nascimento, hoje()) / 365.25) : null;
    const imc = R.pesoAtual && p.altura_cm ? R.pesoAtual / Math.pow(p.altura_cm / 100, 2) : null;
    $app.innerHTML = `${topo("Painel da equipe")}<div class="wrap">
      <button class="voltar" data-a="voltar">← Todos os pacientes</button>
      <div class="saud"><h1>${esc(p.nome)}</h1><p>${[idade != null ? idade + " anos" : "", p.sexo === "F" ? "Feminino" : p.sexo === "M" ? "Masculino" : "", p.altura_cm ? n1(p.altura_cm / 100, 2) + " m" : "", imc ? "IMC " + n1(imc) : "", "início " + fmtD(p.inicio)].filter(Boolean).map(esc).join(" · ")}${p.ativo === false ? " · <b>inativo</b>" : ""}</p></div>
      ${R.alertas.length ? `<div class="card alertas-box"><h3>Pontos de atenção</h3>${R.alertas.map((a) => `<div class="al ${a.t}"><span class="ic">!</span><span>${esc(a.txt)}</span></div>`).join("")}</div>` : ""}
      ${tilesHTML(R)}
      <div class="acoes" style="grid-template-columns:repeat(auto-fit,minmax(160px,1fr))">
        <button class="btn btn-sec" data-a="nova-apl">+ Aplicação</button>
        <button class="btn btn-sec" data-a="nova-bio">+ Bioimpedância</button>
        <button class="btn btn-sec" data-a="editar-pac">Editar cadastro</button>
      </div>
      ${abasHTML()}
      <div id="aba-corpo">${S.aba === "fotos" ? `<div class="vazio">Carregando fotos…</div>` : graficosHTML(R)}</div>
      <div class="sec card"><h3>Acesso do paciente</h3>
        <p class="nota" style="margin-top:0">${p.user_id || (DEMO && p.consentimento_em) ? "✓ Paciente já entrou no app" + (p.consentimento_em ? " e aceitou o termo em " + esc(fmtD(p.consentimento_em.slice(0, 10))) : "") + "." : "Paciente ainda não entrou. Envie o link individual abaixo."} Login pelo e-mail <b>${esc(p.email)}</b>.</p>
        <div class="link-box"><span style="flex:1">${esc(link)}</span><button class="btn btn-sec btn-peq" data-a="copiar">Copiar link</button>${waNum ? `<a class="btn btn-ouro btn-peq" target="_blank" rel="noopener" href="https://wa.me/${esc(waNum)}?text=${encodeURIComponent(msg)}">Enviar no WhatsApp</a>` : ""}</div>
      </div>
      <div class="sec card"><h3>Histórico</h3>${historicoHTML(R, true)}</div>
      ${p.observacoes ? `<div class="sec card"><h3>Observações internas</h3><p style="margin:0;white-space:pre-wrap">${esc(p.observacoes)}</p></div>` : ""}
      <p class="nota">Médico(a): ${esc(p.medico || "—")} · Nutricionista: ${esc(p.nutri || "—")}</p>
    </div>`;
    if (S.aba === "fotos") await abaFotos(pid, true); else desenharGraficos(R);
    ligar({ pid, p, link, doseSug: R.doseAtual });
  }

  async function baixarBackup(btn) {
    btn.disabled = true; const txt = btn.textContent; btn.textContent = "Gerando…";
    try {
      const pacs = await api.pacientes();
      const [apls, bios] = await Promise.all([api.aplicacoes(), api.bios()]);
      const notas = {}, fotos = [];
      for (const p of pacs) { notas[p.id] = await api.notas(p.id); (await api.fotos(p.id)).forEach((f) => fotos.push(DEMO ? { ...f, caminho: "(foto da demonstração)" } : f)); }
      const dados = { gerado_em: new Date().toISOString(), versao: 1, pacientes: pacs.map((p) => ({ ...p, observacoes: notas[p.id] || null })), aplicacoes: apls, bioimpedancias: bios, fotos_indice: fotos,
        aviso: "Arquivo com dados de saúde de pacientes (LGPD). Guarde em local privado. As fotos ficam no armazenamento do Supabase; aqui está o índice delas." };
      const blob = new Blob([JSON.stringify(dados, null, 1)], { type: "application/json" });
      const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = `backup-acompanhamento-santorini-${hoje()}.json`;
      document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
      toast(`Backup gerado: ${pacs.length} pacientes ✓`);
    } catch (e) { console.error(e); toast("Não foi possível gerar o backup"); }
    btn.disabled = false; btn.textContent = txt;
  }

  /* ------------------------------------------------------------ ações */
  function ligar(ctx) {
    const recarregar = () => rotear();
    $app.querySelectorAll("[data-a]").forEach((el) => {
      const a = el.dataset.a;
      el.onclick = async () => {
        if (a === "sair") { if (DEMO) { api.setQuem(""); document.getElementById("demo-quem").value = ""; } await api.sair(); S.sessao = DEMO ? null : await api.sessao(); S.pid = null; return rotear(); }
        if (a === "voltar") { S.pid = null; S.aba = "resumo"; return rotear(); }
        if (a === "aba") { S.aba = el.dataset.v; return rotear(); }
        if (a === "nova-apl") { let dose = ctx.doseSug; if (dose == null && ctx.p) { const R = resumo(ctx.p, await api.aplicacoes(ctx.pid), []); dose = R.doseAtual; } return formAplicacao(ctx.pid, dose, recarregar); }
        if (a === "nova-bio") return formBio(ctx.pid, recarregar);
        if (a === "ver-bio" || a === "edit-bio") {
          const bio = (await api.bios(ctx.pid)).find((x) => x.id === el.dataset.id); if (!bio) return;
          return a === "ver-bio" ? verRelatorio(bio) : formBio(ctx.pid, recarregar, bio);
        }
        if (a === "novo-pac") return formPaciente(null, (salvo) => { S.pid = salvo.id; rotear(); });
        if (a === "editar-pac") return formPaciente(ctx.p, () => rotear());
        if (a === "backup") return baixarBackup(el);
        if (a === "copiar") { try { await navigator.clipboard.writeText(ctx.link); toast("Link copiado ✓"); } catch (e) { toast("Selecione o link e copie manualmente"); } return; }
        if (a === "del-a" || a === "del-b") {
          if (!(await confirmar("Apagar este registro?", "Essa ação não pode ser desfeita."))) return;
          try { a === "del-a" ? await api.delAplicacao(el.dataset.id) : await api.delBio(el.dataset.id); toast("Registro apagado"); recarregar(); } catch (e) { toast("Não foi possível apagar"); }
        }
      };
    });
  }

  iniciar();
})();
