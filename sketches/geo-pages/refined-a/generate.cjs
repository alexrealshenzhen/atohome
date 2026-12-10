const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.resolve(__dirname,'../../..'),context={window:{}};
for(const file of ['site.config.js','locales/en.js','locales/es.js'])vm.runInNewContext(fs.readFileSync(path.join(root,file),'utf8'),context);
const config=context.window.SITE_CONFIG,locales=context.window.SITE_LOCALES;
const data={categories:config.categoryIds.map(id=>({id,en:locales.en.categories[id],es:locales.es.categories[id]})),products:config.products.map(item=>({id:item.id,category:item.category,image:config.media[item.image],en:locales.en.productText[item.id],es:locales.es.productText[item.id]})),hero:config.media.airHero,policies:Object.fromEntries(['en','es'].map(lang=>[lang,Object.fromEntries(['privacy','terms'].map(key=>[key,locales[lang].info[key]]))]))};
const write=(name,text)=>fs.writeFileSync(path.join(__dirname,name),text);
write('data.js','window.FLOW_DATA='+JSON.stringify(data).replaceAll('<','\\u003c')+';\n');
let template=fs.readFileSync(path.join(__dirname,'../template.html'),'utf8').replaceAll('__VARIANT__','top-navigation').replace('__DATA__',JSON.stringify(data).replaceAll('<','\\u003c'));
template=template.replace('<title>atohome · Category and 404 design review</title>','<title>atohome · A refined flow preview</title>');
template=template.replace('</head>','<link rel="stylesheet" href="flow.css"></head>');
template=template.replace(/<footer class="footer">[\s\S]*?<\/footer>/,'<div id="flow-footer"></div>');
template=template.replace(/<aside class="review" id="review"><\/aside>/,'');
template=template.replace(/<section class="contact-band">[\s\S]*?<\/section>/,'');
template=template.replace("  const other=variant==='top-navigation'", "  const other=variant==='top-navigation'");
template=template.replace(/ const other=variant==='top-navigation'[\s\S]*?(?=\n\})/,' window.updateFlowFooter?.();');
template=template.replace(/href="\?category=/g,'href="collection.html?category=');
template=template.replace(/href="\.\.\/\.\.\/\.\.\/_site\//g,'href="home.html');
template=template.replace('href="home.htmles/"','href="home-es.html"').replace('href="home.htmlcontact/"','href="home.html#inquiry"').replace('href="home.htmlabout/"','href="home.html#manufacturing"');
template=template.replace("href=\"home.html'+(language==='es'?'es/':'')+'products/'+p.id+'/", "href=\"product.html?id='+p.id+'&lang='+language+'&from='+category+'");
template=template.replace(/\$\('#products'\)\.onclick=e=>\{[\s\S]*?\nrender\(\);/, 'render();');
template=template.replace('</body>','<script src="data.js"></script><script src="flow.js"></script></body>');
write('collection.html',template);
write('404.html',template.replace("params.get('page')==='404'","true").replace('<body','<body class="flow-error-page"'));

// Keep the built homepage footer intact; only preview navigation changes.
for(const language of ['en','es']){
 let html=fs.readFileSync(path.join(root,'_site',language==='es'?'es/index.html':'index.html'),'utf8');
 html=html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'');
 const originalFooter=html.match(/<footer\b[\s\S]*?<\/footer>/)[0];
 html=html.replace(originalFooter,'<!-- original-home-footer -->');
 html=html.replace(/<button\b([^>]*\bdata-shop="([^"]+)"[^>]*)>([\s\S]*?)<\/button>/g,(_,attrs,category,content)=>'<a '+attrs+' href="collection.html?category='+category+'&lang='+language+'">'+content+'</a>');
 html=html.replace(/href="\/(?:es\/)?products\/([^/]+)\/"/g,(_,id)=>'href="product.html?id='+id+'&lang='+language+'&from=all"');
 html=html.replace(/href="\/(?:es\/)?(?:about|contact)\/"/g,'href="#inquiry"').replace(/href="\/(?:es\/)?stories\/"/g,'href="#brand-journal"');
 html=html.replace('</head>','<meta name="robots" content="noindex"><link rel="stylesheet" href="flow.css"></head>');
 html=html.replace('</body>','<script src="data.js"></script><script src="flow.js"></script></body>');
 html=html.replace('<!-- original-home-footer -->',originalFooter);
 write(language==='es'?'home-es.html':'home.html',html);
}
const productLoader=`<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>atohome · Product flow preview</title></head><body><p style="padding:40px;font-family:sans-serif">Loading product preview…</p><script>
(async()=>{
 const q=new URLSearchParams(location.search),id=q.get('id')||'jh06-pro',lang=q.get('lang')==='es'?'es':'en';
 if(!/^[a-z0-9-]+$/.test(id))throw Error('Invalid product');
 const response=await fetch('/_site/'+(lang==='es'?'es/':'')+'products/'+id+'/');
 if(!response.ok)throw Error('Product preview is unavailable');
 let html=await response.text();
 html=html.replace(/<script\\b[^>]*>[\\s\\S]*?<\\/script>/gi,'');
 const doc=new DOMParser().parseFromString(html,'text/html');
 const footerSlot=doc.createElement('div');footerSlot.id='flow-footer';
 doc.querySelector('footer.footer').replaceWith(footerSlot);
 doc.querySelectorAll('.pd-footer').forEach(footer=>footer.remove());
 html='<!doctype html>'+doc.documentElement.outerHTML;
 html=html.replace('</head>','<base href="/sketches/geo-pages/refined-a/"><meta name="robots" content="noindex"><link rel="stylesheet" href="flow.css"></head>');
 html=html.replace('</body>','<script src="data.js"><'+'/script><script src="flow.js"><'+'/script></body>');
 document.open();document.write(html);document.close();
})().catch(error=>document.body.textContent=error.message);
<`+`/script></body></html>`;
write('product.html',productLoader);
