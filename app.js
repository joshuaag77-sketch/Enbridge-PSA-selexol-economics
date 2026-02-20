const HOURS_PER_YEAR = 60 * 24 * 365;
const TINY_NUMBER = 1e-9;

const defaults = {
  feedFlow: 2000,
  feedCh4: 53.5,
  feedHHV: 965,
  feedUptime: 95,
  psaRecovery: 97,
  psaFuel: 55,
  psaAvailability: 95,
  selexolRecovery: 99,
  selexolFuel: 13.75,
  selexolAvailability: 99,
  gasPrice: 2,
  rinPrice: 3.15,
  rinYield: 11.727,
  realization: 0.9,
  discountRate: 10,
  projectLife: 10,
  capex: 6500000,
  itcPct: 0,
  grant: 0,
  prodCredit: 0,
  effectiveValue: 25,
  incentiveToggle: false,
  effectiveToggle: true
};

let netChart = null;
let cashflowChart = null;
let tornadoChart = null;
let scenarios = [];

const inputs = {
  feedFlow: document.getElementById('feedFlow'),
  feedCh4: document.getElementById('feedCh4'),
  feedHHV: document.getElementById('feedHHV'),
  feedUptime: document.getElementById('feedUptime'),
  psaRecovery: document.getElementById('psaRecovery'),
  psaFuel: document.getElementById('psaFuel'),
  psaAvailability: document.getElementById('psaAvailability'),
  selexolRecovery: document.getElementById('selexolRecovery'),
  selexolFuel: document.getElementById('selexolFuel'),
  selexolAvailability: document.getElementById('selexolAvailability'),
  gasPrice: document.getElementById('gasPrice'),
  rinPrice: document.getElementById('rinPrice'),
  rinYield: document.getElementById('rinYield'),
  realization: document.getElementById('realization'),
  discountRate: document.getElementById('discountRate'),
  projectLife: document.getElementById('projectLife'),
  capex: document.getElementById('capex'),
  itcPct: document.getElementById('itcPct'),
  grant: document.getElementById('grant'),
  prodCredit: document.getElementById('prodCredit'),
  effectiveValue: document.getElementById('effectiveValue'),
  incentiveToggle: document.getElementById('incentiveToggle'),
  effectiveToggle: document.getElementById('effectiveToggle')
};

const outputs = {
  deltaValue: document.getElementById('deltaValue'),
  paybackValue: document.getElementById('paybackValue'),
  npvValue: document.getElementById('npvValue'),
  irrValue: document.getElementById('irrValue')
};

const perfWarnings = document.getElementById('perfWarnings');
const calcTrace = document.getElementById('calcTrace');
const incentiveFields = document.getElementById('incentiveFields');
const scenarioTable = document.querySelector('#scenarioTable tbody');
const scenarioWarning = document.getElementById('scenarioWarning');

const sensitivityContainer = document.getElementById('sensitivitySliders');

const shareLinkBtn = document.getElementById('shareLinkBtn');
const exportCsvBtn = document.getElementById('exportCsvBtn');

const scenarioInputs = {
  name: document.getElementById('scenarioName'),
  rin: document.getElementById('scenarioRin'),
  capex: document.getElementById('scenarioCapex'),
  psaRec: document.getElementById('scenarioPsaRec'),
  selRec: document.getElementById('scenarioSelRec'),
  uptime: document.getElementById('scenarioUptime'),
  effective: document.getElementById('scenarioEffective'),
  gas: document.getElementById('scenarioGas')
};

const tabButtons = document.querySelectorAll('.tab');
const tabPanels = document.querySelectorAll('.tab-panel');

tabButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    tabButtons.forEach((b) => b.classList.remove('active'));
    tabPanels.forEach((panel) => panel.classList.remove('active'));
    btn.classList.add('active');
    document.getElementById(`tab-${btn.dataset.tab}`).classList.add('active');
  });
});

function setDefaults() {
  Object.keys(defaults).forEach((key) => {
    if (inputs[key]) {
      if (inputs[key].type === 'checkbox') {
        inputs[key].checked = defaults[key];
      } else {
        inputs[key].value = defaults[key];
      }
    }
  });
  toggleIncentives();
  toggleEffectiveValue();
}

