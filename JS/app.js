const $ = (selector) => document.querySelector(selector);
const brl = (value) => Number(value).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const carrinho = {};
const avisosRemotos = [];
let produtosAtivos = PRODUTOS;
let catalogoDisponivel = true;
let configuracaoDisponivel = true;
let envioEmAndamento = false;

const supabaseConfig = window.SUPABASE_CONFIG || {};
const supabaseClient = window.supabase
  && typeof supabaseConfig.url === "string"
  && supabaseConfig.url.startsWith("https://")
  && typeof supabaseConfig.anonKey === "string"
  && supabaseConfig.anonKey.length > 20
  ? window.supabase.createClient(supabaseConfig.url, supabaseConfig.anonKey)
  : null;

if (supabaseClient) {
  catalogoDisponivel = false;
  configuracaoDisponivel = false;
}

function abrir(aberto) {
  document.body.classList.toggle("aberto", aberto);
  $("#carrinho").inert = !aberto;
}

function formataData(iso) {
  const [ano, mes, dia] = iso.split("-");
  return `${dia}/${mes}/${ano}`;
}

function criarTexto(tag, texto, classe) {
  const elemento = document.createElement(tag);
  elemento.textContent = texto;
  if (classe) elemento.className = classe;
  return elemento;
}

function renderProdutos() {
  const grade = $("#produtos");
  grade.replaceChildren();

  if (!catalogoDisponivel || produtosAtivos.length === 0) {
    const mensagem = !catalogoDisponivel
      ? "Cardápio temporariamente indisponível. Tente novamente mais tarde."
      : "Nenhum produto disponível no momento.";
    grade.append(criarTexto("p", mensagem, "estado-catalogo"));
    return;
  }

  const fragmento = document.createDocumentFragment();
  produtosAtivos.forEach((produto) => {
    const card = document.createElement("article");
    card.className = "card";

    const visual = document.createElement("div");
    visual.className = "produto-visual";
    visual.setAttribute("aria-hidden", "true");

    const cone = document.createElement("div");
    cone.className = "cone";
    const cor = /^#[0-9a-f]{6}$/i.test(produto.cor) ? produto.cor : "#6b3420";
    cone.style.setProperty("--cor", cor);
    visual.append(cone);

    const nome = criarTexto("h3", produto.nome);
    const descricao = criarTexto("p", produto.descricao);
    const rodape = document.createElement("div");
    rodape.className = "rodape";
    rodape.append(criarTexto("span", brl(produto.preco), "preco"));

    const botao = criarTexto("button", "+ Adicionar", "btn");
    botao.type = "button";
    botao.dataset.add = String(produto.id);
    rodape.append(botao);

    card.append(visual, nome, descricao, rodape);
    fragmento.append(card);
  });
  grade.append(fragmento);
}

function encontrarProduto(id) {
  return produtosAtivos.find((produto) => String(produto.id) === String(id));
}

function subtotal() {
  return Object.keys(carrinho).reduce((total, id) => {
    const produto = encontrarProduto(id);
    return total + (produto ? produto.preco * carrinho[id] : 0);
  }, 0);
}

function renderCarrinho() {
  const ids = Object.keys(carrinho);
  const quantidade = ids.reduce((total, id) => total + carrinho[id], 0);
  $("#contador").textContent = quantidade;
  $("#rotulo-itens").textContent = quantidade === 1 ? "item" : "itens";

  const lista = $("#itens");
  lista.replaceChildren();
  if (ids.length === 0) {
    lista.append(criarTexto("li", "Seu carrinho está vazio. Adicione um cone do cardápio.", "vazio"));
  } else {
    ids.forEach((id) => {
      const produto = encontrarProduto(id);
      if (!produto) return;

      const item = document.createElement("li");
      const detalhes = document.createElement("span");
      detalhes.append(document.createTextNode(produto.nome));
      detalhes.append(criarTexto("small", `${brl(produto.preco)} cada`));

      const controles = document.createElement("div");
      controles.className = "qtd";

      const menos = criarTexto("button", "−");
      menos.type = "button";
      menos.dataset.menos = String(id);
      menos.setAttribute("aria-label", `Diminuir ${produto.nome}`);

      const totalItem = criarTexto("b", carrinho[id]);

      const mais = criarTexto("button", "+");
      mais.type = "button";
      mais.dataset.mais = String(id);
      mais.setAttribute("aria-label", `Aumentar ${produto.nome}`);

      controles.append(menos, totalItem, mais);
      item.append(detalhes, controles);
      lista.append(item);
    });
  }

  const entrega = $("#tipo").value === "entrega";
  $("#linha-endereco").hidden = !entrega;
  $("#taxa-entrega").textContent = `Taxa de entrega: ${brl(CONFIG.taxaEntrega)}.`;

  const total = brl(subtotal() + (entrega && ids.length ? CONFIG.taxaEntrega : 0));
  $("#total").textContent = total;
  $("#total-carrinho").textContent = total;
  $("#abrir-carrinho").setAttribute(
    "aria-label",
    `Ver pedido, ${quantidade} ${quantidade === 1 ? "item" : "itens"}, total ${total}`
  );
}

