// ===================== CONFIG =====================
// Troque pela URL do seu backend em produção:
const API = 'http://localhost:3001/api';

// ===================== CONSTANTS =====================
const MONTHS=['Janeiro','Fevereiro','Março','Abril','Maio','Junho','Julho','Agosto','Setembro','Outubro','Novembro','Dezembro'];
const CAT_MAP={alimentacao:'🍔 Alimentação',transporte:'🚗 Transporte',moradia:'🏠 Moradia',saude:'❤️ Saúde',educacao:'📚 Educação',lazer:'🎬 Lazer',outros:'📦 Outros'};
const CAT_ICONS={alimentacao:'🍔',transporte:'🚗',moradia:'🏠',saude:'❤️',educacao:'📚',lazer:'🎬',outros:'📦'};
const CATS=Object.keys(CAT_MAP);

// ===================== STATE =====================
let token=localStorage.getItem('gf_token')||'';
let currentUser=null;
let transactions=[];
let budgets={alimentacao:1000,transporte:500,moradia:1500,saude:300,educacao:400,lazer:300,outros:500};
let goals=[];
let curMonth=new Date().getMonth();
let curYear=new Date().getFullYear();
let charts={};
let csvRawRows=[],csvHeaders=[],csvParsedTx=[];

// ===================== UTILS =====================
const fmt=v=>new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'}).format(v);
const esc=s=>String(s).replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[m]);
const fmtDate=s=>{try{return new Date(s+'T12:00:00').toLocaleDateString('pt-BR')}catch(e){return s}};

function toast(msg,type='ok'){
  const el=document.getElementById('toast');
  el.textContent=msg;
  el.style.color=type==='err'?'var(--red)':type==='warn'?'var(--amber)':'var(--green)';
  el.style.borderColor=type==='err'?'rgba(239,68,68,.3)':'var(--border)';
  el.style.display='block';
  clearTimeout(el._t);el._t=setTimeout(()=>el.style.display='none',3200);
}
function hideLoading(){const el=document.getElementById('loading-screen');el.style.opacity='0';setTimeout(()=>el.style.display='none',300)}

// ===================== API HELPER =====================
async function api(path,method='GET',body=null){
  const opts={method,headers:{'Content-Type':'application/json'}};
  if(token) opts.headers['Authorization']='Bearer '+token;
  if(body) opts.body=JSON.stringify(body);
  const res=await fetch(API+path,opts);
  const data=await res.json().catch(()=>({}));
  if(!res.ok) throw new Error(data.error||'Erro na requisição');
  return data;
}

// ===================== AUTH =====================
function showAuthError(msg){const e=document.getElementById('auth-error');e.textContent=msg;e.style.display='block'}
function clearAuthError(){const e=document.getElementById('auth-error');e.style.display='none';e.textContent=''}

async function doLogin(){
  clearAuthError();
  const email=document.getElementById('l-email').value.trim();
  const pass=document.getElementById('l-pass').value;
  if(!email||!pass){showAuthError('Preencha e-mail e senha.');return;}
  const btn=document.getElementById('btn-login');
  btn.disabled=true;btn.innerHTML='<i class="fas fa-spinner fa-spin"></i> Entrando...';
  try{
    const data=await api('/auth/login','POST',{email,password:pass});
    token=data.token;localStorage.setItem('gf_token',token);
    currentUser=data.user;
    await loadAndShowApp();
  }catch(e){showAuthError(e.message);}
  finally{btn.disabled=false;btn.innerHTML='<i class="fas fa-sign-in-alt"></i> Entrar';}
}

async function doRegister(){
  clearAuthError();
  const name=document.getElementById('r-name').value.trim();
  const email=document.getElementById('r-email').value.trim();
  const pass=document.getElementById('r-pass').value;
  if(!name||!email||!pass){showAuthError('Preencha todos os campos.');return;}
  const btn=document.getElementById('btn-register');
  btn.disabled=true;btn.innerHTML='<i class="fas fa-spinner fa-spin"></i> Criando...';
  try{
    const data=await api('/auth/register','POST',{name,email,password:pass});
    token=data.token;localStorage.setItem('gf_token',token);
    currentUser=data.user;
    await loadAndShowApp();
  }catch(e){showAuthError(e.message);}
  finally{btn.disabled=false;btn.innerHTML='<i class="fas fa-user-plus"></i> Criar conta';}
}

function doLogout(){
  if(!confirm('Sair da conta?'))return;
  token='';localStorage.removeItem('gf_token');
  currentUser=null;transactions=[];goals=[];
  document.getElementById('app-screen').style.display='none';
  document.getElementById('auth-screen').style.display='flex';
  document.getElementById('userMenu').classList.remove('open');
}

