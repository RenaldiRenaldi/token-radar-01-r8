/* Decision evidence uses only numbers exported into validation.json. */
const E=V.edge;
const compareState={left:D.rows[0].slug,right:D.rows[1].slug};
const protocolLink=r=>`<button class="textlink" data-protocol="${escape(r.slug)}">${escape(r.name??bySlug.get(r.slug)?.name??r.slug)} ↗</button>`;
const signed=x=>(x>=0?'+':'')+x.toFixed(1)+'%';

function auditOverview() {
  return `<section class="panel audit-overview"><div class="panelhead"><div><div class="pre">VALIDATION AT A GLANCE</div><h2>Same model. Visible evidence.</h2></div><span class="pill">${V.provenance.snapshotSha256.slice(0,12)}</span></div><div class="pad audit-cards"><div><small>B3 · LOO / cohort</small><strong>${miss3(V.loo.median)} / ${miss3(V.replay.median)}</strong><span>${V.loo.hits}/${V.loo.n} · ${V.replay.hits}/${V.replay.n} within 3×</span></div><div><small>Calibration Brier / baseline</small><strong>${odds.tenFold.calibrated.toFixed(3)} / ${odds.tenFold.base.toFixed(3)}</strong><span>${odds.n} rows · ten calibration folds</span></div><div><small>Cohort Brier / baseline</small><strong class="warn">${odds.walkForward.calibrated.toFixed(3)} / ${odds.walkForward.base.toFixed(3)}</strong><span>Does not beat baseline · ${odds.wfN} rows</span></div></div><p class="hint pad">Odds target cap accuracy, not token launch. Calibration folds share LOO valuation labels; no historical forecast claim. All fold predictions and display inputs are exported in validation.json.</p></section>`;
}

function mindCondition(s) {
  if(s.noFlip) {
    if(s.axis==='Category')return `Category: no rank flip across ${s.tested.length} alternative labels.`;
    return `${s.axis}: no rank flip in tested ${s.axis==='7D'?s.tested.map(signed).join(' to '):s.tested.map(x=>(x/365).toFixed(1)+'y').join(' to ')} range.`;
  }
  if(s.axis==='TVL')return `TVL ${s.changePct<0?'falls':'rises'} ≈${Math.abs(s.changePct).toFixed(2)}% to ${money(s.threshold)} → #${s.rank}`;
  if(s.axis==='7D')return `7D TVL change reaches ≈${signed(s.threshold)} → #${s.rank}`;
  if(s.axis==='Tracking age')return `Tracking age reaches ≈${(s.threshold/365).toFixed(2)}y → #${s.rank}`;
  return `Reclassified as ${escape(s.category)} → #${s.rank}`;
}

function mindTable(items=E.minds) {
  return `<div class="table-scroll mind-scroll"><table class="mind-table"><thead><tr><th>Protocol</th><th>What would change my mind</th></tr></thead><tbody>${items.map(m=>`<tr><td>#${m.rank} ${protocolLink(bySlug.get(m.slug))}</td><td>${m.featured.map(s=>`<div>${mindCondition(s)}</div>`).join('')}</td></tr>`).join('')}</tbody></table></div><p class="hint">Frozen B3 rerun, one input at a time; other rows fixed. First rank boundary, not a market forecast. Full thresholds and tested ranges are in validation.json. A recorded token removes a protocol from the launch book.</p>`;
}

function timingPanel(r) {
  if(!r.farm.eligible)return '<h3>Time to launch</h3><p class="hint">This row is not an eligible pre-launch candidate. Token status or a product-screening rule is recorded in the universe ledger.</p>';
  const t=r.timing;
  const gap=t.gapMonths;
  const window=gap?(gap[1]>0?`${gap[0].toFixed(1)}–${gap[1].toFixed(1)} months`:'Already past the peer age window'):'Tracking date unavailable';
  return `<h3>Time to launch · evidence limit</h3><div class="data"><span>Peer tracking-age gap</span><span>${window}</span></div><p class="hint">${escape(t.cohort)} · ${t.n} priced peers · middle half tracked ${(t.peerAgeDays[0]/365).toFixed(1)}–${(t.peerAgeDays[1]/365).toFixed(1)} years.${t.ageDays===null?'':` ${pct(t.peersYounger/t.n)} have tracking ages no greater than this protocol.`}</p><p class="hint warn">This is an age-gap scenario, not expected launch time. Tracking start is not token launch. Launch dates and a valid launch-time distribution are absent.</p>`;
}