function validarPedido() {
  const nome = $("#nome").value.trim();
  const data = $("#data").value;
  const entrega = $("#tipo").value === "entrega";
  const endereco = $("#endereco").value.trim();
  let erro = "";

  if (!Object.keys(carrinho).length) {
    erro = "Adicione pelo menos um cone ao carrinho.";
  } else if (!nome) {
    erro = "Informe seu nome.";
  } else if (!data || data < $("#data").min) {
    erro = `Escolha uma data a partir de ${formataData($("#data").min)}.`;
  } else if (entrega && !endereco) {
    erro = "Informe o endereço de entrega.";
  } else if (!catalogoDisponivel || produtosAtivos.length === 0) {
    erro = "O cardápio não está disponível para receber pedidos.";
  } else if (supabaseClient && !configuracaoDisponivel) {
    erro = "As configurações da loja não carregaram. Tente novamente mais tarde.";
  } else if (!/^\d{10,15}$/.test(CONFIG.whatsapp)) {
    erro = "O WhatsApp da loja ainda não foi configurado.";
  }

  $("#erro").textContent = erro;
  return !erro;
}

async function salvarPedidoNoBanco() {
  if (!supabaseClient) return true;

  const { data, error: erroSessao } = await supabaseClient.auth.getSession();
  if (erroSessao) throw new Error(`Não foi possível verificar a conta: ${erroSessao.message}`);
  if (!data.session) {
    $("#aviso-conta").textContent = "Entre ou crie uma conta para registrar seu pedido.";
    $("#conta").showModal();
    return false;
  }

  const itens = Object.keys(carrinho).map((id) => ({
    product_id: Number(id),
    quantity: carrinho[id]
  }));
  const { error } = await supabaseClient.rpc("create_customer_order", {
    p_customer_name: $("#nome").value.trim(),
    p_fulfillment: $("#tipo").value === "entrega" ? "delivery" : "pickup",
    p_delivery_address: $("#tipo").value === "entrega" ? $("#endereco").value.trim() : null,
    p_scheduled_for: $("#data").value,
    p_notes: $("#obs").value.trim(),
    p_items: itens
  });
  if (error) throw new Error(`Não foi possível registrar o pedido: ${error.message}`);
  return true;
}

function montarMensagem() {
  const entrega = $("#tipo").value === "entrega";
  const linhas = Object.keys(carrinho).map((id) => {
    const produto = encontrarProduto(id);
    return `• ${carrinho[id]}x ${produto.nome} – ${brl(produto.preco * carrinho[id])}`;
  });

  return [
    "*Novo pedido – Cones Trufados do Lucas*",
    `Cliente: ${$("#nome").value.trim()}`,
    "",
    ...linhas,
    "",
    entrega
      ? `Entrega em: ${$("#endereco").value.trim()} (taxa ${brl(CONFIG.taxaEntrega)})`
      : "Retirada",
    `Data: ${formataData($("#data").value)}`,
    $("#obs").value.trim() ? `Observações: ${$("#obs").value.trim()}` : "",
    `*Total: ${$("#total").textContent}*`
  ].filter((linha) => linha !== "").join("\n");
}

async function enviarPedido() {
  if (envioEmAndamento || !validarPedido()) return;

  const janelaWhatsApp = window.open("about:blank", "_blank");
  if (!janelaWhatsApp) {
    $("#erro").textContent = "Permita pop-ups para abrir o WhatsApp e enviar seu pedido.";
    return;
  }

  envioEmAndamento = true;
  const botao = $("#enviar");
  botao.disabled = true;
  botao.setAttribute("aria-busy", "true");
  botao.textContent = "Registrando pedido...";
  $("#erro").textContent = "";

  try {
    const salvo = await salvarPedidoNoBanco();
    if (!salvo) {
      janelaWhatsApp.close();
      return;
    }

    janelaWhatsApp.opener = null;
    janelaWhatsApp.location.replace(
      `https://wa.me/${CONFIG.whatsapp}?text=${encodeURIComponent(montarMensagem())}`
    );
    $("#erro").textContent = "Pedido registrado. Conclua o envio na conversa do WhatsApp.";
  } catch (error) {
    janelaWhatsApp.close();
    console.error("Falha ao enviar pedido:", error);
    $("#erro").textContent = error.message || "Não foi possível enviar o pedido. Tente novamente.";
  } finally {
    envioEmAndamento = false;
    botao.disabled = false;
    botao.removeAttribute("aria-busy");
    botao.textContent = "Enviar pedido pelo WhatsApp";
  }
}

