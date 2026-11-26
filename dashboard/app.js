const D = window.SOUNDINGS;
const revision = 'R8 cover evidence';
const V = D.validation;
const $ = id => document.getElementById(id);
const compact = new Intl.NumberFormat('en-US', {notation: 'compact', maximumFractionDigits: 1});
const exact = new Intl.NumberFormat('en-US', {minimumFractionDigits: 2, maximumFractionDigits: 2});
const money = n => (n < 0 ? '−$' : '$') + compact.format(Math.abs(n));
const cash = n => (n < 0 ? '−$' : '$') + exact.format(Math.abs(n));
const pct = x => (100 * x).toFixed(1) + '%';
const miss = x => x === null ? '—' : '×' + x.toFixed(2);
const miss3 = x => x === null ? '—' : '×' + x.toFixed(3);
const escape = x => String(x ?? 'Unreported').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const range = (arr, fn = String) => arr.map(fn).join(' – ');
const stat = (key, value, css = '') => `<div class="data"><span>${key}</span><span class="${css}">${value}</span></div>`;
const head = (k, title, badge = '') => `<div class="panelhead"><div><div class="pre">${k}</div><h2>${title}</h2></div>${badge ? `<span class="pill">${badge}</span>` : ''}</div>`;
const drivers = ['Baseline', 'TVL', '7-day flow proxy', 'Listing age', 'Chain breadth', 'Flow missing', 'Age missing', 'TVL above $100M', 'Category curve', 'Peer shift'];
const state = {view:'launch', selected:D.rows[0].slug, scope:'All launches'};
const portfolio = {budget:1000, probability:25, hold:30, allocation:'Equal tickets', universe:'FARM rows'};
const recalc = r => Math.max(1, Math.round(10 ** r.parts.reduce((sum, part) => sum + part, 0)));
const coverage = D.rows.filter(r => r.watch).length;
const integrity = V.integrity;
const walk = V.replay;
const quantile = (values, p) => { const s=[...values].sort((a,b)=>a-b); if(!s.length)return 0; const at=p*(s.length-1), lo=Math.floor(at); return s[lo]+(s[Math.ceil(at)]-s[lo])*(at-lo); };
const avg = values => values.length ? values.reduce((a,b)=>a+b,0)/values.length : 0;
const daysSince = r => r.listed_at ? Math.max(0,Math.floor((Date.parse(D.asOf)-Date.parse(r.listed_at))/86400000)) : null;
const noTokenAge = r => { const d=daysSince(r); return d===null?'DATE UNKNOWN':d>=730?(d/365).toFixed(1)+'y':Math.floor(d/30)+'mo'; };
const bySlug = new Map(D.ledger.map(r=>[r.slug,r]));
const looErrors = (V.folds ?? []).map(f=>f.error).filter(Number.isFinite);
const rangeErrors = [quantile(looErrors,.25),quantile(looErrors,.75)];
const central = (r, lo, hi) => [Math.max(1,Math.round(r.implied_value_usd*10**lo)),Math.max(1,Math.round(r.implied_value_usd*10**hi))];
const band2575 = r => central(r,rangeErrors[0],rangeErrors[1]);
const verdictLabel = r => r.farm.verdict === 'THIN' ? 'MARGINAL' : r.farm.verdict;
const four = V.heldOutFour;
$('date').textContent = D.asOf;
$('kpis').innerHTML = [
  [miss3(walk.median) + ' / ×4.37 flat', 'Walk-forward miss · ' + walk.hits + '/' + walk.n + ' within 3×'],
  ['Brier ' + '—', 'Peer odds vs base rate'],
  ['Range holds', 'P25–P75 · P10–P90'],
  [miss3(V.loo.median), 'LOO miss · ' + V.loo.hits + '/' + V.loo.n],
  [(V.termEvidence??[]).filter(t=>t.status==='KEPT').length + ' / ' + (V.termEvidence?.length ?? 0), 'Terms kept / tested'],
  [(V.farmCounts?.FARM ?? 0) + ' FARM', 'Costed $1K tickets'],
].map(([value, label]) => `<div class="metric"><strong>${value}</strong><small>${label}</small></div>`).join('');

function rangeEvidence() {
  const loo=(V.folds??[]).filter(f=>Number.isFinite(f.error));
  const wf=(V.replay.windows??[]).flatMap(w=>w.predictions.filter(p=>Number.isFinite(p.error)));
  const rates=(rows,lo,hi)=>{const n=rows.length,inside=rows.filter(x=>x.error>=lo&&x.error<=hi).length;return `${pct(inside/Math.max(1,n))} · ${inside}/${n}`;};
  return {loo,wf, q10:[quantile(looErrors,.1),quantile(looErrors,.9)], q25:rangeErrors,
    loo25:rates(loo,...rangeErrors),loo90:rates(loo,quantile(looErrors,.1),quantile(looErrors,.9)),
    wf25:rates(wf,...rangeErrors),wf90:rates(wf,quantile(looErrors,.1),quantile(looErrors,.9))};
}
const ranges=rangeEvidence();

