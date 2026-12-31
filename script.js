/* SpeechParser: pure function, testable without a browser */
const P={pawn:'p',knight:'n',bishop:'b',rook:'r',queen:'q',king:'k'};
function parse(text,moves,conf){
  let t=text.toLowerCase().replace(/[^a-z0-9]+/g,' ').trim(),unsure=conf>0&&conf<0.6;
  const fix=(re,v,risky)=>{const n=t.replace(re,v);if(n!==t&&risky)unsure=true;t=n};
  const N={one:1,two:2,three:3,tree:3,four:4,five:5,six:6,seven:7,eight:8,ate:8};
  fix(/\b(night|nite)\b/g,'knight');
  fix(/\b(knife|rock|brook|porn|pond)\b/g,m=>({knife:'knight',rock:'rook',brook:'rook'}[m]||'pawn'),1);
  fix(/\b(bee|be|see|sea|dee|gee|eff|aitch)(?= ?([1-8]|one|two|three|four|five|six|seven|eight)\b)/g,m=>({bee:'b',be:'b',see:'c',sea:'c',dee:'d',gee:'g',eff:'f',aitch:'h'}[m]),1);
  fix(/\b([a-h]) (one|two|three|tree|four|five|six|seven|eight|ate)\b/g,(m,f,w)=>f+N[w]);
  fix(/\b([a-h]) (to|too|for)\b(?! [a-h] ?\d)/g,(m,f,w)=>f+(w=='for'?4:2),1);
  fix(/\b([a-h]) ([1-8])\b/g,'$1$2');
  const cmds={yes:/^(yes|yeah|yep|correct|confirm)( please)?$/,no:/^(no|nope|cancel|wrong)$/,repeat:/^(repeat|say (that )?again)/,undo:/^(undo|take (it |that )?back)/,new:/^(new game|restart( game)?)$/,resign:/^(i )?resign$/,legal:/legal moves/};
  for(const c in cmds)if(cmds[c].test(t))return{cmd:c,t,matches:[]};
  if(/castl/.test(t)){const q=/queen|long/.test(t),k=/king ?side|short/.test(t);
    return{t,unsure,matches:moves.filter(m=>(m.flags.includes('k')&&!q)||(m.flags.includes('q')&&!k))}}
  let promo;
  const s=t.replace(/(promot\w*|equals?)( to)?( a)? (queen|rook|bishop|knight)/,(m,a,b,c,p)=>{promo=P[p];return''});
  const sq=s.match(/\b[a-h][1-8]\b/g)||[];
  if(!sq.length||sq.length>2)return{t,matches:[]};
  const to=sq[sq.length-1],from=sq.length>1?sq[0]:null;
  const piece=(s.match(/\b(pawn|knight|bishop|rook|queen|king)\b/)||[])[1];
  const cap=/\b(takes?|captur\w*|x)\b/.test(s);
  if(s.replace(/\b([a-h][1-8]|pawn|knight|bishop|rook|queen|king|takes?|captur\w*|x|move|my|the|a|to|from|on|at|please)\b/g,'').trim())unsure=true;
  return{t,unsure,matches:moves.filter(m=>m.to==to&&(!from||m.from==from)&&(!piece||m.piece==P[piece])&&(!cap||m.captured)&&(!promo||m.promotion==promo))};
}
if(typeof module!='undefined')module.exports={parse};

