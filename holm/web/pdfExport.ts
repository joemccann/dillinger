// This module and its embedded fonts are loaded only for a direct PDF download.
import pdfMake from 'pdfmake/build/pdfmake';
import fonts from 'pdfmake/build/vfs_fonts';
import type { Content, ContentText, Style, TableCell } from 'pdfmake/interfaces';

pdfMake.addVirtualFileSystem(fonts);
const blockTags = new Set('address article aside blockquote div dl dt dd figure figcaption h1 h2 h3 h4 h5 h6 hr li ol p pre section table ul'.split(' '));

// Accept only inline raster data. Never pass user URLs, SVG or arbitrary PDF
// definitions to the renderer. Normalizing through canvas also supports WebP/GIF.
async function raster(el:Element):Promise<Content> {
  const src=el.getAttribute('src') ?? '', alt=el.getAttribute('alt') || 'Image';
  const fallback={text:`[${alt}]`,italics:true};
  if (!/^data:image\/(png|jpeg|gif|webp);base64,/i.test(src) || src.length>7*1024*1024) return fallback;
  try {
    const img=new Image(); img.src=src; await img.decode();
    const w=img.naturalWidth,h=img.naturalHeight;
    if (!w || !h || w*h>32_000_000) return fallback;
    const scale=Math.min(1,1200/w,1600/h), canvas=document.createElement('canvas');
    canvas.width=Math.max(1,Math.round(w*scale));canvas.height=Math.max(1,Math.round(h*scale));
    const ctx=canvas.getContext('2d');if(!ctx)return fallback;
    ctx.drawImage(img,0,0,canvas.width,canvas.height);
    return {image:canvas.toDataURL('image/png'),fit:[Math.min(480,w*.75),Math.min(690,h*.75)],margin:[0,4,0,6]};
  } catch { return fallback; }
}

async function flow(parent:Element):Promise<Content[]> {
  const blocks:Content[]=[]; let runs:ContentText[]=[];
  function flush(){if(runs.some(r=>String(r.text).trim())) blocks.push({text:runs,margin:[0,0,0,5]}); runs=[];}
  async function visit(n:Node,style:Style={},link?:string):Promise<void> {
    const text=(s:string)=>runs.push({text:s,...style,...(link?{link}: {})});
    if(n.nodeType===Node.TEXT_NODE){text((n.nodeValue ?? '').replace(/\s+/g,' '));return;}
    if(!(n instanceof Element))return;
    const tag=n.localName.toLowerCase();
    if(['script','style','noscript','svg'].includes(tag))return;
    if(tag==='br'){text('\n');return;}
    // DOMPurify can unwrap KaTeX's annotation, leaving its TeX as a text
    // node beside the MathML presentation tree. Prefer that source once.
    if(tag==='math'){
      const semantics=n.querySelector('semantics') ?? n;
      const source=Array.from(semantics.childNodes).filter(c=>c.nodeType===Node.TEXT_NODE).map(c=>c.textContent).join('').trim();
      text(n.querySelector('annotation')?.textContent || source || n.querySelector('mrow')?.textContent || n.textContent || '');return;
    }
    if(tag==='img'){flush();blocks.push(await raster(n));return;}
    if(blockTags.has(tag)){
      flush();
      if(tag==='pre'){blocks.push({text:n.textContent || ' ',fontSize:9,background:'#f0f2f3',wordBreak:'break-all',margin:[0,4,0,8]});return;}
      if(tag==='hr'){blocks.push({canvas:[{type:'line',x1:0,y1:0,x2:480,y2:0,lineWidth:0.5,lineColor:'#aab2b5'}],margin:[0,6,0,8]});return;}
      if(tag==='table'){
        const body:TableCell[][]=[];
        for(const row of Array.from((n as HTMLTableElement).rows)){
          const cells:TableCell[]=[];
          for(const cell of Array.from(row.cells)) cells.push({stack:await flow(cell),bold:cell.localName==='th'});
          if(cells.length)body.push(cells);
        }
        if(body.length){const columns=body.reduce((m,r)=>Math.max(m,r.length),0);for(const r of body)while(r.length<columns)r.push('');
          blocks.push({table:{headerRows:n.querySelector('thead')?1:0,widths:Array(columns).fill('*'),body},layout:'lightHorizontalLines',margin:[0,4,0,8]});}
        return;
      }
      if(tag==='ol'||tag==='ul'){
        const items:Content[]=[];for(const item of Array.from(n.children))if(item.localName==='li')items.push({stack:await flow(item)});
        if(items.length)blocks.push(tag==='ul'?{ul:items}:{ol:items,start:Number(n.getAttribute('start') ?? 1)||1});return;
      }
      const stack=await flow(n);
      if(/^h[1-6]$/.test(tag))blocks.push({stack,bold:true,fontSize:[22,18,15,13,12,11][Number(tag[1])-1],margin:[0,8,0,2]});
      else if(tag==='blockquote')blocks.push({stack,italics:true,color:'#425457',margin:[12,2,0,4]});
      else blocks.push(...stack);
      return;
    }
    const next={...style};
    if(tag==='strong'||tag==='b')next.bold=true;
    if(tag==='em'||tag==='i')next.italics=true;
    if(tag==='del'||tag==='s')next.decoration='lineThrough';
    if(tag==='code')next.background='#f0f2f3';
    if(tag==='a'){const href=n.getAttribute('href') ?? '';if(/^(https?:\/\/|mailto:)/i.test(href)){link=href;next.decoration='underline';}}
    for(const child of Array.from(n.childNodes))await visit(child,next,link);
  }
  for(const node of Array.from(parent.childNodes))await visit(node);
  flush();return blocks;
}

export async function pdfBlob(doc:Document,title:string):Promise<Blob>{
  return pdfMake.createPdf({info:{title},pageSize:'A4',pageMargins:[56,56,56,56],defaultStyle:{font:'Roboto',fontSize:11,lineHeight:1.2},content:await flow(doc.body)}).getBlob();
}
