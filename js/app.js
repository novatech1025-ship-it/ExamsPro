// ═══════════════════════════════════════════════════════════════
// EXAMSPRO — PRODUCTION CLIENT v2.0
// ═══════════════════════════════════════════════════════════════
const SUPABASE_URL  = 'https://bdsytkhbndqwnkjygips.supabase.co';
const SUPABASE_ANON = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImJkc3l0a2hibmRxd25ranlnaXBzIiwicm9sZSI6ImFub24iLCJpYXQiOjE3Nzc5Njk4MjYsImV4cCI6MjA5MzU0NTgyNn0.C6tHRgIfEpk94qACp-7rQtuVyFZ6PKxu12qkCtCQIdk';
const EDGE_BASE     = SUPABASE_URL + '/functions/v1';
let supabase;

function initSupabase() {
  if (typeof window !== 'undefined' && window.supabase && !supabase) {
    supabase = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON, {
      realtime: { params: { eventsPerSecond: 10 } },
      global: { headers: { 'x-app-name': 'examspro' } }
    });
  }
  return supabase;
}

const Session = {
  set(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch{}},
  get(k){try{return JSON.parse(localStorage.getItem(k))}catch{return null}},
  remove(k){try{localStorage.removeItem(k)}catch{}},
  setUser(u){this.set('ep_user',u)},
  getUser(){return this.get('ep_user')},
  setRole(r){this.set('ep_role',r)},
  getRole(){return this.get('ep_role')},
  setAdminAuth(v){this.set('ep_admin',v)},
  isAdminAuth(){return this.get('ep_admin')===true},
  logout(){
    ['ep_user','ep_role','ep_admin','ep_pending_code'].forEach(k=>this.remove(k));
    const p=window.location.pathname,d=p.split('/').filter(Boolean).length;
    const root=d<=1?'index.html':d===2?'../index.html':'../../index.html';
    window.location.href=root;
  }
};

function requireRole(role){
  const user=Session.getUser(),r=Session.getRole();
  if(!user||r!==role){Session.logout();return false}return true;
}
function requireAdmin(){
  if(!Session.isAdminAuth()){const p=window.location.pathname,d=p.split('/').filter(Boolean).length;const root=d<=2?'../../index.html':'../index.html';window.location.href=root;return false}return true;
}

// ── Storage ────────────────────────────────────────────────────
const Storage={
  async uploadProfilePic(userId,file){
    const ext=file.name.split('.').pop(),path=`${userId}/avatar.${ext}`;
    const{error}=await supabase.storage.from('profiles').upload(path,file,{upsert:true,contentType:file.type});
    if(error)throw error;
    const{data:{publicUrl}}=supabase.storage.from('profiles').getPublicUrl(path);
    return publicUrl;
  },
  async uploadDocument(examId,file){
    const path=`${examId}/${Date.now()}_${file.name}`;
    const{error}=await supabase.storage.from('documents').upload(path,file,{upsert:false,contentType:file.type});
    if(error)throw error;
    const{data:{signedUrl}}=await supabase.storage.from('documents').createSignedUrl(path,3600);
    return signedUrl;
  },
  async uploadVerification(subId,blob){
    const path=`${subId}/${Date.now()}.jpg`;
    const{error}=await supabase.storage.from('verification').upload(path,blob,{contentType:'image/jpeg'});
    if(error)throw error;return path;
  },
  getProfileUrl(path){
    if(!path)return null;if(path.startsWith('http'))return path;
    const{data:{publicUrl}}=supabase.storage.from('profiles').getPublicUrl(path);return publicUrl;
  }
};

