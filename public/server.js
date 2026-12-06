const express = require('express');
const sqlite3 = require('sqlite3').verbose();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const rateLimit = require('express-rate-limit');
const path = require('path');
const fs = require('fs');

// Load private local settings when the host has not supplied environment values.
// Production deployments should use the provider's secret store instead.
const localEnvPath = path.join(__dirname, '.env');
if (fs.existsSync(localEnvPath)) {
  for (const line of fs.readFileSync(localEnvPath, 'utf8').split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
    if (!match || process.env[match[1]] !== undefined) continue;
    process.env[match[1]] = match[2].replace(/^(?:"(.*)"|'(.*)')$/, (_all, doubleQuoted, singleQuoted) => doubleQuoted ?? singleQuoted);
  }
}

const app = express();
const PORT = process.env.PORT || 3000;
const JWT_SECRET = process.env.JWT_SECRET;
const ADMIN_USERNAME = process.env.ADMIN_USERNAME;
const ADMIN_PASSWORD_HASH = process.env.ADMIN_PASSWORD_HASH;
const validHash = typeof ADMIN_PASSWORD_HASH === 'string' && /^\$2[aby]\$\d{2}\$[./A-Za-z0-9]{53}$/.test(ADMIN_PASSWORD_HASH);
if (!JWT_SECRET || JWT_SECRET.length < 32 || !ADMIN_USERNAME || !validHash) {
  console.error('Configure JWT_SECRET (32+ characters), ADMIN_USERNAME and bcrypt ADMIN_PASSWORD_HASH.');
  process.exit(1);
}

const dbPath = process.env.DATABASE_PATH || path.join(__dirname, 'portfolio.db');
const uploadDir = process.env.UPLOAD_DIR || path.join(__dirname, 'uploads');
fs.mkdirSync(path.dirname(path.resolve(dbPath)), { recursive: true });
fs.mkdirSync(uploadDir, { recursive: true });
const db = new sqlite3.Database(dbPath);
app.use(express.json({ limit: '2mb' }));
const privateDbFiles = new Set([dbPath,dbPath+'-journal',dbPath+'-wal',dbPath+'-shm'].map(file=>path.basename(file)));
app.use((req,res,next)=>{
  let requested;
  try{requested=decodeURIComponent(req.path)}catch{return res.sendStatus(400)}
  return privateDbFiles.has(path.basename(requested))?res.sendStatus(404):next();
});
app.use(express.static(__dirname, { index: false }));
app.use('/uploads', express.static(uploadDir, { fallthrough: false, index: false }));
app.get('/', (_req, res) => res.sendFile(path.join(__dirname, 'index.html')));
app.get('/admin', (_req, res) => res.sendFile(path.join(__dirname, 'admin.html')));
app.get('/admin/', (_req, res) => res.sendFile(path.join(__dirname, 'admin.html')));
app.get('/api/github-activity', require('./api/github-activity'));