function formatCurrency(value, decimals = 0) {
  if (!isFinite(value)) return 'N/A';
  return value.toLocaleString('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: decimals,
    minimumFractionDigits: decimals
  });
}

function formatNumber(value, decimals = 2) {
  if (!isFinite(value)) return 'N/A';
  return value.toLocaleString('en-US', {
    maximumFractionDigits: decimals,
    minimumFractionDigits: decimals
  });
}

function getInputValues() {
  const values = {};
  Object.keys(inputs).forEach((key) => {
    if (inputs[key].type === 'checkbox') {
      values[key] = inputs[key].checked;
    } else {
      values[key] = parseFloat(inputs[key].value) || 0;
    }
  });
  if (!values.incentiveToggle) {
    values.itcPct = 0;
    values.grant = 0;
    values.prodCredit = 0;
  }
  return values;
}

function calculateCase(values) {
  const hoursPerYear = HOURS_PER_YEAR;

  // 1) Annual methane feed (scf/yr)
  const feedCh4ScfYr = values.feedFlow * (values.feedCh4 / 100) * hoursPerYear * 60 * (values.feedUptime / 100);

  // 2) Sellable methane (scf/yr)
  const sellablePsaScfYr = feedCh4ScfYr * (values.psaRecovery / 100);
  const sellableSelScfYr = feedCh4ScfYr * (values.selexolRecovery / 100);

  // 3) Convert scf → MMBtu
  const sellablePsaMmbtu = sellablePsaScfYr * values.feedHHV / 1_000_000;
  const sellableSelMmbtu = sellableSelScfYr * values.feedHHV / 1_000_000;

  // 4) Effective value ($/MMBtu)
  let effectiveValue;
  if (values.effectiveToggle) {
    effectiveValue = values.gasPrice + (values.rinPrice * values.rinYield * values.realization) + values.prodCredit;
  } else {
    effectiveValue = values.effectiveValue + values.prodCredit;
  }

  // 5) Revenue ($/yr)
  const revenuePsa = sellablePsaMmbtu * effectiveValue;
  const revenueSel = sellableSelMmbtu * effectiveValue;

  // 6) Fuel gas penalty ($/yr)
  const fuelPsaMmbtu = (values.psaFuel * hoursPerYear * 60) * values.feedHHV / 1_000_000;
  const fuelSelMmbtu = (values.selexolFuel * hoursPerYear * 60) * values.feedHHV / 1_000_000;
  const fuelPsaCost = fuelPsaMmbtu * values.gasPrice;
  const fuelSelCost = fuelSelMmbtu * values.gasPrice;

  // 7) Net annual value ($/yr)
  const netPsa = revenuePsa - fuelPsaCost;
  const netSel = revenueSel - fuelSelCost;

  // 8) Incremental annual benefit
  const delta = netSel - netPsa;

  // 9) Adjusted CAPEX with incentives
  const adjustedCapex = values.capex - values.grant - (values.itcPct / 100) * values.capex;

  // 10) Payback (years)
  let payback = 'N/A';
  if (delta > 0) {
    payback = adjustedCapex / Math.max(delta, TINY_NUMBER);
  }

  // 11) NPV (N years)
  let npv = -adjustedCapex;
  const life = Math.max(1, Math.round(values.projectLife));
  for (let t = 1; t <= life; t += 1) {
    npv += delta / Math.pow(1 + values.discountRate / 100, t);
  }

  // 12) IRR via binary search
  const irr = computeIRR([-adjustedCapex, ...Array(life).fill(delta)]);

  return {
    feedCh4ScfYr,
    sellablePsaMmbtu,
    sellableSelMmbtu,
    effectiveValue,
    fuelPsaMmbtu,
    fuelSelMmbtu,
    netPsa,
    netSel,
    delta,
    adjustedCapex,
    payback,
    npv,
    irr
  };
}