// ── DB ─────────────────────────────────────────────────────────
const DB={
  async getUser(id){return supabase.from('users').select('*').eq('id',id).single()},
  async updateUser(id,u){return supabase.from('users').update(u).eq('id',id)},
  async getTeachers(){return supabase.from('users').select('*').eq('role','teacher').order('created_at',{ascending:false})},
  async getStudents(){return supabase.from('users').select('*').eq('role','student').order('created_at',{ascending:false})},
  async approveTeacher(id){return supabase.from('users').update({approved:true}).eq('id',id)},
  async deleteUser(id){return supabase.from('users').delete().eq('id',id)},
  async touchLastSeen(id){return supabase.from('users').update({last_seen:new Date().toISOString()}).eq('id',id)},
  async getAccessCode(code){return supabase.from('access_codes').select('*').eq('code',code).single()},
  async createAccessCodes(rows){return supabase.from('access_codes').insert(rows)},
  async markCodeUsed(code,userId){return supabase.from('access_codes').update({used:true,used_by:userId,used_at:new Date().toISOString()}).eq('code',code)},
  async getAccessCodes(){return supabase.from('access_codes').select('*, users(name)').order('created_at',{ascending:false})},
  async deleteAccessCode(id){return supabase.from('access_codes').delete().eq('id',id)},
  async getExams(teacherId=null){let q=supabase.from('exams').select('*, users(name), questions(id)').order('created_at',{ascending:false});if(teacherId)q=q.eq('teacher_id',teacherId);return q},
  async getExam(id){return supabase.from('exams').select('*, questions(*), users(name)').eq('id',id).single()},
  async createExam(data){return supabase.from('exams').insert(data).select().single()},
  async updateExam(id,u){return supabase.from('exams').update(u).eq('id',id)},
  async deleteExam(id){return supabase.from('exams').delete().eq('id',id)},
  async getActiveExams(){return supabase.from('exams').select('*, users(name)').eq('status','active').order('created_at',{ascending:false})},
  async createQuestions(qs){return supabase.from('questions').insert(qs)},
  async deleteExamQuestions(examId){return supabase.from('questions').delete().eq('exam_id',examId)},
  async getSubmissions(examId=null,studentId=null){let q=supabase.from('submissions').select('*, users(name,class), exams(title,subject,pass_score)').order('submitted_at',{ascending:false});if(examId)q=q.eq('exam_id',examId);if(studentId)q=q.eq('student_id',studentId);return q},
  async getSubmission(id){return supabase.from('submissions').select('*, users(name,class,profile_pic), exams(*, questions(*))').eq('id',id).single()},
  async createSubmission(data){return supabase.from('submissions').insert(data).select().single()},
  async updateSubmission(id,u){return supabase.from('submissions').update(u).eq('id',id)},
  async deleteSubmission(id){return supabase.from('submissions').delete().eq('id',id)},
  async upsertSubmission(data){return supabase.from('submissions').upsert(data,{onConflict:'exam_id,student_id'}).select().single()},
  async logViolation(data){return supabase.from('violations').insert(data)},
  async getViolations(subId){return supabase.from('violations').select('*').eq('submission_id',subId).order('created_at',{ascending:false})},
  async getNotifications(userId){return supabase.from('notifications').select('*').eq('user_id',userId).order('created_at',{ascending:false}).limit(50)},
  async sendNotification(data){return supabase.from('notifications').insert(data)},
  async sendNotifications(arr){return supabase.from('notifications').insert(arr)},
  async markNotifRead(id){return supabase.from('notifications').update({read:true}).eq('id',id)},
  async markAllNotifsRead(userId){return supabase.from('notifications').update({read:true}).eq('user_id',userId)},
  async getSiteSettings(){return supabase.from('site_settings').select('*').single()},
  async updateSiteSettings(u){return supabase.from('site_settings').update(u).eq('id',1)},
  async upsertSession(data){return supabase.from('exam_sessions').upsert(data,{onConflict:'submission_id'})},
  async updateSession(subId,u){return supabase.from('exam_sessions').update(u).eq('submission_id',subId)},
  async getExamSessions(examId){return supabase.from('exam_sessions').select('*, users(name,class)').eq('exam_id',examId)}
};

