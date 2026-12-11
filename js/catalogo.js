/*
 * Catálogo de baterias e BESS que o representante pode selecionar.
 * Valores dos datasheets WEG. Para incluir um modelo, acrescente um item na lista.
 *  - energiaNominalKWh: energia nominal por unidade
 *  - energiaUtilKWh:    energia utilizável por unidade (já considera a profundidade de descarga)
 *  - potenciaKW:        potência máxima de carga/descarga por unidade
 *  - maxQtd:            máximo de unidades em paralelo
 */
(function (root) {
  'use strict';
  const CATALOGO_BATERIAS = [
    {
      id: 'SBW200-CB057', nome: 'WEG SBW200 CB057 W00', tipo: 'Bateria',
      energiaNominalKWh: 5.76, energiaUtilKWh: 5.59, potenciaKW: 5.76, maxQtd: 4,
      obs: 'Alta tensão LiFePO4 · 192 V · 30 A · DoD 90% · para inversores SIW200H/SIW400H',
    },
    {
      id: 'SBW200-CB115', nome: 'WEG SBW200 CB115 W00', tipo: 'Bateria',
      energiaNominalKWh: 11.52, energiaUtilKWh: 11.06, potenciaKW: 11.52, maxQtd: 4,
      obs: 'Alta tensão LiFePO4 · 384 V · 30 A · DoD 90% · para inversores SIW200H/SIW400H',
    },
    {
      id: 'BSCW400H', nome: 'WEG BSCW400H (BESS C&I)', tipo: 'BESS',
      energiaNominalKWh: 241, energiaUtilKWh: 241, potenciaKW: 125, maxQtd: 25,
      obs: 'All-in-one · 125 kW CA · 241 kWh LFP · DoD 0–100% · até 25 em paralelo on-grid',
    },
  ];
  if (typeof module !== 'undefined' && module.exports) module.exports = CATALOGO_BATERIAS;
  else root.CATALOGO_BATERIAS = CATALOGO_BATERIAS;
})(typeof window !== 'undefined' ? window : globalThis);
