// Números e datas sempre via Intl, no formato brasileiro.

const decimais = new Map<number, Intl.NumberFormat>();

export function decimal(valor: number, casas = 2) {
  let f = decimais.get(casas);
  if (!f) {
    f = new Intl.NumberFormat("pt-BR", { minimumFractionDigits: casas, maximumFractionDigits: casas });
    decimais.set(casas, f);
  }
  return f.format(valor);
}

const inteiros = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 0 });
export const inteiro = (valor: number) => inteiros.format(Math.round(valor));

const porcentos = new Intl.NumberFormat("pt-BR", {
  style: "percent",
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});
/** 0,973 -> "97,3%" */
export const porcento = (fracao: number) => porcentos.format(fracao);

const datas = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short" });
/** "2013-04-13T12:35:07" -> "13/04/2013, 12:35" */
export const dataHora = (iso: string) => datas.format(new Date(iso));