if(typeof document!='undefined')(()=>{
const $=id=>document.getElementById(id),SR=window.SpeechRecognition||window.webkitSpeechRecognition,synth=window.speechSynthesis;
if(!window.Chess){$('msg').textContent='Chess rules library did not load. Check your connection and reload.';return}
const chess=new Chess(),name=c=>Object.keys(P).find(k=>P[k]==c);
let side='w',resigned=false,flipped=false,sel=null,pending=null,last='';
let micOn=false,rec=null,speaking=false,sid=0,rt,sw;
let worker=null,ready=false,busy=false,wd;
const over=()=>resigned||chess.game_over(),mine=()=>!over()&&chess.turn()==side;
const legal=()=>chess.moves({verbose:true});
const state=s=>{$('state').textContent=s.replace(/_/g,' ');$('lamp').dataset.s=s};
const fail=m=>{$('msg').textContent=m;state('ERROR')};

/* VoiceManager */
function later(ms){clearTimeout(rt);if(micOn&&!speaking&&!busy){state('RESTARTING_LISTENING');rt=setTimeout(listen,ms)}}
function stopMic(){const r=rec;rec=null;if(r)r.abort()}
function listen(){
  if(!SR||!micOn||rec||speaking||busy||document.hidden)return;
  const r=new SR();let delay=350;rec=r;r.lang='en-US';r.maxAlternatives=3;
  r.onresult=e=>{if(rec!==r)return;const a=[...e.results[0]];stopMic();state('PROCESSING');
    try{heard(a)}catch(x){console.error(x);fail('Something went wrong. Please repeat.')}
    if(!speaking&&!busy)later(600)};
  r.onerror=e=>{if(/not-allowed|audio-capture|language/.test(e.error)){micOn=false;$('mic').textContent='Start mic';fail('Microphone unavailable ('+e.error+'). Allow it in Chrome site settings.')}
    else if(e.error=='network'){delay=4000;fail('Speech service unreachable. Retrying.')}};
  r.onend=()=>{if(rec!==r)return;rec=null;later(delay)};
  try{r.start();state('LISTENING')}catch(x){rec=null;later(1000)}
}
/* SpeechManager */
function say(text){
  last=text;$('msg').textContent=text;stopMic();clearTimeout(rt);clearTimeout(sw);
  const id=++sid;if(synth)synth.cancel();
  if(!synth||!$('voiceOn').checked){speaking=false;state('IDLE');return later(300)}
  speaking=true;state('COMPUTER_SPEAKING');
  const u=new SpeechSynthesisUtterance(text);u.lang='en-US';u.rate=+$('rate').value;u.volume=+$('vol').value;
  const v=synth.getVoices().find(v=>v.name==$('voice').value);if(v)u.voice=v;
  const done=()=>{if(id!=sid)return;clearTimeout(sw);speaking=false;state('IDLE');later(500)};
  u.onend=u.onerror=done;sw=setTimeout(done,3000+text.length*110/u.rate);synth.speak(u);
}
/* EngineManager */
function stopEngine(){clearTimeout(wd);if(worker)worker.terminate();worker=null;ready=busy=false}
function engineFail(){stopEngine();$('retry').hidden=false;say('The chess engine failed. Tap retry engine.')}
function search(){
  const[skill,depth]=$('level').value.split(',');
  worker.postMessage('setoption name Skill Level value '+skill);
  worker.postMessage('position startpos moves '+chess.history({verbose:true}).map(m=>m.from+m.to+(m.promotion||'')).join(' '));
  worker.postMessage('go movetime '+$('time').value+(+depth?' depth '+depth:''));
}
function think(prefix){
  stopMic();clearTimeout(rt);busy=true;state('ENGINE_THINKING');$('msg').textContent=prefix+'I’m thinking.';$('retry').hidden=true;
  wd=setTimeout(engineFail,20000);
  if(worker&&ready)return search();
  try{worker=new Worker('stockfish-19-lite-single.js')}catch(x){return engineFail()}
  worker.onerror=engineFail;
  worker.onmessage=e=>{const l=String(e.data);
    if(l=='uciok'){ready=true;if(busy)search()}
    else if(l.startsWith('bestmove')&&busy){clearTimeout(wd);busy=false;const u=l.split(' ')[1];
      const m=chess.move({from:u.slice(0,2),to:u.slice(2,4),promotion:u[4]});
      if(!m)return engineFail();
      render();say(prefix+'I played '+words(m)+'. '+ending())}};
  worker.postMessage('uci');
}
/* GameManager */
const words=m=>m.flags.includes('k')?'castle kingside':m.flags.includes('q')?'castle queenside':name(m.piece)+(m.captured?' takes ':' to ')+m.to.toUpperCase()+(m.promotion?', promoting to '+name(m.promotion):'');
const ending=()=>chess.in_checkmate()?'Checkmate. Game over.':chess.game_over()?'The game is a draw.':(chess.in_check()?'Check! ':'')+'Your move.';
function play(m){
  pending=sel=null;const done=chess.move({from:m.from,to:m.to,promotion:m.promotion});if(!done)return say('That move is illegal. Please try again.');
  render();const p='You played '+words(done)+'. ';
  if(chess.game_over())say(p+ending());else think(p);
}
function reset(){stopEngine();chess.reset();resigned=false;pending=sel=null;side=$('side').value;flipped=side=='b';render();if(side=='b')think('New game. ');else say('New game. Your move.')}
function undo(){
  stopEngine();pending=sel=null;resigned=false;
  if(!chess.undo())return say('Nothing to undo.');
  while(chess.turn()!=side&&chess.undo());
  render();if(chess.turn()!=side)think('Undone. ');else say('Undone. Your move.');
}
function resign(){stopEngine();resigned=true;pending=null;render();say('You resigned. Game over.')}
const ask=(q,fn)=>{pending={fn};say(q)};
function heard(alts){
  let r,i=0;const moves=mine()?legal():[];
  for(;i<alts.length;i++){r=parse(alts[i].transcript,moves,alts[i].confidence);if(r.cmd||r.matches.length)break}
  if(i==alts.length)r=parse(alts[0].transcript,moves,alts[0].confidence);else if(i)r.unsure=true;
  $('heard').textContent='Heard: '+alts[0].transcript;
  if(pending&&pending.fn){if(r.cmd=='yes')return pending.fn();if(r.cmd=='no'){pending=null;return say('Cancelled. Your move.')}}
  if(pending&&pending.list){
    const w=(r.t.match(/\b(queen|rook|bishop|knight)\b/)||[])[1],s=(r.t.match(/[a-h][1-8]/)||[])[0],side_=(r.t.match(/(king|queen) ?side/)||[])[1];
    const f=pending.list.filter(m=>pending.promo?!s&&m.promotion==P[w]:side_?m.flags.includes(side_[0]):m.from==s||m.to==s);
    if(f.length==1)return play(f[0]);
    if(r.cmd=='no'){pending=null;return say('Cancelled. Your move.')}
  }
  if(r.cmd=='repeat')return say(last);
  if(r.cmd=='undo')return undo();
  if(r.cmd=='new')return over()||!chess.history().length?reset():ask('Start a new game? Say yes or no.',reset);
  if(r.cmd=='resign')return over()?say('The game is already over.'):ask('Do you want to resign? Say yes or no.',resign);
  if(r.cmd=='legal'){$('legal').checked=true;render();return say(mine()?'Your legal moves are '+legal().map(m=>m.san).join(', '):'No moves right now.')}
  if(over())return say('The game is over. Say new game.');
  const m=r.matches;
  if(!m.length)return say('I could not find a legal move in “'+alts[0].transcript+'”. Please try again.');
  if(m.length>1){
    const promo=!!m[0].promotion&&m.every(x=>x.from==m[0].from&&x.to==m[0].to);
    pending={list:m,promo};
    return say(promo?'Promote to what?':m[0].flags.match(/[kq]/)?'Kingside or queenside?':'Which one? '+m.map(x=>'the '+name(x.piece)+' on '+x.from.toUpperCase()).join(', or ')+'?');
  }
  if(r.unsure)return ask('I heard '+words(m[0])+'. Is that correct?',()=>play(m[0]));
  play(m[0]);
}
/* UIController */
const cells=[...Array(64)].map(()=>{const b=document.createElement('button');$('board').append(b);b.onclick=()=>tap(b.dataset.sq);return b});
function tap(sq){
  if(!mine()||busy)return;
  const all=legal().filter(m=>m.from==sel&&m.to==sq);
  if(all.length){stopMic();return play(all.find(m=>m.promotion==$('promo').value)||all[0])}
  sel=sq;render();
}
function render(){
  const h=chess.history({verbose:true}),l=h[h.length-1],moves=mine()?legal():[];
  cells.forEach((c,i)=>{const n=flipped?63-i:i,f=n%8,rank=8-(n>>3),sq='abcdefgh'[f]+rank,p=chess.get(sq);
    c.dataset.sq=sq;c.textContent=p?'♟♞♝♜♛♚'['pnbrqk'.indexOf(p.type)*1]+'\uFE0E':'';
    c.className=[(f+rank)%2?'d':'',p?p.color:'',l&&(l.from==sq||l.to==sq)?'last':'',sel==sq?'sel':'',p&&p.type=='k'&&p.color==chess.turn()&&chess.in_check()?'chk':'',moves.some(m=>m.to==sq&&(sel?m.from==sel:$('legal').checked))?'dot':''].join(' ');
    c.setAttribute('aria-label',sq+(p?' '+(p.color=='w'?'white ':'black ')+name(p.type):''));
    if(i%8==0||i>55){const s=document.createElement('small');s.textContent=(i>55?sq[0]:'')+(i%8==0?rank:'');c.append(s)}});
  $('info').textContent=over()?'Game over':(chess.turn()=='w'?'White':'Black')+' to move'+(chess.in_check()?', in check':'');
  const cap=c=>h.filter(m=>m.captured&&m.color==c).map(m=>name(m.captured)).join(', ')||'nothing';
  $('caps').textContent='White took: '+cap('w')+'. Black took: '+cap('b')+'.';
  $('hist').innerHTML='';const san=chess.history();for(let i=0;i<san.length;i+=2){const li=document.createElement('li');li.textContent=san[i]+' '+(san[i+1]||'');$('hist').append(li)}
}
$('mic').onclick=()=>{if(!SR)return fail('This browser has no speech recognition. Use Chrome on Android, or tap the board.');
  micOn=!micOn;$('mic').textContent=micOn?'Stop mic':'Start mic';
  if(!micOn){stopMic();clearTimeout(rt);state('IDLE')}else if(!busy)say(mine()?'Listening. Your move.':'Say new game.')};
const guard=(q,fn)=>()=>{if(over()||!chess.history().length||confirm(q))fn()};
$('new').onclick=guard('Start a new game?',reset);$('restart').onclick=guard('Restart this game?',reset);
$('resign').onclick=()=>{if(!over()&&confirm('Resign?'))resign()};
$('undo').onclick=undo;$('flip').onclick=()=>{flipped=!flipped;render()};$('rep').onclick=()=>say(last||'Your move.');
$('retry').onclick=()=>{if(!over()&&chess.turn()!=side)think('')};$('legal').onchange=render;
const voices=()=>{if(synth)$('voice').replaceChildren(...synth.getVoices().filter(v=>v.lang.startsWith('en')).map(v=>new Option(v.name)))};
voices();if(synth)synth.onvoiceschanged=voices;
document.addEventListener('visibilitychange',()=>{if(document.hidden){stopMic();clearTimeout(rt)}else later(500)});
render();
})();
