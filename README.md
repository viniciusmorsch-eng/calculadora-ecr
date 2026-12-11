# Calculadora ECR

Ferramenta web, pensada para celular, para o time comercial estimar o **ECR (Encargo de Complemento de Recursos)** na fatura do cliente durante a apresentação de um sistema solar, com ou sem baterias.

**Acesse:** https://viniciusmorsch-eng.github.io/calculadora-ecr/

No celular, use "Adicionar à tela inicial" para abrir como aplicativo. Depois do primeiro acesso funciona sem internet.

## O que ela calcula

- Geração estimada a partir de módulos (quantidade × potência) e da produtividade local.
- Divisão da geração em autoconsumo instantâneo (simultaneidade), energia que passa pela bateria, energia compensada e créditos excedentes.
- Benefício bruto custeado pela CDE, ECR, conta sem solar, conta com solar com e sem ECR e economia.
- Quanto a bateria ou o aumento da simultaneidade reduzem o ECR (argumento de venda).

## Regra usada

- Lei 15.269/2025 e REN ANEEL 1.176/2026.
- `ECR = Fator ECR × (Tarifa SCEE − parcela paga pela GD) × kWh compensados`
  - GD II: parcela paga = Fio B × % da Lei 14.300 (60% em 2026, 75% em 2027, 90% em 2028).
  - GD III: Fio B integral + 40% do Fio A + TFSEE + P&D.
  - GD I: só paga ECR em distribuidora com mercado abaixo de 700 GWh/ano.
- Energia consumida na hora da geração ou suprida pela bateria não é compensada e não paga ECR.
- Fator ECR padrão: **52,4%**, prévia da ANEEL (NT 192/2026). Atualize em *Tarifas e regras* quando o valor definitivo sair.

Todas as tarifas são editáveis e ficam salvas no aparelho por grupo e classe. Os valores de exemplo do Grupo B são da Cemig B1 (REH 3.589/2026, sem tributos); os do Grupo A e de Fio A/TFSEE são ilustrativos.

> Estimativa para apoio comercial. Não substitui o cálculo da distribuidora.

## Desenvolvimento

Site estático, sem build: `index.html`, `css/`, `js/calc.js` (motor de cálculo) e `js/app.js` (interface).
Teste do motor: `node test.js`. Qualquer push na `main` atualiza o GitHub Pages.