function analogPanel(r) {
  return `<section class="panel"><div class="panelhead"><div><div class="pre">HISTORICAL ANALOGS · OBSERVED COHORT</div><h2>What happened to similar peers?</h2></div><span class="pill">5 NEIGHBORS</span></div><div class="pad"><p class="hint">Protocols already tracked by ${E.analogCutoff}. Matched on <b>current</b> log TVL, tracking age and category. Two-years-ago features and launch dates are unavailable; these are current analogs in an older cohort, not reconstructed historical matches.</p><div class="table-scroll"><table class="analogs"><thead><tr><th>Peer</th><th>Current TVL</th><th>Tracked age</th><th>Token now</th><th>Current cap / TVL</th></tr></thead><tbody>${r.analogs.map(a=>`<tr><td>${protocolLink(a)}<span class="sub">${escape(a.category)}</span></td><td>${money(a.tvl)}</td><td>${(a.ageDays/365).toFixed(1)}y</td><td>${a.tokenRecorded?'Recorded':'No record'}</td><td>${a.currentCapToTvl===null?'Unpriced':a.currentCapToTvl.toFixed(3)+'×'}</td></tr>`).join('')}</tbody></table></div><p class="hint">No record does not mean no token exists. Multiples are current cap/TVL, not launch prices or investment returns. This cohort context does not independently validate the accuracy proxy.</p></div></section>`;
}

function detailEdge(r) {
  const mind=E.minds.find(m=>m.slug===r.slug);
  return `<div class="decision-grid">${mind?`<section class="panel"><div class="panelhead"><div><div class="pre">RANK SENSITIVITY</div><h2>What would change my mind</h2></div></div><div class="pad"><ul class="conditions">${mind.featured.map(s=>`<li>${mindCondition(s)}</li>`).join('')}</ul><details><summary>All inputs tested · exact thresholds</summary><ul class="conditions">${mind.scenarios.map(s=>`<li>${mindCondition(s)}</li>`).join('')}</ul></details><p class="hint">Full B3 refit function, other candidates fixed. Category swaps test classification risk; they are not growth forecasts.</p></div></section>`:''}<section class="panel"><div class="panelhead"><div><div class="pre">DUE DILIGENCE</div><h2>Red flags to check first</h2></div><span class="pill warn">⚠ ${r.redFlags.length} FLAGS</span></div><div class="pad"><ul class="conditions warn">${r.redFlags.map(f=>`<li>${escape(f)}</li>`).join('')}</ul><div class="rule">${timingPanel(r)}</div></div></section></div>${analogPanel(r)}`;
}

