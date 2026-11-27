/* Public practice adapter: all answers stay in this browser. Never used for exams. */
'use strict';
(() => {
let bank,session,worker,readyPromise,pending=null,jobId=0;
const SESSION_KEY='python-public-practice-v1';
async function data(){if(!bank)bank=await fetch('./bank.json').then(r=>{if(!r.ok)throw Error('无法读取练习题库');return r.json();});return bank;}
function saveLocal(){try{localStorage.setItem(SESSION_KEY,JSON.stringify(session));}catch{}}
function clone(x){return JSON.parse(JSON.stringify(x));}
function publicSession(){const x=clone(session);delete x.full;delete x.secretObjectives;return {...x,server_time:Date.now()/1000};}
function sample(pool,count){return [...pool].sort(()=>Math.random()-.5).slice(0,count);}
function draw(b){const out=[];for(const [kind,count,points] of [['reading',2,10],['choice',5,2],['judgment',5,2],['fill',5,4]]){for(const source of sample(b.objectives.filter(q=>q.kind===kind),count)){const q=clone(source);q.points=points;if(q.options.length){const answer=q.options[Number(q.answer)];q.options.sort(()=>Math.random()-.5);q.answer=String(q.options.indexOf(answer));}out.push(q);}}return out;}
function initWorker(){if(readyPromise)return readyPromise;worker=new Worker('./python-worker.js');readyPromise=new Promise((resolve,reject)=>{const timeout=setTimeout(()=>{worker?.terminate();worker=null;readyPromise=null;reject(Error('Python 环境加载超时，请检查外网连接后重试。阅读、选择、判断与填空仍可练习。'));},90000);worker.onmessage=e=>{if(e.data.type==='ready'){clearTimeout(timeout);resolve();}else if(e.data.type==='init-error'){clearTimeout(timeout);worker.terminate();worker=null;readyPromise=null;reject(Error(e.data.error));}else if(pending&&e.data.id===pending.id){const p=pending;pending=null;clearTimeout(p.timer);p.resolve(e.data.result);}};worker.onerror=()=>{clearTimeout(timeout);const error=Error('浏览器 Python 环境发生错误，请重试。');if(pending){clearTimeout(pending.timer);pending.reject(error);pending=null;}worker?.terminate();worker=null;readyPromise=null;reject(error);};});return readyPromise;}
async function runPython(code,stdin){if(pending)throw Error('已有程序正在运行，请稍后重试');await initWorker();return new Promise((resolve,reject)=>{const id=++jobId;const timer=setTimeout(()=>{worker.terminate();worker=null;readyPromise=null;pending=null;resolve({ok:false,stdout:'',error:'运行超过 4 秒，请检查循环。再次运行会重新加载 Python。'});},4000);pending={id,timer,resolve,reject};worker.postMessage({id,code,stdin});});}
const normalize=s=>s.trim().split('\n').map(x=>x.trim().split(/\s+/).join(' ')).join('\n');
window.PracticeAPI=async(path,body)=>{
 const b=await data();
 if(path==='/api/config')return {questions:b.programs.map(q=>({id:q.id,title:q.title})),round:null,max_leaves:3};
 if(path==='/api/session'){
  if(!session){try{session=JSON.parse(localStorage.getItem(SESSION_KEY)||'null');}catch{}}
  if(!session)throw Error('尚未开始练习');
  if(!session.name)session.name='自主练习';
  if(!session.student_id)session.student_id='本机记录';
  if(session.status==='grading')session.status='active';
  return publicSession();
 }
 if(path==='/api/login'){
  if(body.mode!=='practice')throw Error('公网版仅用于练习，正式考试请使用教师提供的机房地址。');
  const q=clone(b.programs.find(q=>q.id===body.question_id)||sample(b.programs,1)[0]),objectives=draw(b);
  session={id:crypto.randomUUID(),mode:'practice',student_id:body.student_id,name:body.name,code:q.starter,answers:{},status:'active',started:Date.now()/1000,deadline:null,leaves:0,reason:'练习完成',score:null,raw_score:null,question:Object.fromEntries(Object.entries(q).filter(([k])=>!['tests','solution','hint'].includes(k))),full:q,secretObjectives:objectives,objectives:objectives.map(({answer,reason,...q})=>q)};saveLocal();return publicSession();
 }
 if(!session)throw Error('请先开始练习');
 if(['/api/save','/api/heartbeat','/api/run','/api/submit'].includes(path)){
  if(body?.code!==undefined&&session.status==='active'){session.code=body.code;session.answers=clone(body.answers||{});saveLocal();}
  if(path==='/api/run')return runPython(session.code,body.stdin||'');
  if(path==='/api/submit'&&session.status==='active'){
   // Await the shared runtime once; sequential tests keep the page responsive.
   if(pending)throw Error('请等待当前代码运行结束后再提交。');
   await initWorker();
   session.status='grading';saveLocal();
   (async()=>{try{const details=[];for(const [i,test] of session.full.tests.entries()){const r=await runPython(session.code,test.input);const passed=r.ok&&normalize(r.stdout)===normalize(test.output);details.push({index:i+1,label:test.label,passed,reason:passed?'通过':r.error||`期望输出：${test.output.trim()}；实际输出：${r.stdout.trim()||'（无输出）'}`});if(!worker){for(const [j,t] of session.full.tests.entries()){if(j>i)details.push({index:j+1,label:t.label,passed:false,reason:'前一测试超时，后续未执行；请修改循环后重新练习。'});}break;}}const objectives=session.secretObjectives.map(q=>{const actual=String(session.answers[q.id]||'').trim();const accepted=Array.isArray(q.answer)?q.answer:[q.answer];const passed=accepted.includes(actual);return {id:q.id,prompt:q.prompt,passed,reason:(passed?'回答正确。':actual?'回答错误。':'未作答。')+q.reason};});session.report={details,objectives,policy_reason:''};session.hint=session.full.hint;session.solution=session.full.solution;session.status='finished';saveLocal();}catch(e){session.status='active';session.lastError=e.message;saveLocal();}})();return publicSession();
  }
  if(session.lastError){const err=session.lastError;delete session.lastError;throw Error(err);}
  return publicSession();
 }
 throw Error('独立练习版不提供考试或教师后台。');
};
document.addEventListener('DOMContentLoaded',()=>{
 document.title='Python 基础 · 在线练习';
 const examButton=document.getElementById('exam-mode');
 let examURL;
 try{const u=new URL(window.PUBLIC_EXAM_URL||'');if(u.protocol==='https:')examURL=u.href;}catch{}
 if(examURL){examButton.textContent='正式考试入口';examButton.onclick=()=>location.assign(examURL);}else examButton.classList.add('hidden');
 document.getElementById('teacher-link').classList.add('hidden');document.querySelector('.brand').href='./';
 document.querySelector('.intro-copy').textContent='课后也能继续练习：补全代码、运行验证、查看解析。所有作答保存在本机浏览器，不上传姓名、学号或代码。';
 document.querySelector('.local-note').textContent='Python 在浏览器内运行；首次运行需从外网加载环境，可能耗时较长。';
 document.querySelectorAll('.intro-stats>div')[0].innerHTML='<strong>随时</strong><span>不限时练习</span>';
 document.querySelectorAll('.intro-stats>div')[2].innerHTML='<strong>不计分</strong><span>专注理解与修改</span>';
 const name=document.getElementById('student-name'),sid=document.getElementById('student-id');name.required=false;name.placeholder='可填写昵称，无需真实姓名';sid.required=false;sid.placeholder='可留空，仅用于本机文件命名';sid.removeAttribute('pattern');
});
})();
