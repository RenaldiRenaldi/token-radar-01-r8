// Development only: no browser dependencies enter the graded Python runtime.
import assert from 'node:assert/strict';
import {readFileSync, writeFileSync, mkdirSync} from 'node:fs';
import {createServer} from 'node:http';
import {resolve, join, extname} from 'node:path';
import {createHash} from 'node:crypto';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE ?? '/opt/hatch/skills/spaces/ts-runtime/dist/node_modules/playwright/index.mjs');
const root=resolve(new URL('..',import.meta.url).pathname);
const output=resolve(process.argv[2]??'/tmp/r8-working');
const destination=resolve(process.argv[3]??'/tmp/r8-qa');
const live=process.argv.includes('--live');
const freeze=process.argv.includes('--freeze');
assert(!freeze||!live,'Freeze requires a fresh generated run, not live source overrides');
const V=JSON.parse(readFileSync(join(output,'validation.json'),'utf8'));
const board=JSON.parse(readFileSync(join(output,'board.json'),'utf8')).rows;
const ledger=JSON.parse(readFileSync(join(output,'universe.json'),'utf8'));
const hash=path=>createHash('sha256').update(readFileSync(path)).digest('hex');
mkdirSync(destination,{recursive:true});
const server=createServer((req,res)=>{
  const path=decodeURIComponent(req.url.split('?')[0]);
  if(path.includes('..')){res.writeHead(403);res.end();return;}
  const base=live&&path.startsWith('/dashboard/')?root:output;
  const file=join(base,path);
  try{res.setHeader('Content-Type',({'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json'})[extname(file)]??'text/plain');res.end(readFileSync(file));}catch{res.writeHead(404);res.end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const url=`http://127.0.0.1:${server.address().port}/dashboard/index.html`;
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH??'/home/hatch/.cache/ms-playwright/chromium-1169/chrome-linux/chrome',args:['--no-sandbox']});
const findings=[];
const frozen={};
try {
  for(const width of [1024,512]){
    const page=await browser.newPage({viewport:{width,height:1000},deviceScaleFactor:1});
    const errors=[];page.on('pageerror',e=>errors.push(e.message));
    await page.route('**/*',route=>route.request().url().startsWith(`http://127.0.0.1:${server.address().port}/`)?route.continue():route.abort());
    await page.goto(url);await page.waitForFunction(()=>typeof E!=='undefined');
    assert.equal(await page.locator('#rows tr').count(),198);
    assert.equal(await page.locator('#sort').inputValue(),'Rank');
    assert.deepEqual(await page.locator('#rows tr td:first-child').allTextContents(),board.map(r=>String(r.rank)));
    const equality=await page.evaluate(({V,board})=>{
      const eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
      return {validation:eq(window.SOUNDINGS.validation,V),board:eq(window.SOUNDINGS.rows,board),caps:D.ledger.every(r=>recalc(r)===r.implied_value_usd)};
    },{V,board});
    assert.deepEqual(equality,{validation:true,board:true,caps:true});
    const numericAudit=await page.evaluate(()=>{
      const discrepancies=[];
      const check=(name,a,b)=>{if(JSON.stringify(a)!==JSON.stringify(b))discrepancies.push({name,a,b});};
      const validationRows=new Map(V.displayRows.map(r=>[r.slug,r]));
      for(const r of D.rows){
        const cells=[...document.querySelectorAll('#rows tr')][r.rank-1].querySelectorAll('td');
        const source=validationRows.get(r.slug);
        const expected=[String(source.rank),null,money(source.tvl_usd),source.change_7d===null?'—':(source.change_7d>0?'+':'')+source.change_7d.toFixed(1)+'%',noTokenAge(source),money(source.implied_value_usd),range(source.p2575,money),pct(source.odds.probability/100),verdictLabel(source),cash(source.farm.base.net),cash(source.farm.base.net/1.25)];
        expected.forEach((x,i)=>{if(x!==null)check(r.slug+':'+i,cells[i].textContent.trim(),x);});
      }
      for(const key of ['base','peer','aged','calibrated']){
        for(const [tests,score] of [[V.oddsEvidence.tests,V.oddsEvidence.tenFold],[V.oddsEvidence.wfTests,V.oddsEvidence.walkForward]]){
          const brier=tests.reduce((s,t)=>s+(t[key]-t.observed)**2,0)/tests.length;
          if(Math.abs(brier-score[key])>1e-14)discrepancies.push({key,brier,reported:score[key]});
        }
      }
      check('KPI Brier',document.querySelector('#kpis .metric:nth-child(2) strong').textContent,`${V.oddsEvidence.tenFold.calibrated.toFixed(3)} / ${V.oddsEvidence.tenFold.base.toFixed(3)}`);
      return discrepancies;
    });
    assert.deepEqual(numericAudit,[]);
    const shot=async(name,options={})=>{
      const path=join(destination,`${name}-${width}.jpg`);
      const bytes=await page.screenshot({path,type:'jpeg',quality:87,fullPage:true,animations:'disabled',...options});
      const gradeName=({'01-board':'01-board.jpg','02-detail':'02-detail.jpg','03-edge':'03-edge.jpg','05-portfolio':'04-portfolio.jpg'})[name];
      if(freeze&&width===1024&&gradeName){
        assert(bytes.length<=524288,gradeName+' exceeds screenshot cap');
        writeFileSync(join(root,'captures',gradeName),bytes);
        frozen[gradeName]=hash(join(root,'captures',gradeName));
      }
      findings.push({name,width,file:path,sha256:hash(path)});
    };
    // Frame the cover through the ranked book; ancillary panels remain below it.
    const bookEnd=await page.locator('.book').evaluate(e=>e.getBoundingClientRect().bottom+window.scrollY);
    await page.setViewportSize({width,height:Math.ceil(bookEnd+8)});
    await shot('01-board',{fullPage:false});
    await page.setViewportSize({width,height:1000});
    await page.locator('#edge-strip details summary').click();
    assert.match(await page.locator('#edge-strip').innerText(),/Sentora/);
    await shot('01b-cover-thresholds',{fullPage:false});
    await page.locator('#rows button').first().click();await page.evaluate(()=>window.scrollTo(0,0));
    assert.match(await page.locator('#extra').innerText(),/What would change my mind/);
    assert.match(await page.locator('#extra').innerText(),/Time to launch/);
    assert.match(await page.locator('#extra').innerText(),/No record|Recorded/);
    assert.match(await page.locator('.detail-hero .pre').innerText(),/RANK 1$/);
    const detailNumbers=await page.evaluate(()=>{
      const r=V.displayRows.find(r=>r.rank===1), issues=[];
      const eq=(name,a,b)=>{if(a!==b)issues.push({name,a,b});};
      eq('detail cap',document.querySelector('.hero-value strong').textContent,money(r.implied_value_usd));
      const analogRows=[...document.querySelectorAll('.analogs tbody tr')];
      r.analogs.forEach((a,i)=>{
        const cells=analogRows[i].querySelectorAll('td');
        eq('analog TVL',cells[1].textContent,money(a.tvl));
        eq('analog age',cells[2].textContent,(a.ageDays/365).toFixed(1)+'y');
        eq('analog status',cells[3].textContent,a.tokenRecorded?'Recorded':'No record');
        eq('analog multiple',cells[4].textContent,a.currentCapToTvl===null?'Unpriced':a.currentCapToTvl.toFixed(3)+'×');
      });
      const panels=[...document.querySelectorAll('.detail-grid .panel')];
      const panel=heading=>panels.find(p=>p.querySelector('h2')?.textContent===heading);
      const sensitivity=panel('What moves the value');
      r.valueSensitivity.forEach((m,i)=>{
        const cells=sensitivity.querySelectorAll('tbody tr')[i].querySelectorAll('td');
        eq('sensitivity cap',cells[1].textContent,money(m.cap));
        eq('sensitivity odds',cells[2].textContent,pct(r.farm.probability));
        eq('sensitivity adjusted',cells[3].textContent,money(m.cap*r.farm.probability));
      });
      const matrix=panel('Deposit × drop-share matrix');
      [250,500,1000,2500,5000].forEach((budget,i)=>{
        const cells=matrix.querySelectorAll('tbody tr')[i].querySelectorAll('td');
        [0,.25,.5,.75,1].forEach((drop,j)=>{
          const f=r.farm;
          const expected=budget/(r.tvl_usd+budget)*f.allocation*r.implied_value_usd*f.probability*(1-drop)-f.gasCost-budget*(f.slippage+f.carryRate*f.days/365);
          eq('deposit matrix',cells[j].textContent,cash(expected));
        });
      });
      const build=panel('How the figure is made').querySelectorAll('tbody tr');
      r.parts.forEach((p,i)=>{
        const cells=build[i].querySelectorAll('td');
        eq('build term',cells[1].textContent,(p>=0?'+':'')+p.toFixed(4)+' log10');
        eq('build multiplier',cells[2].textContent,'×'+(10**p).toFixed(3));
        eq('build running cap',cells[4].textContent,money(10**r.parts.slice(0,i+1).reduce((a,b)=>a+b,0)));
      });
      eq('odds multiplier',build[11].querySelectorAll('td')[2].textContent,'×'+r.farm.probability.toFixed(3));
      const plan=panels.find(p=>p.querySelector('.pre')?.textContent==='FARM PLAN · 30 DAYS');
      const costs=[...plan.querySelectorAll('tbody tr')].map(tr=>tr.querySelectorAll('td')[2].textContent);
      eq('entry gas',costs[1],cash(r.farm.gasCost/2));
      eq('exit gas plus slippage',costs[3],cash(r.farm.perTx+1000*r.farm.slippage));
      eq('claim/revoke gas',costs[4],cash(r.farm.perTx));
      return issues;
    });assert.deepEqual(detailNumbers,[]);
    await shot('02-detail');
    await page.locator('[data-view=edge]').click();
    assert.equal(await page.locator('.market-dot').count(),119);
    assert.equal(await page.locator('.mover').count(),10);
    const edgeNumbers=await page.evaluate(()=>{
      const issues=[];const eq=(name,a,b)=>{if(a!==b)issues.push({name,a,b});};
      const missed=[...document.querySelectorAll('.misses-table tbody tr')];
      V.edge.misses.forEach((m,i)=>{const cells=missed[i].querySelectorAll('td');eq('worst miss cap',cells[1].textContent,money(m.predicted)+' / '+money(m.actual));eq('worst miss multiple',cells[2].textContent,m.multiple.toFixed(2)+'×');});
      [...V.edge.movers.gainers,...V.edge.movers.losers].forEach((m,i)=>eq('mover',document.querySelectorAll('.mover b')[i].textContent,(m.change7d>=0?'+':'')+m.change7d.toFixed(1)+'%'));
      const table=document.querySelector('.compare-table');
      const compared=[V.displayRows.find(r=>r.rank===1),V.displayRows.find(r=>r.rank===2)];
      compared.forEach((r,j)=>{
        const expected=[money(r.tvl_usd),r.change_7d===null?'Unreported':(r.change_7d>=0?'+':'')+r.change_7d.toFixed(1)+'%',noTokenAge(r),pct(r.farm.probability),money(r.implied_value_usd),range(r.p2575,money),verdictLabel(r),cash(r.farm.base.net),cash(r.farm.base.net/1.25)];
        expected.forEach((value,i)=>eq('compare cell',table.querySelectorAll('tbody tr')[i].querySelectorAll('td')[j].textContent,value));
      });
      return issues;
    });assert.deepEqual(edgeNumbers,[]);
    const initial=await page.locator('#compare-results').innerText();
    await page.locator('[data-compare=left]').selectOption('aave-v2');
    assert.notEqual(await page.locator('#compare-results').innerText(),initial);
    assert.match(await page.locator('#compare-results').innerText(),/AAVE V2/i);
    await page.locator('#compare-results [data-protocol="aave-v2"]').click();
    assert.match(await page.locator('#extra').innerText(),/Keep principal unspent/);
    assert.equal(await page.locator('.hero-value small').first().innerText(),'B3 FITTED CAP · NOT A PRE-LAUNCH CANDIDATE');
    await page.locator('[data-view=edge]').click();
    await page.locator('[data-compare=left]').selectOption(board[0].slug);
    await shot('03-edge');
    await page.locator('[data-view=validation]').click();
    assert.match(await page.locator('#extra').innerText(),/2\.869/);
    await shot('04-validation',{fullPage:false});
    await page.locator('[data-view=portfolio]').click();
    const net=await page.evaluate(()=>{
      const selected=D.rows.filter(r=>r.farm.verdict==='FARM').sort((a,b)=>b.farm.base.net-a.farm.base.net).slice(0,5);
      return selected.reduce((s,r)=>{const f=r.farm,b=200;return s+b/(r.tvl_usd+b)*f.allocation*.25*r.implied_value_usd-f.gasCost-b*(f.slippage+f.carryRate*30/365);},0);
    });assert(net>0,`Portfolio default loses money: ${net}`);
    assert.match(await page.locator('#portfolio-results').innerText(),new RegExp(net.toFixed(2).replace('.','\\.')));
    await shot('05-portfolio');
    await page.locator('[data-view=universe]').click();assert.equal(await page.locator('#rows tr').count(),758);
    await page.locator('[data-view=launch]').click();
    await page.locator('#search').fill('Monarq');assert.equal(await page.locator('#rows tr').count(),1);
    await page.locator('#search').fill('');
    await page.locator('#scope').selectOption({label:'Watchlist · 40'});assert.equal(await page.locator('#rows tr').count(),40);
    await page.locator('#sort').selectOption('Farm net');
    const nets=await page.locator('#rows tr td:nth-child(10)').allTextContents();assert(nets.length===40);
    const overflow=await page.evaluate(()=>document.documentElement.scrollWidth>window.innerWidth);
    assert.equal(overflow,false,'Document has horizontal overflow');
    assert.deepEqual(errors,[]);
    await page.close();
  }
  const manifest={snapshotSha256:V.provenance.snapshotSha256,validationSha256:hash(join(output,'validation.json')),live,findings};
  writeFileSync(join(destination,'capture-manifest.json'),JSON.stringify(manifest,null,2)+'\n');
  if(freeze){
    const dashboardSha256=Object.fromEntries(['app.js','edge.js','index.html','style.css'].map(name=>[name,hash(join(output,'dashboard',name))]));
    writeFileSync(join(root,'captures/manifest.json'),JSON.stringify({snapshotSha256:manifest.snapshotSha256,validationSha256:manifest.validationSha256,dashboardSha256,images:frozen,capturedAt:new Date().toISOString(),widthsReviewed:[1024,512]},null,2)+'\n');
  }
  console.log(JSON.stringify({status:'PASS',widths:[1024,512],checks:'198 board rows and displayed metrics vs validation.json; all Brier terms recomputed; caps; rank order; 758 universe; 40 watchlist; compare interaction; positive default portfolio; no page errors or document overflow',captures:findings},null,2));
} finally {await browser.close();server.close();}