function marketPlot() {
  const logs=E.market.flatMap(p=>[Math.log10(p.predicted),Math.log10(p.actual)]);
  const low=Math.floor(Math.min(...logs)),high=Math.ceil(Math.max(...logs));
  const px=x=>64+(Math.log10(x)-low)/(high-low)*420;
  const py=x=>294-(Math.log10(x)-low)/(high-low)*245;
  const ticks=Array.from({length:high-low+1},(_,i)=>low+i);
  return `<svg class="market-plot" viewBox="0 0 550 345" role="img" aria-label="${E.market.length} leave-one-out predicted market caps on x, actual market caps on y; logarithmic USD axes; diagonal is perfect"><title>Model vs market · every eligible priced comp</title>${ticks.map(t=>`<line class="grid" x1="${px(10**t)}" x2="${px(10**t)}" y1="49" y2="294"/><line class="grid" x1="64" x2="484" y1="${py(10**t)}" y2="${py(10**t)}"/><text x="${px(10**t)}" y="310" text-anchor="middle">${money(10**t)}</text><text x="58" y="${py(10**t)+4}" text-anchor="end">${money(10**t)}</text>`).join('')}<line class="perfect" x1="64" x2="484" y1="294" y2="49"/>${E.market.map(p=>`<circle tabindex="0" class="market-dot ${E.misses.some(m=>m.slug===p.slug)?'miss-dot':''}" cx="${px(p.predicted)}" cy="${py(p.actual)}" r="${E.misses.some(m=>m.slug===p.slug)?4:3}"><title>${escape(p.name)}: predicted ${money(p.predicted)}, actual ${money(p.actual)}; ${p.multiple.toFixed(2)}× miss</title></circle>`).join('')}<text x="274" y="335" text-anchor="middle">Predicted cap · USD log scale</text><text x="64" y="24">Actual cap · USD log scale</text><text x="340" y="31">dashed = perfect</text></svg>`;
}

function disagreementTable() {
  const group=(name,items)=>`<tr class="group-row"><th colspan="4">${name}</th></tr>${items.map(p=>`<tr><td>${protocolLink(p)}</td><td>${money(p.predicted)}</td><td>${money(p.actual)}</td><td>${p.multiple.toFixed(2)}×</td></tr>`).join('')}`;
  return `<table><thead><tr><th>Protocol</th><th>B3 LOO</th><th>Market</th><th>Miss</th></tr></thead><tbody>${group('3 biggest model wins vs size-only',E.wins)}${group('3 biggest model misses vs market',E.misses.slice(0,3))}</tbody></table><p class="hint">A win means largest reduction in absolute log error versus a size-only LOO baseline, not a trading profit. The observed market cap is the scoring truth.</p><div class="win-proof">${E.wins.map(p=>`<span>${escape(p.name)}: ${miss(10**Math.abs(p.baselineError))} baseline → ${miss(p.multiple)} B3</span>`).join('')}</div>`;
}

function moversPanel() {
  const list=(name,items,cls)=>`<div><h3>${name}</h3>${items.map((p,i)=>`<div class="mover"><span>${i+1}. ${protocolLink(p)}</span><b class="${cls}">${signed(p.change7d)}</b></div>`).join('')}</div>`;
  return `<div class="movers-grid">${list('5 biggest gainers',E.movers.gainers,'good')}${list('5 biggest losers',E.movers.losers,'warn')}</div><p class="hint">${escape(E.movers.scope)} · ${E.movers.asOf}. ${E.movers.missing} unreported changes excluded. Snapshot observation, not a live feed.</p>`;
}

function comparePanel() {
  const opts=selected=>[...D.ledger].sort((a,b)=>a.name.localeCompare(b.name,'en')).map(r=>`<option value="${escape(r.slug)}" ${r.slug===selected?'selected':''}>${escape(r.name)} · ${r.status}</option>`).join('');
  return `<div class="compare-picks"><label><span>Protocol A</span><select data-compare="left" aria-label="Protocol A">${opts(compareState.left)}</select></label><label><span>Protocol B</span><select data-compare="right" aria-label="Protocol B">${opts(compareState.right)}</select></label></div><div id="compare-results"></div>`;
}