function computeIRR(cashflows) {
  let low = -0.9;
  let high = 1.5;
  let mid = 0;
  const hasPositive = cashflows.some((c) => c > 0);
  const hasNegative = cashflows.some((c) => c < 0);
  if (!hasPositive || !hasNegative) {
    return null;
  }
  for (let i = 0; i < 100; i += 1) {
    mid = (low + high) / 2;
    let npv = 0;
    for (let t = 0; t < cashflows.length; t += 1) {
      npv += cashflows[t] / Math.pow(1 + mid, t);
    }
    if (Math.abs(npv) < 1e-6) {
      break;
    }
    if (npv > 0) {
      low = mid;
    } else {
      high = mid;
    }
  }
  if (!isFinite(mid) || mid > 10 || mid < -0.99) {
    return null;
  }
  return mid;
}

function updateOutputs(result, values) {
  outputs.deltaValue.textContent = formatCurrency(result.delta, 0) + ' / yr';
  outputs.npvValue.textContent = formatCurrency(result.npv, 0);
  outputs.paybackValue.textContent = typeof result.payback === 'string' ? 'N/A' : `${formatNumber(result.payback, 2)} yrs`;
  outputs.irrValue.textContent = result.irr === null ? 'N/A' : `${formatNumber(result.irr * 100, 1)}%`;
  if (values.effectiveToggle) {
    inputs.effectiveValue.value = result.effectiveValue.toFixed(2);
  }

  const traceRows = [
    ['Feed CH4 SCFM', formatNumber(values.feedFlow * (values.feedCh4 / 100), 2)],
    ['Annual feed CH4 (scf/yr)', formatNumber(result.feedCh4ScfYr, 0)],
    ['Sellable MMBtu PSA', formatNumber(result.sellablePsaMmbtu, 0)],
    ['Sellable MMBtu Selexol', formatNumber(result.sellableSelMmbtu, 0)],
    ['Effective value ($/MMBtu)', formatNumber(result.effectiveValue, 2)],
    ['Fuel MMBtu PSA', formatNumber(result.fuelPsaMmbtu, 0)],
    ['Fuel MMBtu Selexol', formatNumber(result.fuelSelMmbtu, 0)]
  ];
  calcTrace.innerHTML = traceRows.map((row) => `<span><strong>${row[0]}</strong><span>${row[1]}</span></span>`).join('');
}

function updateWarnings(values) {
  const warnings = [];
  if (values.psaRecovery > 100 || values.selexolRecovery > 100) {
    warnings.push('Recovery cannot exceed 100%.');
  }
  if (values.feedUptime > values.psaAvailability || values.feedUptime > values.selexolAvailability) {
    warnings.push('Uptime exceeds listed availability.');
  }
  if (values.selexolRecovery <= values.psaRecovery) {
    warnings.push('Selexol recovery should typically exceed PSA recovery for a positive uplift.');
  }
  const result = calculateCase(values);
  if (result.delta <= 0) {
    warnings.push('Incremental value is negative or zero; payback and IRR may be N/A.');
  }
  perfWarnings.textContent = warnings.join(' ');
}

