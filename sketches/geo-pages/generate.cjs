const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.resolve(__dirname,'../..'),context={window:{}};
for(const file of ['site.config.js','locales/en.js','locales/es.js'])vm.runInNewContext(fs.readFileSync(path.join(root,file),'utf8'),context);
const config=context.window.SITE_CONFIG,locales=context.window.SITE_LOCALES;
const data={categories:config.categoryIds.map(id=>({id,en:locales.en.categories[id],es:locales.es.categories[id]})),products:config.products.map(item=>({id:item.id,category:item.category,image:config.media[item.image],en:locales.en.productText[item.id],es:locales.es.productText[item.id]})),hero:config.media.airHero};
const template=fs.readFileSync(path.join(__dirname,'template.html'),'utf8');
for(const variant of ['top-navigation','side-navigation']){
 const target=path.join(__dirname,variant);fs.mkdirSync(target,{recursive:true});
 fs.writeFileSync(path.join(target,'index.html'),template.replaceAll('__VARIANT__',variant).replace('__DATA__',JSON.stringify(data).replaceAll('<','\\u003c')));
}