// ===================== LOAD DATA =====================
async function loadAndShowApp(){
  document.getElementById('auth-screen').style.display='none';
  document.getElementById('app-screen').style.display='block';

  // Avatar
  const av=document.getElementById('userAvatar');
  av.textContent=(currentUser.name||currentUser.email||'U')[0].toUpperCase();
  document.getElementById('uMenuName').textContent=currentUser.name||'Usuário';
  document.getElementById('uMenuEmail').textContent=currentUser.email||'';

  // Load all data in parallel
  try{
    const [txData,budData,goalData]=await Promise.all([
      api(`/transactions?month=${curMonth+1}&year=${curYear}`),
      api('/budgets'),
      api('/goals')
    ]);
    transactions=txData.transactions||[];
    budgets={...budgets,...(budData.budgets||{})};
    goals=goalData.goals||[];
  }catch(e){
    console.warn('Erro ao carregar dados:',e);
  }

  document.getElementById('txDate').valueAsDate=new Date();
  updateMonthLabel();
  renderAll();
  bindEvents();
  setTimeout(()=>addAiMsg('ai','👋 Olá! Sou o assistente do **Granafy**. Use os chips abaixo ou me faça perguntas sobre suas finanças!'),800);
}

async function reloadTx(){
  try{
    const cf=document.getElementById('catFilter').value;
    const tf=document.getElementById('typeFilter').value;
    let url=`/transactions?month=${curMonth+1}&year=${curYear}`;
    if(cf) url+=`&category=${cf}`;
    if(tf) url+=`&type=${tf}`;
    const data=await api(url);
    transactions=data.transactions||[];
  }catch(e){console.warn(e);}
}

// ===================== SCORE =====================
function calcScore(){
  const f=getFiltered();
  if(!f.length)return null;
  const inc=f.filter(t=>t.type==='income').reduce((s,t)=>s+t.amount,0);
  const exp=Math.abs(f.filter(t=>t.type==='expense').reduce((s,t)=>s+t.amount,0));
  if(!inc)return 0;
  let sc=Math.max(0,Math.min(100,Math.round((1-exp/inc)*100)));
  let ov=0;
  CATS.forEach(c=>{const sp=Math.abs(f.filter(t=>t.type==='expense'&&t.category===c).reduce((s,t)=>s+t.amount,0));if(budgets[c]>0&&sp>budgets[c])ov++;});
  return Math.max(0,sc-ov*5);
}
function renderScore(){
  const sc=calcScore();
  const arc=document.getElementById('scoreArc'),num=document.getElementById('scoreNum');
  if(sc===null){num.textContent='—';arc.style.strokeDashoffset='213.6';document.getElementById('scoreTitle').textContent='Score Financeiro';document.getElementById('scoreDesc').textContent='Adicione transações para calcular.';return;}
  arc.style.strokeDashoffset=213.6-(sc/100)*213.6;num.textContent=sc;
  let color,title,desc;
  if(sc>=80){color='#4f46e5';title='Excelente 🎉';desc='Suas finanças estão ótimas!';}
  else if(sc>=60){color='#10b981';title='Bom 👍';desc='No caminho certo. Continue!';}
  else if(sc>=40){color='#f59e0b';title='Atenção ⚠️';desc='Despesas altas. Revise os gastos.';}
  else{color='#ef4444';title='Crítico 🚨';desc='Despesas superam receitas!';}
  arc.style.stroke=color;num.style.color=color;
  document.getElementById('scoreTitle').textContent=title;
  document.getElementById('scoreDesc').textContent=desc;
}

// ===================== DASHBOARD =====================
function getFiltered(){
  const cf=document.getElementById('catFilter')?.value||'';
  const tf=document.getElementById('typeFilter')?.value||'';
  return transactions.filter(t=>{
    const d=new Date(t.date+'T12:00:00');
    return d.getMonth()===curMonth&&d.getFullYear()===curYear&&(!cf||t.category===cf)&&(!tf||t.type===tf);
  });
}
function renderDashboard(){
  const f=getFiltered();
  const inc=f.filter(t=>t.type==='income').reduce((s,t)=>s+t.amount,0);
  const exp=Math.abs(f.filter(t=>t.type==='expense').reduce((s,t)=>s+t.amount,0));
  const bal=inc-exp;
  const bv=document.getElementById('balVal');
  bv.textContent=fmt(bal);bv.className='card-value '+(bal>=0?'pos':'neg');
  document.getElementById('balSub').textContent=bal>=0?'✅ Saldo positivo':'⚠️ Gastos acima das receitas';
  document.getElementById('incVal').textContent=fmt(inc);
  document.getElementById('expVal').textContent=fmt(exp);
  document.getElementById('incSub').textContent=`${f.filter(t=>t.type==='income').length} lançamentos`;
  document.getElementById('expSub').textContent=inc>0?`${Math.round(exp/inc*100)}% da receita`:'';
}

