/* Interface da Calculadora ECR. Estado salvo no aparelho (localStorage). */
(function () {
  'use strict';

  const CHAVE = 'calc-ecr-v1';
  const $ = (id) => document.getElementById(id);

  // Tarifas de exemplo (sem tributos). Cemig B1 REH 3.589/2026 para o Grupo B.
  // Valores do Grupo A e de Fio A/TFSEE são ilustrativos: o representante deve ajustar.
  const TARIFA_EXEMPLO = {
    B: { distribuidora: 'Exemplo: Cemig B1 (REH 3.589/2026)', tarifaCheia: 0.90329, tarifaSCEE: 0.62352, fioB: 0.26819,
         anoFioB: 2027, pctFioB: 75, fioA: 0.05, pctFioA: 40, tfseePD: 0.01, fatorECR: 52.4, tributos: 0 },
    A: { distribuidora: 'Exemplo ilustrativo Grupo A (verde, fora ponta)', tarifaCheia: 0.55, tarifaSCEE: 0.2, fioB: 0,
         anoFioB: 2027, pctFioB: 75, fioA: 0.03, pctFioA: 40, tfseePD: 0.005, fatorECR: 52.4, tributos: 0 },
  };
  const CAMPOS_TARIFA = Object.keys(TARIFA_EXEMPLO.B);

  const PADRAO = {
    cliente: { nome: '', cidade: '', uf: 'SC', grupo: 'B', classe: 'residencial', ligacao: 'bi', consumoKWh: 500, modalidade: 'GD2', gd1Pequena: false, remoto: false },
    sistema: {
      modulos: [{ qtd: 8, potenciaW: 585 }],
      inversores: [{ qtd: 1, potenciaKW: 4 }],
      baterias: [],
    },
    uso: { simultaneidade: 30, produtividade: 115, eficienciaBateria: 90, ciclosMes: 30, horasDescarga: 4 },
    investimento: { valor: 0, reajuste: 6, degradacao: 0.5, modo: 'vista', entrada: 0, parcelas: 60, carencia: 0, definir: 'juros', jurosMes: 1.5, parcela: 0 },
    tarifas: {}, // por "grupo-classe"
  };

  const CATALOGO = window.CATALOGO_BATERIAS || [];
  const modeloBateria = (id) => CATALOGO.find((m) => m.id === id);
  let estado = carregar();

  function carregar() {
    try {
      const s = JSON.parse(localStorage.getItem(CHAVE));
      if (s && s.cliente) {
        const e = Object.assign(structuredClone(PADRAO), s);
        e.investimento = Object.assign(structuredClone(PADRAO.investimento), s.investimento || {});
        // Baterias antigas (digitadas à mão) são descartadas: agora só modelos do catálogo
        e.sistema.baterias = (e.sistema.baterias || []).filter((b) => modeloBateria(b.modelo));
        return e;
      }
    } catch (_) { /* estado inválido: usa padrão */ }
    return structuredClone(PADRAO);
  }
  const salvar = () => { try { localStorage.setItem(CHAVE, JSON.stringify(estado)); } catch (_) {} };

  const chaveTarifa = () => `${estado.cliente.grupo}-${estado.cliente.classe}`;
  function tarifasAtuais() {
    const k = chaveTarifa();
    if (!estado.tarifas[k]) estado.tarifas[k] = { ...TARIFA_EXEMPLO[estado.cliente.grupo], exemplo: true };
    return estado.tarifas[k];
  }

  // ---------- Formatação ----------
  const brl = (v) => (v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 });
  const brl2 = (v) => (v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: 2, maximumFractionDigits: 5 });
  const brlC = (v) => (v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const kwh = (v) => `${Math.round(v || 0).toLocaleString('pt-BR')} kWh`;
  const pct = (v) => `${Math.round((v || 0) * 100)}%`;
  const num0 = (v) => (Number.isFinite(+v) ? +v : 0);
  const n1 = (v) => (v || 0).toLocaleString('pt-BR', { maximumFractionDigits: 2 });

  // ---------- Listas de equipamentos ----------
  const LISTAS = {
    modulos: { el: 'listaModulos', tpl: 'tplModulo', novo: { qtd: 1, potenciaW: 585 } },
    inversores: { el: 'listaInversores', tpl: 'tplInversor', novo: { qtd: 1, potenciaKW: 5 } },
    baterias: { el: 'listaBaterias', tpl: 'tplBateria', novo: { qtd: 1, modelo: (CATALOGO[1] || CATALOGO[0] || {}).id } },
  };

  function desenharLista(nome) {
    const cfg = LISTAS[nome];
    const box = $(cfg.el);
    box.innerHTML = '';
    estado.sistema[nome].forEach((item, idx) => {
      const node = $(cfg.tpl).content.firstElementChild.cloneNode(true);
      node.querySelectorAll('input[data-k]').forEach((inp) => {
        inp.value = item[inp.dataset.k];
        inp.addEventListener('input', () => { item[inp.dataset.k] = parseFloat(inp.value) || 0; atualizar(); });
      });
      if (nome === 'baterias') montarBateria(node, item);
      node.querySelector('.rem').addEventListener('click', () => {
        estado.sistema[nome].splice(idx, 1);
        desenharLista(nome); atualizar();
      });
      box.appendChild(node);
    });
    if (!estado.sistema[nome].length) {
      box.innerHTML = `<p class="hint">${nome === 'baterias' ? 'Sem baterias.' : 'Nenhum item.'}</p>`;
    }
  }

  // Bateria/BESS: só seleção de modelo (do catálogo) e quantidade, nada digitado
  function montarBateria(node, item) {
    const selModelo = node.querySelector('.modelo');
    const selQtd = node.querySelector('.qtd-sel');
    const grupos = {};
    CATALOGO.forEach((m) => (grupos[m.tipo] = grupos[m.tipo] || []).push(m));
    selModelo.innerHTML = Object.entries(grupos).map(([tipo, ms]) =>
      `<optgroup label="${tipo === 'BESS' ? 'BESS' : 'Baterias'}">` +
      ms.map((m) => `<option value="${m.id}">${m.nome} · ${n1(m.energiaUtilKWh)} kWh</option>`).join('') + '</optgroup>').join('');
    const preencherQtd = () => {
      const m = modeloBateria(item.modelo);
      item.qtd = Math.min(Math.max(1, item.qtd || 1), m.maxQtd);
      selQtd.innerHTML = Array.from({ length: m.maxQtd }, (_, i) => `<option value="${i + 1}">${i + 1}</option>`).join('');
      selQtd.value = item.qtd;
      node.querySelector('.spec').textContent =
        `${m.obs}. Total: ${n1(m.energiaUtilKWh * item.qtd)} kWh úteis · ${n1(m.potenciaKW * item.qtd)} kW.`;
    };
    selModelo.value = item.modelo;
    preencherQtd();
    selModelo.addEventListener('change', () => { item.modelo = selModelo.value; preencherQtd(); atualizar(); });
    selQtd.addEventListener('change', () => { item.qtd = +selQtd.value; preencherQtd(); atualizar(); });
  }

  // Converte as baterias escolhidas para o formato do motor de cálculo
  function bateriasParaCalculo(lista) {
    return (lista || []).map((b) => {
      const m = modeloBateria(b.modelo);
      return m ? { qtd: b.qtd, capacidadeKWh: m.energiaNominalKWh, utilKWh: m.energiaUtilKWh, potenciaKW: m.potenciaKW } : null;
    }).filter(Boolean);
  }
  function descreverBaterias(lista) {
    return (lista || []).map((b) => { const m = modeloBateria(b.modelo); return m ? `${b.qtd}× ${m.nome}` : null; })
      .filter(Boolean).join(' + ');
  }

  document.querySelectorAll('[data-add]').forEach((b) => b.addEventListener('click', () => {
    const nome = b.dataset.add;
    estado.sistema[nome].push({ ...LISTAS[nome].novo });
    desenharLista(nome); atualizar();
  }));

  // ---------- Ligações de campos simples ----------
  function ligar(id, alvo, prop, tipo = 'num') {
    const el = $(id);
    const obj = () => (typeof alvo === 'function' ? alvo() : alvo);
    const ler = () => (tipo === 'bool' ? el.checked : tipo === 'txt' ? el.value : parseFloat(el.value) || 0);
    el.addEventListener(tipo === 'num' || tipo === 'txt' ? 'input' : 'change', () => {
      obj()[prop] = ler();
      if (alvo === tarifasAtuais) obj().exemplo = false;
      atualizar();
    });
  }

  ligar('nome', () => estado.cliente, 'nome', 'txt');
  ligar('cidade', () => estado.cliente, 'cidade', 'txt');
  ligar('uf', () => estado.cliente, 'uf', 'txt');
  ligar('consumo', () => estado.cliente, 'consumoKWh');
  ligar('gd1Pequena', () => estado.cliente, 'gd1Pequena', 'bool');
  ligar('remoto', () => estado.cliente, 'remoto', 'bool');
  ['produtividade', 'eficienciaBateria', 'ciclosMes', 'horasDescarga'].forEach((k) => ligar(k, () => estado.uso, k));
  ligar('investimento', () => estado.investimento, 'valor');
  ['reajuste', 'degradacao', 'entrada', 'parcelas', 'carencia', 'jurosMes'].forEach((k) => ligar(k, () => estado.investimento, k));
  ligar('parcelaFixa', () => estado.investimento, 'parcela');
  $('atalhosParcelas').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    estado.investimento.parcelas = +b.dataset.n; $('parcelas').value = b.dataset.n; atualizar();
  });
  ['tarifaCheia', 'tarifaSCEE', 'fioB', 'pctFioB', 'fioA', 'pctFioA', 'tfseePD', 'fatorECR', 'tributos'].forEach((k) => ligar(k, tarifasAtuais, k));
  ligar('distribuidora', tarifasAtuais, 'distribuidora', 'txt');

  // Alternadores e cartões (radios): grupo, classe, ligação e modalidade
  document.querySelectorAll('input[type=radio][name]').forEach((r) => r.addEventListener('change', () => {
    if (!r.checked) return;
    (r.name === 'modo' || r.name === 'definir' ? estado.investimento : estado.cliente)[r.name] = r.value;
    if (r.name === 'grupo' || r.name === 'classe') preencher();
    atualizar();
  }));
  const marcar = (name, v) => { const el = document.querySelector(`input[type=radio][name="${name}"][value="${v}"]`); if (el) el.checked = true; };
  $('anoFioB').addEventListener('change', (e) => {
    const t = tarifasAtuais();
    t.anoFioB = +e.target.value;
    t.pctFioB = ECR.FIO_B_GDII[t.anoFioB];
    $('pctFioB').value = t.pctFioB;
    atualizar();
  });


  const slider = $('simultaneidade');
  slider.addEventListener('input', () => { estado.uso.simultaneidade = +slider.value; atualizar(); });
  $('atalhosSimult').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    estado.uso.simultaneidade = +b.dataset.s; slider.value = b.dataset.s; atualizar();
  });

  $('btnRestaurar').addEventListener('click', () => {
    estado.tarifas[chaveTarifa()] = { ...TARIFA_EXEMPLO[estado.cliente.grupo], exemplo: true };
    preencher(); atualizar(); toast('Tarifas de exemplo restauradas');
  });

  // ---------- Preencher formulário a partir do estado ----------
  function preencher() {
    const c = estado.cliente;
    ['grupo', 'classe', 'ligacao', 'modalidade'].forEach((k) => marcar(k, c[k]));
    $('nome').value = c.nome || '';
    $('cidade').value = c.cidade || '';
    $('uf').value = c.uf ?? 'SC';
    $('consumo').value = c.consumoKWh;
    $('gd1Pequena').checked = !!c.gd1Pequena;
    $('remoto').checked = !!c.remoto;
    Object.entries(estado.uso).forEach(([k, v]) => { if ($(k)) $(k).value = v; });
    $('investimento').value = estado.investimento.valor || '';
    $('reajuste').value = estado.investimento.reajuste;
    $('degradacao').value = estado.investimento.degradacao;
    const iv = estado.investimento;
    $('entrada').value = iv.entrada || '';
    $('parcelas').value = iv.parcelas;
    $('carencia').value = iv.carencia;
    $('jurosMes').value = iv.jurosMes;
    $('parcelaFixa').value = iv.parcela || '';
    marcar('modo', iv.modo); marcar('definir', iv.definir);
    const t = tarifasAtuais();
    CAMPOS_TARIFA.forEach((k) => { if ($(k)) $(k).value = t[k]; });
    Object.keys(LISTAS).forEach(desenharLista);
  }

  // ---------- Cálculo e saída ----------
  let ultimo = null;

  function entrada(over = {}) {
    return {
      cliente: estado.cliente,
      sistema: (() => {
        const sis = over.sistema || estado.sistema;
        return { ...sis, baterias: bateriasParaCalculo(sis.baterias) };
      })(),
      uso: { ...estado.uso, ...(over.uso || {}) },
      tarifas: tarifasAtuais(),
    };
  }

  function linhas(tbl, cab, rows) {
    tbl.innerHTML = `<thead><tr><th>${cab[0]}</th><th>${cab[1]}</th></tr></thead>` + rows
      .filter(Boolean)
      .map(([a, b, cls]) => `<tr class="${cls || ''}"><td>${a}</td><td>${b}</td></tr>`).join('');
  }

  function atualizar() {
    const c = estado.cliente;
    document.querySelectorAll('.so-b').forEach((el) => (el.hidden = c.grupo !== 'B'));
    document.querySelectorAll('.so-gd1').forEach((el) => (el.hidden = c.modalidade !== 'GD1'));
    document.querySelectorAll('.so-gd3').forEach((el) => (el.hidden = c.modalidade !== 'GD3'));
    $('simultVal').textContent = c.remoto ? '0% (remoto)' : `${estado.uso.simultaneidade}%`;
    slider.disabled = !!c.remoto;
    document.querySelectorAll('#atalhosSimult button').forEach((b) => b.classList.toggle('ativo', +b.dataset.s === estado.uso.simultaneidade));

    const t = tarifasAtuais();
    $('avisoTarifa').hidden = !t.exemplo;

    const r = ECR.calcular(entrada());
    ultimo = r;
    const d = r.dimensionamento, e = r.energia, R = r.reais, u = r.unitario;

    // Resultado principal
    const local = !(c.cidade || '').trim() ? '' : [c.cidade, c.uf].map((x) => (x || '').trim()).filter(Boolean).join('/');
    const idCli = [c.nome, local].map((x) => (x || '').trim()).filter(Boolean).join(' · ');
    $('rCliente').textContent = idCli ? `ECR estimado · ${idCli}` : 'ECR estimado';
    const nomes = { GD1: 'GD I', GD2: 'GD II', GD3: 'GD III' };
    $('rEcr').innerHTML = `${brl(R.ecr)}<span>/mês</span>`;
    $('verFator').textContent = `Fator ECR ${n1(num0(t.fatorECR))}%${num0(t.fatorECR) === 52.4 ? ' · prévia' : ''}`;
    $('rEcrAno').innerHTML = u.aplicaECR ? `<b>${brl(R.ecrAno)}</b> por ano · ${kwh(e.compensada)} compensados/mês` : 'GD I em distribuidora com mercado ≥ 700 GWh/ano não paga ECR';
    $('rEconomia').textContent = `${brl(R.economiaComECR)}/mês`;
    $('rEconomiaPct').textContent = `${pct(r.pctEconomiaComECR)} da conta · sem ECR ${pct(r.pctEconomiaSemECR)}`;
    $('rConta').textContent = `${brl(R.faturaComECR)}/mês`;
    $('rContaSem').textContent = `sem solar: ${brl(R.faturaSemSolar)}`;
    $('mEcr').textContent = brl(R.ecr);
    $('mEconomia').textContent = brl(R.economiaComECR);

    const pesoECR = R.faturaSemSolar > 0 ? R.ecr / R.faturaSemSolar : 0;
    const chip = (tipo, html) => `<div class="chip ${tipo}"><span class="dot"></span><p>${html}</p></div>`;
    $('statusChips').innerHTML = [
      !u.aplicaECR ? chip('ok', '<b>Isento de ECR</b> nesta modalidade.')
        : chip(pesoECR > 0.05 ? 'warn' : 'ok', `ECR equivale a <b>${pct(pesoECR)}</b> da conta original sem solar.`),
      chip('info', `${nomes[c.modalidade]} · Grupo ${c.grupo} ${c.classe} · ${t.exemplo ? 'tarifa de exemplo' : esc(t.distribuidora || 'tarifa própria')}`),
    ].join('');

    // Resumo do sistema
    const tags = [
      `${n1(d.kWp)} kWp`, `${d.nModulos} módulos`, `${n1(d.kWca)} kW inversor`,
      d.bateriaKWh ? `${n1(d.bateriaUtilKWh)} kWh úteis / ${n1(d.bateriaKW)} kW armazenamento` : null,
      `~${kwh(e.geracao)}/mês`, `cobre ${pct(e.cobertura)} do consumo`,
    ].filter(Boolean).map((x) => `<li>${x}</li>`);
    if (d.kWca && (d.razaoCCCA > 1.35 || d.razaoCCCA < 0.8)) {
      tags.push(`<li class="alerta">Razão CC/CA ${n1(d.razaoCCCA)}: confira</li>`);
    }
    $('resumoSistema').innerHTML = tags.join('');

    // Destino da energia gerada
    const G = e.geracao || 1;
    $('distEnergia').innerHTML = [
      ['Autoconsumo instantâneo', e.autoconsumo, 'var(--c-auto)', 'sem ECR'],
      ['Via bateria', e.bateria + e.perdasBateria, 'var(--c-bat)', 'sem ECR' + (e.perdasBateria > 0.5 ? ` · ${kwh(e.perdasBateria)} de perdas` : '')],
      ['Compensada na fatura', e.compensada, 'var(--c-comp)', 'base do ECR'],
      ['Sobra de créditos', e.creditos, 'var(--c-cred)', 'banco de créditos (60 meses)'],
    ].map(([nm, v, cor, obs]) => `<div class="rk" style="--c:${cor}"><span class="sw"></span><span class="nm">${nm}</span>` +
      `<span class="tr"><i style="width:${Math.min(100, (v / G) * 100)}%"></i></span><span class="pc">${pct(v / G)}</span>` +
      `<span class="mt">${kwh(v)}/mês · ${obs}</span></div>`).join('');

    linhas($('tabelaEnergia'), ['Energia', 'kWh/mês'], [
      ['Consumo', kwh(e.consumo)],
      ['Geração estimada', kwh(e.geracao)],
      ['Autoconsumo instantâneo', kwh(e.autoconsumo)],
      d.bateriaKWh ? ['Fornecida pela bateria', kwh(e.bateria)] : null,
      ['Injetada na rede', kwh(e.injetada)],
      ['Compensada (base do ECR)', kwh(e.compensada), 'ecr'],
      e.creditos > 0.5 ? ['Créditos excedentes', kwh(e.creditos)] : null,
      e.minimo ? ['Mínimo faturável (disponibilidade)', kwh(e.minimo)] : null,
    ]);

    linhas($('tabelaReais'), ['Fatura', 'R$/mês'], [
      ['Conta sem solar', brl(R.faturaSemSolar)],
      ['Conta com solar, sem ECR', brl(R.faturaSemECR)],
      ['Benefício bruto (CDE)', brl(R.beneficioBruto)],
      [`ECR (${n1(u.fator * 100)}% do benefício)`, brl(R.ecr), 'ecr'],
      ['Conta com solar e ECR', brl(R.faturaComECR), 'forte'],
      ['Economia mensal com ECR', brl(R.economiaComECR), 'forte'],
    ]);

    $('notaUnitario').innerHTML = `Por kWh compensado: benefício bruto ${brl2(u.beneficio)} ` +
      `(SCEE ${brl2(u.scee)} − pago pela GD ${brl2(u.pagoGD)}) → ECR ${brl2(u.ecr)}.`;

    ultimoPb = mostrarPayback(r);
    $('memoria').innerHTML = memoria(r, t);
    comparativo(r);
    salvar();
  }

  // ---------- Payback ----------
  let ultimoPb = null;
  const anosTxt = (a) => {
    const total = Math.round(a * 12), y = Math.floor(total / 12), m = total % 12;
    return [y ? `${y} ${y === 1 ? 'ano' : 'anos'}` : '', m ? `${m} ${m === 1 ? 'mês' : 'meses'}` : ''].filter(Boolean).join(' e ') || 'menos de 1 mês';
  };
  const financiado = () => estado.investimento.modo === 'financiado';
  let ultimoFin = null;
  function calcFin() {
    const i = estado.investimento;
    return ECR.financiamento({ valor: i.valor, entrada: i.entrada, parcelas: i.parcelas, carencia: i.carencia, definir: i.definir, jurosMes: i.jurosMes, parcela: i.parcela });
  }
  function calcPayback(economiaMes, fin) {
    const i = estado.investimento;
    return ECR.payback({ investimento: i.valor, economiaMes, reajustePct: num0(i.reajuste), degradacaoPct: num0(i.degradacao), fin: fin || null });
  }
  const pctTxt = (v, casas = 2) => `${(v * 100).toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas })}%`;
  const anosCurto = (a) => n1(Math.round(a * 10) / 10);

  // Painel do financiamento: saldo, taxa equivalente e resumo
  function mostrarFin() {
    const iv = estado.investimento;
    const fin = financiado();
    $('blocoFin').hidden = !fin;
    document.querySelectorAll('.so-juros').forEach((el) => (el.hidden = iv.definir !== 'juros'));
    document.querySelectorAll('.so-parcela').forEach((el) => (el.hidden = iv.definir !== 'parcela'));
    document.querySelectorAll('#atalhosParcelas button').forEach((b) => b.classList.toggle('ativo', +b.dataset.n === Math.round(num0(iv.parcelas))));
    if (!fin) return null;
    const f = calcFin();
    $('saldoFin').textContent = brl(f.saldo);
    $('entradaPct').textContent = f.valor > 0 ? `${pct(f.entrada / f.valor)} do total` : '';
    $('jurosAno').textContent = iv.definir === 'juros' && f.jurosAno !== null ? `equivale a ${pctTxt(f.jurosAno)} a.a.` : '';
    const box = (k, v) => `<div><span class="k">${k}</span><span class="v">${v}</span></div>`;
    if (!(f.valor > 0)) { $('finResumo').innerHTML = ''; return null; }
    if (f.erro) { $('finResumo').innerHTML = `<div class="erro">${f.erro}</div>`; return null; }
    $('finResumo').innerHTML =
      box(iv.definir === 'parcela' ? 'Juros implícitos' : 'Parcela fixa', iv.definir === 'parcela'
        ? `${pctTxt(f.jurosMes)} a.m.` : `${f.n}× ${brlC(f.parcela)}`) +
      box('Total pago', brl(f.totalPago)) +
      box('Juros no período', brl(Math.max(0, f.juros)));
    return f;
  }

  function mostrarPayback(r) {
    const iv = estado.investimento;
    const tem = num0(iv.valor) > 0;
    ultimoFin = mostrarFin();
    const fin = financiado() ? ultimoFin : null;
    const finInvalido = financiado() && !ultimoFin;
    const pb = tem && !finInvalido ? calcPayback(r.reais.economiaComECR, fin) : null;
    $('graficoPayback').hidden = $('pbStats').hidden = !pb;
    $('pbFin').hidden = !(pb && fin);
    $('mPaybackBox').hidden = !(pb && pb.anos !== null);
    $('pbModo').textContent = !tem ? '' : fin ? `Financiado em ${fin.n}x${fin.entrada ? ` com entrada de ${brl(fin.entrada)}` : ', sem entrada'}` : 'Pagamento à vista';
    const big = $('rPayback');
    if (!pb) {
      big.textContent = '—'; big.className = 'pb-big vazio';
      $('rPaybackObs').textContent = !tem ? 'Informe o investimento total para calcular o retorno.' : 'Complete os dados do financiamento.';
      return null;
    }
    if (fin) {
      const saldoMes = r.reais.economiaComECR - fin.parcela;
      $('rParcela').textContent = brlC(fin.parcela);
      $('rParcelaN').textContent = `${fin.n}x${fin.carencia ? ` · 1ª após ${fin.carencia} ${fin.carencia === 1 ? 'mês' : 'meses'}` : ''}`;
      $('rSaldoMes').textContent = `${saldoMes >= 0 ? '+' : '−'}${brl(Math.abs(saldoMes))}/mês`;
      $('rSaldoMes').className = 'v ' + (saldoMes >= 0 ? 'pos' : 'neg');
      $('rSaldoMesObs').textContent = saldoMes >= 0 ? 'a economia paga a parcela e sobra' : `a economia cobre ${pct(r.reais.economiaComECR / fin.parcela)} da parcela`;
    }
    const obs = [];
    if (pb.anos === null) {
      big.innerHTML = '&gt; 25<small>anos</small>'; big.className = 'pb-big ruim';
      obs.push('A economia não cobre o investimento em 25 anos.');
    } else if (pb.anos === 0) {
      big.innerHTML = 'Imediato'; big.className = 'pb-big';
      obs.push('Sem entrada e com a economia maior que a parcela, o cliente fica no positivo desde o primeiro mês.');
    } else {
      big.innerHTML = `${anosCurto(pb.anos)}<small>anos</small>`;
      big.className = 'pb-big' + (pb.anos > 8 ? ' ruim' : '');
      obs.push(`Retorno em <b>${anosTxt(pb.anos)}</b>, com reajuste de ${n1(num0(iv.reajuste))}% a.a. na tarifa.`);
      if (fin) {
        const vista = calcPayback(r.reais.economiaComECR, null);
        if (vista.anos !== null) obs.push(`À vista seria ${anosTxt(vista.anos)}.`);
      } else {
        const semECR = calcPayback(r.reais.economiaSemECR, null);
        const dif = semECR.anos !== null ? pb.anos - semECR.anos : 0;
        if (dif * 12 >= 1) obs.push(`O ECR alonga o payback em ${anosTxt(dif)}.`);
      }
    }
    $('rPaybackObs').innerHTML = obs.join(' ');
    $('mPayback').textContent = pb.anos === null ? '> 25 anos' : pb.anos === 0 ? 'Imediato' : `${anosCurto(pb.anos)} anos`;
    $('rEco25').textContent = brl(pb.economiaTotal);
    $('rRetorno').textContent = brl(pb.saldo);
    $('rRetorno').className = 'v ' + (pb.saldo >= 0 ? 'pos' : 'neg');
    $('rRetornoX').textContent = `economia ÷ total pago = ${n1(Math.round(pb.retornoX * 10) / 10)}×`;
    $('graficoPayback').innerHTML = graficoPayback(pb, fin);
    return pb;
  }
  // Saldo acumulado ano a ano (investimento negativo no início)
  function graficoPayback(pb, fin) {
    const W = 320, H = 120, top = 8, base = 16, n = pb.fluxo.length;
    const vals = pb.fluxo.map((f) => f.acumulado);
    const max = Math.max(0, ...vals), min = Math.min(fin ? -fin.entrada : -pb.investimento, ...vals);
    const esc = (H - top - base) / ((max - min) || 1);
    const y0 = top + max * esc, bw = W / n;
    const barras = vals.map((v, i) => {
      const h = Math.max(1, Math.abs(v) * esc), y = v >= 0 ? y0 - h : y0;
      return `<rect class="${v >= 0 ? 'pos' : 'neg'}" x="${(i * bw + 1).toFixed(1)}" y="${y.toFixed(1)}" width="${(bw - 2).toFixed(1)}" height="${h.toFixed(1)}" rx="1.5"/>`;
    }).join('');
    let marca = '';
    if (pb.anos !== null) {
      const x = (pb.anos / n) * W;
      marca = `<line class="marca" x1="${x.toFixed(1)}" x2="${x.toFixed(1)}" y1="${top}" y2="${H - base}"/>` +
        `<text class="marca-t" x="${Math.min(x + 4, W - 70).toFixed(1)}" y="${top + 9}">payback</text>`;
    }
    const rot = [1, 5, 10, 15, 20, 25].filter((a) => a <= n)
      .map((a) => `<text x="${((a - 0.5) * bw).toFixed(1)}" y="${H - 3}" text-anchor="middle">${a}</text>`).join('');
    return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Saldo acumulado do investimento ao longo de ${n} anos">` +
      `<line class="eixo" x1="0" x2="${W}" y1="${y0.toFixed(1)}" y2="${y0.toFixed(1)}"/>${barras}${marca}${rot}</svg>`;
  }

  // Memória de cálculo em texto (copiável)
  function memoria(r, t) {
    const e = r.energia, R = r.reais, u = r.unitario, c = estado.cliente;
    const k = (txt) => `<span class="c">${txt}</span>`;
    const L = [
      k('# Energia (kWh/mês)'),
      `Geração        = ${n1(r.dimensionamento.kWp)} kWp × ${n1(estado.uso.produtividade)} = ${kwh(e.geracao)}`,
      `Autoconsumo    = mín(geração × ${c.remoto ? 0 : estado.uso.simultaneidade}%, consumo) = ${kwh(e.autoconsumo)}`,
      r.dimensionamento.bateriaKWh ? `Bateria        = ${kwh(e.bateria)} entregues (${kwh(e.perdasBateria)} de perdas)` : null,
      `Injetada       = ${kwh(e.injetada)}`,
      `Compensada     = ${kwh(e.compensada)}  ${k('← base do ECR')}`,
      '',
      k('# Benefício por kWh compensado (R$)'),
      `Tarifa SCEE    = ${brl2(u.scee)}`,
      `Pago pela GD   = ${brl2(u.pagoGD)}`,
      `Benefício CDE  = ${brl2(u.beneficio)}`,
      `ECR/kWh        = ${brl2(u.beneficio)} × ${n1(u.fator * 100)}% = ${brl2(u.ecr)}`,
      '',
      k('# Fatura (R$/mês' + (num0(t.tributos) ? `, com ${n1(num0(t.tributos))}% de tributos` : ', sem tributos') + ')'),
      `ECR            = ${kwh(e.compensada)} × ${brl2(u.ecr)} = ${brl(R.ecr)}`,
      `Conta sem solar ${brl(R.faturaSemSolar)} → com solar e ECR ${brl(R.faturaComECR)}`,
      `Economia       = ${brl(R.economiaComECR)} (${pct(r.pctEconomiaComECR)})`,
      ultimoPb ? '' : null,
      ultimoPb ? k(`# Payback (reajuste ${n1(num0(estado.investimento.reajuste))}% a.a., perda dos módulos ${n1(num0(estado.investimento.degradacao))}% a.a.)`) : null,
      ultimoPb ? `Investimento   = ${brl(ultimoPb.investimento)}` : null,
      ...(ultimoPb && financiado() && ultimoFin ? [
        `Entrada        = ${brl(ultimoFin.entrada)} · saldo financiado ${brl(ultimoFin.saldo)}`,
        `Parcela (Price) = ${ultimoFin.n}× ${brlC(ultimoFin.parcela)} a ${pctTxt(ultimoFin.jurosMes)} a.m.${ultimoFin.carencia ? `, carência ${ultimoFin.carencia} meses` : ''}`,
        `Total pago     = ${brl(ultimoFin.totalPago)} (juros ${brl(Math.max(0, ultimoFin.juros))})`,
        `Economia − parcela = ${brl(R.economiaComECR - ultimoFin.parcela)}/mês no 1º ano`,
      ] : ultimoPb ? [`Payback simples = ${brl(ultimoPb.investimento)} ÷ ${brl(R.economiaComECR * 12)}/ano = ${anosCurto(ultimoPb.simplesAnos)} anos`] : []),
      ultimoPb ? `Payback        = ${ultimoPb.anos === null ? 'acima de 25 anos' : ultimoPb.anos === 0 ? 'imediato' : anosTxt(ultimoPb.anos)} (com reajuste)` : null,
      ultimoPb ? `Economia 25 anos = ${brl(ultimoPb.economiaTotal)} · ganho líquido ${brl(ultimoPb.saldo)}` : null,
    ];
    return L.filter((l) => l !== null).join('\n');
  }
  const esc = (x) => String(x).replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));

  function comparativo(r) {
    const box = $('comparativo');
    if (!r.unitario.aplicaECR || estado.cliente.remoto) {
      box.innerHTML = estado.cliente.remoto
        ? '<div class="chip warn"><span class="dot"></span><p>No autoconsumo remoto toda a geração é compensada, então todo o benefício fica sujeito ao ECR. Bateria e simultaneidade não ajudam aqui.</p></div>'
        : '';
      return;
    }
    const msgs = [];
    const d = r.dimensionamento;
    if (d.bateriaKWh > 0) {
      const sem = ECR.calcular(entrada({ sistema: { ...estado.sistema, baterias: [] } }));
      const evita = sem.reais.ecr - r.reais.ecr;
      msgs.push(`As baterias evitam <b>${brl(evita)}/mês</b> de ECR (${brl(evita * 12)} por ano) e aumentam a economia em <b>${brl(r.reais.economiaComECR - sem.reais.economiaComECR)}/mês</b>.`);
    } else {
      // Sugestão: o menor item do catálogo que já mostra ganho relevante
      const grande = estado.cliente.grupo === 'A' || estado.cliente.consumoKWh > 5000;
      const sug = grande ? (CATALOGO.find((m) => m.tipo === 'BESS') || CATALOGO[0]) : (modeloBateria('SBW200-CB115') || CATALOGO[0]);
      if (sug) {
        const com = ECR.calcular(entrada({ sistema: { ...estado.sistema, baterias: [{ modelo: sug.id, qtd: 1 }] } }));
        const evita = r.reais.ecr - com.reais.ecr;
        if (evita > 1) msgs.push(`Com 1× ${sug.nome} (${n1(sug.energiaUtilKWh)} kWh), o ECR cairia <b>${brl(evita)}/mês</b> (${brl(evita * 12)} por ano).`);
      }
    }
    const s = estado.uso.simultaneidade;
    if (s <= 80) {
      const mais = ECR.calcular(entrada({ uso: { simultaneidade: s + 20 } }));
      const dif = r.reais.ecr - mais.reais.ecr;
      if (dif > 1) msgs.push(`Deslocar consumo para o dia (simultaneidade ${s}% → ${s + 20}%) reduz o ECR em <b>${brl(dif)}/mês</b>.`);
    }
    box.innerHTML = msgs.map((m) => `<div class="chip ok"><span class="dot"></span><p>${m}</p></div>`).join('');
  }

  // ---------- Compartilhar resumo ----------
  $('btnCompartilhar').addEventListener('click', async () => {
    if (!ultimo) return;
    const r = ultimo, d = r.dimensionamento, e = r.energia, R = r.reais, c = estado.cliente;
    const nomes = { GD1: 'GD I', GD2: 'GD II', GD3: 'GD III' };
    const texto = [
      '*Simulação de ECR – Energia Solar*',
      [c.nome, (c.cidade || '').trim() ? [c.cidade, c.uf].filter(Boolean).join('/') : ''].map((x) => (x || '').trim()).filter(Boolean).join(' · ') || null,
      `Perfil: Grupo ${c.grupo}, ${c.classe}, ${nomes[c.modalidade]}${c.remoto ? ', autoconsumo remoto' : ''}`,
      `Consumo: ${kwh(e.consumo)}/mês`,
      `Sistema: ${n1(d.kWp)} kWp (${d.nModulos} módulos), inversor ${n1(d.kWca)} kW${d.bateriaKWh ? `, armazenamento ${descreverBaterias(estado.sistema.baterias)} (${n1(d.bateriaUtilKWh)} kWh úteis)` : ''}`,
      `Geração estimada: ${kwh(e.geracao)}/mês`,
      `Simultaneidade: ${c.remoto ? 0 : estado.uso.simultaneidade}%`,
      '',
      `Conta sem solar: ${brl(R.faturaSemSolar)}`,
      `Conta com solar (com ECR): ${brl(R.faturaComECR)}`,
      `ECR estimado: ${brl(R.ecr)}/mês (${brl(R.ecrAno)}/ano)`,
      `Economia: ${brl(R.economiaComECR)}/mês (${pct(r.pctEconomiaComECR)})`,
      ultimoPb ? `Investimento: ${brl(ultimoPb.investimento)}${financiado() && ultimoFin ? ` (entrada ${brl(ultimoFin.entrada)} + ${ultimoFin.n}× ${brlC(ultimoFin.parcela)})` : ' à vista'}` : null,
      ultimoPb ? `Payback: ${ultimoPb.anos === null ? 'acima de 25 anos' : ultimoPb.anos === 0 ? 'imediato' : anosTxt(ultimoPb.anos)}` : null,
      ultimoPb ? `Economia em 25 anos: ${brl(ultimoPb.economiaTotal)}` : null,
      '',
      `_Estimativa. Fator ECR ${n1(r.unitario.fator * 100)}% (prévia ANEEL), sujeito a alteração._`,
    ].filter((l) => l !== null).join('\n');
    try {
      if (navigator.share) await navigator.share({ text: texto });
      else { await navigator.clipboard.writeText(texto); toast('Resumo copiado'); }
    } catch (_) {
      try { await navigator.clipboard.writeText(texto); toast('Resumo copiado'); } catch (__) { toast('Não foi possível copiar'); }
    }
  });

  let tTimer;
  function toast(msg) {
    const t = $('toast'); t.textContent = msg; t.classList.add('on');
    clearTimeout(tTimer); tTimer = setTimeout(() => t.classList.remove('on'), 2000);
  }

  // ---------- Tema claro/escuro (segue o sistema até o usuário escolher) ----------
  const CHAVE_TEMA = 'calc-ecr-tema';
  const ICONE_LUA = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>';
  const ICONE_SOL = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>';
  const sistemaEscuro = () => matchMedia('(prefers-color-scheme: dark)').matches;
  let tema = null;
  try { tema = localStorage.getItem(CHAVE_TEMA); } catch (_) {}
  if (tema !== 'dark' && tema !== 'light') tema = null;
  function aplicarTema() {
    if (tema) document.documentElement.dataset.theme = tema; else delete document.documentElement.dataset.theme;
    const escuro = tema ? tema === 'dark' : sistemaEscuro();
    $('btnTema').innerHTML = escuro ? ICONE_SOL : ICONE_LUA;
    $('btnTema').setAttribute('aria-label', escuro ? 'Usar tema claro' : 'Usar tema escuro');
  }
  aplicarTema();
  $('btnTema').addEventListener('click', () => {
    const escuro = tema ? tema === 'dark' : sistemaEscuro();
    tema = escuro ? 'light' : 'dark';
    try { localStorage.setItem(CHAVE_TEMA, tema); } catch (_) {}
    aplicarTema();
  });

  $('btnCopiarMemo').addEventListener('click', async () => {
    try { await navigator.clipboard.writeText($('memoria').textContent); toast('Memória copiada'); } catch (_) { toast('Não foi possível copiar'); }
  });

  // Barra fixa do celular some quando o resultado está na tela
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(([en]) => $('barraMovel').classList.toggle('oculta', en.isIntersecting), { threshold: 0.15 })
      .observe($('resultado'));
  }

  // ---------- Início ----------
  slider.value = estado.uso.simultaneidade;
  preencher();
  atualizar();

  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
})();
