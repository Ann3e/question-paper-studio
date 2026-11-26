import {assets} from './site-assets.mjs';

const maxBytes = 2_000_000;
const timeout = () => AbortSignal.timeout(7000);
async function boundedText(response) {
  if (!response.ok || !response.body) throw Error('The source did not return readable content (HTTP '+response.status+').');
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let size = 0, text = '';
  try {
    while (true) {
      const {value,done} = await reader.read();
      if (done) return text + decoder.decode();
      size += value.length;
      if (size > maxBytes) throw Error('This source is too large. Import a shorter excerpt.');
      text += decoder.decode(value,{stream:true});
    }
  } finally { await reader.cancel(); }
}
function publicHost(url, siteHost) {
  if (url.protocol !== 'https:' || url.username || url.password || url.port || url.hostname === siteHost ||
      !/^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/i.test(url.hostname) ||
      /\.(?:local|localhost|internal|test|invalid|onion|example)$/.test(url.hostname)) {
    throw Error('Enter a public HTTPS link.');
  }
}
function publicAddress(value) {
  const parts = value.split('.').map(Number);
  if (parts.length !== 4 || parts.some(part=>!Number.isInteger(part)||part<0||part>255)) return false;
  const [a,b,c] = parts;
  return !(a===0 || a===10 || a===127 || a>=224 || (a===100&&b>=64&&b<=127) ||
    (a===169&&b===254) || (a===172&&b>=16&&b<=31) || (a===192&&[0,168].includes(b)) ||
    (a===192&&b===88&&c===99) || (a===198&&[18,19].includes(b)) ||
    (a===198&&b===51&&c===100) || (a===203&&b===0&&c===113));
}
async function checkDns(host) {
  const reply=await fetch('https://cloudflare-dns.com/dns-query?type=A&name='+encodeURIComponent(host),
    {headers:{accept:'application/dns-json'},signal:timeout(),redirect:'manual'});
  const data=JSON.parse(await boundedText(reply));
  const addresses=(data.Answer||[]).filter(record=>record.type===1).map(record=>record.data);
  if (!addresses.length || !addresses.every(publicAddress)) throw Error('The link must resolve to a public website.');
}
async function fetchPage(url,siteHost) {
  for (let hop=0;hop<4;hop++) {
    publicHost(url,siteHost);
    await checkDns(url.hostname);
    const response=await fetch(url,{signal:timeout(),redirect:'manual',headers:{accept:'text/html,text/plain,text/csv,application/json'}});
    if ([301,302,303,307,308].includes(response.status)) {
      const location=response.headers.get('location');
      await response.body?.cancel();
      if (!location) break;
      url=new URL(location,url);
      continue;
    }
    const type=response.headers.get('content-type')||'';
    if (!/^(?:text\/|application\/(?:json|xhtml\+xml))/.test(type)) {
      await response.body?.cancel();
      throw Error('Use the file upload for PDFs or other documents.');
    }
    return {body:await boundedText(response),html:/html/.test(type)};
  }
  throw Error('The link redirected too many times.');
}
async function wikipediaArticle(url) {
  if (!/^[a-z-]+\.wikipedia\.org$/.test(url.hostname) || !url.pathname.startsWith('/wiki/')) return null;
  const endpoint=new URL('/w/api.php',url.origin);
  endpoint.search=new URLSearchParams({action:'query',prop:'extracts',explaintext:'1',redirects:'1',
    format:'json',formatversion:'2',titles:decodeURIComponent(url.pathname.slice(6))}).toString();
  const response=await fetch(endpoint,{signal:timeout(),redirect:'manual',headers:{
    accept:'application/json','User-Agent':'QuestionPaperStudio/1.0 (https://question-paper-studio.ingeniouspond8.chatgpt.site)'
  }});
  const data=JSON.parse(await boundedText(response));
  const article=data.query?.pages?.[0];
  if (!article?.extract?.trim()) throw Error('Wikipedia returned no article text.');
  return {body:article.extract,title:article.title,html:false};
}
function youtubeId(url) {
  if (url.hostname==='youtu.be') return url.pathname.split('/')[1];
  if (!['youtube.com','www.youtube.com','m.youtube.com'].includes(url.hostname)) return undefined;
  return url.searchParams.get('v') || /^\/(?:shorts|live|embed)\/([^/]+)/.exec(url.pathname)?.[1];
}
async function captions(id) {
  const html=await boundedText(await fetch('https://www.youtube.com/watch?v='+id,{signal:timeout(),redirect:'manual'}));
  const lists=[...html.matchAll(/"captionTracks":\s*(\[.*?\])/g)];
  for (const match of lists) {
    let tracks;
    try {tracks=JSON.parse(match[1]);} catch {continue;}
    const track=tracks.find(item=>item.languageCode?.startsWith('en'))||tracks[0];
    if (!track?.baseUrl) continue;
    const url=new URL(track.baseUrl);
    if (url.origin!=='https://www.youtube.com'||url.pathname!=='/api/timedtext') continue;
    url.searchParams.set('fmt','json3');
    const raw=await boundedText(await fetch(url,{signal:timeout(),redirect:'manual'}));
    if (!raw) continue;
    const text=(JSON.parse(raw).events||[]).map(event=>event.segs?.map(part=>part.utf8).join('')||'').join(' ').trim();
    if (text) return {body:text,html:false};
  }
  throw Error('No readable public captions were returned.');
}
export default {async fetch(request) {
  const here=new URL(request.url);
  if (here.pathname==='/api/source' && request.method==='POST') {
    try {
      if (request.headers.get('origin')!==here.origin) return new Response(null,{status:403});
      const {url}=JSON.parse(await boundedText(new Response(request.body)));
      const target=new URL(url);
      publicHost(target,here.hostname);
      const id=youtubeId(target);
      if (id!==undefined) {
        if (!/^[A-Za-z0-9_-]{11}$/.test(id)) throw Error('Enter an individual YouTube video link.');
        try {return Response.json(await captions(id));}
        catch {throw Error('YouTube captions were unavailable. Paste the transcript or upload an SRT or VTT file.');}
      }
      if (/^[a-z-]+\.wikipedia\.org$/.test(target.hostname) && target.pathname.startsWith('/wiki/')) {
        try {return Response.json(await wikipediaArticle(target));} catch {
          return Response.json(await fetchPage(target,here.hostname));
        }
      }
      return Response.json(await fetchPage(target,here.hostname));
    } catch (error) {
      return Response.json({error:error.message||'Could not read this source.'},{status:422});
    }
  }
  const asset=assets[here.pathname];
  return asset ? new Response(asset.body,{headers:{'content-type':asset.type,'x-content-type-options':'nosniff'}}) : new Response('Not found',{status:404});
}};