// ===================== TX =====================
function renderTx(){
  const f=getFiltered().sort((a,b)=>new Date(b.date)-new Date(a.date));
  const el=document.getElementById('txList');
  if(!f.length){el.innerHTML='<div class="empty"><i class="fas fa-receipt"></i>Nenhuma transação no período</div>';return;}
  el.innerHTML=f.map(t=>`
    <div class="tx-item">
      <div class="tx-icon ${t.type==='income'?'inc':'exp'}">${CAT_ICONS[t.category]||'📦'}</div>
      <div class="tx-info"><div class="tx-desc">${esc(t.description)}</div><div class="tx-meta">${fmtDate(t.date)} • ${CAT_MAP[t.category]||t.category}</div></div>
      <div class="tx-amount ${t.type==='income'?'inc':'exp'}">${t.type==='income'?'+':'-'}${fmt(Math.abs(t.amount))}</div>
      <button class="btn btn-sm btn-danger" onclick="deleteTx('${t.id}')"><i class="fas fa-trash"></i></button>
    </div>`).join('');
}
window.deleteTx=async function(id){
  if(!confirm('Excluir transação?'))return;
  try{
    await api('/transactions/'+id,'DELETE');
    transactions=transactions.filter(t=>t.id!==id);
    renderAll();toast('🗑️ Removida');
  }catch(e){toast(e.message,'err');}
};

// ===================== CHARTS =====================
function renderCharts(){
  const f=getFiltered();
  const expData=CATS.map(c=>Math.abs(f.filter(t=>t.type==='expense'&&t.category===c).reduce((s,t)=>s+t.amount,0)));
  const inc=f.filter(t=>t.type==='income').reduce((s,t)=>s+t.amount,0);
  const exp=Math.abs(f.filter(t=>t.type==='expense').reduce((s,t)=>s+t.amount,0));
  const isDark=document.body.classList.contains('dark');
  const grid=isDark?'rgba(255,255,255,.05)':'rgba(0,0,0,.05)';
  const txtC=isDark?'#94a3b8':'#475569';
  const pal=['#4f46e5','#10b981','#ef4444','#f59e0b','#8b5cf6','#06b6d4','#f97316'];
  if(charts.pie)charts.pie.destroy();
  charts.pie=new Chart(document.getElementById('pieChart').getContext('2d'),{type:'doughnut',data:{labels:CATS.map(c=>CAT_MAP[c]),datasets:[{data:expData,backgroundColor:pal,borderWidth:0}]},options:{responsive:true,maintainAspectRatio:false,cutout:'65%',plugins:{legend:{position:'bottom',labels:{color:txtC,font:{size:9},padding:8}}}}});
  if(charts.bar)charts.bar.destroy();
  charts.bar=new Chart(document.getElementById('barChart').getContext('2d'),{type:'bar',data:{labels:['Receitas','Despesas'],datasets:[{data:[inc,exp],backgroundColor:['rgba(16,185,129,.8)','rgba(239,68,68,.8)'],borderRadius:8,borderSkipped:false}]},options:{responsive:true,maintainAspectRatio:false,plugins:{legend:{display:false}},scales:{y:{beginAtZero:true,grid:{color:grid},ticks:{color:txtC,callback:v=>fmt(v).replace(',00','')}},x:{grid:{display:false},ticks:{color:txtC}}}}});
}

// ===================== BUDGET =====================
function renderBudget(){
  const f=getFiltered();
  document.getElementById('budgetList').innerHTML=CATS.map(cat=>{
    const spent=Math.abs(f.filter(t=>t.type==='expense'&&t.category===cat).reduce((s,t)=>s+t.amount,0));
    const lim=budgets[cat]||0;
    const pct=lim>0?Math.min(100,(spent/lim)*100):0;
    const cls=pct>=90?'bar-over':pct>=70?'bar-warn':'bar-safe';
    return `<div class="budget-row"><div class="budget-top"><span class="budget-cat">${CAT_MAP[cat]}</span><span class="budget-vals">${fmt(spent)} / <span style="cursor:pointer;text-decoration:underline dotted" onclick="editBudget('${cat}')">${fmt(lim)}</span></span></div><div class="bar-track"><div class="bar-fill ${cls}" style="width:${pct}%"></div></div></div>`;
  }).join('');
}
window.editBudget=async function(cat){
  const val=prompt(`Limite para ${CAT_MAP[cat]} (R$):`,budgets[cat]||0);
  if(val===null)return;
  const n=parseFloat(val);if(isNaN(n)||n<0)return;
  budgets[cat]=n;
  try{await api('/budgets','PUT',budgets);}catch(e){}
  renderBudget();
};

