const $ = (selector) => document.querySelector(selector);
const brl = (value) => value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const carrinho = {};
let produtosAtivos = PRODUTOS;

const supabaseConfig = window.SUPABASE_CONFIG || {};
const supabaseClient = window.supabase
  && supabaseConfig.url?.startsWith("https://")
  && typeof supabaseConfig.anonKey === "string"
  && supabaseConfig.anonKey.length > 20
  ? window.supabase.createClient(supabaseConfig.url, supabaseConfig.anonKey)
  : null;

function abrir(aberto) {
  document.body.classList.toggle("aberto", aberto);
  $("#carrinho").inert = !aberto;
}

function formataData(iso) {
  const [ano, mes, dia] = iso.split("-");
  return `${dia}/${mes}/${ano}`;
}

function renderProdutos() {
  $("#produtos").innerHTML = produtosAtivos.map((produto) => `
    <article class="card">
      <div class="produto-visual" aria-hidden="true">
        <div class="cone" style="--cor:${produto.cor}"></div>
      </div>
      <h3>${produto.nome}</h3>
      <p>${produto.descricao}</p>
      <div class="rodape">
        <span class="preco">${brl(produto.preco)}</span>
        <button class="btn" type="button" data-add="${produto.id}">+ Adicionar</button>
      </div>
    </article>
  `).join("");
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

  $("#itens").innerHTML = ids.length
    ? ids.map((id) => {
        const produto = encontrarProduto(id);
        if (!produto) return "";
        return `
          <li>
            <span>${produto.nome}<small>${brl(produto.preco)} cada</small></span>
            <div class="qtd">
              <button type="button" data-menos="${id}" aria-label="Diminuir ${produto.nome}">-</button>
              <b>${carrinho[id]}</b>
              <button type="button" data-mais="${id}" aria-label="Aumentar ${produto.nome}">+</button>
            </div>
          </li>`;
      }).join("")
    : '<li class="vazio">Seu carrinho está vazio. Adicione um cone do cardápio.</li>';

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

  if (!Object.keys(carrinho).length) erro = "Adicione pelo menos um cone ao carrinho.";
  else if (!nome) erro = "Informe seu nome.";
  else if (!data || data < $("#data").min) erro = `Escolha uma data a partir de ${formataData($("#data").min)}.`;
  else if (entrega && !endereco) erro = "Informe o endereço de entrega.";

  $("#erro").textContent = erro;
  return !erro;
}

async function salvarPedidoNoBanco() {
  if (!supabaseClient) return true;

  const { data, error: sessaoErro } = await supabaseClient.auth.getSession();
  if (sessaoErro || !data.session) {
    $("#erro").textContent = "Entre na sua conta antes de salvar o pedido no banco.";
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

  if (error) {
    $("#erro").textContent = `Não foi possível salvar o pedido: ${error.message}`;
    return false;
  }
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
  if (!validarPedido()) return;
  const salvo = await salvarPedidoNoBanco();
  if (!salvo) return;

  if (!/^\d{10,15}$/.test(CONFIG.whatsapp)) {
    $("#erro").textContent = "Configure o número do WhatsApp em JS/produtos.js antes de enviar pedidos.";
    $("#erro").scrollIntoView({ block: "nearest" });
    return;
  }

  window.open(`https://wa.me/${CONFIG.whatsapp}?text=${encodeURIComponent(montarMensagem())}`, "_blank");
}

async function carregarDadosRemotos() {
  if (!supabaseClient) return;

  const [produtosResposta, configuracaoResposta] = await Promise.all([
    supabaseClient
      .from("products")
      .select("id, name, description, price, color")
      .eq("is_active", true)
      .order("sort_order")
      .order("id"),
    supabaseClient
      .from("store_settings")
      .select("delivery_fee, minimum_lead_days")
      .eq("id", true)
      .maybeSingle()
  ]);

  if (!produtosResposta.error && produtosResposta.data?.length) {
    produtosAtivos = produtosResposta.data.map((produto) => ({
      id: produto.id,
      nome: produto.name,
      descricao: produto.description || "",
      preco: Number(produto.price),
      cor: produto.color
    }));
  }

  if (!configuracaoResposta.error && configuracaoResposta.data) {
    CONFIG.taxaEntrega = Number(configuracaoResposta.data.delivery_fee);
    CONFIG.antecedenciaDias = Number(configuracaoResposta.data.minimum_lead_days);
  }
}

function configurarContas() {
  const fieldsets = document.querySelectorAll("#form-entrar fieldset, #form-cadastro fieldset");
  if (!supabaseClient) {
    fieldsets.forEach((fieldset) => { fieldset.disabled = true; });
    $("#aviso-conta").textContent =
      "A conexão segura de contas ainda não foi configurada. Configure a URL e a chave pública do Supabase.";
    return;
  }

  fieldsets.forEach((fieldset) => { fieldset.disabled = false; });
  $("#aviso-conta").textContent = "Digite seus dados para entrar ou criar uma conta.";
}

function selecionarAbaConta(aba) {
  const entrar = aba === "entrar";
  $("#tab-entrar").setAttribute("aria-selected", String(entrar));
  $("#tab-cadastro").setAttribute("aria-selected", String(!entrar));
  $("#form-entrar").hidden = !entrar;
  $("#form-cadastro").hidden = entrar;
}

document.addEventListener("click", (event) => {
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
conta.addEventListener("click", (event) => {
  if (event.target === conta) conta.close();
});

if (supabaseClient) {
  $("#form-entrar").addEventListener("submit", async (event) => {
    event.preventDefault();
    const email = $("#email-entrar").value.trim();
    const senha = $("#senha-entrar").value;
    const { data, error } = await supabaseClient.auth.signInWithPassword({ email, password: senha });
    if (error) {
      $("#aviso-conta").textContent = `Não foi possível entrar: ${error.message}`;
      return;
    }
    $("#aviso-conta").textContent = `Você entrou como ${data.user.email}.`;
  });

  $("#form-cadastro").addEventListener("submit", async (event) => {
    event.preventDefault();
    const nome = $("#nome-cadastro").value.trim();
    const email = $("#email-cadastro").value.trim();
    const senha = $("#senha-cadastro").value;
    if (!nome) {
      $("#aviso-conta").textContent = "Informe seu nome.";
      return;
    }
    const { error } = await supabaseClient.auth.signUp({
      email,
      password: senha,
      options: { data: { full_name: nome } }
    });
    if (error) {
      $("#aviso-conta").textContent = `Não foi possível criar a conta: ${error.message}`;
      return;
    }
    $("#aviso-conta").textContent = "Conta criada. Confira seu e-mail, caso a confirmação esteja habilitada.";
  });
}

async function iniciarLoja() {
  await carregarDadosRemotos();
  const minimo = new Date();
  minimo.setDate(minimo.getDate() + CONFIG.antecedenciaDias);
  $("#data").min =
    `${minimo.getFullYear()}-${String(minimo.getMonth() + 1).padStart(2, "0")}-${String(minimo.getDate()).padStart(2, "0")}`;
  $("#aviso").textContent =
    `Encomendas com ${CONFIG.antecedenciaDias} ${CONFIG.antecedenciaDias === 1 ? "dia" : "dias"} de antecedência.`;
  renderProdutos();
  renderCarrinho();
  configurarContas();
  abrir(false);
}

iniciarLoja();