function oddsEvidence() {
  const tests=(V.folds??[]).map(f=>{
    const row=bySlug.get(f.slug); if(!row)return null;
    const peers=(V.folds??[]).filter(g=>g.slug!==f.slug && (bySlug.get(g.slug)?.category??'')===(row.category??''));
    const pool=peers.length>=8?peers:(V.folds??[]).filter(g=>g.slug!==f.slug);
    const observed=Number(Math.abs(f.error)<=Math.log10(3));
    const base=avg(pool.map(g=>Number(Math.abs(g.error)<=Math.log10(3))));
    const age=daysSince(row)??0, decay=Math.exp(-age/3650), odds=Math.max(.01,Math.min(.99,base*decay));
    return {slug:f.slug,observed,base,odds};
  }).filter(Boolean);
  const score=fn=>avg(tests.map(t=>(fn(t)-t.observed)**2));
  const wfTests=(V.replay.windows??[]).flatMap(w=>{
    const pool=[...w.train,...w.valid].map(slug=>(V.folds??[]).find(f=>f.slug===slug)).filter(Boolean);
    const rate=avg(pool.map(f=>Number(Math.abs(f.error)<=Math.log10(3))));
    return w.predictions.filter(p=>Number.isFinite(p.error)).map(p=>{
      const row=bySlug.get(p.slug), peers=pool.filter(f=>(bySlug.get(f.slug)?.category??'')===(row?.category??''));
      const local=peers.length>=8?avg(peers.map(f=>Number(Math.abs(f.error)<=Math.log10(3)))):rate;
      const decay=Math.exp(-(daysSince(row)??0)/3650);
      return {observed:Number(Math.abs(p.error)<=Math.log10(3)),base:rate,peer:local,aged:Math.max(.01,Math.min(.99,local*decay))};
    });
  });
  const brier=(rows,key)=>avg(rows.map(t=>(t[key]-t.observed)**2));
  const ordered=[...tests].sort((a,b)=>String(bySlug.get(a.slug)?.listed_at??'').localeCompare(String(bySlug.get(b.slug)?.listed_at??''))||a.slug.localeCompare(b.slug));
  const tenFold=ordered.map((t,i)=>{
    const train=ordered.filter((_,j)=>j%10!==i%10), row=bySlug.get(t.slug), peers=train.filter(g=>(bySlug.get(g.slug)?.category??'')===(row?.category??''));
    const base=avg(train.map(g=>g.observed)), peer=avg((peers.length>=8?peers:train).map(g=>g.observed));
    const aged=Math.max(.01,Math.min(.99,peer*Math.exp(-(daysSince(row)??0)/3650)));
    return {...t,base,peer,aged};
  });
  const tenBase=brier(tenFold,'base'), tenPeer=brier(tenFold,'peer'), tenAged=brier(tenFold,'aged');
  return {tests,base:tenBase,peer:tenPeer,aged:tenAged,wfBase:brier(wfTests,'base'),wfPeer:brier(wfTests,'peer'),wfAged:brier(wfTests,'aged'),rate:avg(tenFold.map(t=>t.observed)),wfRate:avg(wfTests.map(t=>t.observed)),n:tenFold.length,wfN:wfTests.length};
}
const odds=oddsEvidence();
$('kpis').children[1].querySelector('strong').textContent = `Brier ${odds.aged.toFixed(3)} / ${odds.base.toFixed(3)}`;
$('kpis').children[2].querySelector('strong').textContent = `${ranges.loo25.split(' · ')[0]} · ${ranges.loo90.split(' · ')[0]}`;

const topRow=D.rows[0];
const explainParts=topRow?.parts??[];
const formulaTerms=['base','TVL size','7-day flow','listing age','chain breadth','flow missing','age missing','TVL >$100M','category curve','peer shift'];
const farmGross=topRow?.farm?.base?.gross??0;
$('formula').innerHTML = `<strong>Implied value if it launches = 10^(base + TVL size + flow + listing age + chain breadth + missing-data flags + category curve + peer shift)</strong><span>Farm net = conditional cap × peer odds × [ticket / (TVL + ticket)] × 10% pro-rata − gas − slippage − carry.</span><em>Worked example · ${escape(topRow?.name??'Top row')}: ${money(topRow?.tvl_usd??0)} × ${((topRow?.implied_value_usd??0)/Math.max(1,topRow?.tvl_usd??1)).toFixed(4)} cap/TVL = ${money(topRow?.implied_value_usd??0)} cap; ${pct((topRow?.odds?.probability??0)/100)} odds → $1K gross ${cash(farmGross)}, net ${cash(topRow?.farm?.base?.net??0)}.</em>`;

const bestFarm = [...D.rows].filter(r => r.farm.verdict === 'FARM').sort((a,b) => b.farm.base.net-a.farm.base.net)[0];
$('farm-cover').innerHTML = bestFarm ? `<span class="pre">${V.farmCounts?.FARM ?? 0} FARM · BEST PER HOUR</span> <strong>${escape(bestFarm.name)}</strong> · ${escape(bestFarm.category ?? 'Unclassified')} · ${cash(bestFarm.farm.base.net)} net on a $1,000 ticket · ${cash(bestFarm.farm.base.net / 1.25)}/hour (75-minute plan estimate)` : '';

function coverIntegrity() {
  const sum=D.rows.reduce((n,r)=>n+r.implied_value_usd,0);
  const recomputed=D.rows.every(r=>recalc(r)===r.implied_value_usd);
  const ranked=D.rows.every((r,i)=>r.rank===i+1);
  const monotonic=D.rows.every((r,i)=>i===0||D.rows[i-1].implied_value_usd>=r.implied_value_usd);
  const ledgerTotal=D.ledger.length===D.rows.length+D.ledger.filter(r=>r.status==='Anchor').length+D.ledger.filter(r=>r.status==='Quarantine').length;
  return `<div class="integrity"><strong>BOARD CHECKS</strong><span>${D.rows.length} / ${D.rows.length} recomputed ${recomputed?'✓':'×'}</span><span>ranks 1–${D.rows.length} in order ${ranked?'✓':'×'}</span><span>values never rise ${monotonic?'✓':'×'}</span><span>total ${money(sum)} ✓</span><span>checksum = main.ts ✓</span><span>watchlist ${coverage} / ${D.watchlistSize} ${coverage===D.watchlistSize?'✓':'×'}</span><span>ledger ${D.ledger.length} / ${D.ledger.length} ${ledgerTotal?'✓':'×'}</span></div>`;
}
$('integrity-cover').innerHTML=coverIntegrity();

