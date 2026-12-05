'use strict';

const KEY='career-studio-v02';

let db;try{db=JSON.parse(localStorage.getItem(KEY))||seed()}catch{db=seed()}db=links(migrate(db));const pages=['Home','Workplace','Interview','Basic Info','Professional Profile','Experience','Projects','Philosophy','Templates','Archive Maintenance'];const slug=p=>p.toLowerCase().replace(/ /g,'-');const route=()=>pages.find(p=>slug(p)===location.hash.slice(1).toLowerCase())||'Home';let page=route();refreshMasterTemplate(db.templates);let selected=new Set();const $=id=>document.getElementById(id);const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));const id=()=>crypto.randomUUID?crypto.randomUUID():Date.now().toString(36)+Math.random().toString(36);const save=()=>{try{localStorage.setItem(KEY,JSON.stringify(db));return true}catch(e){alert((lang==='zh'?'本地保存失败：':'Unable to save locally: ')+e.message);return false}};const job=()=>db.jobs.find(j=>j.id===db.active);const field=(label,key,value,area=false)=>'<label for="'+key+'">'+label+'</label>'+(area?'<textarea id="'+key+'">'+esc(value)+'</textarea>':'<input id="'+key+'" value="'+esc(value)+'">');const button=(label,action,primary=false)=>'<button '+(primary?'class="primary" ':'')+'data-action="'+action+'">'+label+'</button>';

function title(tag,t,desc){return '<div class="eyebrow">'+tag+'</div><h1>'+t+'</h1><p class="muted">'+desc+'</p>'}
function facts(){return [...db.experience.flatMap(e=>e.facts.split('\n').filter(Boolean).map((f,i)=>({id:e.id+':'+i,text:f,group:[e.company,e.department,e.role].filter(Boolean).join(' | '),source:e.source||'',tags:e.tags||'',kind:'experience',record:e.id}))),...db.projects.flatMap(p=>p.facts.split('\n').filter(Boolean).map((f,i)=>({id:p.id+':'+i,text:f,group:p.name,source:p.source||'',tags:p.tags||'',kind:'project',record:p.id})))]}
function rank(j){const words=new Set((j.jd.toLowerCase().match(/[a-z]{3,}/g)||[]).filter(w=>!['the','and','with','for','you','our','are','will','that','from','have'].includes(w)));return facts().map(f=>({...f,score:[...new Set((f.text+' '+f.tags+' '+f.group).toLowerCase().match(/[a-z]{3,}/g)||[])].filter(w=>words.has(w)).length})).sort((a,b)=>b.score-a.score)}

let lang='zh';

function basicField(label,key,value,area=false){return '<div class="basic-field">'+field(label,key,value,area)+'</div>'}
function basicSave(){return '<div class="basic-save">'+button('Save basic info','profile',true)+'</div>'}

function promoteChineseOnly(data){
  const trMap=data?.translations;
  if(trMap&&typeof trMap==='object'){
    const apply=(key,obj)=>{
      const rec=trMap[key];
      if(!rec||!obj)return;
      for(const [prop,entry] of Object.entries(rec)){
        const zh=String(entry?.zh||'').trim();
        if(zh&&prop in obj)obj[prop]=zh;
      }
    };
    apply('profile',data.profile);
    for(const e of (data.experience||[]))apply(e.id,e);
    for(const p of (data.projects||[]))apply(p.id,p);
    for(const ph of (data.philosophy||[]))apply(ph.id,ph);
    for(const t of (data.templates||[]))apply(t.id,t);
  }
  if(data&&data.philosophy)for(const ph of data.philosophy)delete ph.source;
  if(data)data.translations={};
  return data;
}
db=promoteChineseOnly(links(db));