function updateCharts(result, values) {
  const netCtx = document.getElementById('netValueChart');
  const cashCtx = document.getElementById('cashflowChart');

  const netData = [result.netPsa, result.netSel];

  if (!netChart) {
    netChart = new Chart(netCtx, {
      type: 'bar',
      data: {
        labels: ['PSA', 'Selexol'],
        datasets: [{
          label: 'Net Annual Value ($/yr)',
          data: netData,
          backgroundColor: ['#94a3b8', '#0f766e']
        }]
      },
      options: {
        responsive: true,
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              label: (context) => formatCurrency(context.parsed.y, 0)
            }
          }
        },
        scales: {
          y: {
            ticks: {
              callback: (value) => '$' + (value / 1_000_000).toFixed(1) + 'M'
            }
          }
        }
      }
    });
  } else {
    netChart.data.datasets[0].data = netData;
    netChart.update();
  }

  const life = Math.max(1, Math.round(values.projectLife));
  const labels = Array.from({ length: life + 1 }, (_, i) => i.toString());
  const cashflows = [-result.adjustedCapex, ...Array(life).fill(result.delta)];
  let cumulative = 0;
  const cumulativeSeries = cashflows.map((cf, idx) => {
    const discounted = cf / Math.pow(1 + values.discountRate / 100, idx);
    cumulative += discounted;
    return cumulative;
  });

  if (!cashflowChart) {
    cashflowChart = new Chart(cashCtx, {
      type: 'line',
      data: {
        labels,
        datasets: [{
          label: 'Cumulative discounted cashflow',
          data: cumulativeSeries,
          borderColor: '#0f766e',
          backgroundColor: 'rgba(15, 118, 110, 0.15)',
          fill: true,
          tension: 0.2
        }]
      },
      options: {
        responsive: true,
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              label: (context) => formatCurrency(context.parsed.y, 0)
            }
          }
        },
        scales: {
          y: {
            ticks: {
              callback: (value) => '$' + (value / 1_000_000).toFixed(1) + 'M'
            }
          }
        }
      }
    });
  } else {
    cashflowChart.data.labels = labels;
    cashflowChart.data.datasets[0].data = cumulativeSeries;
    cashflowChart.update();
  }
}

function toggleIncentives() {
  incentiveFields.classList.toggle('hidden', !inputs.incentiveToggle.checked);
}

function toggleEffectiveValue() {
  inputs.effectiveValue.disabled = inputs.effectiveToggle.checked;
  const readOnly = !inputs.effectiveToggle.checked;
  inputs.gasPrice.disabled = readOnly;
  inputs.rinPrice.disabled = readOnly;
  inputs.rinYield.disabled = readOnly;
  inputs.realization.disabled = readOnly;
}

function updateBaseCase() {
  const values = getInputValues();
  toggleIncentives();
  toggleEffectiveValue();
  const result = calculateCase(values);
  updateOutputs(result, values);
  updateWarnings(values);
  updateCharts(result, values);
  updateSensitivity(values);
  updateShareLink();
}

function updateShareLink() {
  const values = getInputValues();
  const payload = btoa(unescape(encodeURIComponent(JSON.stringify(values))));
  const url = `${window.location.origin}${window.location.pathname}#s=${payload}`;
  shareLinkBtn.dataset.url = url;
}

function loadFromShareLink() {
  if (!window.location.hash.startsWith('#s=')) return;
  try {
    const payload = window.location.hash.replace('#s=', '');
    const data = JSON.parse(decodeURIComponent(escape(atob(payload))));
    Object.keys(data).forEach((key) => {
      if (inputs[key]) {
        if (inputs[key].type === 'checkbox') {
          inputs[key].checked = data[key];
        } else {
          inputs[key].value = data[key];
        }
      }
    });
  } catch (err) {
    console.warn('Failed to load share link');
  }
}

function addScenario(scenario) {
  if (scenarios.length >= 6) {
    scenarioWarning.textContent = 'Scenario limit reached (6).';
    return;
  }
  scenarios.push(scenario);
  scenarioWarning.textContent = '';
  renderScenarioTable();
}

function createScenarioFromInputs() {
  const name = scenarioInputs.name.value.trim();
  if (!name) {
    scenarioWarning.textContent = 'Scenario name required.';
    return;
  }
  const scenario = {
    name,
    overrides: {
      rinPrice: parseFloat(scenarioInputs.rin.value) || null,
      capex: parseFloat(scenarioInputs.capex.value) || null,
      psaRecovery: parseFloat(scenarioInputs.psaRec.value) || null,
      selexolRecovery: parseFloat(scenarioInputs.selRec.value) || null,
      feedUptime: parseFloat(scenarioInputs.uptime.value) || null,
      effectiveValue: parseFloat(scenarioInputs.effective.value) || null,
      gasPrice: parseFloat(scenarioInputs.gas.value) || null
    }
  };
  addScenario(scenario);
  Object.values(scenarioInputs).forEach((input) => (input.value = ''));
}