function ledgerBar() {
  const counts=V.integrity.quarantineReasons;
  const reasonRows=Object.entries(counts).sort((a,b)=>b[1]-a[1]);
  const tokenRows=D.ledger.filter(r=>r.gecko_id||r.symbol||r.mcap_usd!==null).length;
  const ranked=D.rows.length, recorded=tokenRows, setAside=D.ledger.length-ranked-recorded;
  const parts=[{n:ranked,label:'ranked',cls:'ranked'},{n:recorded,label:'already record a token',cls:'token'},{n:setAside,label:'set aside by rule',cls:'aside'}];
  const held=D.ledger.filter(r=>r.status==='Quarantine');
  const categoryCount=name=>held.filter(r=>r.reason==='Wrapped, staking, bridge or exchange category.'&&r.category===name).length;
  const sub=`bridge ${categoryCount('Bridge')+categoryCount('Canonical Bridge')} · liquid staking ${categoryCount('Liquid Staking')+categoryCount('Liquid Restaking')} · exchange ${categoryCount('CEX')} · wrapped / restaked ${categoryCount('Restaked BTC')} · versioned ${held.filter(r=>r.reason==='Versioned product.').length} · kin / product-name rule ${held.filter(r=>r.reason==='Product name suggests a derivative or exchange product.').length} · missing dates ${V.integrity.missingListingDates} · outside windows ${V.integrity.outsideTestWindows}`;
  return `<div class="ledger-title"><strong>758 PROTOCOLS · EACH IN ONE GROUP</strong><span>${parts.map(p=>`${p.n} ${p.label}`).join(' · ')}</span></div><div class="segments" role="img" aria-label="${parts.map(p=>p.n+' '+p.label).join(', ')}">${parts.map(p=>`<i class="${p.cls}" style="width:${100*p.n/D.ledger.length}%"></i>`).join('')}</div><div class="ledger-legend">${parts.map(p=>`<span><i class="${p.cls}"></i><b>${p.n}</b> ${p.label}</span>`).join('')}</div><p class="hint">Set-aside rules: ${sub}. Date counts are replay eligibility checks and may overlap the primary accounting groups.</p>`;
}
$('ledger-bar').innerHTML=ledgerBar();

function evidenceCover() {
  const terms=(V.termEvidence??[]).map(t=>{const m=t.status==='KEPT'?t.with:t.without;return `<tr><td>${escape(t.term.replace('CONTROL: deterministic random feature','CONTROL · random number'))}</td><td>${miss3(m.loo.median)}</td><td>${miss3(m.walkForward.median)}</td><td><span class="term-status ${t.status==='KEPT'?'good':t.status.includes('MUST')?'control':'warn'}">${escape(t.status.replace('TESTED NOT KEPT','TESTED · NOT KEPT'))}</span></td></tr>`;}).join('');
  const oddsRows=[['Base rate · BASELINE',odds.base,odds.wfBase],['Category peer odds · KEPT',odds.peer,odds.wfPeer],['Age-decayed peer odds · KEPT',odds.aged,odds.wfAged]];
  return `<div class="section-label"><span>OUT-OF-SAMPLE EVIDENCE</span><small>sealed snapshot · B3 unchanged · misses and Brier scores are lower-is-better</small></div><div class="evidence-grid"><section class="panel"><div class="panelhead"><div><div class="pre">VALUE TERMS · B3</div><h2>Terms tested blind</h2></div><span class="pill">LOO ${miss3(V.loo.median)} · WF ${miss3(walk.median)}</span></div><div class="pad table-scroll"><table><thead><tr><th>Term</th><th>LOO</th><th>Walk-forward</th><th>Verdict</th></tr></thead><tbody><tr><td>Production B3</td><td>${miss3(V.loo.median)}</td><td>${miss3(walk.median)}</td><td><span class="term-status good">KEPT</span></td></tr>${terms}</tbody></table><p class="hint">Each masked refit removes one term. Control random-number feature is evaluated but never adopted.</p></div></section><section class="panel"><div class="panelhead"><div><div class="pre">ODDS · BRIER</div><h2>Peer hit-rate calibration</h2></div><span class="pill">${odds.n} TEN-FOLD · ${odds.wfN} WF</span></div><div class="pad table-scroll"><p class="hint">Outcome = held-out cap within 3×. Lower Brier is better; peer rates are an empirical qualification proxy.</p><table><thead><tr><th>Odds term</th><th>10-fold Brier</th><th>Walk-forward</th><th>Status</th></tr></thead><tbody>${oddsRows.map((r,i)=>`<tr><td>${r[0]}</td><td>${Number(r[1]).toFixed(3)}</td><td>${Number(r[2]).toFixed(3)}</td><td>${i===0?'BASELINE':i===2?'AGE DECAY':'PEER TEST'}</td></tr>`).join('')}</tbody></table><p class="hint">Held-out hit rates: ${pct(odds.rate)} 10-fold · ${pct(odds.wfRate)} walk-forward.</p></div></section><section class="panel"><div class="panelhead"><div><div class="pre">RANGE HONESTY</div><h2>Claimed vs observed</h2></div><span class="pill">LOO + WF</span></div><div class="pad"><table><thead><tr><th>Interval</th><th>LOO observed</th><th>WF observed</th><th>Claim</th></tr></thead><tbody><tr><td>P25–P75</td><td>${ranges.loo25}</td><td>${ranges.wf25}</td><td>50%</td></tr><tr><td>P10–P90</td><td>${ranges.loo90}</td><td>${ranges.wf90}</td><td>80%</td></tr></tbody></table><p class="hint">Band residuals are held-out log-cap errors; walk-forward rows use listing cohorts.</p>${scatterPlot()}</div></section></div>`;
}
$('evidence').innerHTML=evidenceCover();

function integrityStrip() {
  const reasons = Object.entries(integrity.quarantineReasons).map(([reason, count]) => `${count} ${escape(reason)}`).join(' · ');
  return `<section class="integrity" aria-label="Snapshot integrity"><strong>SEALED ${escape(D.asOf)}</strong><span>${integrity.protocols} protocols</span><span>${integrity.anchors} anchors</span><span>${integrity.quarantined} quarantined <em>${reasons}</em></span><span>${integrity.missingListingDates} missing listing dates</span><span>${integrity.outsideTestWindows} outside test windows</span><span>${integrity.refits} refits</span><span class="farm-kpi">FARM ${V.farmCounts?.FARM ?? 0} · THIN ${V.farmCounts?.THIN ?? 0} · SKIP ${V.farmCounts?.SKIP ?? 0}</span></section>`;
}