// ── Edge Functions ─────────────────────────────────────────────
const EdgeFn={
  async call(fn,body){
    const res=await fetch(`${EDGE_BASE}/${fn}`,{method:'POST',headers:{'Content-Type':'application/json','Authorization':`Bearer ${SUPABASE_ANON}`},body:JSON.stringify(body)});
    const data=await res.json();if(!data.success)throw new Error(data.error||'Edge function error');return data.data;
  },
  async gradeEssay(q,sample,ans,pts){try{return await this.call('ai-grade',{action:'grade_essay',payload:{question:q,sampleAnswer:sample,studentAnswer:ans,maxPoints:pts}})}catch{return{score:0,feedback:'AI unavailable - grade manually.',reasoning:''}}},
  async generateQuestions(subj,obj,counts,diff='medium'){return this.call('ai-grade',{action:'generate_questions',payload:{subject:subj,objectives:obj,counts,difficulty:diff}})},
  async extractQuestions(text){return this.call('ai-grade',{action:'extract_questions',payload:{text}})},
  async autoMarkAll(questions,answers){return this.call('ai-grade',{action:'auto_mark_all',payload:{questions,answers}})},
  async sendEmail(type,to,data){try{return await this.call('send-email',{type,to,data})}catch(e){console.warn('Email:',e.message)}}
};

const AI={
  async generateQuestions(s,o,c){return EdgeFn.generateQuestions(s,o,c)},
  async gradeEssay(q,sa,ans,pts){return EdgeFn.gradeEssay(q,sa,ans,pts)},
  async extractQuestions(t){return EdgeFn.extractQuestions(t)}
};

// ── Realtime ───────────────────────────────────────────────────
const Realtime={
  channels:{},
  subscribeToExam(examId,cb){
    const k=`exam-${examId}`;if(this.channels[k])return;
    this.channels[k]=supabase.channel(k)
      .on('postgres_changes',{event:'*',schema:'public',table:'submissions',filter:`exam_id=eq.${examId}`},cb)
      .on('postgres_changes',{event:'*',schema:'public',table:'exam_sessions',filter:`exam_id=eq.${examId}`},cb)
      .subscribe();
  },
  subscribeToNotifications(userId,cb){
    const k=`notif-${userId}`;if(this.channels[k])return;
    this.channels[k]=supabase.channel(k)
      .on('postgres_changes',{event:'INSERT',schema:'public',table:'notifications',filter:`user_id=eq.${userId}`},cb)
      .subscribe();
  },
  subscribeToSubmission(subId,cb){
    const k=`sub-${subId}`;if(this.channels[k])return;
    this.channels[k]=supabase.channel(k)
      .on('postgres_changes',{event:'UPDATE',schema:'public',table:'submissions',filter:`id=eq.${subId}`},cb)
      .subscribe();
  },
  unsubscribeAll(){Object.keys(this.channels).forEach(k=>{supabase.removeChannel(this.channels[k]);delete this.channels[k]})}
};

// ── Face Detection ─────────────────────────────────────────────
const FaceDetect={
  ready:false,
  modelPath:'https://cdn.jsdelivr.net/npm/face-api.js@0.22.2/weights',
  async init(){
    if(this.ready||typeof faceapi==='undefined')return false;
    try{await Promise.all([faceapi.nets.tinyFaceDetector.loadFromUri(this.modelPath),faceapi.nets.faceLandmark68TinyNet.loadFromUri(this.modelPath)]);this.ready=true;return true}catch{return false}
  },
  async detect(vid){
    if(!this.ready||!vid)return{faces:0,status:'unknown'};
    try{const d=await faceapi.detectAllFaces(vid,new faceapi.TinyFaceDetectorOptions({scoreThreshold:0.4}));return{faces:d.length,status:d.length===0?'absent':d.length===1?'ok':'multiple'}}catch{return{faces:0,status:'error'}}
  },
  async startMonitor(vid,interval=5000,onViolation){
    if(!await this.init())return null;
    return setInterval(async()=>{const r=await this.detect(vid);if(r.status==='absent')onViolation('face_absent','No face detected');if(r.status==='multiple')onViolation('multiple_faces',`${r.faces} faces detected`)},interval);
  }
};

