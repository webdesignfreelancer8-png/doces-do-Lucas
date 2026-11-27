const $ = (selector, root = document) => root.querySelector(selector);
const status = (selector, message, kind = "") => {
  const element = $(selector);
  element.textContent = message;
  element.className = `status ${kind}`.trim();
};

const config = window.SUPABASE_CONFIG || {};
const hasClient = window.supabase
  && typeof config.url === "string"
  && config.url.startsWith("https://")
  && typeof config.anonKey === "string"
  && config.anonKey.length > 20;
const client = hasClient ? window.supabase.createClient(config.url, config.anonKey) : null;
const login = $("#login");
const painel = $("#painel");

if (!client) {
  $("#config-aviso").hidden = false;
  $("#login-fields").disabled = true;
} else {
  const statuses = ["pending", "confirmed", "preparing", "ready", "completed", "cancelled"];
  const statusLabels = {
    pending: "Pendente",
    confirmed: "Confirmado",
    preparing: "Preparando",
    ready: "Pronto",
    completed: "Concluído",
    cancelled: "Cancelado"
  };

  function formatCurrency(value) {
    return Number(value).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  }

  function makeCell(content) {
    const cell = document.createElement("td");
    if (content instanceof Node) cell.append(content);
    else cell.textContent = content;
    return cell;
  }

  function appendEmptyRow(tbody, message, columns) {
    const row = document.createElement("tr");
    const cell = makeCell(message);
    cell.colSpan = columns;
    row.append(cell);
    tbody.append(row);
  }

  function makeInput(value, type = "text") {
    const input = document.createElement("input");
    input.type = type;
    input.value = value ?? "";
    if (type === "number") {
      input.min = "0";
      input.step = "0.01";
    }
    return input;
  }

  async function loadSettings() {
    const { data, error } = await client
      .from("store_settings")
      .select("delivery_fee, minimum_lead_days, whatsapp_number")
      .eq("id", true)
      .single();
    if (error) {
      status("#config-status", `Não foi possível carregar as configurações: ${error.message}`, "erro");
      return;
    }
    $("#taxa").value = data.delivery_fee;
    $("#antecedencia").value = data.minimum_lead_days;
    $("#whatsapp").value = data.whatsapp_number || "";
    status("#config-status", "");
  }

  async function saveSettings(event) {
    event.preventDefault();
    const deliveryFee = Number($("#taxa").value);
    const leadDays = Number($("#antecedencia").value);
    const whatsappNumber = $("#whatsapp").value.trim();
    if (!Number.isFinite(deliveryFee) || deliveryFee < 0 || !Number.isInteger(leadDays) || leadDays < 0) {
      status("#config-status", "Confira a taxa e a antecedência informadas.", "erro");
      return;
    }
    if (!/^\d{10,15}$/.test(whatsappNumber)) {
      status("#config-status", "Informe o WhatsApp com DDI e DDD, somente números (10 a 15 dígitos).", "erro");
      return;
    }
    const { error } = await client
      .from("store_settings")
      .update({
        delivery_fee: deliveryFee,
        minimum_lead_days: leadDays,
        whatsapp_number: whatsappNumber
      })
      .eq("id", true);
    if (error) {
      status("#config-status", `Não foi possível salvar: ${error.message}`, "erro");
      return;
    }
    status("#config-status", "Configurações salvas.", "sucesso");
  }

  function renderProduct(product) {
    const row = document.createElement("tr");
    const name = makeInput(product.name);
    const description = makeInput(product.description);
    const price = makeInput(product.price, "number");
    const color = makeInput(product.color, "color");
    const active = document.createElement("input");
    active.type = "checkbox";
    active.checked = product.is_active;

    const save = document.createElement("button");
    save.className = "botao";
    save.type = "button";
    save.textContent = "Salvar";
    save.addEventListener("click", async () => {
      const newPrice = Number(price.value);
      if (!name.value.trim() || !Number.isFinite(newPrice) || newPrice < 0) {
        status("#produto-status", "Informe nome e preço válidos.", "erro");
        return;
      }
      const { error } = await client
        .from("products")
        .update({
          name: name.value.trim(),
          description: description.value.trim(),
          price: newPrice,
          color: color.value,
          is_active: active.checked
        })
        .eq("id", product.id);
      if (error) {
        status("#produto-status", `Não foi possível salvar o produto: ${error.message}`, "erro");
        return;
      }
      status("#produto-status", "Produto atualizado.", "sucesso");
      await loadProducts();
    });

    const remove = document.createElement("button");
    remove.className = "botao perigo";
    remove.type = "button";
    remove.textContent = "Excluir";
    remove.addEventListener("click", async () => {
      if (!window.confirm(`Excluir "${product.name}" do catálogo?`)) return;
      const { error } = await client.from("products").delete().eq("id", product.id);
      if (error) {
        status("#produto-status", `Não foi possível excluir o produto: ${error.message}`, "erro");
        return;
      }
      status("#produto-status", "Produto excluído.", "sucesso");
      await loadProducts();
    });

    const actions = document.createElement("div");
    actions.className = "acoes-celula";
    actions.append(save, remove);
    row.append(
      makeCell(name),
      makeCell(description),
      makeCell(price),
      makeCell(color),
      makeCell(active),
      makeCell(actions)
    );
    return row;
  }

  async function loadProducts() {
    const { data, error } = await client
      .from("products")
      .select("id, name, description, price, color, is_active, sort_order")
      .order("sort_order")
      .order("id");
    if (error) {
      status("#produto-status", `Não foi possível carregar produtos: ${error.message}`, "erro");
      return;
    }
    const rows = $("#produtos");
    rows.replaceChildren(...data.map(renderProduct));
    if (data.length === 0) appendEmptyRow(rows, "Nenhum produto cadastrado.", 6);
  }

  async function addProduct(event) {
    event.preventDefault();
    const price = Number($("#produto-preco").value);
    if (!$("#produto-nome").value.trim() || !Number.isFinite(price) || price < 0) {
      status("#produto-status", "Informe nome e preço válidos.", "erro");
      return;
    }
    const { error } = await client.from("products").insert({
      name: $("#produto-nome").value.trim(),
      description: $("#produto-descricao").value.trim(),
      price,
      color: $("#produto-cor").value,
      is_active: true
    });
    if (error) {
      status("#produto-status", `Não foi possível adicionar o produto: ${error.message}`, "erro");
      return;
    }
    $("#produto-form").reset();
    $("#produto-cor").value = "#6b3420";
    status("#produto-status", "Produto adicionado.", "sucesso");
    await loadProducts();
  }

  function formatDate(value) {
    const [year, month, day] = value.split("-");
    return `${day}/${month}/${year}`;
  }

  function renderOrder(order) {
    const row = document.createElement("tr");
    const fulfillment = order.fulfillment === "delivery"
      ? `Entrega: ${order.delivery_address}`
      : "Retirada";
    const items = (order.order_items || [])
      .map((item) => `${item.quantity}× ${item.product_name}`)
      .join(", ");
    const select = document.createElement("select");
    statuses.forEach((value) => {
      const option = document.createElement("option");
      option.value = value;
      option.textContent = statusLabels[value];
      option.selected = value === order.status;
      select.append(option);
    });
    const save = document.createElement("button");
    save.className = "botao";
    save.type = "button";
    save.textContent = "Atualizar";
    save.addEventListener("click", async () => {
      const { error } = await client.from("orders").update({ status: select.value }).eq("id", order.id);
      if (error) {
        status("#pedido-status", `Não foi possível atualizar o pedido: ${error.message}`, "erro");
        return;
      }
      status("#pedido-status", "Status do pedido atualizado.", "sucesso");
      await loadOrders();
    });
    row.append(
      makeCell(formatDate(order.scheduled_for)),
      makeCell(order.customer_name),
      makeCell(fulfillment),
      makeCell(items || "—"),
      makeCell(formatCurrency(order.total)),
      makeCell(select),
      makeCell(save)
    );
    return row;
  }

  async function loadOrders() {
    const { data, error } = await client
      .from("orders")
      .select("id, customer_name, fulfillment, delivery_address, scheduled_for, total, status, order_items(product_name, quantity)")
      .order("created_at", { ascending: false })
      .limit(100);
    if (error) {
      status("#pedido-status", `Não foi possível carregar pedidos: ${error.message}`, "erro");
      return;
    }
    const rows = $("#pedidos");
    rows.replaceChildren(...data.map(renderOrder));
    if (data.length === 0) appendEmptyRow(rows, "Nenhum pedido cadastrado.", 7);
  }

  async function loadCustomers() {
    const { data, error } = await client
      .from("profiles")
      .select("full_name, phone, created_at")
      .order("created_at", { ascending: false })
      .limit(200);
    if (error) {
      status("#cliente-status", `Não foi possível carregar clientes: ${error.message}`, "erro");
      return;
    }
    const rows = $("#clientes");
    rows.replaceChildren(...data.map((customer) => {
      const row = document.createElement("tr");
      row.append(
        makeCell(customer.full_name || "—"),
        makeCell(customer.phone || "—"),
        makeCell(new Date(customer.created_at).toLocaleDateString("pt-BR"))
      );
      return row;
    }));
    if (data.length === 0) appendEmptyRow(rows, "Nenhum cliente cadastrado.", 3);
  }

  async function showAdmin(user) {
    const { data: role, error } = await client
      .from("user_roles")
      .select("role")
      .eq("user_id", user.id)
      .eq("role", "admin")
      .maybeSingle();
    if (error) throw new Error(`Não foi possível validar o acesso administrativo: ${error.message}`);
    if (!role) {
      await client.auth.signOut();
      throw new Error("Esta conta não tem permissão de administrador.");
    }

    $("#admin-email").textContent = user.email || "";
    login.hidden = true;
    painel.hidden = false;
    await Promise.all([loadSettings(), loadProducts(), loadOrders(), loadCustomers()]);
  }

  $("#login-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    status("#login-status", "Verificando acesso...");
    const { data, error } = await client.auth.signInWithPassword({
      email: $("#email").value.trim(),
      password: $("#senha").value
    });
    if (error) {
      status("#login-status", `Não foi possível entrar: ${error.message}`, "erro");
      return;
    }
    try {
      await showAdmin(data.user);
    } catch (accessError) {
      await client.auth.signOut();
      status("#login-status", accessError.message, "erro");
    }
  });

  $("#sair").addEventListener("click", async () => {
    const { error } = await client.auth.signOut();
    if (error) {
      status("#pedido-status", `Não foi possível encerrar a sessão: ${error.message}`, "erro");
      return;
    }
    painel.hidden = true;
    login.hidden = false;
    $("#senha").value = "";
    status("#login-status", "Sessão encerrada.", "sucesso");
  });

  $("#config-form").addEventListener("submit", saveSettings);
  $("#produto-form").addEventListener("submit", addProduct);

  async function restoreSession() {
    try {
      const { data, error } = await client.auth.getSession();
      if (error) {
        status("#login-status", `Não foi possível verificar a sessão: ${error.message}`, "erro");
        return;
      }
      if (!data.session) return;
      await showAdmin(data.session.user);
    } catch (accessError) {
      await client.auth.signOut();
      status("#login-status", accessError.message, "erro");
    }
  }

  restoreSession();
}