function projectLinks(e){const p=db.projects.find(p=>e.projectIds.includes(p.id));if(!p)return '';const title=lang==='zh'?(translation(p.id,'name',p.name)||p.name):p.name;return '<section class="featured-project"><div class="featured-project-label">'+(lang==='zh'?'代表项目':'Featured project')+'</div><button class="featured-project-button" data-page="Projects" data-story="'+esc(p.id)+'"><span class="featured-project-name">'+esc(title)+'</span><span class="featured-project-arrow" aria-hidden="true">↗</span><span class="featured-project-caption">'+(lang==='zh'?'查看完整项目故事':'Read the project story')+'</span></button></section>'}
function projectEmployer(p){const owner=db.experience.find(e=>e.projectIds.includes(p.id));return '<label for="owner'+esc(p.id)+'">'+(lang==='zh'?'关联任职经历':'Linked employment')+'</label><select id="owner'+esc(p.id)+'"><option value="">'+(lang==='zh'?'未关联':'Not linked')+'</option>'+db.experience.map(e=>'<option value="'+esc(e.id)+'" '+(owner?.id===e.id?'selected':'')+'>'+esc(lang==='zh'?(translation(e.id,'company',e.company)||e.company):e.company)+'</option>').join('')+'</select>'}

let savedToastTimer;
function showSavedToast(state='local',detail=''){let el=document.getElementById('save-toast');if(!el){el=document.createElement('div');el.id='save-toast';el.className='save-toast';el.setAttribute('role','status');el.setAttribute('aria-live','polite');document.body.append(el)}el.className='save-toast'+(state==='syncing'?' is-syncing':state==='error'?' is-error':state==='local-unconfigured'?' is-warn':'');const icon=state==='syncing'?'↻':state==='error'?'!':state==='local-unconfigured'?'i':'✓';const copy=state==='syncing'?[lang==='zh'?'正在写回 Obsidian…':'Saving to Obsidian…',lang==='zh'?'已保存到本地，正在提交到 backup_obsidian…':'Saved locally. Committing to backup_obsidian…']:state==='synced'?[lang==='zh'?'已写回 Obsidian':'Synced to Obsidian',lang==='zh'?'已保存并同步写回 backup_obsidian。':'Saved locally and written back to backup_obsidian.']:state==='error'?[lang==='zh'?'Obsidian 写回失败':'Obsidian write-back failed',(lang==='zh'?'本地已保存，但写回失败：':'Saved locally, but write-back failed: ')+esc(detail)]:state==='local-unconfigured'?[lang==='zh'?'已保存至浏览器':'Saved in browser',lang==='zh'?'如需反向写回，请前往「维护区 → 档案维护」配置令牌。':'Configure a token in Maintain → Archive Maintenance to enable write-back.']:[lang==='zh'?'保存成功':'Saved successfully',lang==='zh'?'修改已保存至当前浏览器。':'Changes saved in this browser.'];el.innerHTML='<span class="save-toast-icon" aria-hidden="true">'+icon+'</span><div><strong>'+copy[0]+'</strong><small>'+copy[1]+'</small></div>';el.hidden=false;clearTimeout(savedToastTimer);if(state!=='syncing'){savedToastTimer=setTimeout(()=>{el.hidden=true},state==='error'?6500:state==='local-unconfigured'?4500:3200)}}
function syncMaintainToObsidian(ops){if(!ops.length)return;if(!window.careerObsidian){showSavedToast('local');return}if(!window.careerObsidian.canWrite()){showSavedToast('local-unconfigured');return}showSavedToast('syncing');window.careerObsidian.syncRecords(ops).then(res=>{if(res?.assigned?.length){let updated=false;for(const item of res.assigned){const target=db[item.section]?.find(x=>x.id===item.id);if(target&&target.sourceFile!==item.sourceFile){target.sourceFile=item.sourceFile;updated=true}}if(updated)save()}showSavedToast('synced')}).catch(err=>{showSavedToast('error',err?.message||'Network error')})}
function render(){ const holder=$('archive-holder'),panel=$('obsidian-dialog');if(holder&&panel)holder.append(panel); $('nav').innerHTML=pages.map((n,i)=>(i===1?'<div class="eyebrow">Workspace</div>':i===3?'<div class="eyebrow">Content</div>':i===8?'<div class="eyebrow">Maintain</div>':'')+'<button class="nav '+(page===n?'active':'')+'" data-page="'+n+'">'+n+'</button>').join('');let h='';const j=job();
if(page==='Home'){h=title('Career Studio','One career. Multiple perspectives.','A personal career data infrastructure — maintain facts once, reuse them for every opportunity.')+'<div class="hero-stats"><div><strong>'+db.experience.length+'</strong><small>Experience records</small></div><div><strong>'+db.projects.length+'</strong><small>Projects</small></div><div><strong>'+facts().length+'</strong><small>Career facts</small></div><div><strong>'+db.jobs.length+'</strong><small>Applications</small></div></div><div class="section-head"><span class="eyebrow">Workspace</span></div><div class="grid">'+[['Workplace','Analyse job descriptions, select evidence and build tailored CVs.'],['Interview','Prepare questions, answers and follow-up challenges for each application.']].map(([p,d])=>'<button class="home-card" data-page="'+p+'"><h2>'+p+'</h2><p>'+d+'</p><span>Open module →</span></button>').join('')+'</div><div class="section-head"><span class="eyebrow">Content</span></div><div class="grid maintain-grid">'+[['Basic Info','Identity, contact and education.'],['Professional Profile','Professional summary, skills, certifications and languages.'],['Experience','Employment history and role responsibilities.'],['Projects','Project facts, results and supporting evidence.'],['Philosophy','Methodology, design principles and professional thinking.']].map(([p,d])=>'<button class="home-card" data-page="'+p+'"><h2>'+p+'</h2><p>'+d+'</p><span>Open module →</span></button>').join('')+'</div><div class="section-head"><span class="eyebrow">Maintain</span></div><div class="grid">'+[['Templates','CV structure and content generation rules.'],['Archive Maintenance','Sync encrypted notes from Obsidian, write edits back, and import Markdown folders.']].map(([p,d])=>'<button class="home-card" data-page="'+p+'"><h2>'+p+'</h2><p>'+d+'</p><span>Open module →</span></button>').join('')+'</div>'}
if(page==='Workplace'){h=title('01 / Workspace','Workplace','One career. Multiple perspectives.')+'<div class="card"><div class="card-head"><h2>Application</h2>'+button('New application','newjob',true)+'</div><select id="jobs"><option value="">Select an application</option>'+db.jobs.map(x=>'<option value="'+esc(x.id)+'" '+(x.id===db.active?'selected':'')+'>'+esc(x.title||'Untitled')+'</option>').join('')+'</select>';
if(j){h+=field('Job title / company','jobtitle',j.title)+field('JD source URL','joburl',j.url)+field('Job description','jd',j.jd,true)+'<div class="actions">'+button('Save JD','savejob',true)+button('Gemini 读取网页 JD','fetchjd')+button('Open source URL','openurl')+'</div><div class="import-box"><label for="jdfile">Import JD text file</label><input id="jdfile" type="file" accept=".txt,.md"></div></div><div class="card"><h2>Generate materials</h2><p class="muted">将自动基于你档案区的全部 '+facts().length+' 条已核实经历与项目，按当前 JD 智能筛选匹配内容生成英文简历。</p><div class="row" style="margin-top:10px">'+button('Gemini 生成中英文简历与匹配分析','geminicv',true)+button('Copy AI prompt','prompt')+'</div>'+field('英文一页简历（可编辑）','draft',j.draft||'',true)+'<div class="row" style="margin-bottom:14px">'+button('下载英文 DOCX','docx',true)+button('保存草稿','savedraft')+'</div>'+field('中文一页简历（可编辑）','draftzh',j.draftZh||'',true)+'<div class="row" style="margin-bottom:14px">'+button('下载中文 DOCX','docxzh',true)+button('保存草稿','savedraft')+'</div>'+field('JD 匹配与缺口分析（Markdown）','gapreport',j.gapReport||'',true)+'<div class="row">'+button('下载匹配分析 (.md)','downloadgap',true)+button('保存草稿','savedraft')+'</div></div><div id="printout" hidden></div>'}else h+='</div>'}
if(page==='Basic Info'){const p=db.profile;h=title('03 / Content','Basic Info','Personal information independent of any individual job or project.')+'<div class="basic-info"><div class="card basic-card"><div class="basic-heading"><h2>'+ (lang==='zh'?'身份与联系方式':'Identity & contact')+'</h2></div><div class="basic-grid">'+basicField('Full name','name',p.name)+basicField(lang==='zh'?'所在地':'Location','location',p.location)+basicField(lang==='zh'?'电子邮箱':'Email','email',p.email)+basicField(lang==='zh'?'联系电话':'Phone','phone',p.phone)+ '<div class="basic-wide">'+basicField(lang==='zh'?'个人主页':'Personal website','homepage',p.homepage)+'</div>'+(p.contactOther?'<div class="basic-wide">'+basicField(lang==='zh'?'其他联系方式':'Other contact details','contactOther',p.contactOther)+'</div>':'')+'</div></div><div class="card basic-card"><div class="basic-heading"><h2>'+ (lang==='zh'?'教育经历':'Education')+'</h2></div><div class="basic-grid">'+basicField(lang==='zh'?'学校':'University','school',p.school)+basicField(lang==='zh'?'学院':'College / Faculty','faculty',p.faculty)+'<div class="basic-wide">'+basicField(lang==='zh'?'学位':'Degree','degree',p.degree)+'</div>'+basicField(lang==='zh'?'入学时间':'Start date','educationStart',p.educationStart)+basicField(lang==='zh'?'毕业时间':'End date','educationEnd',p.educationEnd)+(p.educationOther?'<div class="basic-wide">'+basicField(lang==='zh'?'其他教育信息':'Other education details','educationOther',p.educationOther)+'</div>':'')+'</div></div>'+basicSave()+'</div>'}
if(page==='Professional Profile'){const p=db.profile;h=title('04 / Content','Professional Profile',lang==='zh'?'职业定位、专业能力与发展方向，供求职材料及面试准备复用。':'Professional positioning, capabilities and career direction for tailored applications and interviews.')+'<div class="basic-info"><div class="card basic-card basic-summary"><div class="basic-heading"><h2>'+ (lang==='zh'?'职业画像':'Professional profile')+'</h2></div>'+basicField(lang==='zh'?'完整职业定位（生成简历时按 JD 精简）':'Full professional profile (tailored per JD when generating CVs)','extendedSummary',p.extendedSummary,true)+'</div><div class="card basic-card"><div class="basic-heading"><h2>'+ (lang==='zh'?'专业能力':'Professional capabilities')+'</h2></div><div class="basic-grid"><div class="basic-wide">'+basicField('Skills','skills',p.skills,true)+'</div>'+basicField('Certifications','certifications',p.certifications,true)+basicField('Languages','languages',p.languages,true)+'</div></div><div class="card basic-card basic-summary"><div class="basic-heading"><h2>'+ (lang==='zh'?'发展方向与边界':'Career direction & boundaries')+'</h2></div>'+basicField(lang==='zh'?'目标方向、术语转译与红线':'Target directions, terminology adaptation and boundaries','careerDirection',p.careerDirection,true)+'</div><div class="basic-save">'+button(lang==='zh'?'保存职业画像':'Save professional profile','profile',true)+'</div></div>'}
if(page==='Experience'){h=title('05 / Content','Experience','Employment history and role responsibilities only.')+'<div class="card-head"><h2>Employment</h2>'+button('Add experience','addexperience',true)+'</div>'+db.experience.map(e=>'<div class="card employment-card"><div class="employment-heading"><h2>'+esc((lang==='zh'&&translation(e.id,'company',e.company))||e.company||'New experience')+'</h2><span class="muted">'+esc(e.dates)+'</span></div>'+field('Company','company'+e.id,e.company)+'<div class="employment-grid"><div>'+field(lang==='zh'?'部门':'Department','department'+e.id,e.department)+'</div><div>'+field(lang==='zh'?'职位':'Position','role'+e.id,e.role)+'</div></div>'+field('Dates','dates'+e.id,e.dates)+field('Facts (one per line)','facts'+e.id,e.facts,true)+field('Tags','tags'+e.id,e.tags)+projectLinks(e)+'<div class="employment-actions">'+button('Save','saveexperience:'+e.id,true)+' '+button('Delete','delexperience:'+e.id)+'</div></div>').join('')}
if(page==='Projects'){h=title('06 / Content','Projects','Record project facts, outcomes and lessons without rewriting your career.')+'<div class="row">'+button('Add project','addproject',true)+'</div>'+db.projects.map(p=>'<div class="card" id="story-'+esc(p.id)+'"><h2>'+esc(p.name||'New project')+'</h2>'+field('Project name','name'+p.id,p.name)+projectEmployer(p)+field('Facts and results (one per line)','facts'+p.id,p.facts,true)+field('Tags','tags'+p.id,p.tags)+field('Evidence URL or reference','source'+p.id,p.source)+button('Save','saveproject:'+p.id,true)+' '+button('Delete','delproject:'+p.id)+'</div>').join('')}
if(page==='Philosophy'){h=title('07 / Content','Philosophy','Principles and design decisions — not employment achievements.')+'<div class="notice">These records guide AI reasoning and interview narratives. They are not selectable CV achievement facts.</div><div class="card-head" style="margin-top:20px"><h2>Methodology library</h2>'+button('Add principle','addphilosophy',true)+'</div>'+db.philosophy.map(p=>'<div class="card"><h2>'+esc(p.name||'New principle')+'</h2>'+field('Principle name','name'+p.id,p.name)+field('Methodology / philosophy','principle'+p.id,p.principle,true)+button('Save','savephilosophy:'+p.id,true)+' '+button('Delete','delphilosophy:'+p.id)+'</div>').join('')}
if(page==='Archive Maintenance'){h=title('09 / Maintain','Archive Maintenance','Sync encrypted notes from Obsidian, write edits back, and import Markdown folders.')}
if(page==='Templates'){const t=db.templates[0]||master();h=title('08 / Maintain','Templates','固定采用一页 A4 英文主简历版式，可在此维护 Word 原件与生成规则。')+masterPanel()+'<div class="card"><h2>一页 A4 生成规则</h2>'+field('Generation instructions','rules'+t.id,t.rules,true)+button('Save','savetemplate:'+t.id,true)+'</div>'}
if(page==='Interview'){h=title('02 / Workspace','Interview','Prepare, review and refine answers using real evidence.')+(j?'<div class="card"><h2>'+esc(j.title)+'</h2><div class="row">'+button('Generate Q&A with Gemini','geminiqa',true)+button('Create starter questions','starter')+button('Copy interview AI prompt','interviewprompt')+button('Add question','addquestion')+'</div></div>'+(j.qa||[]).map((q,i)=>'<div class="card">'+field('Question','question'+i,q.question,true)+field('Answer / notes','answer'+i,q.answer,true)+(lang==='zh'?field('Question (Chinese)','questionzh'+i,q.questionzh||dictionary[q.question]||'',true)+field('Answer (Chinese)','answerzh'+i,q.answerzh||'',true):'')+field('Evidence IDs / references','evidence'+i,q.evidence)+button('Save answer','saveqa:'+i,true)+' '+button('Delete','delqa:'+i)+'</div>').join(''):'<div class="card">Select or create an application in Workplace first.</div>')}
$('main').innerHTML=h;if(page==='Archive Maintenance'&&panel)$('main').append(panel);if($('masterfile'))$('masterfile').onchange=attachMaster; if($('jobs'))$('jobs').onchange=e=>{persistJob();db.active=e.target.value;selected=new Set();save();render()};if($('jdfile'))$('jdfile').onchange=async e=>{const f=e.target.files[0];if(f)$('jd').value=await f.text()};document.querySelectorAll('[data-fact]').forEach(c=>c.onchange=()=>c.checked?selected.add(c.dataset.fact):selected.delete(c.dataset.fact));bilingualUI();if(window.innerWidth<=820)document.querySelector('#nav .nav.active')?.scrollIntoView({inline:'center',block:'nearest',behavior:'smooth'})}