// ── PDF Generation ─────────────────────────────────────────────
const PDF={
  async generateResult(submission,exam,questions,answers){
    const pct=submission.score_percentage??0,passed=pct>=(exam.pass_score||50);
    const totalPts=questions.reduce((a,q)=>a+q.points,0);
    const html=`<div style="font-family:sans-serif;max-width:680px;margin:0 auto;padding:32px;color:#111;">
<div style="background:linear-gradient(135deg,#059669,#2563eb);color:white;border-radius:16px;padding:28px;text-align:center;margin-bottom:24px;">
<div style="font-size:2rem;font-weight:800;">ExamsPro</div><div style="font-size:0.85rem;opacity:0.8;">Official Exam Result Certificate</div></div>
<div style="display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:20px;">
<div><div style="font-size:1.4rem;font-weight:800;">${exam.title}</div><div style="color:#6b7280;">${exam.subject||''}</div></div>
<div style="text-align:center;background:${passed?'#ecfdf5':'#fef2f2'};border-radius:12px;padding:16px 24px;">
<div style="font-size:2.5rem;font-weight:800;color:${passed?'#059669':'#ef4444'}">${pct}%</div>
<div style="font-weight:700;color:${passed?'#065f46':'#991b1b'}">${passed?'PASSED':'FAILED'}</div></div></div>
<table style="width:100%;border-collapse:collapse;margin-bottom:20px;">
<tr style="background:#f9fafb;"><td style="padding:10px;border:1px solid #e5e7eb;font-weight:600;">Student</td><td style="padding:10px;border:1px solid #e5e7eb;">${submission.users?.name||'—'}</td></tr>
<tr><td style="padding:10px;border:1px solid #e5e7eb;font-weight:600;">Class</td><td style="padding:10px;border:1px solid #e5e7eb;">${submission.users?.class||'—'}</td></tr>
<tr style="background:#f9fafb;"><td style="padding:10px;border:1px solid #e5e7eb;font-weight:600;">Score</td><td style="padding:10px;border:1px solid #e5e7eb;">${submission.score??'?'} / ${totalPts} pts</td></tr>
<tr><td style="padding:10px;border:1px solid #e5e7eb;font-weight:600;">Date</td><td style="padding:10px;border:1px solid #e5e7eb;">${new Date(submission.submitted_at).toLocaleDateString('en-US',{year:'numeric',month:'long',day:'numeric'})}</td></tr>
<tr style="background:#f9fafb;"><td style="padding:10px;border:1px solid #e5e7eb;font-weight:600;">Violations</td><td style="padding:10px;border:1px solid #e5e7eb;">${submission.violation_count||0}</td></tr>
</table>${submission.teacher_feedback?`<div style="background:#eff6ff;border-radius:10px;padding:14px;margin-bottom:16px;"><strong>Teacher Feedback:</strong><div style="margin-top:6px;">${submission.teacher_feedback}</div></div>`:''}
<div style="text-align:center;margin-top:24px;color:#9ca3af;font-size:0.72rem;">Generated by ExamsPro · ${new Date().toLocaleString()}</div></div>`;
    if(typeof html2pdf!=='undefined'){html2pdf().set({margin:0,filename:`Result_${submission.users?.name||'student'}.pdf`,image:{type:'jpeg',quality:0.98},html2canvas:{scale:2},jsPDF:{unit:'mm',format:'a4',orientation:'portrait'}}).from(html).save();}
    else{const w=window.open('','_blank');w.document.write(`<!DOCTYPE html><html><body>${html}</body></html>`);w.document.close();w.print();}
  }
};

// ── Toast ──────────────────────────────────────────────────────
const Toast={
  container:null,
  init(){if(!this.container){this.container=document.createElement('div');this.container.id='toast-container';this.container.className='toast-container';document.body.appendChild(this.container)}},
  show(msg,type='info',dur=3500){
    if(!this.container)this.init();
    const icons={success:'✅',error:'❌',info:'ℹ️',warning:'⚠️'};
    const t=document.createElement('div');t.className=`toast ${type}`;
    t.innerHTML=`<span>${icons[type]||icons.info}</span><span>${msg}</span>`;
    this.container.appendChild(t);
    setTimeout(()=>{t.style.cssText='opacity:0;transform:translateX(100%)';setTimeout(()=>t.remove(),300)},dur);
  },
  success(m){this.show(m,'success')},error(m){this.show(m,'error')},info(m){this.show(m,'info')},warn(m){this.show(m,'warning')}
};