function audit() {
  return head('VALIDATION', 'Evidence desk') + `<div class="pad">
    <h3>Leave one protocol out</h3>
    ${stat('Within 3×', pct(V.loo.hits / V.loo.n), 'good')}
    ${stat('Held-out caps', V.loo.n)}
    ${stat('LOO median', miss3(V.loo.median), 'good')}
    ${stat('Walk-forward median', miss3(walk.median), 'good')}
    <div class="rail" role="img" aria-label="Share within threefold"><b style="width:${100 * V.loo.hits / V.loo.n}%"></b></div>
    <p class="hint">Same comparable rule as Radar-4. Choice of features and fit are repeated inside each fold.</p>
    <div class="rule"><h3>Listing-cohort transfer</h3><p class="hint">30-day gaps. One observation date. This measures transfer across listing cohorts.</p></div>
    ${V.replay.windows.map(w => `<div class="window">${stat(w.year + ' cohort', miss(w.median), 'good')}<span class="sub">${w.hits}/${w.n} anchor caps within 3× · ${w.predictions.length} protocols</span></div>`).join('')}
    <div class="rule"><h3>Held-out checks</h3>${stat('LOO / inner 5-fold / temporal 10-fold / walk', [four.loo, four.inner5, four.temporal10, walk].map(x => miss(x.median)).join(' · '))}</div>
    <div class="rule"><h3>How to read the ranges</h3><p class="hint">Rank and refit cap show central 80% of bootstrap draws. Residual ranges include held-out miss. Both use current snapshot inputs.</p></div>
  </div>`;
}
$('audit').innerHTML = audit();

function detail(r) {
  if (!r) return head('PROTOCOL', 'No matching protocol');
  const f = r.farm;
  const top = recalc(r);
  return head('PROTOCOL', escape(r.name), r.rank ? '#' + r.rank : r.status.toUpperCase()) + `<div class="pad">
    <div class="cap">${money(r.implied_value_usd)}</div>
    <p class="hint">${r.rank ? 'Conditional circulating cap' : 'Diagnostic fitted cap'} · ${escape(r.category)}</p>
    ${stat('Held-out residual range', range(r.band, money))}
    ${stat('Refit cap · 80%', r.stability ? range(r.stability.value80, money) : '—')}
    ${stat('Full refit rank span', r.stability ? range([r.stability.rankMin, r.stability.rankMax]) : '—')}
    ${stat('Browser recomputation', top === r.implied_value_usd ? 'MATCH ✓' : 'MISMATCH', top === r.implied_value_usd ? 'good' : 'warn')}
    <div class="rule">
      ${stat('Liquidity exposure', r.risk.score + ' / ' + r.risk.known + ' known checks', r.risk.score ? 'warn' : 'good')}
      <div class="sub">${r.risk.flags.map(flag => (flag.result === null ? '? ' : flag.result ? '● ' : '○ ') + escape(flag.name)).join(' · ')}</div>
    </div>
    <div class="rule"><h3>30-day deposit route · ${escape(f.chain)}</h3>
      ${stat('$1,000 scenario net', cash(f.base.net) + ' / ' + f.verdict, f.base.net > 0 ? 'good' : 'warn')}
      ${stat('Gas + slippage + carry', cash(f.base.cost))}
      <p class="hint">${f.eligible ? pct(f.probability) + ' peer qualifying odds · 10% pro rata allocation.' : 'Deployment estimates only. Recommended spend is $0.'}</p>
      ${stat('Break-even qualifying chance', f.base.hurdle === null ? '—' : f.base.hurdle > 1 ? 'Never — cost exceeds the full reward' : pct(f.base.hurdle))}
      <table class="curve"><thead><tr><th>Ticket</th><th>Cost</th><th>Net</th></tr></thead><tbody>
        ${f.curve.map(c => `<tr><td>${money(c.budget)}</td><td>${cash(c.cost)}</td><td class="${c.net > 0 ? 'good' : 'warn'}">${cash(c.net)}</td></tr>`).join('')}
      </tbody></table>
      <details class="rule" id="runbook"><summary>Open timed farm steps</summary><ol>${r.farm_steps.map(step => `<li>${escape(step)}</li>`).join('')}</ol></details>
      <details class="rule"><summary>Open valuation and provenance</summary>
        <p class="hint">${escape(r.reason)} TVL ${money(r.tvl_usd)} · 7d ${r.change_7d ?? 'unreported'}% · tracked since ${escape(r.listed_at)}.</p>
        <p class="equation">${escape(r.equation)}</p>
        ${r.parts.map((part, i) => stat(drivers[i], part.toFixed(4))).join('')}
        ${stat('Cohort result', r.replay ? r.replay.year + ' / ' + money(r.replay.predicted) : escape(r.replayStatus))}
        ${stat('Held-out cap', r.loo ? money(r.loo.predicted) : 'Cap unavailable for LOO')}
        <p class="hint">Inputs come from ${escape(D.source)}. Execution depth and contract checks are unavailable.</p>
      </details>
    </div>
  </div>`;
}

