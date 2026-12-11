// Teste rápido do motor: node test.js
const assert = require('assert');
const ECR = require('./js/calc.js');
const tarifas = { tarifaCheia: 0.90329, tarifaSCEE: 0.62352, fioB: 0.26819, pctFioB: 75, fatorECR: 52.4, tributos: 0 };
// Exemplo publicado (Cemig B1, 1.000 kWh compensados): ECR ≈ R$ 221,33
const r = ECR.calcular({
  cliente: { grupo: 'A', modalidade: 'GD2', consumoKWh: 1000, remoto: true },
  sistema: { modulos: [{ qtd: 10, potenciaW: 1000 }], inversores: [{ qtd: 1, potenciaKW: 10 }], baterias: [] },
  uso: { produtividade: 100, simultaneidade: 0 },
  tarifas,
});
assert.strictEqual(Math.round(r.energia.compensada), 1000);
assert.ok(Math.abs(r.reais.ecr - 221.33) < 0.1, 'ECR ' + r.reais.ecr);
// Bateria e simultaneidade reduzem o ECR
const base = { cliente: { grupo: 'B', ligacao: 'bi', modalidade: 'GD2', consumoKWh: 600 },
  sistema: { modulos: [{ qtd: 10, potenciaW: 550 }], inversores: [{ qtd: 1, potenciaKW: 5 }], baterias: [] },
  uso: { produtividade: 110, simultaneidade: 30, dodBateria: 90, eficienciaBateria: 90, ciclosMes: 30, horasDescarga: 4 }, tarifas };
const a = ECR.calcular(base);
const b = ECR.calcular({ ...base, sistema: { ...base.sistema, baterias: [{ qtd: 1, capacidadeKWh: 5, potenciaKW: 2.5 }] } });
assert.ok(b.reais.ecr < a.reais.ecr, 'bateria deve reduzir ECR');
// GD I em distribuidora grande não paga
const c = ECR.calcular({ ...base, cliente: { ...base.cliente, modalidade: 'GD1', gd1Pequena: false } });
assert.strictEqual(c.reais.ecr, 0);
console.log('ok', a.reais.ecr.toFixed(2), b.reais.ecr.toFixed(2), a.energia);
// Catálogo: utilizável do datasheet é usado direto
const CAT = require('./js/catalogo.js');
const cb115 = CAT.find((m) => m.id === 'SBW200-CB115');
const dd = ECR.dimensionamento({ modulos: [], inversores: [], baterias: [{ qtd: 2, capacidadeKWh: cb115.energiaNominalKWh, utilKWh: cb115.energiaUtilKWh, potenciaKW: cb115.potenciaKW }] });
assert.ok(Math.abs(dd.bateriaUtilKWh - 22.12) < 0.01);
console.log('catalogo ok');
// Payback: 12.000 de investimento e 200/mês sem reajuste = 5 anos
const pb = ECR.payback({ investimento: 12000, economiaMes: 200 });
assert.ok(Math.abs(pb.anos - 5) < 1e-9 && Math.abs(pb.simplesAnos - 5) < 1e-9);
const pb2 = ECR.payback({ investimento: 12000, economiaMes: 200, reajustePct: 6 });
assert.ok(pb2.anos < 5 && pb2.anos > 4.4, 'reajuste encurta o payback ' + pb2.anos);
assert.strictEqual(ECR.payback({ investimento: 1e9, economiaMes: 10 }).anos, null);
console.log('payback ok', pb2.anos.toFixed(2));
// Financiamento Price: 10.000 a 1% a.m. em 12x = 888,49
const f1 = ECR.financiamento({ valor: 12000, entrada: 2000, parcelas: 12, definir: 'juros', jurosMes: 1 });
assert.ok(Math.abs(f1.parcela - 888.49) < 0.01, 'pmt ' + f1.parcela);
const f2 = ECR.financiamento({ valor: 12000, entrada: 2000, parcelas: 12, definir: 'parcela', parcela: 888.49 });
assert.ok(Math.abs(f2.jurosMes - 0.01) < 1e-5, 'taxa ' + f2.jurosMes);
assert.ok(ECR.financiamento({ valor: 12000, parcelas: 12, definir: 'parcela', parcela: 500 }).erro);
// Economia maior que a parcela e sem entrada: positivo desde o 1º mês
const pf = ECR.payback({ investimento: 12000, economiaMes: 1000, fin: f1 });
assert.ok(pf.anos > 1 && pf.anos < 1.1, 'entrada paga logo após o financiamento ' + pf.anos);
const pf0 = ECR.payback({ investimento: 12000, economiaMes: 1200, fin: ECR.financiamento({ valor: 12000, parcelas: 12, jurosMes: 1 }) });
assert.strictEqual(pf0.anos, 0);
console.log('financiamento ok');