// ── Notification Bell ──────────────────────────────────────────
const NotifBell={
  async init(userId){
    const btn=document.getElementById('notif-btn'),drop=document.getElementById('notif-dropdown');
    if(!btn||!drop)return;
    await this.load(userId);
    btn.addEventListener('click',e=>{e.stopPropagation();drop.classList.toggle('open')});
    document.addEventListener('click',()=>drop.classList.remove('open'));
    Realtime.subscribeToNotifications(userId,()=>{this.load(userId);Toast.info('New notification!')});
  },
  async load(userId){
    const{data}=await DB.getNotifications(userId);if(!data)return;
    const unread=data.filter(n=>!n.read).length;
    const dot=document.getElementById('notif-dot');if(dot)dot.style.display=unread>0?'block':'none';
    const list=document.getElementById('notif-list');if(!list)return;
    if(!data.length){list.innerHTML='<div class="empty-state" style="padding:24px"><div class="empty-icon">🔔</div><p>No notifications</p></div>';return}
    list.innerHTML=data.slice(0,10).map(n=>`<div class="notif-item ${n.read?'':'unread'}" onclick="NotifBell.markRead('${n.id}','${userId}')">
<div class="notif-item-icon">${n.type==='graded'?'📝':n.type==='retake'?'🔄':'📢'}</div>
<div><div class="notif-item-text">${n.message}</div><div class="notif-item-time">${Utils.timeAgo(n.created_at)}</div></div></div>`).join('');
  },
  async markRead(id,userId){await DB.markNotifRead(id);await this.load(userId)}
};

// ── Utils ──────────────────────────────────────────────────────
const Utils={
  formatDate(d){if(!d)return'—';return new Date(d).toLocaleDateString('en-US',{year:'numeric',month:'short',day:'numeric'})},
  formatDateTime(d){if(!d)return'—';return new Date(d).toLocaleString('en-US',{month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'})},
  timeAgo(d){const diff=(Date.now()-new Date(d))/1000;if(diff<60)return'just now';if(diff<3600)return Math.floor(diff/60)+'m ago';if(diff<86400)return Math.floor(diff/3600)+'h ago';return Math.floor(diff/86400)+'d ago'},
  generateCode(prefix='',len=8){const c='ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';return(prefix?prefix+'-':'')+Array.from({length:len},()=>c[Math.floor(Math.random()*c.length)]).join('')},
  initials(name){if(!name)return'?';return name.split(' ').map(w=>w[0]).join('').toUpperCase().slice(0,2)},
  statusBadge(status){const map={active:'<span class="badge badge-green">🟢 Active</span>',draft:'<span class="badge badge-gray">⚪ Draft</span>',ended:'<span class="badge badge-red">🔴 Ended</span>',graded:'<span class="badge badge-blue">✅ Graded</span>',submitted:'<span class="badge badge-gold">⏳ Pending</span>',approved:'<span class="badge badge-green">✅ Approved</span>',pending:'<span class="badge badge-gold">⏳ Pending</span>',rejected:'<span class="badge badge-red">❌ Rejected</span>'};return map[status]||`<span class="badge badge-gray">${status}</span>`},
  confirm(msg){return window.confirm(msg)},
  debounce(fn,delay){let t;return(...args)=>{clearTimeout(t);t=setTimeout(()=>fn(...args),delay)}}
};

function initSidebarToggle(){
  const s=document.getElementById('sidebar'),t=document.getElementById('sidebar-toggle');
  if(t&&s){t.addEventListener('click',()=>s.classList.toggle('open'));document.addEventListener('click',e=>{if(!s.contains(e.target)&&!t.contains(e.target))s.classList.remove('open')})}
}

document.addEventListener('DOMContentLoaded',()=>{
  initSupabase();Toast.init();initSidebarToggle();
  const user=Session.getUser();if(user?.id)DB.touchLastSeen(user.id).catch(()=>{});
});