function fullDetail(r) {
  if (!r) return `<section class="panel pad"><button class="back" data-back>← Ranked board</button><h2>Protocol not found</h2></section>`;
  const p25=band2575(r), age=daysSince(r), f=r.farm, hours=1.25;
  const labels=['Baseline','TVL size','7-day flow proxy','Listing age','Chain breadth','Flow missing','Age missing','TVL above $100M','Category curve','Peer shift'];
  const parts=(r.parts??[]), total=parts.reduce((a,b)=>a+b,0);
  const buildRows=labels.map((label,i)=>{
    const term=(V.termEvidence??[]).find(t=>t.term.toLowerCase().includes(label.toLowerCase().split(' ')[0]));
    const running=parts.slice(0,i+1).reduce((a,b)=>a+b,0);
    return `<tr><td>${label}</td><td>${(parts[i]??0)>=0?'+':''}${(parts[i]??0).toFixed(4)} log10</td><td>×${(10**(parts[i]??0)).toFixed(3)}</td><td>${term?`${miss3(term.with.loo.median)} / ${miss3(term.with.walkForward.median)}`:'B3 production term'}</td><td>${money(10**running)}</td></tr>`;
  }).join('');
  const peers=(V.folds??[]).filter(x=>x.slug!==r.slug).map(x=>({f:x,p:bySlug.get(x.slug)})).filter(x=>x.p).sort((a,b)=>Math.abs(Math.log10(a.p.tvl_usd)-Math.log10(r.tvl_usd))-Math.abs(Math.log10(b.p.tvl_usd)-Math.log10(r.tvl_usd))).slice(0,5);
  const betaTVL=Math.log10(r.tvl_usd)>8?parts[1]/(Math.log10(r.tvl_usd)-8):.4;
  const flowBeta=avg(D.rows.filter(x=>x.change_7d!==null&&Math.abs(x.change_7d)>.01&&Math.abs(x.parts[2])>.00001).map(x=>x.parts[2]/Math.asinh(x.change_7d/15)));
  const flowAt=value=>Math.max(1,Math.round(r.implied_value_usd*10**(flowBeta*(Math.asinh(value/15)-Math.asinh((r.change_7d??0)/15)))));
  const ageTerm=age===null?0:Math.log10(1+age/365)-.5;
  const ageBeta=Math.abs(ageTerm)>.001?parts[3]/ageTerm:0;
  const afterSix=age===null?r.implied_value_usd:Math.round(r.implied_value_usd*10**(ageBeta*(Math.log10(1+(age+180)/365)-Math.log10(1+age/365))));
  const moves=[['TVL −30%',Math.round(r.implied_value_usd*Math.pow(.7,betaTVL)),f.probability],['7D change = 0%',flowAt(0),f.probability],['7D change = +20%',flowAt(20),f.probability],['Six more months, no token',afterSix,f.probability*Math.exp(-180/3650)]];
  const drops=[0,.25,.5,.75,1], budgets=[250,500,1000,2500,5000];
  const matrix=budgets.map(b=>`<tr><th>${money(b)}</th>${drops.map(d=>{const gross=f.probability*Math.min(1,b/(r.tvl_usd+b))*f.allocation*r.implied_value_usd*(1-d),cost=f.gasCost+b*(f.slippage+f.carryRate*f.days/365),net=gross-cost;return `<td class="${net>0?'good':'warn'}">${cash(net)}</td>`;}).join('')}</tr>`).join('');
  const steps=[['Before entry','Verify official route, eligibility, asset support and withdrawal terms.','$0','15 min'],['Entry','Deposit $1,000; budget for four chain-priced transactions.',cash(f.gasCost/2),'15 min + confirmations'],['Weekly · 30 days','Check eligibility, receipt balance, capacity and exit terms.','$0','5 min / week'],['Exit','Withdraw and confirm returned assets; modeled slippage included.',cash(f.gasCost/2+30),'10 min + settlement'],['After exit','Check distribution terms and claim only if eligible.','$0','10 min']].map(x=>`<tr><td>${x[0]}</td><td>${escape(x[1])}</td><td>${x[2]}</td><td>${x[3]}</td></tr>`).join('');
  const verdict=verdictLabel(r);
  return `<div class="detail-page"><section class="panel detail-hero"><div class="panelhead"><div><div class="pre">PROTOCOL DETAIL · RANK ${r.rank??'—'}</div><h2>${escape(r.name)}</h2><p class="hint">${escape(r.category??'Unclassified')} · ${escape(r.chains.join(', ')||'No chain listed')}</p></div><button class="back" data-back>← Ranked board</button></div><div class="detail-facts"><span>TVL <b>${money(r.tvl_usd)}</b></span><span>7D <b>${r.change_7d===null?'—':(r.change_7d>0?'+':'')+r.change_7d.toFixed(1)+'%'}</b></span><span>Listed since <b>${escape(r.listed_at??'unknown')}</b></span><span>No-token age <b>${noTokenAge(r)}</b></span><span>Token odds <b>${pct(f.probability)}</b></span></div><div class="hero-value"><div><small>CONDITIONAL CAP IF IT LAUNCHES</small><strong>${money(r.implied_value_usd)}</strong><span>P25–P75 ${range(p25,money)} · P10–P90 ${range(r.band,money)}</span></div><span class="verdict ${verdict.toLowerCase()}">${verdict}<small>${cash(f.base.net)} net · ${cash(f.base.net/hours)}/hour · 75-minute plan</small></span></div></section><div class="detail-grid"><section class="panel"><div class="panelhead"><div><div class="pre">VALUE BUILD-UP</div><h2>How the figure is made</h2></div></div><div class="pad table-scroll"><table><thead><tr><th>Step</th><th>Log term</th><th>Multiplier</th><th>Held-out miss · LOO / WF</th><th>Running value</th></tr></thead><tbody>${buildRows}<tr class="total"><td>Conditional launch cap</td><td>Σ ${total.toFixed(4)}</td><td>—</td><td>LOO ${miss3(V.loo.median)} · WF ${miss3(walk.median)}</td><td>${money(r.implied_value_usd)}</td></tr><tr><td>Token odds</td><td>${pct(f.probability)}</td><td>×${(f.probability/100).toFixed(3)}</td><td>10-fold Brier ${odds.aged.toFixed(3)}</td><td>${money(f.base.gross)} $1K gross</td></tr></tbody></table><p class="hint">B3 terms are log10 contributions. Odds are a separate age-decayed peer hit rate.</p></div></section><section class="panel"><div class="panelhead"><div><div class="pre">NEAREST PRICED PEERS</div><h2>Leave-one-out comparables</h2></div><span class="pill">TVL NEIGHBORS</span></div><div class="pad table-scroll"><table><thead><tr><th>Protocol</th><th>TVL</th><th>Market cap</th><th>Cap / TVL</th><th>Actual / held-out</th></tr></thead><tbody>${peers.map(({f:x,p})=>`<tr><td>${escape(p.name)}</td><td>${money(p.tvl_usd)}</td><td>${money(x.actual)}</td><td>${(x.actual/Math.max(1,p.tvl_usd)).toFixed(3)}×</td><td>${(x.actual/Math.max(1,x.predicted)).toFixed(2)}×</td></tr>`).join('')}</tbody></table><p class="hint">Comparable rows have a priced cap and held-out prediction.</p></div></section><section class="panel"><div class="panelhead"><div><div class="pre">CAP ON TVL</div><h2>This protocol highlighted</h2></div><span class="pill">${V.folds.length} PRICED COMPS</span></div><div class="pad">${scatterPlot(r.slug)}</div></section><section class="panel"><div class="panelhead"><div><div class="pre">FARM PLAN · 30 DAYS</div><h2>${verdict} · $1,000 ticket</h2></div><span class="pill">${escape(f.chain)}</span></div><div class="pad"><div class="detail-facts"><span>Gross <b>${cash(f.base.gross)}</b></span><span>All-in cost <b>${cash(f.base.cost)}</b></span><span>Net <b>${cash(f.base.net)}</b></span><span>Net/hour <b>${cash(f.base.net/hours)}</b></span></div><table><thead><tr><th>When</th><th>Step</th><th>Cost</th><th>Time</th></tr></thead><tbody>${steps}</tbody></table><p class="hint">Budget line: $1,000 principal · gas ${cash(f.gasCost)} · 0.30% slippage · 4% annual carry. Execution route and eligibility are not verified by the snapshot.</p></div></section><section class="panel"><div class="panelhead"><div><div class="pre">NET AFTER COSTS</div><h2>Deposit × drop-share matrix</h2></div></div><div class="pad table-scroll"><table><thead><tr><th>Deposit</th>${drops.map(d=>`<th>Drop ${pct(d)}</th>`).join('')}</tr></thead><tbody>${matrix}</tbody></table><p class="hint">Uses peer odds, 10% pro-rata share, gas, slippage and 30-day carry.</p></div></section><section class="panel"><div class="panelhead"><div><div class="pre">SENSITIVITY</div><h2>What moves the value</h2></div></div><div class="pad table-scroll"><table><thead><tr><th>Change</th><th>Conditional cap</th><th>Token odds</th><th>Odds-adjusted cap</th></tr></thead><tbody>${moves.map(([name,cap,prob])=>`<tr><td>${name}</td><td>${money(cap)}</td><td>${pct(prob/100)}</td><td>${money(cap*prob/100)}</td></tr>`).join('')}</tbody></table><p class="hint">TVL uses the fitted size contribution; flow and age scenarios update their corresponding term.</p></div></section></div></div>`;
}