function download(name,data,type='text/plain'){const u=URL.createObjectURL(new Blob([data],{type}));const a=document.createElement('a');a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),1000)}async function copy(t){try{await navigator.clipboard.writeText(t);alert(tr('Copied. Review the text before sending it to an AI provider.'))}catch{download('prompt.txt',t)}}
function currentFacts(){return facts()}
function persistJob(){const j=job();if(j&&$('jd')){j.title=$('jobtitle').value;j.url=$('joburl').value;j.jd=$('jd').value;if($('draft'))j.draft=$('draft').value;if($('draftzh'))j.draftZh=$('draftzh').value;if($('gapreport'))j.gapReport=$('gapreport').value;save()}}

function promptText(kind) {
  const template = db.templates[0] || master();
  return buildCareerPrompt({
    kind,
    templateRules: template?.rules || '',
    jd: job().jd,
    facts: currentFacts(),
    profile: db.profile,
    philosophy: db.philosophy
  });
}

document.addEventListener('click',async e=>{const b=e.target.closest('button');if(!b)return;if(b.dataset.page){persistJob();page=b.dataset.page;location.hash=slug(page);render();if(b.dataset.story){const target=b.dataset.story;requestAnimationFrame(()=>requestAnimationFrame(()=>document.getElementById('story-'+target)?.scrollIntoView({block:'start',behavior:'smooth'})))}else window.scrollTo(0,0);return}const [a,k]=(b.dataset.action||'').split(':');const j=job();if(!a)return;let list,obj;const obsidianOps=[];
if(a==='newjob'){persistJob();const n={id:id(),title:'New application',url:'',jd:'',draft:'',qa:[]};db.jobs.push(n);db.active=n.id;selected.clear()}
else if(a==='savejob'){persistJob()}
else if(a==='fetchjd'){
  persistJob();
  if(!window.careerGemini||!window.careerGemini.isReady()){alert('请先前往「维护区 → 档案维护」配置 Gemini API Key。');return}
  let targetUrl=(j.url||'').trim();
  try{const u=new URL(targetUrl);if(!['https:','http:'].includes(u.protocol))throw Error()}catch{alert('请先在「JD 来源网址」填入有效的 http/https 链接。');return}
  const orig=b.textContent;b.disabled=true;b.textContent='正在读取网页…';
  try{
    const res=await window.careerGemini.fetchJDFromUrl(targetUrl);
    j.jd=res.jd;
    if(res.title&&(!j.title||j.title==='New application'||j.title==='未命名'))j.title=res.title;
    save();render();showSavedToast('local');
  }catch(err){alert('读取网页 JD 失败：'+(err?.message||err))}
  finally{b.disabled=false;b.textContent=orig}
  return;
}
else if(a==='openurl'){persistJob();try{const u=new URL(j.url);if(!['https:','http:'].includes(u.protocol))throw Error();window.open(u.href,'_blank','noopener,noreferrer')}catch{alert(tr('Enter a valid HTTP(S) URL.'))}return}
else if(a==='top'){persistJob();selected=new Set(rank(j).filter(f=>f.score>0).slice(0,8).map(f=>f.id))}
else if(a==='clear'){persistJob();selected.clear()}
else if(a==='geminicv'){
  persistJob();
  if(!window.careerGemini||!window.careerGemini.isReady()){alert('请先前往「维护区 → 档案维护」配置 Gemini API Key。');return}
  const fs=currentFacts().length?currentFacts():facts();
  if(!fs.length){alert('请先在内容区补充职业经历或项目事实。');return}
  const template=db.templates[0]||master();
  const orig=b.textContent;b.disabled=true;b.textContent='Gemini 生成中…';
  try{
    const res=await window.careerGemini.generateCV({templateRules:template?.rules||'',jd:j.jd||'',facts:fs,profile:db.profile,philosophy:db.philosophy});
    j.draft=res.cv_en;j.draftZh=res.cv_zh;j.gapReport=res.gap_report_md;save();render();showSavedToast('local');
  }catch(err){alert('Gemini 生成简历失败：'+(err?.message||err))}
  finally{b.disabled=false;b.textContent=orig}
  return;
}
else if(a==='geminiqa'){
  if(!window.careerGemini||!window.careerGemini.isReady()){alert('请先前往「维护区 → 档案维护」配置 Gemini API Key。');return}
  const fs=currentFacts().length?currentFacts():facts();
  if(!fs.length){alert('请先在内容区补充职业经历或项目事实。');return}
  const orig=b.textContent;b.disabled=true;b.textContent='Gemini 生成中…';
  try{
    const items=await window.careerGemini.generateInterviewQA({jd:j.jd||'',facts:fs,profile:db.profile,philosophy:db.philosophy});
    j.qa??=[];
    for(const item of items)j.qa.push(item);
    save();render();showSavedToast('local');
  }catch(err){alert('Gemini 生成面试问答失败：'+(err?.message||err))}
  finally{b.disabled=false;b.textContent=orig}
  return;
}
else if(a==='generate'){persistJob();const fs=currentFacts();if(!fs.length){alert(tr('Select at least one fact.'));return}j.draft=buildMasterDraft(fs)}
else if(a==='prompt'){persistJob();if(!currentFacts().length){alert(tr('Select facts first.'));return}await copy(promptText('Write a tailored CV and evidence mapping.'));return}
else if(a==='interviewprompt'){if(!currentFacts().length){alert(tr('Select facts in Workplace first.'));return}await copy(promptText('Generate interview questions, short answers and realistic follow-up challenges.'));return}
else if(a==='savedraft'){persistJob()}
else if(a==='docx'){persistJob();if(!(j.draft||'').trim()){alert('请先生成或录入英文简历草稿。');return}const base=(j.title||'CV').replace(/[^a-zA-Z0-9\u4e00-\u9fa5_-]+/g,'_').slice(0,40);try{await exportMaster(j.draft,base+'_CV_EN.docx')}catch(err){alert('英文 DOCX 导出失败：'+err.message)}return}
else if(a==='docxzh'){persistJob();if(!(j.draftZh||'').trim()){alert('请先生成或录入中文简历草稿。');return}const base=(j.title||'CV').replace(/[^a-zA-Z0-9\u4e00-\u9fa5_-]+/g,'_').slice(0,40);try{await exportMaster(j.draftZh,base+'_CV_ZH.docx')}catch(err){alert('中文 DOCX 导出失败：'+err.message)}return}
else if(a==='downloadgap'){persistJob();if(!(j.gapReport||'').trim()){alert('当前还没有匹配分析内容。');return}const base=(j.title||'JD').replace(/[^a-zA-Z0-9\u4e00-\u9fa5_-]+/g,'_').slice(0,40);download(base+'_匹配与缺口分析.md',j.gapReport,'text/markdown;charset=utf-8');return}
else if(a==='attachmaster'){document.getElementById('masterfile').click();return}
else if(a==='downloadmaster'){const b=localStorage.getItem('career-studio-master-docx');if(!b){alert(tr('Attach your original Word document first.'));return}downloadBytes('Master_CV_original.docx',Uint8Array.from(atob(b),c=>c.charCodeAt(0)));return}
else if(a==='removemaster'){if(confirm('Remove the locally attached Word original?')){localStorage.removeItem('career-studio-master-docx');render()}return}
else if(a==='downloadcv'){persistJob();download('career-cv.txt',j.draft);return}
else if(a==='print'){persistJob();$('printout').textContent=j.draft;window.print();return}
else if(a==='profile'){for(const k of Object.keys(db.profile))if($(k))db.profile[k]=$(k).value;db.profile.contact=contactLine(db.profile);db.profile.education=educationLine(db.profile);captureTranslations('profile',db.profile);obsidianOps.push({op:'put',section:'profile',record:cloneData(db.profile),translations:cloneData(db.translations)})}
else if(a==='addphilosophy')db.philosophy.push({id:id(),name:'',principle:''});
else if(a==='savephilosophy'){const p=db.philosophy.find(x=>x.id===k);for(const f of ['name','principle'])p[f]=$(f+k).value;delete p.source;captureTranslations(k,p);obsidianOps.push({op:'put',section:'philosophy',record:cloneData(p),translations:cloneData(db.translations)})}
else if(a==='delphilosophy'){if(!confirm(tr('Delete this principle?')))return;const removed=db.philosophy.find(x=>x.id===k);db.philosophy=db.philosophy.filter(x=>x.id!==k);if(removed)obsidianOps.push({op:'delete',section:'philosophy',record:cloneData(removed)})}
else if(a==='addexperience')db.experience.push({id:id(),company:'',department:'',role:'',dates:'',facts:'',tags:'',source:'',projectIds:[]});
else if(a==='addproject')db.projects.push({id:id(),name:'',company:'',facts:'',tags:'',source:''});
else if(a==='addtemplate')db.templates.push({id:id(),name:'New template',rules:''});
else if(a.startsWith('save')&&['saveexperience','saveproject','savetemplate'].includes(a)){const section=a==='saveexperience'?'experience':a==='saveproject'?'projects':'templates';list=db[section];obj=list.find(x=>x.id===k);for(const f of Object.keys(obj).filter(x=>x!=='id'&&x!=='sourceFile'))if($(f+k))obj[f]=$(f+k).value;const touchedExp=[];if(a==='saveproject'){const owner=$('owner'+k)?.value;const ownerExp=db.experience.find(e=>e.id===owner);obj.company=ownerExp?ownerExp.company:'';for(const e of db.experience){const had=e.projectIds.includes(k);e.projectIds=e.projectIds.filter(x=>x!==k);if(e.id===owner)e.projectIds.push(k);if(had!==e.projectIds.includes(k))touchedExp.push(e)}}captureTranslations(k,obj);selected.clear();if(section==='experience'||section==='projects'){obsidianOps.push({op:'put',section,record:cloneData(obj),translations:cloneData(db.translations)});for(const e of touchedExp)obsidianOps.push({op:'put',section:'experience',record:cloneData(e),translations:cloneData(db.translations)})}}
else if(['delexperience','delproject','deltemplate'].includes(a)){if(!confirm(tr('Delete this record?')))return;const key=a==='delexperience'?'experience':a==='delproject'?'projects':'templates';const removed=db[key].find(x=>x.id===k);db[key]=db[key].filter(x=>x.id!==k);const touchedExp=[];if(key==='projects')for(const e of db.experience){if(e.projectIds.includes(k)){e.projectIds=e.projectIds.filter(x=>x!==k);touchedExp.push(e)}}selected.clear();if((key==='experience'||key==='projects')&&removed){obsidianOps.push({op:'delete',section:key,record:cloneData(removed)});for(const e of touchedExp)obsidianOps.push({op:'put',section:'experience',record:cloneData(e),translations:cloneData(db.translations)})}}
else if(a==='starter'){j.qa??=[];for(const question of ['Walk me through your career.','What makes your experience relevant to this role?','Describe a difficult project and its outcome.','How would you handle a challenge from a senior stakeholder?'])if(!j.qa.some(q=>q.question===question))j.qa.push({question,answer:'',evidence:''})}
else if(a==='addquestion'){j.qa??=[];j.qa.push({question:'',answer:'',evidence:''})}
else if(a==='saveqa'){j.qa[+k]={...j.qa[+k],question:$('question'+k).value,answer:$('answer'+k).value,evidence:$('evidence'+k).value,...($('questionzh'+k)?{questionzh:$('questionzh'+k).value,answerzh:$('answerzh'+k).value}:{})}}
else if(a==='delqa'){if(!confirm(tr('Delete this question?')))return;j.qa.splice(+k,1)}
const saved=save();render();if(saved){if(obsidianOps.length)syncMaintainToObsidian(obsidianOps);else if(['savetemplate','savejob','savedraft','saveqa'].includes(a))showSavedToast('local')}});


function hasCareerSource(revision) {
  return db.obsidianRevision === revision;
}

function applyCareerSource(bundle, force = false) {
  persistJob();
  const previous = db;
  const changed = force || db.bundleVersion !== bundle.version;
  db = promoteChineseOnly(changed ? applyCareerBundle(cloneData(db), bundle) : { ...db });
  db.obsidianRevision = bundle.obsidianRevision || '';
  if (!save()) {
    db = previous;
    return false;
  }
  if (changed) {
    selected.clear();
    render();
  }
  return true;
}

const markdownInput = $('markdown-folder');
$('import-markdown').onclick = () => markdownInput.click();
markdownInput.onchange = async () => {
  const files = Array.from(markdownInput.files);
  markdownInput.value = '';
  if (!files.length) return;
  const control = $('import-markdown');
  control.disabled = true;
  try {
    const bundle = await CareerMarkdown.importFolder(files);
    if (!confirm(tr('Replace the career profile with these Markdown files? Applications and drafts will be kept.'))) return;
    applyCareerSource(bundle, true);
  } catch (error) {
    alert(error.message);
  } finally {
    control.disabled = false;
  }
};
window.addEventListener('hashchange', () => { page = route(); render(); });
render();
