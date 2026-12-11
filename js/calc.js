/*
 * Motor de cálculo do ECR (Encargo de Complemento de Recursos).
 * Base: Lei 15.269/2025 (art. 13, §§ 19-20 da Lei 10.438/2002) e REN ANEEL 1.176/2026.
 *
 * ECR = Fator ECR × benefício tarifário bruto custeado pela CDE.
 * Na GD o benefício existe apenas sobre a energia COMPENSADA (injetada e depois abatida).
 * Energia consumida no instante da geração (simultaneidade) e energia que passa pela
 * bateria não são compensadas, logo não geram benefício nem ECR.
 *
 * Este arquivo não depende do navegador: pode ser testado com Node.
 */
(function (root) {
  'use strict';

  // kWh mínimos faturados no Grupo B (custo de disponibilidade, REN 1.000/2021)
  const CUSTO_DISPONIBILIDADE = { mono: 30, bi: 50, tri: 100 };

  // Percentual do Fio B pago pela GD II sobre a energia compensada (Lei 14.300/2022, art. 27)
  const FIO_B_GDII = { 2025: 45, 2026: 60, 2027: 75, 2028: 90 };

  const sum = (list, fn) => (list || []).reduce((acc, x) => acc + (fn(x) || 0), 0);
  const num = (v) => (Number.isFinite(+v) ? +v : 0);

  function dimensionamento(sistema) {
    const kWp = sum(sistema.modulos, (m) => num(m.qtd) * num(m.potenciaW)) / 1000;
    const kWca = sum(sistema.inversores, (i) => num(i.qtd) * num(i.potenciaKW));
    const bateriaKWh = sum(sistema.baterias, (b) => num(b.qtd) * num(b.capacidadeKWh));
    const bateriaKW = sum(sistema.baterias, (b) => num(b.qtd) * num(b.potenciaKW));
    // Energia utilizável: a do datasheet quando existe; senão, nominal × DoD
    const bateriaUtilKWh = sum(sistema.baterias, (b) => num(b.qtd) *
      (b.utilKWh != null ? num(b.utilKWh) : num(b.capacidadeKWh) * (b.dod != null ? num(b.dod) : 0.9)));
    const nModulos = sum(sistema.modulos, (m) => num(m.qtd));
    return { kWp, kWca, bateriaKWh, bateriaUtilKWh, bateriaKW, nModulos, razaoCCCA: kWca > 0 ? kWp / kWca : 0 };
  }

  /** Benefício bruto (R$/kWh compensado) e parcela que a GD já paga, por modalidade. */
  function tarifaGD(modalidade, t, anoFioB, gd1Pequena) {
    const scee = num(t.tarifaSCEE);
    const fioB = num(t.fioB);
    let pago = 0;
    let aplicaECR = true;
    if (modalidade === 'GD1') {
      pago = 0; // GD I: isenção integral de componentes não-energia até 2045
      aplicaECR = !!gd1Pequena; // só paga ECR em distribuidora < 700 GWh/ano
    } else if (modalidade === 'GD2') {
      pago = fioB * (num(t.pctFioB ?? FIO_B_GDII[anoFioB] ?? 100) / 100);
    } else if (modalidade === 'GD3') {
      pago = fioB + num(t.fioA) * (num(t.pctFioA) / 100) + num(t.tfseePD);
    }
    pago = Math.min(pago, scee);
    return { scee, pago, beneficio: Math.max(0, scee - pago), aplicaECR };
  }

  function calcular(input) {
    const { cliente, sistema, uso, tarifas } = input;
    const d = dimensionamento(sistema);

    const consumo = Math.max(0, num(cliente.consumoKWh));
    const geracao = d.kWp * num(uso.produtividade); // kWh/mês
    const simult = Math.min(1, Math.max(0, num(uso.simultaneidade) / 100));

    // 1) Autoconsumo instantâneo
    const autoconsumo = cliente.remoto ? 0 : Math.min(geracao * simult, consumo);
    const excedente = geracao - autoconsumo;
    let demandaRestante = consumo - autoconsumo;

    // 2) Bateria: carrega com o excedente e descarrega no consumo fora da geração
    const eta = Math.min(1, Math.max(0.01, num(uso.eficienciaBateria) / 100));
    const util = d.bateriaUtilKWh;
    const ciclos = num(uso.ciclosMes);
    const limitePotencia = d.bateriaKW * num(uso.horasDescarga) * ciclos; // kWh/mês pela potência
    let bateria = 0;
    if (!cliente.remoto && util > 0) {
      bateria = Math.min(util * ciclos * eta, limitePotencia || Infinity, excedente * eta, demandaRestante);
      bateria = Math.max(0, bateria);
    }
    const cargaBateria = bateria / eta;
    const perdasBateria = cargaBateria - bateria;
    demandaRestante -= bateria;

    // 3) Injeção na rede e compensação
    const injetada = Math.max(0, excedente - cargaBateria);
    const rede = demandaRestante; // kWh puxados da rede
    const grupoB = cliente.grupo === 'B';
    const minimo = grupoB ? CUSTO_DISPONIBILIDADE[cliente.ligacao] || 0 : 0;
    const compensavel = Math.max(0, rede - minimo);
    const compensada = Math.min(injetada, compensavel);
    const creditos = injetada - compensada; // sobra para o banco de créditos (60 meses)
    const faturadaCheia = rede - compensada; // kWh pagos pela tarifa cheia

    // 4) Tarifas, benefício e ECR
    const g = tarifaGD(cliente.modalidade, tarifas, num(tarifas.anoFioB), cliente.gd1Pequena);
    const cheia = num(tarifas.tarifaCheia);
    const fator = g.aplicaECR ? num(tarifas.fatorECR) / 100 : 0;
    const imp = Math.min(0.9, Math.max(0, num(tarifas.tributos) / 100));
    const brutoParaFatura = (v) => v / (1 - imp);

    const beneficioBruto = compensada * g.beneficio;
    const ecr = beneficioBruto * fator;
    const custoGD = compensada * g.pago; // Fio B etc. já cobrado da GD
    const minimoR = minimo * cheia;

    const faturaSemSolar = Math.max(consumo, minimo) * cheia;
    const faturaSemECR = Math.max(faturadaCheia * cheia + custoGD, minimoR);
    const faturaComECR = Math.max(faturadaCheia * cheia + custoGD + ecr, minimoR);

    const R = (v) => brutoParaFatura(v);
    return {
      dimensionamento: d,
      energia: {
        consumo, geracao, autoconsumo, bateria, perdasBateria, injetada, rede,
        compensada, creditos, faturadaCheia, minimo,
        pctCompensada: geracao > 0 ? compensada / geracao : 0,
        pctProtegida: geracao > 0 ? (autoconsumo + bateria) / geracao : 0,
        cobertura: consumo > 0 ? geracao / consumo : 0,
      },
      unitario: { scee: g.scee, pagoGD: g.pago, beneficio: g.beneficio, ecr: g.beneficio * fator, aplicaECR: g.aplicaECR, fator },
      reais: {
        beneficioBruto: R(beneficioBruto),
        ecr: R(ecr),
        ecrAno: R(ecr * 12),
        beneficioLiquido: R(beneficioBruto - ecr),
        custoGD: R(custoGD),
        faturaSemSolar: R(faturaSemSolar),
        faturaSemECR: R(faturaSemECR),
        faturaComECR: R(faturaComECR),
        economiaSemECR: R(faturaSemSolar - faturaSemECR),
        economiaComECR: R(faturaSemSolar - faturaComECR),
      },
      pctEconomiaComECR: faturaSemSolar > 0 ? (faturaSemSolar - faturaComECR) / faturaSemSolar : 0,
      pctEconomiaSemECR: faturaSemSolar > 0 ? (faturaSemSolar - faturaSemECR) / faturaSemSolar : 0,
    };
  }

  // ---------- Financiamento (tabela Price) ----------
  const pmtPrice = (pv, i, n) => (n <= 0 ? 0 : i > 0 ? pv * i / (1 - Math.pow(1 + i, -n)) : pv / n);
  // Taxa mensal que faz a parcela informada quitar o saldo (busca binária)
  function taxaImplicita(saldo, n, carencia, parcela) {
    if (!(parcela > 0) || !(saldo > 0) || parcela * n < saldo - 0.005) return null;
    let lo = 0, hi = 1;
    for (let k = 0; k < 200; k++) {
      const mid = (lo + hi) / 2;
      if (pmtPrice(saldo * Math.pow(1 + mid, carencia), mid, n) > parcela) hi = mid; else lo = mid;
    }
    return (lo + hi) / 2;
  }
  // f = { valor, entrada, parcelas, carencia, definir: 'juros' | 'parcela', jurosMes (%), parcela (R$) }
  function financiamento(f) {
    const valor = Math.max(0, +f.valor || 0);
    const entrada = Math.min(valor, Math.max(0, +f.entrada || 0));
    const saldo = valor - entrada;
    const n = Math.max(1, Math.round(+f.parcelas || 1));
    const carencia = Math.max(0, Math.round(+f.carencia || 0));
    let i, pmt, erro = null;
    if (f.definir === 'parcela') {
      pmt = Math.max(0, +f.parcela || 0);
      i = taxaImplicita(saldo, n, carencia, pmt);
      if (saldo > 0 && i === null) erro = pmt > 0 ? 'A soma das parcelas não cobre o saldo financiado.' : 'Informe o valor da parcela.';
    } else {
      i = Math.max(0, +f.jurosMes || 0) / 100;
      pmt = pmtPrice(saldo * Math.pow(1 + i, carencia), i, n);
    }
    if (saldo <= 0) { pmt = 0; i = i || 0; }
    const totalPago = entrada + pmt * n;
    return {
      valor, entrada, saldo, n, carencia, parcela: pmt, jurosMes: i,
      jurosAno: i === null ? null : Math.pow(1 + i, 12) - 1,
      totalPago, juros: totalPago - valor, erro,
    };
  }

  // Payback mês a mês. Sem financiamento, paga tudo no mês 0. Com financiamento, entrada no mês 0
  // e parcelas após a carência. A economia sobe com o reajuste e cai com a perda dos módulos, ano a ano.
  function payback({ investimento, economiaMes, reajustePct = 0, degradacaoPct = 0, anos = 25, fin = null }) {
    const inv = Math.max(0, +investimento || 0);
    const eco1 = Math.max(0, +economiaMes || 0);
    const meses = anos * 12;
    const pag0 = fin ? fin.entrada : inv;
    const parcelaDoMes = (m) => (fin && m > fin.carencia && m <= fin.carencia + fin.n ? fin.parcela : 0);
    let acum = -pag0, ultimoNeg = acum < 0 ? 0 : null, cruz = null;
    const fluxo = [];
    let ecoAno = 0, pagAno = 0, ecoTotal = 0, pagTotal = pag0;
    for (let m = 1; m <= meses; m++) {
      const y = Math.ceil(m / 12);
      const eco = eco1 * Math.pow(1 + reajustePct / 100, y - 1) * Math.pow(1 - degradacaoPct / 100, y - 1);
      const pag = parcelaDoMes(m);
      const antes = acum;
      acum += eco - pag;
      ecoAno += eco; pagAno += pag; ecoTotal += eco; pagTotal += pag;
      if (acum < 0) { ultimoNeg = m; cruz = null; }
      else if (antes < 0 && cruz === null) cruz = (m - 1) + (-antes) / (eco - pag); // fração do mês
      if (m % 12 === 0) { fluxo.push({ ano: y, economia: ecoAno, pagamentos: pagAno, acumulado: acum }); ecoAno = pagAno = 0; }
    }
    let mesesPayback;
    if (ultimoNeg === null) mesesPayback = 0; // nunca fica no negativo
    else if (ultimoNeg === meses) mesesPayback = null; // não se paga no horizonte
    else mesesPayback = cruz;
    return {
      investimento: inv,
      simplesAnos: inv > 0 && eco1 > 0 ? inv / (eco1 * 12) : null,
      anos: inv > 0 && mesesPayback !== null ? mesesPayback / 12 : null,
      fluxo, economiaTotal: ecoTotal, pagoTotal: pagTotal, saldo: ecoTotal - pagTotal,
      retornoX: pagTotal > 0 ? ecoTotal / pagTotal : null,
    };
  }

  const api = { calcular, dimensionamento, tarifaGD, payback, financiamento, pmtPrice, CUSTO_DISPONIBILIDADE, FIO_B_GDII };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.ECR = api;
})(typeof window !== 'undefined' ? window : globalThis);
