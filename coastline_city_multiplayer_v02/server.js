const http = require('http');
const fs = require('fs');
const path = require('path');
const WebSocket = require('ws');
const ROOT = __dirname;
const PORT = Number(process.env.PORT || 8080);
const rooms = new Map();
const clients = new Map();
const mime = {'.html':'text/html','.css':'text/css','.js':'text/javascript','.json':'application/json','.png':'image/png','.jpg':'image/jpeg','.svg':'image/svg+xml'};

function send(ws, data){if(ws.readyState===WebSocket.OPEN)ws.send(JSON.stringify(data))}
function roomPlayers(room){return [...(rooms.get(room)||[])].map(ws=>clients.get(ws)).filter(Boolean).map(p=>({id:p.id,name:p.name,x:p.x,z:p.z,y:p.y,yaw:p.yaw,driving:p.driving,color:p.color}))}
function broadcast(room,data,except=null){for(const ws of rooms.get(room)||[])if(ws!==except)send(ws,data)}
function makeCode(){let s;do{s=Math.random().toString(36).slice(2,7).toUpperCase()}while(rooms.has(s));return s}
const server=http.createServer((req,res)=>{
 let pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
 if(pathname==='/')pathname='/index.html';
 const file=path.resolve(ROOT,'.'+pathname);
 if(!file.startsWith(ROOT)){res.writeHead(403);return res.end('Forbidden')}
 fs.readFile(file,(err,data)=>{if(err){res.writeHead(404);return res.end('Not found')}
 res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream','Cache-Control':'no-cache'});res.end(data)});
});
const wss=new WebSocket.Server({server,maxPayload:2048});
wss.on('connection',ws=>{
 ws.on('message',raw=>{
  let msg;try{msg=JSON.parse(raw.toString())}catch{return}
  if(msg.type==='join'){
   const requested=String(msg.room||'').replace(/[^A-Z0-9]/g,'').slice(0,8);
   const room=requested||makeCode();
   if(!rooms.has(room))rooms.set(room,new Set());
   const members=rooms.get(room);
   if(members.size>=10){send(ws,{type:'error',message:'Room is full (10 players maximum)'});return}
   const id=Math.random().toString(36).slice(2,10);
   const color=['#65e0c0','#f2b35e','#82a9ef','#dc83a1','#b59be8'][members.size%5];
   clients.set(ws,{id,room,name:String(msg.name||'Player').replace(/[<>]/g,'').slice(0,16),x:0,y:0,z:0,yaw:0,driving:false,color});
   members.add(ws);
   send(ws,{type:'joined',id,room,count:members.size,players:roomPlayers(room)});
   broadcast(room,{type:'players',players:roomPlayers(room)},ws);
  }
  if(msg.type==='state'){
   const p=clients.get(ws);if(!p)return;
   const s=msg.state||{};
   p.x=Number.isFinite(s.x)?Math.max(-250,Math.min(250,s.x)):p.x;
   p.y=Number.isFinite(s.y)?Math.max(0,Math.min(30,s.y)):p.y;
   p.z=Number.isFinite(s.z)?Math.max(-250,Math.min(350,s.z)):p.z;
   p.yaw=Number.isFinite(s.yaw)?s.yaw:p.yaw;p.driving=!!s.driving;
   broadcast(p.room,{type:'state',player:{...p}},ws);
  }
 });
 ws.on('close',()=>{
  const p=clients.get(ws);if(!p)return;
  const members=rooms.get(p.room);if(members){members.delete(ws);broadcast(p.room,{type:'left',id:p.id,players:roomPlayers(p.room)});if(!members.size)rooms.delete(p.room)}
  clients.delete(ws);
 });
});
server.listen(PORT,'0.0.0.0',()=>console.log(`Coastline City server running at http://localhost:${PORT}`));