async function carregarDadosRemotos() {
  if (!supabaseClient) return;

  const resultados = await Promise.allSettled([
    supabaseClient
      .from("products")
      .select("id, name, description, price, color")
      .eq("is_active", true)
      .order("sort_order")
      .order("id"),
    supabaseClient
      .from("store_settings")
      .select("delivery_fee, minimum_lead_days, whatsapp_number")
      .eq("id", true)
      .maybeSingle()
  ]);

  const [produtosResultado, configuracaoResultado] = resultados;
  if (produtosResultado.status === "fulfilled" && !produtosResultado.value.error) {
    produtosAtivos = (produtosResultado.value.data || []).map((produto) => ({
      id: produto.id,
      nome: produto.name,
      descricao: produto.description || "",
      preco: Number(produto.price),
      cor: produto.color
    }));
    catalogoDisponivel = produtosAtivos.length > 0;
    if (!catalogoDisponivel) avisosRemotos.push("Nenhum produto ativo foi encontrado no catálogo.");
  } else {
    const erro = produtosResultado.status === "rejected"
      ? produtosResultado.reason
      : produtosResultado.value.error;
    produtosAtivos = [];
    catalogoDisponivel = false;
    avisosRemotos.push("Não foi possível carregar o catálogo do Supabase.");
    console.error("Falha ao carregar produtos:", erro);
  }

  if (configuracaoResultado.status === "fulfilled" && !configuracaoResultado.value.error
    && configuracaoResultado.value.data) {
    CONFIG.taxaEntrega = Number(configuracaoResultado.value.data.delivery_fee);
    CONFIG.antecedenciaDias = Number(configuracaoResultado.value.data.minimum_lead_days);
    CONFIG.whatsapp = configuracaoResultado.value.data.whatsapp_number || "";
    configuracaoDisponivel = true;
  } else {
    const erro = configuracaoResultado.status === "rejected"
      ? configuracaoResultado.reason
      : configuracaoResultado.value.error;
    configuracaoDisponivel = false;
    avisosRemotos.push("Configurações da loja indisponíveis. Execute o supabase-schema.sql atualizado no Supabase.");
    console.error("Falha ao carregar configurações da loja:", erro);
  }
}

function configurarContas() {
  const fieldsets = document.querySelectorAll("#form-entrar fieldset, #form-cadastro fieldset");
  if (!supabaseClient) {
    fieldsets.forEach((fieldset) => { fieldset.disabled = true; });
    $("#aviso-conta").textContent =
      "A conexão de contas ainda não foi configurada. Login e cadastro estão temporariamente indisponíveis.";
    return;
  }

  fieldsets.forEach((fieldset) => { fieldset.disabled = false; });
  $("#aviso-conta").textContent = "Digite seus dados para entrar ou criar uma conta.";
}

function selecionarAbaConta(aba, focar = false) {
  const entrar = aba === "entrar";
  const botao = entrar ? $("#tab-entrar") : $("#tab-cadastro");
  $("#tab-entrar").setAttribute("aria-selected", String(entrar));
  $("#tab-cadastro").setAttribute("aria-selected", String(!entrar));
  $("#tab-entrar").tabIndex = entrar ? 0 : -1;
  $("#tab-cadastro").tabIndex = entrar ? -1 : 0;
  $("#form-entrar").hidden = !entrar;
  $("#form-cadastro").hidden = entrar;
  if (focar) botao.focus();
}