const initial = {
  home:{name:'Bekkam Mallishwari', role:'B.Tech IT Student · 2024–2028', roles:['AI Enthusiast','DSA Learner','Full Stack Developer','Open Source Contributor','GSSoC 2026 Contributor · Global Rank #1,326 · Top 3%','SSoC 2026 Contributor · Rank #58 · 95th Percentile'], description:'I\'m pursuing Information Technology at Vignan Institute of Technology and Science, with a 9.58/10 CGPA. I enjoy full-stack development and exploring AI and software engineering, while contributing to open source and building useful projects.', image:'photo.jpg'},
  socials:[{name:'GitHub',url:'https://github.com/BekkamMallishwari'},{name:'X',url:'https://x.com/Mallishwari_23'},{name:'LinkedIn',url:'https://www.linkedin.com/in/mallishwari-bekkam-90b9a2327/'},{name:'LeetCode',url:'https://leetcode.com/u/Mallishwari_2301/'}],
  experience:[{title:'Technical Lead',organization:'Vignan Institute of Technology and Science Coding Club',category:'Leadership',date:'2026–2028',description:'Lead technical sessions, mentor students in programming, and help organize hackathons and coding activities.',tags:['Technical Leadership','Programming','Mentoring','Hackathons']},{title:'Open Source Contributor',organization:'Social Summer of Code (SSoC)',category:'Open Source',date:'June 1, 2026 – August 15, 2026',description:'Contributed to open-source projects through the Social Summer of Code program.',achievements:'Rank #58, 712 points, 20 merged PRs, 95th percentile.',tags:['Open Source','Git','GitHub','Collaboration']},{title:'Open Source Contributor',organization:'GirlScript Summer of Code (GSSoC)',category:'Open Source',date:'May 15, 2026 – September 2026',description:'Contributed to open-source projects through GirlScript Summer of Code.',achievements:'Global Rank #1,326, Top 3%, 1,262 points, 6 merged PRs.',profileUrl:'https://gssoc.girlscript.org/profile/0032949c-a819-43ce-b7ee-4112688236ad',linkText:'View GSSoC Profile ↗',tags:['Open Source','Git','GitHub','Collaboration']},{title:'Club Member',organization:'DSDC, VITS',category:'Club / Student Organization',date:'2025–2028',description:'Club member at Vignan Institute of Technology and Science.',achievements:'',responsibilities:'',tags:[]},{title:'Web Development Contributor',project:'VITS IT Alumni Website',organization:'Vignan Institute of Technology and Science',category:'Web Development',date:'',startDate:'',endDate:'',description:'Contributed to the development of the VITS IT Alumni Portal.',technologies:'',responsibilities:'',demo:'https://vits-it-alumni-portal.vercel.app/',github:'https://github.com/vitsitdep',tags:[]}],
  skills:[{name:'Programming Languages',details:'JavaScript, Python, Java'},{name:'Frontend Development',details:'HTML, CSS, responsive interfaces'},{name:'Backend & APIs',details:'Node.js, Express, REST APIs'},{name:'Databases',details:'SQLite, SQL'},{name:'AI & Machine Learning',details:'TensorFlow, OpenCV, convolutional neural networks'},{name:'Authentication & Integrations',details:'JWT, bcrypt, OpenWeather API'},{name:'Cloud & Deployment',details:'GitHub Pages, Render, Railway'},{name:'Developer Tools & Workflow',details:'Git, GitHub, npm'}],
  projects:[{title:'CampusConnect',description:'A campus platform with student and faculty accounts, dashboards, profiles, notifications, and settings. Clubs, events, and the admin area are currently scaffolded.',tags:['React','TypeScript','Express','MongoDB'],github:'https://github.com/BekkamMallishwari/CampusConnect',demo:'https://campusconnect-app-eight.vercel.app/',emoji:'🌐'},{title:'Weather App',description:'Weather dashboard with current conditions, a 10-day forecast, GPS location lookup, saved cities, and weather-based recommendations.',tags:['React + Vite','FastAPI','SQLite / MySQL','OpenWeather API'],github:'https://github.com/BekkamMallishwari/weather-app',demo:'',emoji:'🌤️'},{title:'VelixAgent',description:'A terminal-based AI coding assistant with interactive sessions, isolated workspaces, code review diffs, and an autonomous edit-and-test workflow.',tags:['Python 3.12+','Typer','LLM APIs','SQLite'],github:'https://github.com/BekkamMallishwari/Velix',demo:'',emoji:'✦'}],
  education:[{title:'B.Tech in Information Technology',organization:'Vignan Institute of Technology and Science (VITS) · Hyderabad, Telangana, India',date:'Aug 2024 — Present',description:'Currently pursuing a Bachelor of Technology in Information Technology. Current CGPA: 9.58/10'}],
  achievements:[{title:'24-Hour AI Hackathon Challenge',issuer:'KLH Bachupally ACM Student Chapter',date:'2026',url:'klh-ai-hackathon-2026.pdf',icon:'▤'},{title:'Cambridge English Certificate',issuer:'Cambridge University',date:'2025',url:'cambridge-desktop.pdf',icon:'▤'},{title:'NPTEL Certification',issuer:'NPTEL IIT Kharagpur',date:'2025',url:'nptel.jpg',icon:'🎓'},{title:'HackVibe 2025 · 24-Hour National Level Hackathon',issuer:'Vignan Institute of Technology and Science',date:'2025',url:'vgntHack.pdf.jpeg',icon:'▤'}],
  contact:{email:'bekkammallishwari1209@gmail.com',location:'Hyderabad, Telangana, India',education:'Vignan Institute of Technology and Science — B.Tech IT, 2028',description:'I\'m always happy to connect, learn, collaborate, and explore opportunities in software development and AI.'}
};
const additionalCertificates = [
  {title:'Problem Solving through Programming in C',issuer:'NPTEL · IIT Kharagpur',date:'Jul–Oct 2025 · 49%',url:'',certificateImage:'',icon:'🎓'},
  {title:'Programming in Java · Elite',issuer:'NPTEL · IIT Kharagpur',date:'Jan–Apr 2026 · 75%',url:'',certificateImage:'',icon:'🎓'},
  {title:'GirlScript Summer of Code · Certificate of Participation',issuer:'GirlScript Foundation',date:'2026',url:'',certificateImage:'',icon:'✦'},
  {title:'Social Summer of Code · Certificate of Contribution',issuer:'Social Summer of Code · Season 5',date:'17 Aug 2026',url:'',certificateImage:'',icon:'✦'},
  {title:'Explore AI Basics',issuer:'Microsoft',date:'29 Aug 2026',url:'',certificateImage:'',icon:'✦'},
  {title:'Explore Generative AI',issuer:'Microsoft',date:'29 Aug 2026',url:'',certificateImage:'',icon:'✦'}
];
db.serialize(() => {
  db.run('CREATE TABLE IF NOT EXISTS content (id INTEGER PRIMARY KEY CHECK(id=1), draft TEXT NOT NULL, published TEXT NOT NULL, updated_at TEXT NOT NULL)');
  db.run('INSERT OR IGNORE INTO content (id,draft,published,updated_at) VALUES (1,?,?,datetime(\'now\'))',[JSON.stringify(initial),JSON.stringify(initial)]);
  db.get('SELECT draft,published FROM content WHERE id=1',(_err,row)=>{
    if(!row)return;
    const updated={};
    for(const column of ['draft','published']){
      try{
        const content=JSON.parse(row[column]);
        if(!Array.isArray(content.achievements))content.achievements=[];
        let changed=false;
        additionalCertificates.forEach(certificate=>{
          if(!content.achievements.some(item=>item.title===certificate.title)){content.achievements.push(certificate);changed=true;}
        });
        if(changed)updated[column]=JSON.stringify(content);
      }catch{}
    }
    if(updated.draft||updated.published)db.run('UPDATE content SET draft=COALESCE(?,draft),published=COALESCE(?,published),updated_at=datetime(\'now\') WHERE id=1',[updated.draft||null,updated.published||null]);
  });
  db.run('CREATE TABLE IF NOT EXISTS messages (id INTEGER PRIMARY KEY AUTOINCREMENT,name TEXT,email TEXT,message TEXT,is_read INTEGER DEFAULT 0,created_at TEXT DEFAULT CURRENT_TIMESTAMP)');
  db.all('PRAGMA table_info(messages)',(_err,columns)=>{
    if(columns&&!columns.some(column=>column.name==='is_read'))db.run('ALTER TABLE messages ADD COLUMN is_read INTEGER DEFAULT 0');
  });
});
const loginLimiter = rateLimit({windowMs:15*60*1000,limit:5,standardHeaders:true,legacyHeaders:false});
const contactLimiter = rateLimit({windowMs:15*60*1000,limit:5});
const uploadLimiter = rateLimit({windowMs:15*60*1000,limit:20,standardHeaders:true,legacyHeaders:false});
function auth(req,res,next) {
  const token=(req.headers.authorization||'').replace(/^Bearer\s+/,'');
  if(!token)return res.status(401).json({error:'Login required.'});
  try { req.admin=jwt.verify(token,JWT_SECRET); next(); } catch { res.status(401).json({error:'Session expired. Please sign in again.'}); }
}
function readContent(column,res) {
  res.set('Cache-Control','no-store');
  db.get('SELECT '+column+' AS content FROM content WHERE id=1',(err,row)=>{
    if(err||!row)return res.status(500).json({error:'Could not load portfolio content.'});
    try{res.json(JSON.parse(row.content));}catch{res.status(500).json({error:'Saved portfolio content is invalid.'});}
  });
}
function validateContent(value) {
  const sections=['experience','skills','projects','education','achievements'];
  if(!value||typeof value!=='object'||!value.home||!value.contact||!Array.isArray(value.socials))return false;
  if(sections.some(key=>!Array.isArray(value[key])||value[key].length>200))return false;
  const safeUrl=url=>!url||typeof url==='string'&&url.length<2048&&(/^(https?:|mailto:|\/|(?:[\w.-]+\/)*[\w.-]+\.(?:pdf|jpe?g|png|webp|gif)$)/i.test(url));
  return value.socials.every(x=>x&&typeof x.name==='string'&&x.name.length<=50&&safeUrl(x.url)) &&
    value.projects.every(x=>x&&typeof x.title==='string'&&x.title.trim()&&x.title.length<=120&&typeof x.description==='string'&&x.description.length<=3000&&Array.isArray(x.tags)&&x.tags.length<=30&&safeUrl(x.github)&&safeUrl(x.demo)&&safeUrl(x.image)) &&
    [...value.experience,...value.education,...value.achievements,...value.skills].every(x=>x&&typeof x==='object'&&Object.entries(x).every(([key,v])=>(typeof v==='string'&&v.length<=3000&&(!/(url|image|github|demo)$/i.test(key)||safeUrl(v)))||(typeof v==='boolean')||(Array.isArray(v)&&v.length<=30&&v.every(y=>typeof y==='string'&&y.length<=200)))) &&
    Object.entries(value.home).every(([key,v])=>key==='roles'?Array.isArray(v)&&v.length<=20&&v.every(role=>typeof role==='string'&&role.length<=300):typeof v==='string'&&v.length<=3000)&&Object.values(value.contact).every(v=>typeof v==='string'&&v.length<=3000);
}
app.get('/api/content',(req,res)=>readContent('published',res));
app.get('/api/admin/preview',auth,(_req,res)=>readContent('draft',res));
app.post('/api/admin/login',loginLimiter,(req,res)=>{
  const {username,password}=req.body||{};
  if(typeof username!=='string'||typeof password!=='string'||username.length>128||password.length>256)return res.status(400).json({error:'Enter username and password.'});
  const same=Buffer.from(username).length===Buffer.from(ADMIN_USERNAME).length&&require('crypto').timingSafeEqual(Buffer.from(username),Buffer.from(ADMIN_USERNAME));
  if(!same||!bcrypt.compareSync(password,ADMIN_PASSWORD_HASH))return res.status(401).json({error:'Invalid username or password.'});
  res.json({token:jwt.sign({username:ADMIN_USERNAME},JWT_SECRET,{expiresIn:'2h'}),username:ADMIN_USERNAME});
});
app.get('/api/admin/content',auth,(_req,res)=>readContent('draft',res));
app.post('/api/admin/upload',auth,uploadLimiter,express.raw({type:'multipart/form-data',limit:'5mb'}),(req,res)=>{
  const boundary=(req.headers['content-type']||'').match(/boundary=(?:"([^"]+)"|([^;]+))/i);
  if(!req.body||!boundary)return res.status(400).json({error:'Choose an image file.'});
  const marker=Buffer.from('--'+(boundary[1]||boundary[2]));
  const body=req.body;let start=body.indexOf(marker),image=null;
  while(start!==-1){
    let headerStart=start+marker.length;
    if(body.subarray(headerStart,headerStart+2).equals(Buffer.from('--')))break;
    if(body.subarray(headerStart,headerStart+2).equals(Buffer.from('\r\n')))headerStart+=2;
    const headerEnd=body.indexOf(Buffer.from('\r\n\r\n'),headerStart);
    if(headerEnd<0)break;
    const headers=body.subarray(headerStart,headerEnd).toString('utf8');
    const next=body.indexOf(marker,headerEnd+4);
    if(next<0)break;
    if(/content-disposition:[^\r\n]*name="image"[^\r\n]*filename="[^"]+"/i.test(headers)){
      image=body.subarray(headerEnd+4,next-2);break;
    }
    start=next;
  }
  if(!image||!image.length)return res.status(400).json({error:'Choose an image file.'});
  let ext='';
  if(image.length>=8&&image.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])))ext='.png';
  else if(image.length>=3&&image[0]===255&&image[1]===216&&image[2]===255)ext='.jpg';
  else if(image.length>=12&&image.toString('ascii',0,4)==='RIFF'&&image.toString('ascii',8,12)==='WEBP')ext='.webp';
  else if(image.length>=6&&/^GIF8[79]a$/.test(image.toString('ascii',0,6)))ext='.gif';
  if(!ext)return res.status(400).json({error:'Upload a valid JPEG, PNG, WebP, or GIF image.'});
  const filename=Date.now()+'-'+require('crypto').randomBytes(8).toString('hex')+ext;
  fs.writeFile(path.join(uploadDir,filename),image,{flag:'wx'},err=>err?res.status(500).json({error:'Could not save image.'}):res.status(201).json({url:'/uploads/'+filename}));
});
app.put('/api/admin/content',auth,(req,res)=>{
  if(!validateContent(req.body))return res.status(400).json({error:'Content is incomplete or contains invalid values.'});
  const json=JSON.stringify(req.body);
  db.run('UPDATE content SET draft=?,updated_at=datetime(\'now\') WHERE id=1',[json],err=>err?res.status(500).json({error:'Could not save draft.'}):res.json({success:true}));
});
app.post('/api/admin/publish',auth,(req,res)=>{
  db.run('UPDATE content SET published=draft,updated_at=datetime(\'now\') WHERE id=1',err=>err?res.status(500).json({error:'Could not publish changes.'}):res.json({success:true}));
});
function readProjectList(column,res){
  db.get('SELECT '+column+' AS content FROM content WHERE id=1',(err,row)=>{
    if(err||!row)return res.status(500).json({error:'Could not load projects.'});
    try{res.set('Cache-Control','no-store').json(JSON.parse(row.content).projects.map((project,index)=>({...project,id:index+1,sort_order:index})))}
    catch{return res.status(500).json({error:'Saved projects are invalid.'})}
  });
}
function editDraftProjects(res,mutate){
  db.get('SELECT draft FROM content WHERE id=1',(err,row)=>{
    if(err||!row)return res.status(500).json({error:'Could not load draft.'});
    let data;try{data=JSON.parse(row.draft)}catch{return res.status(500).json({error:'Saved draft is invalid.'})}
    const result=mutate(data);if(result?.error)return res.status(result.status||400).json({error:result.error});
    if(!validateContent(data))return res.status(400).json({error:'Project fields are invalid.'});
    db.run('UPDATE content SET draft=?,updated_at=datetime(\'now\') WHERE id=1',[JSON.stringify(data)],saveErr=>saveErr?res.status(500).json({error:'Could not save project.'}):res.json({success:true,...(result||{})}));
  });
}
// Keep the earlier project API available for clients that still use it.
app.get('/api/projects',(_req,res)=>readProjectList('published',res));
app.get('/api/admin/projects',auth,(_req,res)=>readProjectList('draft',res));
app.post('/api/admin/projects',auth,(req,res)=>editDraftProjects(res,data=>{data.projects.push({...req.body,tags:Array.isArray(req.body.tags)?req.body.tags:[]});return{id:data.projects.length}}));
app.put('/api/admin/projects/:id',auth,(req,res)=>editDraftProjects(res,data=>{const index=Number(req.params.id)-1;if(!Number.isInteger(index)||!data.projects[index])return{status:404,error:'Project not found.'};data.projects[index]={...data.projects[index],...req.body};return{id:index+1}}));
app.delete('/api/admin/projects/:id',auth,(req,res)=>editDraftProjects(res,data=>{const index=Number(req.params.id)-1;if(!Number.isInteger(index)||!data.projects[index])return{status:404,error:'Project not found.'};data.projects.splice(index,1);return{}}));
app.put('/api/admin/change-password',auth,(_req,res)=>res.status(501).json({error:'Update ADMIN_PASSWORD_HASH in your server environment to change the password.'}));
app.get('/api/admin/messages',auth,(_req,res)=>db.all('SELECT * FROM messages ORDER BY created_at DESC',(err,rows)=>err?res.status(500).json({error:'Could not load messages.'}):res.json(rows)));
app.get('/api/admin/messages/stats',auth,(_req,res)=>db.get('SELECT COUNT(*) AS total, SUM(CASE WHEN is_read=0 THEN 1 ELSE 0 END) AS unread FROM messages',(err,row)=>err?res.status(500).json({error:'Could not load message stats.'}):res.json({total:row.total||0,unread:row.unread||0})));
app.put('/api/admin/messages/:id/read',auth,(req,res)=>db.run('UPDATE messages SET is_read=1 WHERE id=?',[req.params.id],function(err){err?res.status(500).json({error:'Could not update message.'}):res.json({success:true})}));
app.delete('/api/admin/messages/:id',auth,(req,res)=>db.run('DELETE FROM messages WHERE id=?',[req.params.id],err=>err?res.status(500).json({error:'Could not delete message.'}):res.json({success:true})));
app.post('/api/contact',contactLimiter,(req,res)=>{
  const {name,email,message}=req.body||{};
  if(typeof name!=='string'||!name.trim()||name.length>120||typeof email!=='string'||email.length>254||!/^\S+@\S+\.\S+$/.test(email)||typeof message!=='string'||message.trim().length<10||message.length>5000)return res.status(400).json({error:'Enter a name, valid email, and message of at least 10 characters.'});
  db.run('INSERT INTO messages(name,email,message) VALUES(?,?,?)',[name.trim(),email.trim(),message.trim()],err=>err?res.status(500).json({error:'Could not save message.'}):res.status(201).json({success:true}));
});
app.use((err,_req,res,_next)=>{
  if(res.headersSent)return;
  const status=Number.isInteger(err.status)&&err.status>=400&&err.status<600?err.status:500;
  res.status(status).json({error:status===413?'Request is too large.':status===400?'Request data is invalid.':'Server error.'});
});
if(require.main===module)app.listen(PORT,()=>console.log('Portfolio server listening on port '+PORT));
module.exports={app,db,initial,validateContent};