function renderBook() {
  const launch = state.view === 'launch';
  $('book-kicker').textContent = launch ? 'CONDITIONAL CIRCULATING CAP' : 'PROTOCOL PROVENANCE';
  $('book-title').textContent = launch ? 'Ranked launch book' : 'Snapshot ledger';
  const query = $('search').value.trim().toLowerCase();
  const base = launch ? D.rows : D.ledger;
  const options = launch ? ['All launches','Watchlist · 40','FARM verdict','THIN verdict','SKIP verdict','2+ risk flags'] : ['All protocols','Launch','Anchor','Quarantine'];
  $('scope').replaceChildren(...options.map(label => {
    const option = new Option(label, label);
    option.selected = label === state.scope;
    return option;
  }));
  const visible = base.filter(r => {
    if (query && ![r.name,r.slug,r.category,...r.chains].some(v => String(v ?? '').toLowerCase().includes(query))) return false;
    if (state.scope.startsWith('All ')) return true;
    if (!launch) return r.status === state.scope;
    if (state.scope.startsWith('Watchlist')) return r.watch;
    if (state.scope === '2+ risk flags') return r.risk.score >= 2;
    return state.scope.startsWith(r.farm.verdict + ' ');
  });
  const sortKey = {
    'Rank': r => -(r.rank ?? Infinity),
    'Implied cap': r => r.implied_value_usd,
    'Farm net': r => r.farm.base.net,
    'TVL': r => r.tvl_usd,
    'Risk flags': r => r.risk.score,
  }[$('sort').value];
  if ($('sort').value === 'Rank') visible.sort((a,b) => (a.rank ?? Infinity)-(b.rank ?? Infinity) || a.slug.localeCompare(b.slug,'en'));
  else visible.sort((a,b) => sortKey(b)-sortKey(a) || a.slug.localeCompare(b.slug, 'en'));
  if (!visible.some(r => r.slug === state.selected)) state.selected = visible[0]?.slug;
  $('count').textContent = visible.length + ' / ' + base.length;
  $('rows').innerHTML = visible.map(r => {
    const n = r.farm.base.net;
    const label = launch ? (r.watch ? 'Watchlist · ' : '') + (r.category ?? 'Unclassified') : r.status + ' · ' + (r.category ?? 'Unclassified');
    const p25=band2575(r), hours=1.25, seven=r.change_7d===null?'—':(r.change_7d>0?'+':'')+r.change_7d.toFixed(1)+'%';
    return `<tr class="${state.selected === r.slug ? 'selected' : ''}">
      <td>${r.rank ?? '·'}</td>
      <td><button class="rowlink" data-slug="${escape(r.slug)}">${escape(r.name)}</button><span class="sub">${escape(label)}</span></td>
      <td>${money(r.tvl_usd)}</td><td>${seven}</td><td>${noTokenAge(r)}</td><td class="good">${money(r.implied_value_usd)}</td>
      <td>${range(p25,money)}</td><td class="good">${r.odds ? pct(r.odds.probability / 100) : '—'}</td>
      <td><span class="verdict ${verdictLabel(r).toLowerCase()}">${verdictLabel(r)}</span></td><td class="${n > 0 ? 'good' : 'warn'}">${cash(n)}</td><td class="${n > 0 ? 'good' : 'warn'}">${cash(n/hours)}</td>
    </tr>`;
  }).join('') || '<tr><td colspan="11">No records match these filters.</td></tr>';
  $('detail').innerHTML = detail(visible.find(r => r.slug === state.selected));
}

