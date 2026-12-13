(() => {
  const DATA = {
    months: ["Déc 25", "Jan 26", "Fév 26", "Mar 26", "Avr 26", "Mai 26", "Juin 26", "Juil 26", "Août 26", "Sep 26", "Oct 26", "Nov 26"],
    m_afn: [355.0, 589.6, 433.9, 358.9, 274.4, 237.6, 247.4, 308.6, 448.4, 294.7, 444.7, 527.6],
    m_inj: [88.4, 88.7, 139.8, 390.5, 552.3, 502.3, 482.2, 548.0, 453.3, 360.3, 259.8, 127.8],
    m_peak: [9.00, 8.94, 8.35, 8.71, 7.98, 8.25, 7.99, 8.22, 8.54, 7.88, 8.90, 9.03],
    m_night_med: [156, 168, 168, 168, 160, 168, 338, 392, 396, 296, 252, 168],
    m_gas: [3380, 4214, 3155, 2298, 1287, 839, 513, 384, 463, 444, 1259, 3318],
    afn_hr_w: [718, 689, 618, 555, 444, 427, 399, 562, 392, 325, 221, 254, 311, 479, 579, 593, 645, 740, 1329, 1213, 984, 929, 821, 778],
    afn_hr_s: [638, 611, 603, 594, 535, 525, 401, 280, 155, 115, 73, 87, 184, 246, 234, 285, 307, 436, 797, 766, 704, 745, 665, 662],
    inj_hr_s: [0, 0, 0, 0, 0, 0, 104, 546, 1153, 1734, 2019, 2155, 2026, 1875, 1608, 1110, 564, 160, 45, 10, 1, 0, 0, 0],
    g_hr_w: [1.89, 2.91, 3.44, 3.63, 4.08, 4.21, 5.44, 7.74, 4.17, 4.16, 4.26, 4.46, 4.25, 4.43, 3.94, 3.71, 7.16, 6.04, 7.11, 6.70, 6.20, 5.26, 1.83, 1.40],
  };

  const COLORS = {
    ink: "#1B2420",
    muted: "#56635C",
    grid: "#E7E2D8",
    blue: "#2B5C8F",
    green: "#1B5E42",
    greenLight: "#2E8B63",
    amber: "#C47A1E",
    coral: "#BE4639",
  };

  let activeTab = "elec";
  let hoverIdx = -1;
  let peakCap = 4.3;
  let solarEvKwh = 1000;
  let machineMode = "bolt";
  let hitZones = [];

  const canvas = document.getElementById("mainChart");
  const ctx = canvas.getContext("2d");
  const tooltip = document.getElementById("chartTooltip");
  const chartMetrics = document.getElementById("chart-metrics");
  const chartLegend = document.getElementById("chart-legend");
  const evSim = document.getElementById("ev-simulator");

  const sliderPeak = document.getElementById("slider-peak");
  const sliderSolar = document.getElementById("slider-solar");
  const valPeak = document.getElementById("val-peak");
  const valSolar = document.getElementById("val-solar");
  const simNetVal = document.getElementById("sim-net-val");
  const simNetSub = document.getElementById("sim-net-sub");
  const simGainVal = document.getElementById("sim-gain-val");
  const simGainSub = document.getElementById("sim-gain-sub");

  const machineCards = document.getElementById("machine-cards");
  const machineSummary = document.getElementById("machine-summary");

  function fmt(n, dec = 0) {
    return n.toLocaleString("fr-BE", { minimumFractionDigits: dec, maximumFractionDigits: dec });
  }

  function pill(k, v, s, cls = "") {
    return `<div class="metric-pill">
      <span class="mk">${k}</span>
      <span class="mv mono ${cls}">${v}</span>
      <span class="ms">${s}</span>
    </div>`;
  }

  function computeEvSim() {
    const evTotal = 2010; // exact reconstructed 12m EV total (Dec 25 - Nov 26)
    const houseBasePeak = 4.13; // exact 12m pure household peak outside EV sessions
    const curSolar = 82; // actual solar captured today at 7.4 kW
    const creg = 0.3182;
    const reimb = evTotal * creg; // € 639.58
    const gridCost = 0.244; // realized all-in marginal grid cost
    const solarOpp = 0.040; // EnergyVision fixed injection

    const baseExtraCap = (8.482 - houseBasePeak) * 59.49; // € 258.90
    const curCost = (evTotal - curSolar) * gridCost + curSolar * solarOpp + baseExtraCap; // ~733 -> Wait check: 1928*0.244 + 82*0.04 + 258.9 = 470.4 + 3.3 + 258.9 = 732.6 -> net -93!
    const curNet = reimb - curCost;

    const simExtraCap = Math.max(0, (peakCap - houseBasePeak) * 59.49);
    const gridPart = Math.max(0, evTotal - solarEvKwh);
    const simCost = gridPart * gridCost + solarEvKwh * solarOpp + simExtraCap;
    const simNet = reimb - simCost;
    const gain = simNet - curNet;
    const capSaved = Math.round(baseExtraCap - simExtraCap);
    const solarGain = Math.round((solarEvKwh - curSolar) * (gridCost - solarOpp));

    return {
      reimb: Math.round(reimb),
      curCost: Math.round(curCost),
      curNet: Math.round(curNet),
      simCost: Math.round(simCost),
      simNet: Math.round(simNet),
      gain: Math.round(gain),
      capSaved,
      solarGain,
    };
  }

  function renderEvSimulator() {
    valPeak.textContent = fmt(peakCap, 1) + " kW";
    valSolar.textContent = fmt(solarEvKwh, 0) + " kWh/an";
    const r = computeEvSim();
    simNetVal.textContent = (r.simNet >= 0 ? "+" : "−") + fmt(Math.abs(r.simNet)) + " €/an";
    simNetVal.className = "mono " + (r.simNet >= 0 ? "text-green" : "text-coral");
    simNetSub.textContent = `${fmt(r.reimb)} € remboursés − ${fmt(r.simCost)} € de coût réel`;
    simGainVal.textContent = (r.gain >= 0 ? "+" : "−") + fmt(Math.abs(r.gain)) + " €/an";
    simGainSub.textContent = `Capacitaire : ${r.capSaved >= 0 ? "+" : ""}${r.capSaved} € · Solaire : ${r.solarGain >= 0 ? "+" : ""}${r.solarGain} €`;
  }

  function renderMetrics() {
    if (activeTab === "elec") {
      chartMetrics.innerHTML =
        pill("Prélèvement réseau (12m)", "4.521 kWh", "Dont ~1.930 kWh EV remboursés") +
        pill("Injection solaire (12m)", "3.993 kWh", "Bolt réel 2,74 c€ vs EV fixe 4,00 c€", "text-green") +
        pill("Gain fournisseur EnergyVision", "−330 € (An 1)", "−280 €/an dès l'an 2 (100 % pour vous)", "text-green");
    } else if (activeTab === "peak") {
      const costCur = Math.round(8.482 * 59.49);
      const costSim = Math.round(peakCap * 59.49);
      const save = Math.max(0, costCur - costSim);
      chartMetrics.innerHTML =
        pill("Pic mensuel moyen actuel", "8,48 kW", `Coûte ${costCur} €/an (borne 7,4 kW + souper)`, "text-coral") +
        pill("Avec pic visé " + fmt(peakCap, 1) + " kW", costSim + " €/an", `Économie capacitaire : +${save} €/an`, "text-green") +
        pill("Maison seule (hors EV)", "4,13 kW", "Sous la moyenne flamande (4,29 kW) !", "text-amber");
    } else if (activeTab === "gas") {
      chartMetrics.innerHTML =
        pill("Gaz naturel (12m)", "21.555 kWh", "1.888 m³ · moyenne 59 kWh/jour") +
        pill("Nuits d'hiver (00h–06h)", "3.040 kWh", "Chaudière active dès 01h du matin", "text-amber") +
        pill("Gain gaz EnergyVision", "−242 € (An 1)", "−192 €/an dès l'an 2 vs Bolt", "text-green");
    } else {
      chartMetrics.innerHTML =
        pill("Surplus solaire (10h–16h)", "Onduleur 4,0 kW", "Idéal pour machines & charge EV à 3,7 kW", "text-green") +
        pill("Charge EV actuelle (7,4 kW)", "~2.010 kWh/an", "56 sessions (dont 13 pendant le souper 17–20h)", "text-amber") +
        pill("Clim cave à vin (mai–oct)", "+184 W / 24h", "~100–110 €/été (41 % couvert par soleil !)", "text-green");
    }
  }

  function renderLegend() {
    const dot = (c, lbl) => `<span class="legend-item"><span class="legend-dot" style="background:${c}"></span>${lbl}</span>`;
    if (activeTab === "elec") {
      chartLegend.innerHTML = `<div class="legend-items">${dot(COLORS.blue, "Prélèvement réseau (kWh)")}${dot(COLORS.greenLight, "Injection solaire (kWh)")}</div><span>Survolez ou touchez un mois pour le détail</span>`;
    } else if (activeTab === "peak") {
      chartLegend.innerHTML = `<div class="legend-items">${dot(COLORS.coral, "Pic mensuel réel (kW)")}${dot(COLORS.green, "Objectif limite voiture (" + fmt(peakCap, 1) + " kW)")}</div><span>Ajustez les curseurs ci-dessous</span>`;
    } else if (activeTab === "gas") {
      chartLegend.innerHTML = `<div class="legend-items">${dot(COLORS.amber, "Mois d'hiver (Nov–Mar)")}${dot(COLORS.blue, "Printemps / Été / Automne")}</div><span>Été (juin–sep) : ~14,8 kWh/jour</span>`;
    } else {
      chartLegend.innerHTML = `<div class="legend-items">${dot(COLORS.blue, "Prélèvement hiver (W)")}${dot(COLORS.amber, "Prélèvement été (W)")}${dot(COLORS.greenLight, "Injection solaire été (W)")}</div><span>Moyenne heure par heure (00h–23h)</span>`;
    }
  }

  function drawChart() {
    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    const W = rect.width;
    const H = rect.height;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);

    const pad = { top: 18, right: 16, bottom: 30, left: 48 };
    const cw = W - pad.left - pad.right;
    const ch = H - pad.top - pad.bottom;
    hitZones = [];

    ctx.font = "11.5px 'JetBrains Mono', monospace";

    function drawY(maxVal, steps, suffix) {
      ctx.strokeStyle = COLORS.grid;
      ctx.fillStyle = COLORS.muted;
      ctx.lineWidth = 1;
      ctx.textAlign = "right";
      ctx.textBaseline = "middle";
      for (let i = 0; i <= steps; i++) {
        const val = (maxVal / steps) * i;
        const y = pad.top + ch - (val / maxVal) * ch;
        ctx.beginPath();
        ctx.moveTo(pad.left, y);
        ctx.lineTo(pad.left + cw, y);
        ctx.stroke();
        ctx.fillText(fmt(val, 0) + suffix, pad.left - 8, y);
      }
    }

    if (activeTab === "elec") {
      const maxVal = 650;
      drawY(maxVal, 5, "");
      const n = DATA.months.length;
      const slot = cw / n;
      const bw = Math.min(22, slot * 0.34);

      DATA.months.forEach((m, i) => {
        const cx = pad.left + slot * (i + 0.5);
        if (hoverIdx === i) {
          ctx.fillStyle = "rgba(27, 94, 66, 0.07)";
          ctx.fillRect(pad.left + slot * i + 2, pad.top, slot - 4, ch);
        }
        const h1 = (DATA.m_afn[i] / maxVal) * ch;
        const h2 = (DATA.m_inj[i] / maxVal) * ch;
        ctx.fillStyle = COLORS.blue;
        ctx.fillRect(cx - bw - 2, pad.top + ch - h1, bw, h1);
        ctx.fillStyle = COLORS.greenLight;
        ctx.fillRect(cx + 2, pad.top + ch - h2, bw, h2);

        ctx.fillStyle = COLORS.muted;
        ctx.textAlign = "center";
        ctx.textBaseline = "top";
        ctx.fillText(m.split(" ")[0], cx, pad.top + ch + 9);
        hitZones.push({ i, x0: pad.left + slot * i, x1: pad.left + slot * (i + 1), cx });
      });
    } else if (activeTab === "peak") {
      const maxVal = 10;
      drawY(maxVal, 5, " kW");
      const n = DATA.months.length;
      const slot = cw / n;
      const bw = Math.min(32, slot * 0.56);

      DATA.months.forEach((m, i) => {
        const cx = pad.left + slot * (i + 0.5);
        const v = DATA.m_peak[i];
        const h = (v / maxVal) * ch;
        const yTop = pad.top + ch - h;
        ctx.fillStyle = hoverIdx === i ? COLORS.amber : COLORS.coral;
        ctx.globalAlpha = hoverIdx === i ? 1 : 0.85;
        ctx.fillRect(cx - bw / 2, yTop, bw, h);
        ctx.globalAlpha = 1;

        ctx.fillStyle = COLORS.ink;
        ctx.textAlign = "center";
        ctx.textBaseline = "bottom";
        ctx.fillText(fmt(v, 1), cx, yTop - 4);

        ctx.fillStyle = COLORS.muted;
        ctx.textBaseline = "top";
        ctx.fillText(m.split(" ")[0], cx, pad.top + ch + 9);
        hitZones.push({ i, x0: pad.left + slot * i, x1: pad.left + slot * (i + 1), cx });
      });

      const yCap = pad.top + ch - (peakCap / maxVal) * ch;
      ctx.save();
      ctx.strokeStyle = COLORS.green;
      ctx.lineWidth = 2.2;
      ctx.setLineDash([7, 5]);
      ctx.beginPath();
      ctx.moveTo(pad.left, yCap);
      ctx.lineTo(pad.left + cw, yCap);
      ctx.stroke();
      ctx.restore();
    } else if (activeTab === "gas") {
      const maxVal = 4500;
      drawY(maxVal, 5, "");
      const n = DATA.months.length;
      const slot = cw / n;
      const bw = Math.min(32, slot * 0.58);
      const winter = new Set([0, 1, 2, 3, 11]);

      DATA.months.forEach((m, i) => {
        const cx = pad.left + slot * (i + 0.5);
        const h = (DATA.m_gas[i] / maxVal) * ch;
        ctx.fillStyle = winter.has(i) ? COLORS.amber : COLORS.blue;
        ctx.globalAlpha = hoverIdx === i ? 1 : 0.85;
        ctx.fillRect(cx - bw / 2, pad.top + ch - h, bw, h);
        ctx.globalAlpha = 1;

        ctx.fillStyle = COLORS.muted;
        ctx.textAlign = "center";
        ctx.textBaseline = "top";
        ctx.fillText(m.split(" ")[0], cx, pad.top + ch + 9);
        hitZones.push({ i, x0: pad.left + slot * i, x1: pad.left + slot * (i + 1), cx });
      });
    } else {
      const maxVal = 2400;
      drawY(maxVal, 4, " W");
      const n = 24;
      const stepX = cw / (n - 1);

      function drawLine(arr, color, fillAlpha = 0) {
        ctx.beginPath();
        arr.forEach((v, i) => {
          const x = pad.left + i * stepX;
          const y = pad.top + ch - (v / maxVal) * ch;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        });
        ctx.strokeStyle = color;
        ctx.lineWidth = 2.4;
        ctx.stroke();
        if (fillAlpha > 0) {
          ctx.lineTo(pad.left + (n - 1) * stepX, pad.top + ch);
          ctx.lineTo(pad.left, pad.top + ch);
          ctx.closePath();
          ctx.fillStyle = color;
          ctx.globalAlpha = fillAlpha;
          ctx.fill();
          ctx.globalAlpha = 1;
        }
      }

      drawLine(DATA.inj_hr_s, COLORS.greenLight, 0.16);
      drawLine(DATA.afn_hr_w, COLORS.blue, 0.09);
      drawLine(DATA.afn_hr_s, COLORS.amber, 0);

      ctx.fillStyle = COLORS.muted;
      ctx.textAlign = "center";
      ctx.textBaseline = "top";
      for (let h = 0; h < 24; h++) {
        const x = pad.left + h * stepX;
        if (h % 3 === 0 || h === 23) ctx.fillText(String(h).padStart(2, "0") + "h", x, pad.top + ch + 9);
        hitZones.push({ i: h, x0: x - stepX / 2, x1: x + stepX / 2, cx: x });
      }

      if (hoverIdx >= 0 && hoverIdx < 24) {
        const x = pad.left + hoverIdx * stepX;
        ctx.strokeStyle = COLORS.muted;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x, pad.top);
        ctx.lineTo(x, pad.top + ch);
        ctx.stroke();
      }
    }
  }

  function handlePointer(clientX) {
    const rect = canvas.getBoundingClientRect();
    const mx = clientX - rect.left;
    const found = hitZones.find((z) => mx >= z.x0 && mx <= z.x1);
    if (!found) {
      hoverIdx = -1;
      tooltip.classList.add("hidden");
      drawChart();
      return;
    }
    hoverIdx = found.i;
    drawChart();

    let html = "";
    if (activeTab === "elec") {
      html = `<strong>${DATA.months[hoverIdx]}</strong><br/>
        Prélèvement : <span class="mono">${fmt(DATA.m_afn[hoverIdx], 0)} kWh</span><br/>
        Injection solaire : <span class="mono">${fmt(DATA.m_inj[hoverIdx], 0)} kWh</span><br/>
        Base nuit (01–05h) : ${DATA.m_night_med[hoverIdx]} W`;
    } else if (activeTab === "peak") {
      const diff = Math.max(0, DATA.m_peak[hoverIdx] - peakCap);
      html = `<strong>${DATA.months[hoverIdx]}</strong><br/>
        Pic réel : <span class="mono">${fmt(DATA.m_peak[hoverIdx], 2)} kW</span><br/>
        Objectif : <span class="mono">${fmt(peakCap, 1)} kW</span> (−${fmt(diff, 2)} kW)`;
    } else if (activeTab === "gas") {
      const m3 = Math.round(DATA.m_gas[hoverIdx] / 11.42);
      html = `<strong>${DATA.months[hoverIdx]}</strong><br/>
        Gaz : <span class="mono">${fmt(DATA.m_gas[hoverIdx], 0)} kWh</span> (~${m3} m³)`;
    } else {
      const h = String(hoverIdx).padStart(2, "0") + "h00";
      html = `<strong>${h}</strong><br/>
        Prélèvement hiver : <span class="mono">${DATA.afn_hr_w[hoverIdx]} W</span><br/>
        Prélèvement été : <span class="mono">${DATA.afn_hr_s[hoverIdx]} W</span><br/>
        Injection solaire été : <span class="mono">${DATA.inj_hr_s[hoverIdx]} W</span><br/>
        Gaz hiver : <span class="mono">${fmt(DATA.g_hr_w[hoverIdx], 1)} kWh/h</span>`;
    }
    tooltip.innerHTML = html;
    tooltip.classList.remove("hidden");
    const tw = tooltip.offsetWidth;
    const left = Math.min(Math.max(8, found.cx - tw / 2), rect.width - tw - 8);
    tooltip.style.left = left + "px";
  }

  canvas.addEventListener("mousemove", (e) => handlePointer(e.clientX));
  canvas.addEventListener("touchstart", (e) => {
    if (e.touches[0]) handlePointer(e.touches[0].clientX);
  }, { passive: true });
  canvas.addEventListener("mouseleave", () => {
    hoverIdx = -1;
    tooltip.classList.add("hidden");
    drawChart();
  });

  function setTab(tab) {
    activeTab = tab;
    hoverIdx = -1;
    tooltip.classList.add("hidden");
    document.querySelectorAll(".tab-btn").forEach((b) => {
      const on = b.dataset.tab === tab;
      b.classList.toggle("is-active", on);
      b.setAttribute("aria-selected", on ? "true" : "false");
    });
    evSim.classList.toggle("hidden", tab !== "peak");
    renderMetrics();
    renderLegend();
    drawChart();
  }

  document.querySelectorAll(".tab-btn").forEach((b) => {
    b.addEventListener("click", () => setTab(b.dataset.tab));
  });

  sliderPeak.addEventListener("input", () => {
    peakCap = parseFloat(sliderPeak.value);
    renderEvSimulator();
    renderMetrics();
    renderLegend();
    drawChart();
  });

  sliderSolar.addEventListener("input", () => {
    solarEvKwh = parseInt(sliderSolar.value, 10);
    renderEvSimulator();
  });

  /* Machines: Night/Weekend vs Daytime Solar */
  function renderMachines() {
    document.querySelectorAll(".mode-btn").forEach((b) => {
      b.classList.toggle("is-active", b.dataset.mode === machineMode);
    });

    if (machineMode === "bolt") {
      machineCards.innerHTML = `
        <article class="machine-card is-best">
          <span class="machine-badge">Le meilleur choix</span>
          <h4>Journée ensoleillée (10h–16h)</h4>
          <div class="machine-price mono text-green">0,4 à 3,6 c€/kWh</div>
          <div class="machine-cycle">~0,01 à 0,05 € par lessive (1,5 kWh)</div>
          <p class="machine-desc">Coût réel = seulement l'injection solaire non vendue (3,61 c€ en semaine, <strong>0,38 c€ le week-end !</strong>). <strong>15× plus rentable</strong> que le tarif de nuit.</p>
        </article>
        <article class="machine-card">
          <span class="machine-badge">Avantage minuscule</span>
          <h4>Nuit ou week-end (sans soleil)</h4>
          <div class="machine-price mono">~23,2 c€/kWh</div>
          <div class="machine-cycle">~0,35 € par lessive (1,5 kWh)</div>
          <p class="machine-desc">Énergie 10,56 c€ + réseau Fluvius 5,87 c€ (identique jour/nuit !) + GSC/accises 6,80 c€. Gain vs jour : seulement <strong>1,44 c€/kWh (~2 cents par cycle)</strong>.</p>
        </article>
        <article class="machine-card">
          <span class="machine-badge">Jour gris (semaine)</span>
          <h4>Journée sans soleil (réseau)</h4>
          <div class="machine-price mono">~24,7 c€/kWh</div>
          <div class="machine-cycle">~0,37 € par lessive (1,5 kWh)</div>
          <p class="machine-desc">Énergie 12,00 c€ + frais réseau et taxes identiques. Différence de seulement <strong>2 cents par machine</strong> par rapport à la nuit.</p>
        </article>
      `;
      machineSummary.innerHTML =
        `<strong>Verdict avec Bolt Variable :</strong> non, attendre la nuit ne vaut plus vraiment la peine ! Depuis que Fluvius facture le même tarif réseau jour et nuit, l'écart chez Bolt n'est plus que de <strong>1,44 c€/kWh (~2 cents par machine)</strong>. En revanche, lancer vos machines <strong>en journée quand le soleil brille (semaine ET week-end, 10h–16h)</strong> vous fait économiser <strong>~20 à 23 c€/kWh</strong> (~30 à 35 cents par cycle) !`;
    } else {
      machineCards.innerHTML = `
        <article class="machine-card is-best">
          <span class="machine-badge">Le meilleur choix</span>
          <h4>Journée ensoleillée (10h–16h)</h4>
          <div class="machine-price mono text-green">4,00 c€/kWh</div>
          <div class="machine-cycle">~0,06 € par lessive (1,5 kWh)</div>
          <p class="machine-desc">Vous utilisez votre propre soleil au lieu de le revendre 4,00 c€ fixes : économie nette de <strong>~20 c€/kWh (~30 cents par cycle)</strong> !</p>
        </article>
        <article class="machine-card">
          <span class="machine-badge">0 € de différence</span>
          <h4>Nuit ou week-end (sans soleil)</h4>
          <div class="machine-price mono">~24,4 c€/kWh</div>
          <div class="machine-cycle">~0,37 € par lessive (1,5 kWh)</div>
          <p class="machine-desc">Chez EnergyVision, le tarif par kWh est <strong>strictement identique jour et nuit</strong> (0,00 c€ d'écart). Plus aucune raison de programmer la nuit !</p>
        </article>
        <article class="machine-card">
          <span class="machine-badge">Identique à la nuit</span>
          <h4>Journée sans soleil (réseau)</h4>
          <div class="machine-price mono">~24,4 c€/kWh</div>
          <div class="machine-cycle">~0,37 € par lessive (1,5 kWh)</div>
          <p class="machine-desc">Même prix exact que la nuit. Seule règle d'or : <strong>évitez de lancer deux gros appareils en même temps que la charge EV</strong> pour protéger votre pic mensuel.</p>
        </article>
      `;
      machineSummary.innerHTML =
        `<strong>Verdict avec EnergyVision :</strong> encore plus simple ! Le prix réseau ET le prix EnergyVision sont <strong>100 % identiques jour, nuit et week-end</strong> (0 cent d'avantage la nuit). La règle devient ultra-simple : <strong>en journée au soleil dès que possible (10h–16h)</strong>, et les jours gris <strong>quand cela vous arrange</strong> (hors recharge EV simultanée).`;
    }
  }

  document.querySelectorAll(".mode-btn").forEach((b) => {
    b.addEventListener("click", () => {
      machineMode = b.dataset.mode;
      renderMachines();
    });
  });

  /* Persistent Checklist */
  const STORAGE_KEY = "haasrode_energie_checklist_v1";
  let savedChecks = {};
  try {
    savedChecks = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
  } catch (e) {
    savedChecks = {};
  }

  document.querySelectorAll("#action-checklist input[type='checkbox']").forEach((cb) => {
    const key = cb.dataset.key;
    if (savedChecks[key]) {
      cb.checked = true;
      cb.closest(".check-row").classList.add("is-done");
    }
    cb.addEventListener("change", () => {
      savedChecks[key] = cb.checked;
      cb.closest(".check-row").classList.toggle("is-done", cb.checked);
      try { localStorage.setItem(STORAGE_KEY, JSON.stringify(savedChecks)); } catch (e) {}
    });
  });

  document.getElementById("btn-print").addEventListener("click", () => window.print());
  window.addEventListener("resize", drawChart);

  renderEvSimulator();
  renderMachines();
  setTab("elec");
})();
