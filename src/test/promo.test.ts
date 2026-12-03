import "../../vps/public/promo.js";
const P = (globalThis as any).NSDPromo;
const tue = { dow: 2, date: "2026-11-10", time: "18:00" };
const wed = { dow: 3, date: "2026-11-11", time: "18:00" };
const thu = { dow: 4, date: "2026-11-12", time: "18:00" };
const terca = { id: 1, name: "TERÇA DA CAIPIRINHA DE LIMÃO", product_ids: [11, 21], days: [2], price1: 25, price2: 40, active: true };
const quarta = { id: 2, name: "QUARTA DO CAPETA!", product_ids: [22, 23, 24, 25], days: [3], price1: 25, price2: 40, active: true };
const promos = [terca, quarta];
const cart = (lines: [number, number][]) => P.priceCart(lines.map(([id, q]) => ({ product_id: id, quantity: q, price: 30 })), promos, tue).subtotal;

describe("promoções 1 = R$25, 2 = R$40", () => {
  it("1 unidade custa 25", () => expect(cart([[11, 1]])).toBe(25));
  it("2 unidades custam 40", () => expect(cart([[11, 2]])).toBe(40));
  it("3 unidades custam 65", () => expect(cart([[11, 3]])).toBe(65));
  it("4 unidades custam 80", () => expect(cart([[11, 4]])).toBe(80));
  it("5 e 6 unidades custam 105 e 120", () => { expect(cart([[11, 5]])).toBe(105); expect(cart([[11, 6]])).toBe(120); });
  it("produtos diferentes da mesma promoção formam par", () => expect(cart([[11, 1], [21, 1]])).toBe(40));
  it("não mistura promoções diferentes", () => {
    const both = [{ ...quarta, days: [2] }, terca];
    const r = P.priceCart([{ product_id: 11, quantity: 1, price: 30 }, { product_id: 22, quantity: 1, price: 30 }], both, tue);
    expect(r.subtotal).toBe(50);
  });
  it("produto fora da promoção fica com preço normal", () => expect(cart([[9, 2]])).toBe(60));
  it("promoção de terça não vale na quarta", () => expect(P.priceCart([{ product_id: 11, quantity: 2, price: 30 }], promos, wed).subtotal).toBe(60));
  it("promoção desativada não dá desconto", () => expect(P.priceCart([{ product_id: 11, quantity: 2, price: 30 }], [{ ...terca, active: false }], tue).subtotal).toBe(60));
  it("fora do horário não vale", () => expect(P.priceCart([{ product_id: 11, quantity: 2, price: 30 }], [{ ...terca, start_time: "19:00", end_time: "23:00" }], tue).subtotal).toBe(60));
});

describe("destaques do dia", () => {
  const h = [
    { id: 1, product_id: 11, days: [2], active: true, sort_order: 0 },
    { id: 2, product_id: 22, days: [3], active: true, sort_order: 0 },
    { id: 3, product_id: 5, days: [], active: true, sort_order: 0 },
  ];
  it("terça mostra os da terça", () => expect(P.dayHighlights(h, tue).map((x: any) => x.product_id)).toEqual([11]));
  it("quarta mostra os da quarta", () => expect(P.dayHighlights(h, wed).map((x: any) => x.product_id)).toEqual([22]));
  it("outro dia sem destaque próprio mostra os gerais", () => expect(P.dayHighlights(h, thu).map((x: any) => x.product_id)).toEqual([5]));
  it("sem nenhum destaque válido, a faixa fica vazia", () => expect(P.dayHighlights([{ ...h[0], active: false }], thu)).toEqual([]));
});

describe("horário por dia", () => {
  const wk = JSON.stringify([{ dow: 1, open: false }, { dow: 3, open: true, from: "18:00", to: "23:59" }, { dow: 5, open: true, from: "18:00", to: "02:00" }]);
  const st = { week_hours: wk, store_open: "auto" };
  it("segunda marcada fechada fica fechada", () => expect(P.storeStatus(st, { dow: 1, time: "20:00" }).open).toBe(false));
  it("quarta 20:00 aberta até 23:59", () => expect(P.storeStatus(st, { dow: 3, time: "20:00" })).toEqual({ open: true, label: "Aberto até 23:59" }));
  it("quarta 17:00 abre hoje às 18:00", () => expect(P.storeStatus(st, { dow: 3, time: "17:00" }).label).toBe("Fechado · abre hoje às 18:00"));
  it("sexta 18:00-02:00 continua aberta sábado 01:00", () => expect(P.storeStatus(st, { dow: 6, time: "01:00" }).open).toBe(true));
});