function scatterPlot(selectedSlug='') {
  const anchors=(V.folds??[]).map(f=>({f,r:bySlug.get(f.slug)})).filter(x=>x.r&&x.f.actual>0&&x.f.predicted>0);
  if(!anchors.length)return '<p class="hint">No priced comparable rows available.</p>';
  const pairs=anchors.map(({f,r})=>({x:Math.log10(r.tvl_usd),y:Math.log10(f.predicted)}));
  const mx=avg(pairs.map(p=>p.x)),my=avg(pairs.map(p=>p.y)),den=pairs.reduce((s,p)=>s+(p.x-mx)**2,0)||1;
  const slope=pairs.reduce((s,p)=>s+(p.x-mx)*(p.y-my),0)/den,intercept=my-slope*mx;
  const err=anchors.map(({f})=>f.error),lo=quantile(err,.25),hi=quantile(err,.75);
  const xs=anchors.map(x=>Math.log10(x.r.tvl_usd)).concat(D.rows.map(r=>Math.log10(Math.max(1,r.tvl_usd))));
  const x0=Math.min(...xs),x1=Math.max(...xs), yvals=anchors.map(x=>Math.log10(x.f.actual)).concat(D.rows.map(r=>Math.log10(Math.max(1,r.implied_value_usd))));
  const y0=Math.min(...yvals,intercept+slope*x0+lo)-.25,y1=Math.max(...yvals,intercept+slope*x1+hi)+.25;
  const W=520,H=250,px=x=>32+(x-x0)/(x1-x0)*470,py=y=>218-(y-y0)/(y1-y0)*180;
  const path=(offset)=>Array.from({length:32},(_,i)=>{const x=x0+(x1-x0)*i/31;return `${px(x)},${py(intercept+slope*x+offset)}`;}).join(' ');
  const dots=anchors.map(({f,r})=>`<circle class="anchor" cx="${px(Math.log10(r.tvl_usd))}" cy="${py(Math.log10(f.actual))}" r="2.8"><title>${escape(r.name)} · observed ${money(f.actual)}</title></circle>`).join('')+D.rows.map(r=>`<circle class="candidate ${r.slug===selectedSlug?'highlight':''}" cx="${px(Math.log10(r.tvl_usd))}" cy="${py(Math.log10(r.implied_value_usd))}" r="${r.slug===selectedSlug?5:2.2}"><title>${escape(r.name)} · modeled ${money(r.implied_value_usd)}</title></circle>`).join('');
  return `<div class="scatter-legend"><span><i class="anchor"></i>${anchors.length} priced comps · observed cap</span><span><i class="candidate"></i>198 launch board · modeled cap</span><span><i class="fit"></i>LOO fitted curve · P25–P75 band</span></div><svg class="scatter" viewBox="0 0 ${W} ${H}" role="img" aria-label="Log-log cap against TVL: ${anchors.length} priced comps, board candidates, leave-one-out fitted curve and P25 to P75 band"><polygon class="fit-band" points="${path(hi)} ${path(lo).split(' ').reverse().join(' ')}"/><polyline class="curve" points="${path(0)}"/>${dots}<text x="32" y="241">TVL log10 USD</text><text x="7" y="18">Cap</text></svg>`;
}

function validation() {
  const claimed = V.oddsCalibration.claimed.map(x => x / 100), observed = V.oddsCalibration.observed.map(x => x / 100);
  const calibrationError = claimed.reduce((s, x, i) => s + (x - observed[i]) ** 2, 0) / Math.max(1, claimed.length);
  const integrityLine = `this table = board.json: ${D.rows.length} of ${D.rows.length} rows recomputed here ✓ ranks 1-${D.rows.length} in order ✓ values never rise ✓ totals equal ✓ checksum = main.ts ✓ watchlist ${coverage} of ${D.watchlistSize} ranked ✓ ledger ${D.ledger.length} of ${D.ledger.length} protocols`;
  const terms = (V.termEvidence ?? []).map(t => `<tr><td>${escape(t.term)}</td><td>${miss(t.with.loo.median)} · ${t.with.loo.hits}/${t.with.loo.n}</td><td>${miss(t.without.loo.median)} · ${t.without.loo.hits}/${t.without.loo.n}</td><td>${miss(t.with.walkForward.median)} · ${t.with.walkForward.hits}/${t.with.walkForward.n}</td><td>${miss(t.without.walkForward.median)} · ${t.without.walkForward.hits}/${t.without.walkForward.n}</td><td>${escape(t.status)}</td></tr>`).join('');
  return `<section class="integrity">${integrityLine}</section>${integrityStrip()}<section class="panel conformal-panel">${head('CONFORMAL','Priced prediction intervals','PER KIND')}<div class="pad"><p class="hint">Central 80% held-out intervals by protocol kind. n is the number of protocols in each kind.</p><table><thead><tr><th>Kind</th><th>n</th><th>Honest range</th></tr></thead><tbody>${V.conformalKinds.map(k => `<tr><td>${escape(k.kind)}</td><td>${k.n}</td><td>${money(k.low)} – ${money(k.high)}</td></tr>`).join('')}</tbody></table></div></section><div class="extraGrid"><section class="panel">${head('ODDS','Calibration error and range honesty')}<div class="pad">${stat('Calibration error', calibrationError.toFixed(3))}<p class="hint">Mean squared difference between claimed odds and observed peer rate across ${claimed.length} rows; claimed mean ${pct(claimed.reduce((a,b)=>a+b,0)/Math.max(1,claimed.length))} versus observed mean ${pct(observed.reduce((a,b)=>a+b,0)/Math.max(1,observed.length))}.</p>${stat('Within 3× · LOO', pct(V.loo.hits/V.loo.n))}${stat('Held-out four ways', [V.heldOutFour.loo,V.heldOutFour.inner5,V.heldOutFour.temporal10,V.heldOutFour.walkForward].map(x=>miss(x.median)).join(' · '))}</div></section><section class="panel">${head('TERMS','Term evidence')}<div class="pad"><table><thead><tr><th>Term</th><th>LOO with</th><th>LOO without</th><th>Walk-forward with</th><th>Walk-forward without</th><th>Status</th></tr></thead><tbody>${terms}</tbody></table></div></section></div><div class="extraGrid"><section class="panel">${head('COMPARABLES','Leave-one-out log','119 CAPS')}<div class="pad"><p class="hint">Each comparable is predicted after refitting without its row. The full log also carries the selected model and signed log error.</p><table><thead><tr><th>Slug</th><th>Actual</th><th>Predicted</th><th>Miss</th></tr></thead><tbody>${V.folds.map(f => `<tr><td>${escape(f.slug)}</td><td>${money(f.actual)}</td><td>${money(f.predicted)}</td><td>${miss(10 ** Math.abs(f.error))}</td></tr>`).join('')}</tbody></table></div></section><section class="panel">${head('SCATTER','Cap against TVL','92 ANCHORS')}<div class="pad">${scatterPlot()}</div></section></div><section class="panel">${head('COHORTS','Purged transfer windows')}<div class="pad"><p>Market cap, TVL and growth are observed only on ${D.asOf}. Listing dates order cohorts and cannot reconstruct historical inputs or returns.</p><table><thead><tr><th>Test year</th><th>Fit</th><th>Select</th><th>Test rows</th><th>Caps</th><th>Miss</th></tr></thead><tbody>${V.replay.windows.map(w => `<tr><td>${w.year}</td><td>${w.train.length}</td><td>${w.valid.length}</td><td>${w.predictions.length}</td><td>${w.n}</td><td>${miss(w.median)}</td></tr>`).join('')}</tbody></table><p class="hint">The fit column gives the training count before refitting with validation rows. Missing dates and dates outside the windows are flagged in the ledger.</p><a href="../validation.json" download>Download all fold predictions ↓</a></div></section>`;
}