// ===================== REPORT =====================
function renderReport(){
  const f=getFiltered();
  let html='';
  for(const cat of CATS){
    const inc=f.filter(t=>t.type==='income'&&t.category===cat).reduce((s,t)=>s+t.amount,0);
    const exp=Math.abs(f.filter(t=>t.type==='expense'&&t.category===cat).reduce((s,t)=>s+t.amount,0));
    if(!inc&&!exp)continue;
    const bal=inc-exp;
    html+=`<tr><td>${CAT_MAP[cat]}</td><td style="color:var(--green)">${fmt(inc)}</td><td style="color:var(--red)">${fmt(exp)}</td><td style="color:${bal>=0?'var(--green)':'var(--red)'};font-weight:600">${fmt(bal)}</td></tr>`;
  }
  document.getElementById('reportBody').innerHTML=html||'<tr><td colspan="4" style="color:var(--txt3);padding:1rem .5rem">Nenhum dado</td></tr>';
}

// ===================== GOALS =====================
function renderGoals(){
  const el=document.getElementById('goalsList');
  if(!goals.length){el.innerHTML='<p style="font-size:.78rem;color:var(--txt3);margin-bottom:.8rem">Nenhuma meta ainda.</p>';return;}
  el.innerHTML=goals.map(g=>{
    const pct=Math.min(100,Math.round((g.saved/g.target)*100));
    return `<div class="goal-item"><div class="goal-top"><span class="goal-name">${esc(g.name)}</span><div style="display:flex;align-items:center;gap:.5rem"><span class="goal-pct">${pct}%</span><button class="btn btn-sm btn-danger" onclick="deleteGoal('${g.id}')"><i class="fas fa-times"></i></button></div></div><div class="goal-bar-track"><div class="goal-bar-fill" style="width:${pct}%"></div></div><div class="goal-meta"><span>${fmt(g.saved)} guardado</span><span>Meta: ${fmt(g.target)}</span></div></div>`;
  }).join('');
}
window.deleteGoal=async function(id){
  try{await api('/goals/'+id,'DELETE');goals=goals.filter(g=>g.id!==id);renderGoals();}catch(e){toast(e.message,'err');}
};