function applyScenarioToBase(scenario) {
  const values = getInputValues();
  Object.keys(scenario.overrides).forEach((key) => {
    if (scenario.overrides[key] !== null && inputs[key]) {
      inputs[key].value = scenario.overrides[key];
    }
  });
  if (scenario.overrides.effectiveValue !== null) {
    inputs.effectiveToggle.checked = false;
  }
  updateBaseCase();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function scenarioResult(scenario) {
  const values = getInputValues();
  const merged = { ...values };
  Object.keys(scenario.overrides).forEach((key) => {
    if (scenario.overrides[key] !== null) {
      merged[key] = scenario.overrides[key];
    }
  });
  if (scenario.overrides.effectiveValue !== null) {
    merged.effectiveToggle = false;
  }
  return calculateCase(merged);
}

function renderScenarioTable() {
  scenarioTable.innerHTML = '';
  scenarios.forEach((scenario, idx) => {
    const result = scenarioResult(scenario);
    const row = document.createElement('tr');
    row.innerHTML = `
      <td>${scenario.name}</td>
      <td>${formatCurrency(result.delta, 0)}</td>
      <td>${typeof result.payback === 'string' ? 'N/A' : formatNumber(result.payback, 2)}</td>
      <td>${formatCurrency(result.npv, 0)}</td>
      <td>${result.irr === null ? 'N/A' : formatNumber(result.irr * 100, 1) + '%'}</td>
      <td><button class="btn secondary" data-index="${idx}">Load</button></td>
    `;
    row.querySelector('button').addEventListener('click', () => applyScenarioToBase(scenario));
    scenarioTable.appendChild(row);
  });
}

function presetScenario(type) {
  const base = getInputValues();
  const scenario = { name: '', overrides: {} };
  if (type === 'lowCredits') {
    scenario.name = 'Low credits';
    scenario.overrides.rinPrice = base.rinPrice * 0.7;
  } else if (type === 'highCredits') {
    scenario.name = 'High credits';
    scenario.overrides.rinPrice = base.rinPrice * 1.3;
  } else if (type === 'lowRecovery') {
    scenario.name = 'Low recovery delta';
    scenario.overrides.psaRecovery = 97;
    scenario.overrides.selexolRecovery = 98.5;
  } else if (type === 'highCapex') {
    scenario.name = 'High CAPEX';
    scenario.overrides.capex = base.capex * 1.25;
  }
  addScenario(scenario);
}

function exportScenarioCSV() {
  const headers = ['Scenario', 'Delta ($/yr)', 'Payback (yrs)', 'NPV ($)', 'IRR (%)'];
  const rows = scenarios.map((scenario) => {
    const result = scenarioResult(scenario);
    return [
      scenario.name,
      result.delta,
      typeof result.payback === 'string' ? '' : result.payback,
      result.npv,
      result.irr === null ? '' : result.irr * 100
    ];
  });
  const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'scenario_comparison.csv';
  link.click();
  URL.revokeObjectURL(url);
}

const sensitivityConfig = [
  { key: 'rinPrice', label: 'RIN price', range: 0.4, unit: '$/RIN' },
  { key: 'capex', label: 'CAPEX', range: 0.3, unit: '$' },
  { key: 'selexolRecovery', label: 'Selexol recovery', range: 1.5, unit: '%' },
  { key: 'psaRecovery', label: 'PSA recovery', range: 1.5, unit: '%' },
  { key: 'feedUptime', label: 'Uptime', range: 3, unit: '%' }
];

function buildSensitivitySliders(values) {
  sensitivityContainer.innerHTML = '';
  sensitivityConfig.forEach((item) => {
    const wrapper = document.createElement('div');
    wrapper.className = 'sensitivity-item';
    const baseValue = values[item.key];
    const min = item.range < 5 ? baseValue - item.range : baseValue * (1 - item.range);
    const max = item.range < 5 ? baseValue + item.range : baseValue * (1 + item.range);
    wrapper.innerHTML = `
      <div>${item.label}</div>
      <input type="range" min="${min}" max="${max}" step="${item.range < 5 ? 0.01 : baseValue * 0.01}" value="${baseValue}" data-key="${item.key}">
      <div class="value">${formatNumber(baseValue, 2)} ${item.unit}</div>
    `;
    wrapper.querySelector('input').addEventListener('input', (e) => {
      const newValues = { ...values, [item.key]: parseFloat(e.target.value) };
      const result = calculateCase(newValues);
      wrapper.querySelector('.value').textContent = `${formatNumber(parseFloat(e.target.value), 2)} ${item.unit}`;
      updateTornado(newValues);
      document.getElementById('npvValue').textContent = formatCurrency(result.npv, 0);
    });
    sensitivityContainer.appendChild(wrapper);
  });
}

function updateSensitivity(values) {
  buildSensitivitySliders(values);
  updateTornado(values);
}

function updateTornado(values) {
  const baseResult = calculateCase(values);
  const labels = [];
  const lowImpact = [];
  const highImpact = [];

  sensitivityConfig.forEach((item) => {
    const baseValue = values[item.key];
    const lowValue = item.range < 5 ? baseValue - item.range : baseValue * (1 - item.range);
    const highValue = item.range < 5 ? baseValue + item.range : baseValue * (1 + item.range);

    const lowResult = calculateCase({ ...values, [item.key]: lowValue });
    const highResult = calculateCase({ ...values, [item.key]: highValue });
    labels.push(item.label);
    lowImpact.push(lowResult.npv - baseResult.npv);
    highImpact.push(highResult.npv - baseResult.npv);
  });

  const tornadoCtx = document.getElementById('tornadoChart');
  if (!tornadoChart) {
    tornadoChart = new Chart(tornadoCtx, {
      type: 'bar',
      data: {
        labels,
        datasets: [
          {
            label: 'Low',
            data: lowImpact,
            backgroundColor: '#94a3b8'
          },
          {
            label: 'High',
            data: highImpact,
            backgroundColor: '#0f766e'
          }
        ]
      },
      options: {
        indexAxis: 'y',
        responsive: true,
        plugins: {
          legend: { position: 'bottom' },
          tooltip: {
            callbacks: {
              label: (context) => formatCurrency(context.parsed.x, 0)
            }
          }
        },
        scales: {
          x: {
            ticks: {
              callback: (value) => '$' + (value / 1_000_000).toFixed(1) + 'M'
            }
          }
        }
      }
    });
  } else {
    tornadoChart.data.labels = labels;
    tornadoChart.data.datasets[0].data = lowImpact;
    tornadoChart.data.datasets[1].data = highImpact;
    tornadoChart.update();
  }
}

function addEventListeners() {
  Object.values(inputs).forEach((input) => {
    input.addEventListener('input', updateBaseCase);
  });
  inputs.incentiveToggle.addEventListener('change', updateBaseCase);
  inputs.effectiveToggle.addEventListener('change', updateBaseCase);
  document.getElementById('addScenarioBtn').addEventListener('click', createScenarioFromInputs);
  document.querySelectorAll('.preset').forEach((btn) => {
    btn.addEventListener('click', () => presetScenario(btn.dataset.preset));
  });
  shareLinkBtn.addEventListener('click', async () => {
    const url = shareLinkBtn.dataset.url;
    if (!url) return;
    await navigator.clipboard.writeText(url);
    shareLinkBtn.textContent = 'Link Copied';
    setTimeout(() => (shareLinkBtn.textContent = 'Copy Share Link'), 1500);
  });
  exportCsvBtn.addEventListener('click', exportScenarioCSV);
}

function init() {
  setDefaults();
  loadFromShareLink();
  applyInputTooltips();
  addEventListeners();
  updateBaseCase();
}

init();

function applyInputTooltips() {
  document.querySelectorAll('label').forEach((label) => {
    const input = label.querySelector('input');
    if (!input) return;
    const unit = label.querySelector('.unit');
    const labelText = Array.from(label.childNodes)
      .filter((node) => node.nodeType === 3)
      .map((node) => node.textContent)
      .join(' ')
      .trim();
    const unitText = unit ? unit.textContent : '';
    input.title = `${labelText} ${unitText}`.trim();
  });
}
