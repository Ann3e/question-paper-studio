const key = 'question-paper-studio-v2';
const examples = {
  db: {name:'Database Management Systems', sources:[
    {title:'Relational model notes', role:'Lecture notes', topic:'Relational model', text:'A primary key uniquely identifies each row in a table. A foreign key references a key in another table and enforces referential integrity. Normalization organizes relations to reduce redundancy and prevent update anomalies. A composite key combines two or more columns to identify a row.'},
    {title:'SQL reference excerpts', role:'Web documentation', topic:'SQL', text:'An INNER JOIN returns rows that match the join condition on both sides. A LEFT JOIN preserves every row from the left table and fills unmatched right columns with NULL. The WHERE clause filters input rows before grouping. The HAVING clause filters groups after aggregation.'},
    {title:'Transactions handout', role:'Textbook or article', topic:'Transactions', text:'Atomicity ensures that a transaction completes entirely or has no effect. Isolation controls how the effects of concurrent transactions become visible. Durability ensures that committed changes survive a system failure. Consistency requires a completed transaction to preserve database constraints.'}
  ]},
  os: {name:'Operating Systems', sources:[
    {title:'Scheduling notes', role:'Lecture notes', topic:'CPU scheduling', text:'Round robin assigns each ready process a bounded time slice before rotating to the next one. First-come, first-served scheduling runs jobs in their arrival order. A context switch saves the current execution state and restores another process state.'},
    {title:'Memory handout', role:'Textbook or article', topic:'Memory', text:'Paging divides virtual memory into fixed-size pages and physical memory into frames. A page table maps virtual page numbers to physical frame numbers. A page fault occurs when a referenced page is absent or the requested access is disallowed. A translation lookaside buffer caches recent virtual-to-physical mappings.'},
    {title:'Process lab worksheet', role:'Lab or worksheet', topic:'Processes', text:'A process is an instance of a program in execution with its own address space. A thread shares its process address space while keeping its own execution stack. A mutex protects a shared resource by allowing one thread to enter a critical section at a time.'}
  ]}
};
function restore() {
  try {
    const saved = JSON.parse(localStorage.getItem(key));
    if (saved) return saved;
    const old = JSON.parse(localStorage.getItem('question-paper-studio-v1') || '{}');
    for (const [id, item] of Object.entries(old)) {
      const original = examples[id];
      examples[id] = {
        name:item.name || original?.name || id,
        sources:[...(original?.sources || []), ...(item.sources || [])],
        kept:(item.bank || []).filter((row,index)=>!original || index>=4).map(row=>({
          prompt:row[2], options:row[3], answer:row[4], marks:row[1],
          type:row[6] || 'Short answer', topic:item.units?.[row[0]], title:item.sources?.[Number(row[5])-2]?.title
        }))
      };
    }
  } catch {}
  return examples;
}
const data = restore();
const $ = selector => document.querySelector(selector);
const screen = $('#screen');
const subject = $('#subject');
const dialog = $('#subject-dialog');
const formats = ['MCQ','Short answer','Long answer'];
const roles = ['Syllabus or learning outcomes','Textbook or article','Lecture notes or slides','Past exam or quiz','Lab or worksheet','Transcript','Web documentation or structured data'];
const pattern = [[2,1],[1,5],[1,10]];
let page = 'builder';
let includeManual = false;
let paperMode = 'sources';
let sourceSelection = null;
let draftMode = 'sources';
let draftPool = [];
let draftBank = [];
const questionId = question => question.fact || 'saved:'+question.prompt.trim().toLowerCase();
const savedId = question => JSON.stringify([question.type,question.marks,question.prompt.trim().toLowerCase()]);
function matchingSaved(items,type,marks,occupied,bankOnly=false) {
  return items.filter(item=>item.type===type && item.marks===marks &&
    !occupied.has(bankOnly?savedId(item):questionId(item)) && (bankOnly || !item.related || !occupied.has(item.related)));
}
let draft = [];
let used = new Set();
const current = () => data[subject.value];
const escape = value => String(value ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function save() {
  try { localStorage.setItem(key,JSON.stringify(data)); return true; }
  catch { alert('Browser storage is full or unavailable. Changes remain available until you reload.'); return false; }
}
function subjects(id) {
  subject.replaceChildren(...Object.entries(data).map(([value,entry])=>new Option(entry.name,value)));
  if (id) subject.value=id;
}
function normalize(text) {
  return text.trim().replace(/\s+/g,' ');
}
function passages(sources) {
  const unique = new Map();
  for (const source of sources) {
    for (const line of (source.text || '').split(/\n+/)) {
      for (const sentence of line.match(/[^.!?]+(?:[.!?]+(?=\s|$)|$)/g) || []) {
        const text = normalize(sentence);
        if (text.length<36 || text.length>420 || text.split(' ').length<7) continue;
        const id = text.toLowerCase().replace(/[.!?]+$/,'');
        if (!unique.has(id)) unique.set(id,{id,text,title:source.title,topic:source.topic || source.title});
      }
    }
  }
  return [...unique.values()];
}
function shuffle(items) {
  const result = [...items];
  for (let index=result.length-1;index>0;index--) {
    const other = Math.floor(Math.random()*(index+1));
    [result[index],result[other]]=[result[other],result[index]];
  }
  return result;
}
function buildQuestion(fact, type, marks, pool) {
  const base = {fact:fact.id,type,marks,title:fact.title,topic:fact.topic,answer:fact.text,options:[]};
  const clause = /^(.{4,78}?)\s+(?:is|are|uniquely identifies|references|organizes|combines|returns|preserves|filters|ensures|controls|requires|assigns|runs|saves|divides|maps|occurs|caches|shares|protects)\b/i.exec(fact.text);
  if (type==='MCQ') {
    const terms = [...new Set(pool.map(item=>/^(.{4,78}?)\s+(?:is|are|uniquely identifies|references|organizes|combines|returns|preserves|filters|ensures|controls|requires|assigns|runs|saves|divides|maps|occurs|caches|shares|protects)\b/i.exec(item.text)?.[1]).filter(Boolean))];
    const distractors = shuffle(terms.filter(term=>term.toLowerCase()!==clause?.[1].toLowerCase())).slice(0,3);
    if (clause && distractors.length>=2) {
      return {...base, prompt:'Which term completes this statement? “___' + fact.text.slice(clause[1].length) + '”', options:shuffle([clause[1],...distractors]), correct:clause[1]};
    }
    const alternatives = shuffle(pool.filter(item=>item.id!==fact.id)).slice(0,3);
    if (alternatives.length<2) return null;
    return {...base, prompt:'Which statement describes the following excerpt? “' + fact.text.split(' ').slice(0,4).join(' ') + ' …”',options:shuffle([fact.text,...alternatives.map(item=>item.text)]),correct:fact.text};
  }
  const term = clause?.[1] || fact.text.split(' ').slice(0,4).join(' ')+'…';
  if (type==='Short answer') return {...base,prompt:'Briefly explain “'+term+'” in the context of '+fact.topic+'.'};
  const related = pool.find(item=>item.id!==fact.id && item.topic===fact.topic);
  const second = related && /^(.{4,78}?)\s+(?:is|are|has|uses|preserves|filters|ensures|controls|requires|references|returns|occurs|caches|maps|shares|protects|organizes|combines|assigns|runs|saves|divides)\b/i.exec(related.text)?.[1];
  if (!second || marks<2) return {...base,prompt:'Explain “'+term+'” in the context of '+fact.topic+'. Include an example that illustrates your explanation.',answer:fact.text+' Award credit for a correct explanation and a relevant example consistent with it.'};
  const firstMarks = Math.ceil(marks/2);
  return {...base, title: related.title === fact.title ? fact.title : fact.title+' · '+related.title, related:related.id, prompt:'Explain “'+term+'” and “'+second+'” in the context of '+fact.topic+'.',answer:fact.text+' ('+firstMarks+' marks) '+related.text+' ('+(marks-firstMarks)+' marks)'};
}
function assemble(pool, saved = [], bankOnly = false) {
  const eligible = shuffle(pool);
  const taken = new Set();
  const assigned = new Map();
  const result = [];
  for (const [index,[count,marks]] of pattern.entries()) {
    for (let slot=0;slot<count;slot++) {
      const choices = eligible.filter(fact=>!taken.has(fact.id))
        .sort((a,b)=>(used.has(a.id)-used.has(b.id)) || ((assigned.get(a.topic)||0)-(assigned.get(b.topic)||0)));
      const candidates = matchingSaved(saved,formats[index],marks,taken,bankOnly);
      let question = candidates.find(item=>!used.has(bankOnly?savedId(item):questionId(item))) || candidates[0];
      for (const fact of question ? [] : choices) {
        question = buildQuestion(fact,formats[index],marks,pool.filter(item=>!taken.has(item.id)));
        if (question) break;
      }
      if (!question) return {error:'Section '+String.fromCharCode(65+index)+' could fill '+slot+' of '+count+' requested '+formats[index].toLowerCase()+' questions. '+(bankOnly?'Add matching questions to the bank or reduce the count.':'Select more sources or reduce the count.')};
      taken.add(bankOnly?savedId(question):questionId(question));
      if (!bankOnly && question.related) taken.add(question.related);
      assigned.set(question.topic,(assigned.get(question.topic)||0)+marks);
      result.push(question);
    }
  }
  return {result};
}
function questionCard(question,index,review) {
  return '<article><p class="meta">'+escape(question.type)+' · '+question.marks+' marks · '+escape(question.topic)+'</p><h3>'+ (index+1)+'. '+escape(question.prompt)+'</h3>'+
    (question.options.length?'<ol type="A">'+question.options.map(option=>'<li>'+escape(option)+'</li>').join('')+'</ol>':'')+
    '<details><summary>Answer and source</summary><p>'+escape(question.correct || question.answer)+'</p>'+
    (question.correct && question.correct!==question.answer?'<p>'+escape(question.answer)+'</p>':'')+
    '<p class="meta">'+escape(question.title || 'Source unspecified')+'</p></details>'+
    (review?'<div class="actions"><button class="secondary" data-keep="'+index+'">'+(isKept(question)?'Kept':'Keep question')+'</button><button class="secondary" data-replace="'+index+'">Replace</button></div>':'')+'</article>';
}
function isKept(question) {
  return (current().kept || []).some(item=>item.prompt===question.prompt && item.marks===question.marks);
}
function panel(title, body) { return '<section class="panel"><h2>'+title+'</h2>'+body+'</section>'; }
const pdfUrls = [];
function clearPdfUrls() {
  for (const url of pdfUrls.splice(0)) URL.revokeObjectURL(url);
}
function questionPdf(answers) {
  const pdf = new window.jspdf.jsPDF({format:'a4', unit:'mm'});
  const margin = 18;
  const width = pdf.internal.pageSize.getWidth() - 2 * margin;
  const bottom = pdf.internal.pageSize.getHeight() - margin;
  let y = margin;
  function write(text,size,bold=false) {
    pdf.setFont('helvetica',bold ? 'bold' : 'normal');
    pdf.setFontSize(size);
    const lineHeight = size * 0.44;
    for (const line of pdf.splitTextToSize(text,width)) {
      if (y + lineHeight > bottom) {pdf.addPage();y=margin;}
      pdf.text(line,margin,y);
      y += lineHeight;
    }
  }
  write(answers ? 'Answer key' : 'Question paper',21,true);
  write(current().name,13);
  write('Total marks: '+draft.reduce((sum,question)=>sum+question.marks,0),11);
  let section = '';
  for (const [index,question] of draft.entries()) {
    if (question.type!==section) {
      section=question.type;
      if (y+24>bottom) {pdf.addPage();y=margin;}
      y+=4;
      write(section,13,true);
    }
    y+=3;
    if (y+8>bottom) {pdf.addPage();y=margin;}
    write((index+1)+'. '+question.prompt+' ['+question.marks+' marks]',11,true);
    if (answers) {
      if (question.correct) write('Correct option: '+question.correct,11);
      write('Answer: '+question.answer,11);
      write('Source: '+(question.title || 'Manually entered'),10);
    } else {
      question.options.forEach((option,i)=>write(String.fromCharCode(65+i)+'. '+option,11));
    }
  }
  for (let page=1;page<=pdf.getNumberOfPages();page++) {
    pdf.setPage(page);
    pdf.setFont('helvetica','normal');
    pdf.setFontSize(9);
    pdf.text('Page '+page+' of '+pdf.getNumberOfPages(),margin,bottom+7);
  }
  return pdf.output('blob');
}
function result(message='') {
  clearPdfUrls();
  $('#preview').innerHTML = (message?'<p class="notice" role="status">'+escape(message)+'</p>':'')+
    (draft.length ? '<div class="actions"><button data-keep-all>Keep all questions</button><a class="secondary download" data-export="paper" download="question-paper.pdf">Download paper PDF</a><a class="secondary download" data-export="answers" download="answer-key.pdf">Download answer key PDF</a></div><details><summary>View or copy export text</summary><label>Question paper<textarea data-copy="paper" readonly rows="5"></textarea></label><label>Answer key<textarea data-copy="answers" readonly rows="5"></textarea></label></details>'+
     draft.map((question,index)=>questionCard(question,index,true)).join('') :
     '<p class="muted">Generated questions and their answers will appear here.</p>');
  for (const link of document.querySelectorAll('[data-export]')) {
    const text = exportText(link.dataset.export === 'answers');
    try {
      link.href=URL.createObjectURL(questionPdf(link.dataset.export === 'answers'));
      pdfUrls.push(link.href);
    } catch {
      link.hidden=true;
      const preview=$('#preview');
      if (!preview.querySelector('[data-pdf-error]')) {
        const error=document.createElement('p');
        error.dataset.pdfError='';
        error.setAttribute('role','status');
        error.textContent='PDF export is unavailable. Open View or copy export text below.';
        preview.prepend(error);
      }
    }
    $('[data-copy="' + link.dataset.export + '"]').value = text;
  }
}
function exportText(answers) {
  return [current().name, answers ? 'Answer key' : 'Question paper',
    ...draft.map((question,index)=>{
      const heading = (index+1)+'. '+question.prompt+' ['+question.marks+' marks]';
      const lines = answers
        ? [question.correct ? 'Correct option: '+question.correct : '', 'Answer: '+question.answer, 'Source: '+(question.title || 'Manually entered')]
        : question.options.map((option,i)=>String.fromCharCode(65+i)+'. '+option);
      return [heading,...lines.filter(Boolean)].join('\n');
    })].join('\n\n');
}
function render() {
  clearPdfUrls();
  const entry = current();
  $('#subject-name').textContent=entry.name;
  $('#bank-count').textContent=(entry.kept || []).length;
  document.querySelectorAll('nav button').forEach(button=>{
    if (button.dataset.page===page) button.setAttribute('aria-current','page');
    else button.removeAttribute('aria-current');
  });
  const headings = {
    builder:['Paper builder','Choose where questions come from, then set the exam format.'],
    sources:['Source library','Add reference material and label the topic each source covers.'],
    bank:['Question bank','Questions you kept for this subject.']
  };
  [$('#heading').textContent,$('#subtitle').textContent]=headings[page];
  if (page==='sources') {
    screen.innerHTML='<div class="layout">'+panel('Import sources','<form id="source-form" class="stack"><label>Title for pasted text<input name="title"></label><label>Source type<select name="role">'+roles.map(role=>'<option>'+role+'</option>').join('')+'</select></label><label>Topic or syllabus unit<input name="topic"></label><label>Website or YouTube links<textarea name="url" rows="3" placeholder="One HTTPS link per line"></textarea></label><label>Source text<textarea name="text" rows="5" placeholder="Paste an excerpt, webpage text, or transcript"></textarea></label><label>Upload files<input name="file" type="file" multiple accept=".txt,.md,.csv,.json,.srt,.vtt,.pdf"></label><button>Import sources</button><p role="status" id="import-status" style="white-space:pre-line"></p></form>')+
      panel('Subject sources',entry.sources.length?entry.sources.map(source=>'<article><p class="meta">'+escape(source.role)+' · '+escape(source.topic || 'General')+'</p><h3>'+escape(source.title)+'</h3><details><summary>Source text</summary><p>'+escape(source.url)+'</p><p>'+escape(source.text)+'</p></details></article>').join(''):'<p class="muted">Add a source to start drafting questions.</p>')+'</div>';
    return;
  }
  if (page==='bank') {
    screen.innerHTML='<div class="layout">'+panel('Add question','<form id="manual-form" class="stack">'+
      '<label>Format<select name="type">'+formats.map(type=>'<option>'+type+'</option>').join('')+'</select></label>'+
      '<label>Marks<input type="number" name="marks" min="1" max="100" value="1" required></label>'+
      '<label>Topic<input name="topic" placeholder="Optional"></label>'+
      '<label>Question<textarea name="prompt" rows="3" required></textarea></label>'+
      '<label data-mcq>Options, one per line<textarea name="options" rows="4"></textarea></label>'+
      '<label><span data-answer-label>Correct option (enter its text)</span><textarea name="answer" rows="3" required></textarea></label>'+
      '<label>Source reference<input name="title" placeholder="Optional"></label>'+
      '<button>Save question</button><p role="status" id="manual-status"></p></form>')+
      panel('Saved questions','<div class="actions"><button data-build-bank '+((entry.kept||[]).length?'':'disabled')+'>Build paper from question bank</button></div>'+
        ((entry.kept||[]).map((question,index)=>questionCard(question,index,false)).join('') || '<p class="muted">Add a question here or keep one from a generated paper.</p>'))+'</div>';
    return;
  }
  const settings='<label>Build from<select name="mode"><option value="sources">Source library</option><option value="bank" '+(paperMode==='bank'?'selected':'')+'>Question bank</option></select></label>'+
    '<div data-source-settings '+(paperMode==='bank'?'hidden':'')+' class="stack"><label>Sources<select name="scope"><option value="all">All sources</option><option value="selected" '+(sourceSelection!==null?'selected':'')+'>Choose sources</option></select></label>'+
    '<fieldset data-source-options '+(sourceSelection===null?'hidden':'')+'><legend>Select sources</legend>'+
    (entry.sources.map((source,index)=>'<label class="check"><input type="checkbox" name="source" value="'+index+'" '+(sourceSelection?.includes(index)?'checked':'')+'>'+escape(source.title)+'</label>').join('') || '<p class="muted">No sources in this subject.</p>')+'</fieldset></div>'+
    '<p data-bank-settings '+(paperMode==='bank'?'':'hidden')+' class="meta">'+(entry.kept||[]).length+' saved questions. The format and marks must match your paper settings.</p>';
  screen.innerHTML='<div class="layout"><div class="config">'+panel('Paper format','<form class="stack" id="pattern">'+settings+formats.map((type,index)=>'<div class="section"><h3>'+type+'</h3><label>Questions<input name="count'+index+'" type="number" min="0" max="30" required value="'+pattern[index][0]+'"></label><label>Marks each<input name="marks'+index+'" type="number" min="1" max="100" required value="'+pattern[index][1]+'"></label></div>').join('')+((entry.kept||[]).some(question=>question.manual)?'<label data-manual-settings '+(paperMode==='bank'?'hidden':'')+' class="check"><input type="checkbox" name="manual" '+(includeManual?'checked':'')+'> Include matching manual questions</label>':'')+'<p><strong id="total"></strong></p><button>'+ (draft.length?'Generate new paper':'Generate paper')+'</button></form>')+'</div>'+
     panel('Question preview','<div id="preview" aria-live="polite"></div>')+'</div>';
  updateTotal();
  result();
}
function updateTotal() {
  const fields = new FormData($('#pattern'));
  $('#total').textContent=formats.reduce((sum,_,index)=>sum+Number(fields.get('count'+index))*Number(fields.get('marks'+index)),0)+' marks';
}
async function readFile(file) {
  if (/\.pdf$/i.test(file.name)) {
    const pdfjs = await import('https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.mjs');
    pdfjs.GlobalWorkerOptions.workerSrc='https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.worker.mjs';
    const pdf = await pdfjs.getDocument({data:await file.arrayBuffer()}).promise;
    try {
      const pages=[];
      for (let page=1;page<=pdf.numPages;page++) {
        const content=await (await pdf.getPage(page)).getTextContent();
        pages.push(content.items.map(item=>item.str || '').join(' '));
      }
      return pages.join('\n');
    } finally { await pdf.destroy(); }
  }
  const text=await file.text();
  if (/\.csv$/i.test(file.name)) {
    const records=text.match(/(?:[^"\r\n]|"(?:[^"]|"")*")+/g)||[];
    const cells=row=>[...row.matchAll(/(?:^|,)(?:"((?:[^"]|"")*)"|([^,]*))/g)].map(match=>(match[1]??match[2]).replaceAll('""','"').trim());
    const headers=cells(records.shift()||'');
    return records.map((row,index)=>'Row '+(index+2)+' records '+cells(row).map((value,i)=>(headers[i]||'Column '+(i+1))+' as '+value).join(', ')+'.').join('\n');
  }
  if (/\.(?:vtt|srt)$/i.test(file.name)) {
    return text.split(/\r?\n/).filter(line=>!/^\s*(?:WEBVTT|\d+$)|-->/.test(line)).join(' ').trim();
  }
  return text;
}
async function fetchSource(url) {
  const address=new URL(url);
  if (address.protocol==='https:' && /^[a-z-]+\.wikipedia\.org$/.test(address.host) && address.pathname.startsWith('/wiki/')) {
    try {
      const endpoint=new URL('/w/api.php',address.origin);
      endpoint.search=new URLSearchParams({action:'query',prop:'extracts',explaintext:'1',redirects:'1',
        format:'json',formatversion:'2',titles:decodeURIComponent(address.pathname.slice(6)),origin:'*'}).toString();
      const response=await fetch(endpoint,{credentials:'omit',signal:AbortSignal.timeout(7000)});
      if (!response.ok) throw Error('Wikipedia request failed.');
      const article=(await response.json()).query?.pages?.[0];
      if (article?.extract?.trim()) return {body:article.extract,title:article.title,html:false};
    } catch {
      // Fall back to the server importer when the browser cannot reach Wikipedia.
    }
  }
  const response=await fetch('/api/source',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({url})});
  const payload=await response.json();
  if (!response.ok) throw Error(payload.error || 'Could not read this link.');
  return payload;
}
screen.addEventListener('submit',async event=>{
  event.preventDefault();
  const form=event.target;
  const fields=new FormData(form);
  if (form.id==='pattern') {
    formats.forEach((_,index)=>pattern[index]=[Number(fields.get('count'+index)),Number(fields.get('marks'+index))]);
    if (!pattern.some(([count])=>count)) { result('Set a question count for at least one section.'); return; }
    paperMode=fields.get('mode');
    sourceSelection=fields.get('scope')==='all'?null:fields.getAll('source').map(Number);
    const bankOnly=paperMode==='bank';
    if (!bankOnly && sourceSelection?.length===0) {result('Select at least one source.');return;}
    const identify=bankOnly?savedId:questionId;
    const previous=draft.map(identify);
    used=new Set(draftMode===paperMode?previous:[]);
    includeManual=fields.has('manual');
    const selected=current().sources.filter((_,index)=>sourceSelection===null || sourceSelection.includes(index));
    const pool=bankOnly?[]:passages(selected);
    const bank=(current().kept||[]).filter(question=>bankOnly || (includeManual && question.manual));
    const next=assemble(pool,bank,bankOnly);
    if (next.error) {result(next.error);return;}
    draft=next.result;
    draftMode=paperMode;
    draftPool=pool;
    draftBank=bank;
    render();
    if (previous.length && draft.every(question=>used.has(identify(question)))) result('The current settings use all matching question material.');
    return;
  }
  const entry=current();
  if (form.id==='manual-form') {
    const type=fields.get('type');
    const prompt=fields.get('prompt').trim();
    const answer=fields.get('answer').trim();
    const options=type==='MCQ' ? fields.get('options').split(/\r?\n/).map(value=>value.trim()).filter(Boolean) : [];
    const status=$('#manual-status');
    if (!prompt || !answer || (type==='MCQ' && (options.length<2 || new Set(options).size!==options.length || !options.includes(answer)))) {
      status.textContent='Enter a question and answer. For an MCQ, enter at least two distinct options and copy the correct option into the answer field.';
      return;
    }
    const question={fact:crypto.randomUUID(),manual:true,type,marks:Number(fields.get('marks')),prompt,answer,options,
      topic:fields.get('topic').trim() || 'General',title:fields.get('title').trim() || 'Manually entered'};
    if (type==='MCQ') question.correct=answer;
    if (isKept(question)) {status.textContent='This question is already in the bank.';return;}
    const kept=entry.kept ||= [];
    kept.push(question);
    if (!save()) {kept.pop();return;}
    render();
    $('#manual-status').textContent='Question saved.';
    return;
  }
  const status=$('#import-status');
  const submit=form.querySelector('button');
  const files=fields.getAll('file').filter(file=>file.size);
  const urls=fields.get('url').split(/\r?\n/).map(value=>value.trim()).filter(Boolean);
  const pasted=fields.get('text').trim();
  const title=fields.get('title').trim();
  if (!files.length && !urls.length && !pasted) {status.textContent='Add at least one source.';return;}
  if (files.length+urls.length>12) {status.textContent='Import up to 12 files and links at a time.';return;}
  submit.disabled=true;
  status.textContent='Importing sources…';
  const added=[];
  const errors=[];
  const role=fields.get('role');
  const topic=fields.get('topic').trim();
  if (pasted) added.push({title:title||'Pasted source',url:urls.length===1?urls[0]:'',text:pasted,role,topic});
  for (const file of files) {
    try {
      if (file.size>20*1024*1024) throw Error('Choose a file under 20 MB.');
      const text=await readFile(file);
      if (!text.trim()) throw Error('No readable text was found.');
      added.push({title:file.name,text:text.slice(0,200000),role,topic});
    } catch (error) {errors.push(file.name+': '+error.message);}
  }
  for (const url of pasted && urls.length===1 ? [] : urls) {
    try {
      const payload=await fetchSource(url);
      let text=payload.body, name=payload.title || '';
      if (payload.html) {
        const doc=new DOMParser().parseFromString(text,'text/html');
        name=doc.title.trim();
        doc.querySelectorAll('script,style,nav,footer,header,aside,noscript').forEach(node=>node.remove());
        const main=doc.querySelector('article,main') || doc.body;
        const blocks=[...main.querySelectorAll('p,h1,h2,h3,li,td')];
        text=(blocks.length?blocks.map(node=>node.textContent).join('\n'):main.textContent).trim();
      }
      if (!text.trim()) throw Error('No readable text was found.');
      added.push({title:name||new URL(url).hostname,text:text.slice(0,200000),url,role,topic});
    } catch (error) {errors.push(url+': '+error.message);}
  }
  if (added.length) {
    entry.sources.push(...added);
    if (!save()) {entry.sources.splice(-added.length);errors.push('Browser storage could not save this batch.');added.length=0;}
  }
  submit.disabled=false;
  if (current()!==entry || page!=='sources') return;
  if (added.length && !errors.length) render();
  $('#import-status').textContent=[added.length+' source'+(added.length===1?'':'s')+' imported.',...errors].join('\n');

});
screen.addEventListener('input',event=>{if(event.target.closest('#pattern'))updateTotal();});
screen.addEventListener('change',event=>{
  if (event.target.matches('#pattern select[name="mode"]')) {
    paperMode=event.target.value;
    const bankOnly=paperMode==='bank';
    $('[data-source-settings]').hidden=bankOnly;
    $('[data-bank-settings]').hidden=!bankOnly;
    const manual=$('[data-manual-settings]');
    if (manual) manual.hidden=bankOnly;
    return;
  }
  if (event.target.matches('#pattern select[name="scope"]')) {
    $('[data-source-options]').hidden=event.target.value==='all';
    return;
  }
  if (!event.target.matches('#manual-form select[name="type"]')) return;
  const mcq=event.target.value==='MCQ';
  $('[data-mcq]').hidden=!mcq;
  $('[data-answer-label]').textContent=mcq?'Correct option (enter its text)':'Model answer';
});
screen.addEventListener('click',event=>{
  const action=event.target.closest('button');
  if (!action) return;
  if (action.hasAttribute('data-build-bank')) {
    paperMode='bank';
    page='builder';
    render();
    return;
  }
  if (action.hasAttribute('data-keep') || action.hasAttribute('data-keep-all')) {
    const questions=action.hasAttribute('data-keep-all')?draft:[draft[Number(action.dataset.keep)]];
    for (const question of questions) if(!isKept(question)) (current().kept ||= []).push(question);
    save();
    $('#bank-count').textContent=current().kept.length;
    result('Saved to the question bank.');
  }
  if (action.hasAttribute('data-replace')) {
    const index=Number(action.dataset.replace);
    const old=draft[index];
    const bankOnly=draftMode==='bank';
    const occupied=new Set(bankOnly?draft.map(savedId):draft.flatMap(question=>[questionId(question),question.related]));
    const pool=draftPool;
    const options=pool.filter(item=>!occupied.has(item.id));
    const replacement=matchingSaved(draftBank,old.type,old.marks,occupied,bankOnly)[0] || shuffle(options).map(fact=>buildQuestion(fact,old.type,old.marks,pool.filter(item=>!occupied.has(item.id)))).find(Boolean);
    if (!replacement) {result(draftMode==='bank'?'No unused saved question matches this format and marks.':'No unused question matches the selected sources and format.');return;}
    draft[index]=replacement;
    result('Question replaced.');
  }

});
document.querySelectorAll('nav button').forEach(button=>button.addEventListener('click',()=>{page=button.dataset.page;render();}));
subject.addEventListener('change',()=>{draft=[];sourceSelection=null;render();});
$('#new').addEventListener('click',()=>dialog.showModal());
$('#cancel').addEventListener('click',()=>dialog.close());
$('#subject-form').addEventListener('submit',event=>{
  event.preventDefault();
  const name=new FormData(event.target).get('name').trim();
  if (!name) return;
  const id=crypto.randomUUID();
  data[id]={name,sources:[],kept:[]};
  save();subjects(id);draft=[];sourceSelection=null;paperMode='sources';page='sources';dialog.close();event.target.reset();render();
});
subjects();
render();