// ===================== CSV =====================
function parseCSVLine(line){
  const r=[];let cur='',inQ=false;
  for(let i=0;i<line.length;i++){
    const ch=line[i];
    if(ch==='"'){if(inQ&&line[i+1]==='"'){cur+='"';i++;}else inQ=!inQ;}
    else if((ch===','||ch===';')&&!inQ){r.push(cur.trim());cur='';}
    else cur+=ch;
  }
  r.push(cur.trim());return r;
}
function parseCSVText(text){
  // Try to detect encoding issues and clean BOM
  text=text.replace(/^\uFEFF/,'');
  const lines=text.split(/\r?\n/).map(l=>l.trim()).filter(l=>l.length>0);
  if(lines.length<2)return{headers:[],rows:[]};
  const headers=parseCSVLine(lines[0]).map(h=>h.replace(/^["']|["']$/g,'').trim());
  const rows=[];
  for(let i=1;i<lines.length;i++){
    const vals=parseCSVLine(lines[i]);
    if(vals.every(v=>!v))continue;
    const row={};headers.forEach((h,idx)=>{row[h]=vals[idx]||'';});
    rows.push(row);
  }
  return{headers,rows};
}
function detectDate(str){
  str=(str||'').trim();
  let m=str.match(/^(\d{1,2})[\/\-\.](\d{1,2})[\/\-\.](\d{4})$/);
  if(m)return`${m[3]}-${m[2].padStart(2,'0')}-${m[1].padStart(2,'0')}`;
  m=str.match(/^(\d{4})[\/\-\.](\d{1,2})[\/\-\.](\d{1,2})$/);
  if(m)return`${m[1]}-${m[2].padStart(2,'0')}-${m[3].padStart(2,'0')}`;
  m=str.match(/^(\d{1,2})[\/\-\.](\d{1,2})[\/\-\.](\d{2})$/);
  if(m){const yr=parseInt(m[3])<50?'20'+m[3]:'19'+m[3];return`${yr}-${m[2].padStart(2,'0')}-${m[1].padStart(2,'0')}`;}
  return null;
}
function parseAmt(str){
  if(!str)return null;
  str=String(str).replace(/\s/g,'').replace(/[R$]/g,'');
  if(/\d+\.\d{3},\d/.test(str))str=str.replace(/\./g,'').replace(',','.');
  else if(/,\d{1,2}$/.test(str))str=str.replace(',','.');
  const n=parseFloat(str);return isNaN(n)?null:n;
}
function detectCat(desc){
  const l=(desc||'').toLowerCase();
  if(/(mercado|supermercado|restaurante|ifood|rappi|lanche|cafe|padaria|hortifrut)/.test(l))return'alimentacao';
  if(/(uber|99|taxi|onibus|metro|gasolina|combustivel|estacionamento|pedagio|passagem)/.test(l))return'transporte';
  if(/(aluguel|condominio|iptu|energia|agua|luz|internet|gas|telefone|celular)/.test(l))return'moradia';
  if(/(saude|farmacia|medico|dentista|plano|hospital|remedio|clinica|exame)/.test(l))return'saude';
  if(/(educacao|escola|faculdade|curso|livro|mensalidade)/.test(l))return'educacao';
  if(/(lazer|cinema|netflix|spotify|show|jogo|bar|festa|viagem|hotel)/.test(l))return'lazer';
  return'outros';
}

function handleCSVFile(file){
  const reader=new FileReader();
  reader.onload=e=>{
    const text=e.target.result;
    const {headers,rows}=parseCSVText(text);
    if(!headers.length||!rows.length){toast('Arquivo vazio ou formato inválido','err');return;}
    csvHeaders=headers;csvRawRows=rows;csvParsedTx=[];
    const opts='<option value="">— selecione —</option>'+headers.map(h=>`<option value="${esc(h)}">${esc(h)}</option>`).join('');
    document.getElementById('mapDate').innerHTML=opts;
    document.getElementById('mapDesc').innerHTML=opts;
    document.getElementById('mapAmt').innerHTML=opts;
    // Auto-detect
    const auto=(kws)=>{for(const h of headers){const l=h.toLowerCase();if(kws.some(k=>l.includes(k)))return h;}return'';};
    const dg=auto(['data','date','dt','dia']);
    const xg=auto(['descri','desc','hist','memo','lançamento','lancamento','nome','detail','historico']);
    const ag=auto(['valor','value','amount','vl','credit','debito','deb','cred','quantia','montante']);
    if(dg)document.getElementById('mapDate').value=dg;
    if(xg)document.getElementById('mapDesc').value=xg;
    if(ag)document.getElementById('mapAmt').value=ag;
    document.getElementById('csvMapWrap').style.display='block';
    document.getElementById('csvConfirm').style.display='none';
    document.getElementById('csvHead').innerHTML='<tr><th colspan="5" style="color:var(--txt3)">Clique em "Pré-visualizar" para ver os dados</th></tr>';
    document.getElementById('csvBody').innerHTML='';
    document.getElementById('csvBadge').textContent=`${rows.length} linhas no arquivo`;
    toast(`📂 ${file.name} carregado — ${rows.length} linhas`);
  };
  reader.onerror=()=>{
    // Try latin-1 if UTF-8 fails
    const r2=new FileReader();
    r2.onload=e2=>{const{headers,rows}=parseCSVText(e2.target.result);if(headers.length)handleCSVFile(file);};
    r2.readAsText(file,'ISO-8859-1');
  };
  reader.readAsText(file,'UTF-8');
}

function buildCSVTx(rows,dc,xc,ac){
  return rows.map((row,i)=>{
    const dateStr=detectDate(row[dc]);if(!dateStr)return null;
    const amt=parseAmt(row[ac]);if(amt===null)return null;
    const desc=(row[xc]||`Transação ${i+1}`).trim();
    const type=amt>=0?'income':'expense';
    return{id:`csv_${Date.now()}_${i}_${Math.random().toString(36).slice(2,5)}`,description:desc,amount:type==='expense'?-Math.abs(amt):Math.abs(amt),type,date:dateStr,category:detectCat(desc)};
  }).filter(Boolean);
}

function initCSV(){
  const dz=document.getElementById('dropZone'),ci=document.getElementById('csvInput');
  dz.onclick=()=>ci.click();
  dz.ondragover=e=>{e.preventDefault();dz.classList.add('drag-over')};
  dz.ondragleave=()=>dz.classList.remove('drag-over');
  dz.ondrop=e=>{e.preventDefault();dz.classList.remove('drag-over');if(e.dataTransfer.files[0])handleCSVFile(e.dataTransfer.files[0]);};
  ci.onchange=e=>{if(e.target.files[0])handleCSVFile(e.target.files[0]);};

  document.getElementById('csvPreview').onclick=()=>{
    const dc=document.getElementById('mapDate').value;
    const xc=document.getElementById('mapDesc').value;
    const ac=document.getElementById('mapAmt').value;
    if(!dc||!xc||!ac){toast('Selecione todas as colunas','warn');return;}
    csvParsedTx=buildCSVTx(csvRawRows,dc,xc,ac);
    if(!csvParsedTx.length){toast('Nenhuma transação válida. Verifique o mapeamento.','err');return;}
    // Show preview table
    document.getElementById('csvHead').innerHTML='<tr><th>Data</th><th>Descrição</th><th>Valor</th><th>Tipo</th><th>Categoria</th></tr>';
    document.getElementById('csvBody').innerHTML=csvParsedTx.slice(0,15).map(t=>`<tr><td>${fmtDate(t.date)}</td><td>${esc(t.description)}</td><td>${fmt(Math.abs(t.amount))}</td><td class="${t.type==='income'?'c-inc':'c-exp'}">${t.type==='income'?'Receita':'Despesa'}</td><td>${CAT_MAP[t.category]||t.category}</td></tr>`).join('')+(csvParsedTx.length>15?`<tr><td colspan="5" style="color:var(--txt3)">... e mais ${csvParsedTx.length-15}</td></tr>`:'');
    document.getElementById('csvBadge').textContent=`${csvParsedTx.length} transações detectadas`;
    document.getElementById('csvConfirm').style.display='inline-flex';
    toast(`✅ ${csvParsedTx.length} transações prontas`);
  };

  document.getElementById('csvConfirm').onclick=async()=>{
    if(!csvParsedTx.length)return;
    const btn=document.getElementById('csvConfirm');
    btn.disabled=true;btn.innerHTML='<i class="fas fa-spinner fa-spin"></i> Importando...';
    try{
      const data=await api('/transactions/batch','POST',{transactions:csvParsedTx});
      // Reload transactions
      await reloadTx();
      renderAll();
      toast(`✅ ${data.imported} transações importadas!`);
      resetCSV();
      document.querySelector('[data-tab="transactions"]').click();
    }catch(e){toast(e.message,'err');}
    finally{btn.disabled=false;btn.innerHTML='<i class="fas fa-check-circle"></i> Confirmar';}
  };

  document.getElementById('csvCancel').onclick=resetCSV;
}

function resetCSV(){
  csvRawRows=[];csvHeaders=[];csvParsedTx=[];
  document.getElementById('csvMapWrap').style.display='none';
  document.getElementById('csvInput').value='';
  document.getElementById('csvConfirm').style.display='none';
}

// ===================== AI =====================
function aiResp(q){
  const lower=q.toLowerCase();
  const f=getFiltered();
  const inc=f.filter(t=>t.type==='income').reduce((s,t)=>s+t.amount,0);
  const exp=Math.abs(f.filter(t=>t.type==='expense').reduce((s,t)=>s+t.amount,0));
  const bal=inc-exp;
  const mon=`${MONTHS[curMonth]} ${curYear}`;
  const topExp=CATS.map(c=>({c,v:Math.abs(f.filter(t=>t.type==='expense'&&t.category===c).reduce((s,t)=>s+t.amount,0))})).filter(e=>e.v>0).sort((a,b)=>b.v-a.v);
  if(lower.includes('analise')||lower.includes('resumo')||lower.includes('como estou')){
    const sc=calcScore();
    let r=`📊 **Análise — ${mon}**\n\n💰 Receitas: ${fmt(inc)}\n💸 Despesas: ${fmt(exp)}\n⚖️ Saldo: ${fmt(bal)}\n🎯 Score: ${sc!==null?sc:'—'}`;
    if(bal>0)r+=`\n\n✅ Economizou ${fmt(bal)}!`;else if(bal<0)r+=`\n\n⚠️ Deficit de ${fmt(-bal)}.`;
    if(topExp.length)r+=`\n\n📌 Maiores gastos: ${topExp.slice(0,3).map(e=>`${CAT_MAP[e.c]} (${fmt(e.v)})`).join(', ')}.`;
    return r;
  }
  if(lower.includes('economizar')||lower.includes('dica')){
    if(!topExp.length)return'Sem despesas registradas ainda!';
    const big=topExp[0];
    let r=`💡 **Dicas:**\n\nMaior gasto: **${CAT_MAP[big.c]}** (${fmt(big.v)}).`;
    if(big.c==='alimentacao')r+=' Planeje refeições, evite delivery.';
    if(big.c==='transporte')r+=' Considere transporte público.';
    if(big.c==='lazer')r+=' Cancele assinaturas não usadas.';
    if(exp>inc*.8)r+='\n\n⚠️ Gastos acima de 80% da renda!';
    return r;
  }
  if(lower.includes('orçamento')){
    let r='📋 **Orçamento:**\n\n';
    CATS.forEach(cat=>{const sp=Math.abs(f.filter(t=>t.type==='expense'&&t.category===cat).reduce((s,t)=>s+t.amount,0));if(!sp&&!budgets[cat])return;const pct=budgets[cat]>0?(sp/budgets[cat]*100).toFixed(0):'-';r+=`• ${CAT_MAP[cat]}: ${fmt(sp)}/${fmt(budgets[cat])} (${pct}%)${pct>100?' ⚠️':''}\n`;});
    return r;
  }
  if(lower.includes('invest')){return bal>0?`📈 Com ${fmt(bal)} de saldo:\n1. Reserva de emergência (CDB liquidez diária)\n2. Tesouro Selic\n3. Renda variável após reserva`:'📈 Priorize ter saldo positivo primeiro.';}
  if(lower.includes('meta')){return!goals.length?'Sem metas. Clique em 🎯 para criar!':goals.map(g=>`• ${g.name}: ${fmt(g.saved)}/${fmt(g.target)} (${Math.round(g.saved/g.target*100)}%)`).join('\n');}
  return`Em ${mon}: receitas ${fmt(inc)}, despesas ${fmt(exp)}, saldo ${fmt(bal)}. Pergunte: "analise", "economizar", "orçamento" ou "investir".`;
}
function addAiMsg(role,text){
  const el=document.getElementById('ai-msgs');
  const d=document.createElement('div');d.className=role==='usr'?'usr-msg':'ai-msg';
  d.innerHTML=text.replace(/\*\*(.*?)\*\*/g,'<strong>$1</strong>').replace(/\n/g,'<br>');
  el.appendChild(d);el.scrollTop=el.scrollHeight;return d;
}

// ===================== RENDER ALL =====================
function renderAll(){renderScore();renderDashboard();renderTx();renderBudget();renderReport();if(document.querySelector('.tab[data-tab="charts"]')?.classList.contains('active'))renderCharts();}
function updateMonthLabel(){document.getElementById('monthLabel').textContent=`${MONTHS[curMonth]} ${curYear}`;}

// ===================== BIND EVENTS =====================
function bindEvents(){
  // Auth tabs
  document.querySelectorAll('.auth-tab').forEach(t=>{
    t.onclick=()=>{
      document.querySelectorAll('.auth-tab').forEach(x=>x.classList.remove('active'));t.classList.add('active');
      document.getElementById('form-login').style.display=t.dataset.form==='login'?'':'none';
      document.getElementById('form-register').style.display=t.dataset.form==='register'?'':'none';
      clearAuthError();
    };
  });
  document.getElementById('btn-login').onclick=doLogin;
  document.getElementById('btn-register').onclick=doRegister;
  document.getElementById('l-pass').onkeydown=e=>{if(e.key==='Enter')doLogin();};
  document.getElementById('r-pass').onkeydown=e=>{if(e.key==='Enter')doRegister();};

  // Month nav
  document.getElementById('prevM').onclick=async()=>{curMonth--;if(curMonth<0){curMonth=11;curYear--;}updateMonthLabel();await reloadTx();renderAll();};
  document.getElementById('nextM').onclick=async()=>{curMonth++;if(curMonth>11){curMonth=0;curYear++;}updateMonthLabel();await reloadTx();renderAll();};
  document.getElementById('catFilter').onchange=()=>renderAll();
  document.getElementById('typeFilter').onchange=()=>renderAll();

  // Tabs
  document.querySelectorAll('.tab').forEach(t=>{
    t.onclick=()=>{
      document.querySelectorAll('.tab').forEach(x=>x.classList.remove('active'));t.classList.add('active');
      ['transactions','charts','budget','report','import'].forEach(id=>{document.getElementById('tab-'+id).style.display=t.dataset.tab===id?'block':'none';});
      if(t.dataset.tab==='charts')renderCharts();
    };
  });

  // Add transaction
  document.getElementById('txForm').onsubmit=async e=>{
    e.preventDefault();
    const desc=document.getElementById('txDesc').value.trim();
    const amt=parseFloat(document.getElementById('txAmt').value);
    const type=document.getElementById('txType').value;
    const date=document.getElementById('txDate').value;
    const cat=document.getElementById('txCat').value||'outros';
    if(!desc||isNaN(amt)||amt<=0||!type||!date){toast('Preencha todos os campos','err');return;}
    const btn=e.target.querySelector('button[type=submit]');
    btn.disabled=true;
    try{
      const data=await api('/transactions','POST',{description:desc,amount:type==='expense'?-Math.abs(amt):Math.abs(amt),type,date,category:cat});
      transactions.unshift(data.transaction);
      renderAll();
      e.target.reset();document.getElementById('txDate').valueAsDate=new Date();
      toast('✅ Transação adicionada!');
    }catch(e2){toast(e2.message,'err');}
    finally{btn.disabled=false;}
  };

  // Theme
  const themeBtn=document.getElementById('themeBtn');
  if(localStorage.getItem('gf_dark')==='1'){document.body.classList.add('dark');themeBtn.innerHTML='<i class="fas fa-sun"></i>';}
  const toggleTheme=()=>{
    document.body.classList.toggle('dark');
    const isDark=document.body.classList.contains('dark');
    localStorage.setItem('gf_dark',isDark?'1':'');
    themeBtn.innerHTML=isDark?'<i class="fas fa-sun"></i>':'<i class="fas fa-moon"></i>';
    renderCharts();
  };
  themeBtn.onclick=toggleTheme;
  document.getElementById('uMenuTheme').onclick=()=>{toggleTheme();document.getElementById('userMenu').classList.remove('open');};

  // User menu
  document.getElementById('userAvatar').onclick=e=>{e.stopPropagation();document.getElementById('userMenu').classList.toggle('open');};
  document.addEventListener('click',()=>document.getElementById('userMenu').classList.remove('open'));
  document.getElementById('uMenuLogout').onclick=doLogout;

  // Goals
  document.getElementById('goalBtn').onclick=()=>{renderGoals();document.getElementById('goalsModal').classList.add('open');};
  document.getElementById('closeGoals').onclick=()=>document.getElementById('goalsModal').classList.remove('open');
  document.getElementById('goalsModal').onclick=e=>{if(e.target===document.getElementById('goalsModal'))document.getElementById('goalsModal').classList.remove('open');};
  document.getElementById('addGoalBtn').onclick=async()=>{
    const name=document.getElementById('goalName').value.trim();
    const target=parseFloat(document.getElementById('goalTarget').value);
    const saved=parseFloat(document.getElementById('goalSaved').value)||0;
    if(!name||isNaN(target)||target<=0){toast('Preencha nome e valor alvo','err');return;}
    try{
      const data=await api('/goals','POST',{name,target,saved});
      goals.unshift(data.goal);renderGoals();
      document.getElementById('goalName').value='';document.getElementById('goalTarget').value='';document.getElementById('goalSaved').value='';
      toast('🎯 Meta adicionada!');
    }catch(e){toast(e.message,'err');}
  };

  // AI
  document.getElementById('aiToggle').onclick=()=>{const p=document.getElementById('ai-panel');p.style.display=p.style.display==='flex'?'none':'flex';if(p.style.display==='flex')document.getElementById('ai-input').focus();};
  document.getElementById('aiClose').onclick=()=>document.getElementById('ai-panel').style.display='none';
  document.getElementById('ai-form').onsubmit=async e=>{
    e.preventDefault();const input=document.getElementById('ai-input');const msg=input.value.trim();if(!msg)return;
    addAiMsg('usr',msg);input.value='';
    const typing=addAiMsg('ai','💭 Analisando...');await new Promise(r=>setTimeout(r,400));typing.remove();addAiMsg('ai',aiResp(msg));
  };
  document.querySelectorAll('.chip').forEach(c=>{c.onclick=()=>{addAiMsg('usr',c.dataset.q);addAiMsg('ai',aiResp(c.dataset.q));};});

  // CSV
  initCSV();
}

// ===================== BOOT =====================
async function boot(){
  // Apply saved theme
  if(localStorage.getItem('gf_dark')==='1') document.body.classList.add('dark');

  // Bind auth events immediately
  bindEvents();

  if(!token){
    hideLoading();
    document.getElementById('auth-screen').style.display='flex';
    return;
  }
  // Try to auto-login with saved token
  try{
    const data=await api('/auth/me');
    currentUser=data.user;
    await loadAndShowApp();
  }catch(e){
    // Token expired or invalid
    token='';localStorage.removeItem('gf_token');
    document.getElementById('auth-screen').style.display='flex';
  }finally{
    hideLoading();
  }
}

boot();