describe("baixa automática como entregue", () => {
  const now = new Date("2026-11-24T18:00:00Z").getTime();
  const ago = (mins: number) => new Date(now - mins * 60000).toISOString();
  it("dá baixa automática após 2 horas em pedido aguardando", () => {
    expect(P.shouldAutoDeliver({ status: "aguardando", created_at: ago(120) }, { auto_deliver_hours_enabled: "1", auto_deliver_hours: "2" }, now)).toBe(true);
  });
  it("não dá baixa antes de 2 horas", () => {
    expect(P.shouldAutoDeliver({ status: "aguardando", created_at: ago(119) }, { auto_deliver_hours_enabled: "1", auto_deliver_hours: "2" }, now)).toBe(false);
  });
  it("respeita quando a baixa automática por horas está desativada", () => {
    expect(P.shouldAutoDeliver({ status: "aguardando", created_at: ago(300) }, { auto_deliver_hours_enabled: "0", auto_deliver_hours: "2" }, now)).toBe(false);
  });
  it("mantém baixa de 40 min quando o pedido saiu para entrega", () => {
    expect(P.shouldAutoDeliver({ status: "saiu", created_at: ago(50), out_for_delivery_at: ago(40) }, { auto_deliver_hours_enabled: "0", auto_deliver_minutes: "40" }, now)).toBe(true);
  });
  it("nunca mexe em pedido já entregue ou cancelado", () => {
    expect(P.shouldAutoDeliver({ status: "entregue", created_at: ago(300) }, { auto_deliver_hours_enabled: "1", auto_deliver_hours: "2" }, now)).toBe(false);
    expect(P.shouldAutoDeliver({ status: "cancelado", created_at: ago(300) }, { auto_deliver_hours_enabled: "1", auto_deliver_hours: "2" }, now)).toBe(false);
  });
});

describe("entrega grátis por quantidade e bairro", () => {
  const gratis = { ...terca, free_delivery_enabled: true, free_delivery_min_qty: 2, free_delivery_neighborhood_ids: [1, 2] };
  const priced = (lines: [number, number][]) => P.priceCart(lines.map(([id, q]) => ({ product_id: id, quantity: q, price: 30 })), [gratis], tue);
  const fee = (lines: [number, number][], neighborhood = 1, base = 8, above = 0) => P.deliveryInfo(priced(lines), [gratis], neighborhood, base, above).fee;
  it("dois drinks participantes dão entrega grátis no bairro marcado", () => expect(fee([[11, 2]])).toBe(0));
  it("dois sabores da mesma promoção somam para atingir o mínimo", () => expect(fee([[11, 1], [21, 1]])).toBe(0));
  it("um drink não atinge o mínimo de dois", () => expect(fee([[11, 1]])).toBe(8));
  it("bairro não marcado mantém a taxa normal", () => expect(fee([[11, 2]], 3, 7)).toBe(7));
  it("produtos fora da promoção não contam para o mínimo", () => expect(fee([[9, 2]])).toBe(8));
  it("promoção fora do dia não zera a entrega", () => {
    const pc = P.priceCart([{ product_id: 11, quantity: 2, price: 30 }], [gratis], wed);
    expect(P.deliveryInfo(pc, [gratis], 1, 8, 0).fee).toBe(8);
  });
  it("sem bairros marcados a promoção não zera a entrega", () => {
    const semBairro = { ...gratis, free_delivery_neighborhood_ids: [] }, pc = priced([[11, 2]]);
    expect(P.deliveryInfo(pc, [semBairro], 1, 8, 0).fee).toBe(8);
  });
  it("mantém a regra geral de entrega grátis acima de um valor", () => expect(fee([[9, 1]], 3, 7, 25)).toBe(0));
});