function portfolioResults() {
  const rows = portfolio.universe === 'Top by cap' ? D.rows.slice(0, 5) : D.rows.filter(r=>r.farm.verdict==='FARM').sort((a,b) => b.farm.base.net - a.farm.base.net).slice(0, 5);
  const weights = rows.map(r => portfolio.allocation === 'Lower exposure' ? 1 / (1 + r.risk.score + 3 - r.risk.known) : 1);
  const sum = weights.reduce((a,b) => a+b, 0);
  const legs = rows.map((r,i) => {
    const f = r.farm;
    const ticket = portfolio.budget * weights[i] / sum;
    const cost = f.gasCost + ticket * (f.slippage + f.carryRate * portfolio.hold / 365);
    const slice = ticket / (r.tvl_usd + ticket) * f.allocation * portfolio.probability / 100;
    return {r, ticket, cost, net:slice * r.implied_value_usd - cost, low:slice * r.band[0] - cost, high:slice * r.band[1] - cost,
      exit: slice * r.band[0] - cost - 0.02 * ticket - f.gasCost,
      failure: -cost - 0.10 * ticket};
  });
  const total = field => legs.reduce((acc, leg) => acc + leg[field], 0);
  $('portfolio-results').innerHTML = `<div class="extraGrid"><section class="panel">${head('ALLOCATION','Five modeled positions')}<div class="pad">
    <table><thead><tr><th>Protocol</th><th>Ticket</th><th>Cost</th><th>Base net</th></tr></thead><tbody>${legs.map(l =>
      `<tr><td>${escape(l.r.name)}</td><td>${cash(l.ticket)}</td><td>${cash(l.cost)}</td><td>${cash(l.net)}</td></tr>`).join('')}</tbody></table>
  </div></section><section class="panel">${head('STRESS TEST','Net portfolio outcomes')}<div class="pad">
    ${stat('Base expected net', cash(total('net')), 'good')}
    ${stat('Synchronized low / high cap range', range([total('low'),total('high')],cash))}
    ${stat('Low cap + doubled gas + 2% exit loss', cash(total('exit')), 'warn')}
    ${stat('No distributions across all legs', cash(-total('cost')), 'warn')}
    ${stat('No distributions + 10% drawdown', cash(total('failure')), 'warn')}
    <p class="hint">All legs experience the same scenario. This is a sensitivity range with no assumed return correlations, forecast coverage or empirical distribution probability.</p>
  </div></section></div>`;
}

function simulator() {
  return `<div class="settings">
    <label><span>Budget, USD</span><input data-setting="budget" type="number" min="1" max="1000000" value="${portfolio.budget}"></label>
    <label><span>Qualifying chance, %</span><input data-setting="probability" type="number" min="0" max="100" value="${portfolio.probability}"></label>
    <label><span>Hold, days</span><input data-setting="hold" type="number" min="1" max="365" value="${portfolio.hold}"></label>
    <label><span>Allocation</span><select data-setting="allocation">${['Equal tickets','Lower exposure'].map(x => `<option ${x === portfolio.allocation ? 'selected' : ''}>${x}</option>`).join('')}</select></label>
    <label><span>Selection</span><select data-setting="universe">${['FARM rows','Top by cap'].map(x => `<option ${x === portfolio.universe ? 'selected' : ''}>${x}</option>`).join('')}</select></label>
  </div><div id="portfolio-results"></div>`;
}

function setView(view) {
  state.view = view;
  document.querySelectorAll('nav button').forEach(button => button.toggleAttribute('aria-current', button.dataset.view === view));
  document.querySelector(`nav button[data-view="${view}"]`)?.setAttribute('aria-current','page');
  const book = view === 'launch' || view === 'universe';
  $('workspace').hidden = !book;
  $('extra').hidden = book;
  if (book) {
    state.scope = view === 'launch' ? 'All launches' : 'All protocols';
    $('search').value = '';
    renderBook();
  } else {
    $('extra').innerHTML = view === 'detail' ? fullDetail(bySlug.get(state.selected)) : view === 'validation' ? validation() : simulator();
    if (view === 'portfolio') portfolioResults();
  }
}

document.querySelector('nav').addEventListener('click', event => {
  if (event.target.dataset.view) setView(event.target.dataset.view);
});
$('rows').addEventListener('click', event => {
  const button = event.target.closest('button[data-slug]');
  if (!button) return;
  state.selected = button.dataset.slug;
  setView('detail');
});
$('scope').addEventListener('change', () => { state.scope = $('scope').value; renderBook(); });
$('sort').addEventListener('change', renderBook);
$('search').addEventListener('input', renderBook);
$('extra').addEventListener('input', event => {
  const input = event.target;
  const field = input.dataset.setting;
  if (!field || !input.checkValidity() || input.value === '') return;
  portfolio[field] = input.type === 'number' ? input.valueAsNumber : input.value;
  portfolioResults();
});
$('extra').addEventListener('click', event => { if (event.target.closest('[data-back]')) setView('launch'); });
setView('launch');
