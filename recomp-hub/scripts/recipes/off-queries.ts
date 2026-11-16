// Open Food Facts searches (no key) for the Portuguese supermarket products the recipe library uses
// where USDA has no close match. fetch.ts runs each search once (refresh workflow only) and keeps
// the median per 100 g of the matching products, with the products it used, in cache/off.json.
//   q     : the search words (as on a Portuguese shelf)
//   must  : the product name must match this (case-insensitive), so "light" means light
//   not   : …and must not match this

export interface OffQuery {
  key: string;
  q: string;
  must?: string;
  not?: string;
}

export const OFF_QUERIES: OffQuery[] = [
  { key: 'queijo-fresco-light', q: 'queijo fresco magro', must: 'fresc', not: 'requeij|cabra|ovelha' },
  { key: 'requeijao-light', q: 'requeijão light', must: 'requeij' },
  { key: 'queijo-creme-light', q: 'queijo creme light', must: 'light|magro|ligeiro', not: 'ervas|alho|salm' },
  { key: 'flamengo-light', q: 'queijo flamengo light', must: 'light|magro|ligeiro', not: 'fatias de peru' },
  { key: 'mozzarella-light', q: 'mozzarella light', must: 'light|magr|ligeir', not: 'pizza' },
  { key: 'natas-soja', q: 'natas de soja culinária', must: 'soja', not: 'chocolate|sobremesa' },
  { key: 'iogurte-soja-natural', q: 'iogurte de soja natural', must: 'soja', not: 'morango|frutos|baunilha|pêssego|chocolate|framboesa|banana|mirtilo|alperce|cereja' },
  { key: 'bebida-soja', q: 'bebida de soja sem açúcar', must: 'soja', not: 'chocolate|baunilha|café' },
  { key: 'cavala-azeite', q: 'cavala em azeite', must: 'cavala', not: 'tomate|picante' },
  { key: 'atum-natural', q: 'atum ao natural', must: 'atum', not: 'azeite|óleo|oleo|tomate|salada' },
];