function renderCompare() {
  const target=$('compare-results');if(!target)return;
  const a=bySlug.get(compareState.left), b=bySlug.get(compareState.right);
  const metrics=[['TVL',r=>money(r.tvl_usd)],['7D TVL',r=>r.change_7d===null?'Unreported':signed(r.change_7d)],['Tracking age',noTokenAge],['Proxy accuracy odds',r=>pct(r.farm.probability)],['Conditional value',r=>money(r.implied_value_usd)],['P25–P75',r=>range(band2575(r),money)],['Farm verdict',verdictLabel],['Net · $1K / 30 days',r=>cash(r.farm.base.net)],['Net / plan hour',r=>cash(r.farm.base.net/1.25)],['Red flags',r=>r.redFlags.map(escape).join('<br>')]];
  target.innerHTML=`<table class="compare-table"><thead><tr><th>Metric</th><th>${protocolLink(a)}</th><th>${protocolLink(b)}</th></tr></thead><tbody>${metrics.map(([name,fn])=>`<tr><th>${name}</th><td>${fn(a)}</td><td>${fn(b)}</td></tr>`).join('')}</tbody></table><p class="hint">75-minute plan estimate; hypothetical 10% pro-rata allocation. Proxy accuracy odds are used as an assumed qualifying chance, not a measured launch chance. Traded/quarantined rows have no pre-launch reward.</p>`;
}

function edgeView() {
  return `<div class="edge-intro"><div><div class="pre">DECISION EVIDENCE / EDGE</div><h2>Test the conviction.</h2><p class="hint">Rank triggers, model disagreements and explicit risks. Every observation comes from the sealed snapshot.</p></div><button class="back" data-back>← Ranked board</button></div><section class="panel edge-block" id="mind-panel">${head('TOP FIVE · FULL-FITTER SENSITIVITY','What would change my mind')}<div class="pad">${mindTable()}</div></section><div class="extraGrid edge-block"><section class="panel">${head('MODEL VS MARKET',`${E.market.length} traded comparables`,'LOO CAPS')}<div class="pad">${marketPlot()}<p class="hint">Each cap predicted without that protocol. All ${E.market.length} eligible comps are used; the current snapshot has 119, not 92. Amber points mark the five largest misses.</p></div></section><section class="panel">${head('WHO WAS CLOSER?','Wins and misses')}<div class="pad table-scroll">${disagreementTable()}</div></section></div><section class="panel edge-block">${head('WHERE WE’RE WRONG','Five misses worth remembering','ABSOLUTE LOG ERROR')}<div class="pad"><div class="table-scroll"><table class="misses-table"><thead><tr><th>Protocol</th><th>B3 / actual</th><th>Miss</th><th>Lesson to test</th></tr></thead><tbody>${E.misses.map(p=>`<tr><td>${protocolLink(p)}</td><td>${money(p.predicted)} / ${money(p.actual)}</td><td class="warn">${p.multiple.toFixed(2)}×</td><td>${escape(p.lesson)}</td></tr>`).join('')}</tbody></table></div><p class="hint">Lessons are hypotheses suggested by the error direction, not measured causal explanations. Current prices do not establish future returns.</p></div></section><section class="panel edge-block" id="compare-panel">${head('INTERACTIVE · ALL 758 PROTOCOLS','Compare two protocols')}<div class="pad">${comparePanel()}</div></section><section class="panel edge-block">${head('BIGGEST MOVERS THIS WEEK','Momentum in the launch book',E.movers.asOf)}<div class="pad">${moversPanel()}</div></section>`;
}

const gain=E.movers.gainers[0], loss=E.movers.losers[0];
$('edge-strip').innerHTML=`<div class="edge-strip"><details><summary>What would change my mind · top 5 rank triggers</summary>${mindTable()}</details><button class="back" data-open-edge>EDGE · compare / market / movers ↗</button></div><div class="movers-strip"><span class="pre">7D MOVERS</span><span class="good">↑ ${escape(gain.name)} ${signed(gain.change7d)}</span><span class="warn">↓ ${escape(loss.name)} ${signed(loss.change7d)}</span><span class="sub">sealed ${E.movers.asOf}</span></div>`;
$('edge-strip').addEventListener('click',event=>{
  if(event.target.closest('[data-open-edge]')){setView('edge');window.scrollTo(0,0);}
  const link=event.target.closest('[data-protocol]');if(link){state.selected=link.dataset.protocol;setView('detail');window.scrollTo(0,0);}
});
