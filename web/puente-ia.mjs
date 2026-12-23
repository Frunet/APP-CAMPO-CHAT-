// Acceso de la web publicada a inferencia local. Nunca se reenvían cabeceras,
// credenciales, URL arbitrarias ni las operaciones de gestión de Ollama.
import {createServer} from "node:http";
const origen="https://frunet.github.io";
const motor="http://127.0.0.1:11543/api/";
const permitidos=new Set(["qwen3:4b","qwen3.5:4b"]);
let ocupado=false;
const server=createServer(async(req,res)=>{
  function fin(status,data){
    res.writeHead(status,{"Content-Type":"application/json","Cache-Control":"no-store"});
    res.end(JSON.stringify(data));
  }
  if(req.headers.host!=="127.0.0.1:11544"||req.headers.origin!==origen)
    return fin(403,{error:"Origen no permitido"});
  const method={"/api/tags":"GET","/api/show":"POST","/api/chat":"POST"}[req.url];
  if(!method)return fin(404,{error:"Ruta no disponible"});
  res.setHeader("Access-Control-Allow-Origin",origen);
  res.setHeader("Access-Control-Allow-Methods",method);
  res.setHeader("Access-Control-Allow-Headers","Content-Type");
  res.setHeader("Access-Control-Allow-Private-Network","true");
  if(req.method==="OPTIONS")return fin(204);
  if(req.method!==method)return fin(405,{error:"Método no permitido"});
  const controller=new AbortController();
  res.on("close",()=>controller.abort());
  const signal=AbortSignal.any([controller.signal,AbortSignal.timeout(118000)]);
  async function local(path,body){
    const r=await fetch(motor+path,{method:body?"POST":"GET",redirect:"error",signal,
      headers:{"Content-Type":"application/json"},body:body?JSON.stringify(body):undefined});
    if(!r.ok)throw Error("Ollama no disponible");
    return r.json();
  }
  let reserva=false;
  try {
    if(method==="GET"){
      const {models}=await local("tags");
      return fin(200,{models:models.filter(m=>permitidos.has(m.name)&&!m.remote_host).map(({name,size})=>({name,size}))});
    }
    if(req.headers["content-type"]!=="application/json")return fin(415,{error:"Se necesita JSON"});
    let bytes=0;
    const chunks=[];
    for await(const chunk of req){
      bytes+=chunk.length;
      if(bytes>5000000)return fin(413,{error:"Foto demasiado grande"});
      chunks.push(chunk);
    }
    const {model,messages,format}=JSON.parse(Buffer.concat(chunks).toString());
    if(!permitidos.has(model))return fin(400,{error:"Modelo no disponible en el piloto"});
    const info=await local("show",{model});
    if(info.remote_host||info.remote_model)return fin(403,{error:"Solo modelos locales"});
    if(req.url==="/api/show")return fin(200,{capabilities:info.capabilities});
    const {content,images}=messages?.[0]||{};
    if(typeof content!=="string"||content.length>6000||format?.type!=="object"||JSON.stringify(format).length>6000||
      (images && (!info.capabilities.includes("vision")||!Array.isArray(images)||images.length!==1||typeof images[0]!=="string")))
      return fin(400,{error:"Formato de consulta no válido"});
    if(ocupado)return fin(429,{error:"El asistente está ocupado. Espera a que termine."});
    ocupado=reserva=true;
    const salida=await local("chat",{model,format,stream:false,think:false,keep_alive:"90s",
      messages:[{role:"user",content,...(images?{images}:{})}],
      options:{num_ctx:4096,num_thread:3,num_predict:images?340:130,temperature:0}});
    fin(200,{message:{content:salida.message.content}});
  }catch{
    if(!res.destroyed)fin(502,{error:"No se pudo completar la consulta. Comprueba el motor local de Frunet."});
  }finally{if(reserva)ocupado=false;}
});
server.listen(11544,"127.0.0.1");

