// Valores de demonstração usados somente quando o Supabase não está configurado.
// Na loja publicada, o WhatsApp e as configurações vêm do painel administrativo.
const CONFIG = {
  whatsapp: "",
  antecedenciaDias: 1,
  taxaEntrega: 5
};

// Produtos de exemplo: troque nomes, descrições, preços e cores (cor = recheio do cone).
const PRODUTOS = [
  { id: 1, nome: "Brigadeiro tradicional", descricao: "Trufa de brigadeiro com granulado de chocolate.", preco: 9, cor: "#6b3420" },
  { id: 2, nome: "Ninho com Nutella", descricao: "Creme de leite em pó com uma camada de Nutella.", preco: 11, cor: "#f1dfc4" },
  { id: 3, nome: "Maracujá", descricao: "Trufa cremosa de maracujá com cobertura de chocolate branco.", preco: 10, cor: "#f2c230" },
  { id: 4, nome: "Morango", descricao: "Brigadeiro branco com pedaços de morango.", preco: 10, cor: "#f07a9a" },
  { id: 5, nome: "Oreo", descricao: "Creme de baunilha com biscoito Oreo triturado.", preco: 11, cor: "#8d8479" },
  { id: 6, nome: "Limão", descricao: "Trufa gelada de limão com raspas por cima.", preco: 10, cor: "#b8d84a" }
];