function configurarEventosDeConta() {
  $("#form-entrar").addEventListener("submit", async (event) => {
    event.preventDefault();
    const botao = $("#form-entrar button[type='submit']");
    botao.disabled = true;
    $("#aviso-conta").textContent = "Verificando acesso...";
    try {
      const { data, error } = await supabaseClient.auth.signInWithPassword({
        email: $("#email-entrar").value.trim(),
        password: $("#senha-entrar").value
      });
      if (error) throw error;
      conta.close();
      $("#erro").textContent = `Conta conectada (${data.user.email}). Clique novamente para enviar o pedido.`;
    } catch (error) {
      $("#aviso-conta").textContent = `Não foi possível entrar: ${error.message}`;
    } finally {
      botao.disabled = false;
    }
  });

  $("#form-cadastro").addEventListener("submit", async (event) => {
    event.preventDefault();
    const botao = $("#form-cadastro button[type='submit']");
    botao.disabled = true;
    $("#aviso-conta").textContent = "Criando sua conta...";
    try {
      const { error } = await supabaseClient.auth.signUp({
        email: $("#email-cadastro").value.trim(),
        password: $("#senha-cadastro").value,
        options: { data: { full_name: $("#nome-cadastro").value.trim() } }
      });
      if (error) throw error;
      $("#aviso-conta").textContent = "Conta criada. Confira seu e-mail, caso a confirmação esteja habilitada.";
      $("#form-cadastro").reset();
      selecionarAbaConta("entrar", true);
    } catch (error) {
      $("#aviso-conta").textContent = `Não foi possível criar a conta: ${error.message}`;
    } finally {
      botao.disabled = false;
    }
  });
}

document.addEventListener("click", (event) => {
  if (!(event.target instanceof Element)) return;
  const botao = event.target.closest("button");
  if (!botao) return;
  const { add, mais, menos } = botao.dataset;
  if (add || mais) carrinho[add || mais] = (carrinho[add || mais] || 0) + 1;
  if (menos && --carrinho[menos] <= 0) delete carrinho[menos];
  if (add || mais || menos) renderCarrinho();
});

$("#abrir-carrinho").addEventListener("click", () => abrir(true));
$("#fechar-carrinho").addEventListener("click", () => abrir(false));
$("#fundo").addEventListener("click", () => abrir(false));
$("#tipo").addEventListener("change", renderCarrinho);
$("#enviar").addEventListener("click", enviarPedido);

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") abrir(false);
});

const conta = $("#conta");
$("#abrir-conta").addEventListener("click", () => {
  selecionarAbaConta("entrar");
  configurarContas();
  conta.showModal();
});
$("#fechar-conta").addEventListener("click", () => conta.close());
$("#tab-entrar").addEventListener("click", () => selecionarAbaConta("entrar"));
$("#tab-cadastro").addEventListener("click", () => selecionarAbaConta("cadastro"));
$(".abas-conta").addEventListener("keydown", (event) => {
  const tabs = [$("#tab-entrar"), $("#tab-cadastro")];
  const current = tabs.indexOf(document.activeElement);
  if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
    event.preventDefault();
    const next = (current + (event.key === "ArrowRight" ? 1 : tabs.length - 1)) % tabs.length;
    selecionarAbaConta(next === 0 ? "entrar" : "cadastro", true);
  } else if (event.key === "Home" || event.key === "End") {
    event.preventDefault();
    selecionarAbaConta(event.key === "Home" ? "entrar" : "cadastro", true);
  }
});
conta.addEventListener("click", (event) => {
  if (event.target === conta) conta.close();
});

if (supabaseClient) configurarEventosDeConta();

async function iniciarLoja() {
  $("#aviso").textContent = "Carregando cardápio...";
  await carregarDadosRemotos();
  const minimo = new Date();
  minimo.setDate(minimo.getDate() + CONFIG.antecedenciaDias);
  $("#data").min =
    `${minimo.getFullYear()}-${String(minimo.getMonth() + 1).padStart(2, "0")}-${String(minimo.getDate()).padStart(2, "0")}`;
  $("#aviso").textContent = [
    `Encomendas com ${CONFIG.antecedenciaDias} ${CONFIG.antecedenciaDias === 1 ? "dia" : "dias"} de antecedência.`,
    ...avisosRemotos
  ].join(" ");
  $("#pedido-info").textContent = supabaseClient
    ? "É necessário entrar ou criar uma conta para registrar e enviar o pedido."
    : "O pedido será enviado pelo WhatsApp; o histórico não será salvo no site.";
  renderProdutos();
  renderCarrinho();
  configurarContas();
  abrir(false);
}

iniciarLoja().catch((error) => {
  console.error("Falha ao iniciar a loja:", error);
  catalogoDisponivel = !supabaseClient;
  configuracaoDisponivel = !supabaseClient;
  produtosAtivos = supabaseClient ? [] : PRODUTOS;
  $("#aviso").textContent = "Não foi possível iniciar a loja. Atualize a página ou tente novamente mais tarde.";
  renderProdutos();
  renderCarrinho();
});
