const $ = (s) => document.querySelector(s);
const brl = (v) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const carrinho = {}; // { idDoProduto: quantidade }

function abrir(aberto) {
  document.body.classList.toggle("aberto", aberto);
  $("#carrinho").inert = !aberto;
}

function formataData(iso) {
  const [a, m, d] = iso.split("-");
  return `${d}/${m}/${a}`;
}

function renderProdutos() {
  $("#produtos").innerHTML = PRODUTOS.map((p) => `
    <article class="card">
      <div class="produto-visual" aria-hidden="true">
        <div class="cone" style="--cor:${p.cor}"></div>
      </div>
      <h3>${p.nome}</h3>
      <p>${p.descricao}</p>
      <div class="rodape">
        <span class="preco">${brl(p.preco)}</span>
        <button class="btn" type="button" data-add="${p.id}">+ Adicionar</button>
      </div>
    </article>`).join("");
}

function subtotal() {
  return Object.keys(carrinho).reduce((s, id) => s + PRODUTOS.find((p) => p.id == id).preco * carrinho[id], 0);
}

function renderCarrinho() {
  const ids = Object.keys(carrinho);
  const quantidade = ids.reduce((s, id) => s + carrinho[id], 0);
  $("#contador").textContent = quantidade;
  $("#rotulo-itens").textContent = quantidade === 1 ? "item" : "itens";
  $("#itens").innerHTML = ids.length
    ? ids.map((id) => {
        const p = PRODUTOS.find((x) => x.id == id);
        return `<li>
          <span>${p.nome}<small>${brl(p.preco)} cada</small></span>
          <div class="qtd">
            <button type="button" data-menos="${id}" aria-label="Diminuir ${p.nome}">−</button>
            <b>${carrinho[id]}</b>
            <button type="button" data-mais="${id}" aria-label="Aumentar ${p.nome}">+</button>
          </div></li>`;
      }).join("")
    : `<li class="vazio">Seu carrinho está vazio. Adicione um cone do cardápio.</li>`;
  const entrega = $("#tipo").value === "entrega";
  $("#linha-endereco").hidden = !entrega;
  $("#taxa-entrega").textContent = `Taxa de entrega: ${brl(CONFIG.taxaEntrega)}.`;
  const total = brl(subtotal() + (entrega && ids.length ? CONFIG.taxaEntrega : 0));
  $("#total").textContent = total;
  $("#total-carrinho").textContent = total;
  $("#abrir-carrinho").setAttribute("aria-label", `Ver pedido, ${quantidade} ${quantidade === 1 ? "item" : "itens"}, total ${total}`);
}

function enviarPedido() {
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
  if (erro) return;

  const linhas = Object.keys(carrinho).map((id) => {
    const p = PRODUTOS.find((x) => x.id == id);
    return `• ${carrinho[id]}x ${p.nome} – ${brl(p.preco * carrinho[id])}`;
  });
  const msg = [
    "*Novo pedido – Cones Trufados do Lucas*",
    `Cliente: ${nome}`,
    "",
    ...linhas,
    "",
    entrega ? `Entrega em: ${endereco} (taxa ${brl(CONFIG.taxaEntrega)})` : "Retirada",
    `Data: ${formataData(data)}`,
    $("#obs").value.trim() ? `Observações: ${$("#obs").value.trim()}` : "",
    `*Total: ${$("#total").textContent}*`
  ].filter((l, i, a) => l !== "" || (a[i - 1] !== "" && i > 0)).join("\n");

  window.open(`https://wa.me/${CONFIG.whatsapp}?text=${encodeURIComponent(msg)}`, "_blank");
}

document.addEventListener("click", (e) => {
  const b = e.target.closest("button");
  if (!b) return;
  const { add, mais, menos } = b.dataset;
  if (add || mais) carrinho[add || mais] = (carrinho[add || mais] || 0) + 1;
  if (menos && --carrinho[menos] <= 0) delete carrinho[menos];
  if (add || mais || menos) renderCarrinho();
});

$("#abrir-carrinho").addEventListener("click", () => abrir(true));
$("#fechar-carrinho").addEventListener("click", () => abrir(false));
$("#fundo").addEventListener("click", () => abrir(false));
document.addEventListener("keydown", (e) => { if (e.key === "Escape") abrir(false); });
$("#tipo").addEventListener("change", renderCarrinho);
$("#enviar").addEventListener("click", enviarPedido);

const conta = $("#conta");

function selecionarAbaConta(aba) {
  const entrar = aba === "entrar";
  $("#tab-entrar").setAttribute("aria-selected", entrar);
  $("#tab-cadastro").setAttribute("aria-selected", !entrar);
  $("#form-entrar").hidden = !entrar;
  $("#form-cadastro").hidden = entrar;
}

$("#abrir-conta").addEventListener("click", () => {
  selecionarAbaConta("entrar");
  conta.showModal();
});
$("#fechar-conta").addEventListener("click", () => conta.close());
$("#tab-entrar").addEventListener("click", () => selecionarAbaConta("entrar"));
$("#tab-cadastro").addEventListener("click", () => selecionarAbaConta("cadastro"));
conta.addEventListener("click", (e) => {
  if (e.target === conta) conta.close();
});

// Data mínima = hoje + antecedência
const min = new Date();
min.setDate(min.getDate() + CONFIG.antecedenciaDias);
$("#data").min = `${min.getFullYear()}-${String(min.getMonth() + 1).padStart(2, "0")}-${String(min.getDate()).padStart(2, "0")}`;
$("#aviso").textContent = `Encomendas com ${CONFIG.antecedenciaDias} ${CONFIG.antecedenciaDias === 1 ? "dia" : "dias"} de antecedência.`;

renderProdutos();
renderCarrinho();
abrir(false);
