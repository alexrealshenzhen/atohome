const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.resolve(__dirname,'../..'),context={window:{}};
for(const file of ['site.config.js','locales/en.js'])vm.runInNewContext(fs.readFileSync(path.join(root,file),'utf8'),context);
const config=context.window.SITE_CONFIG,locale=context.window.SITE_LOCALES.en;
const data={categories:config.categoryIds.map(id=>({id,name:locale.categories[id]})),products:config.products.map(item=>({id:item.id,category:item.category,image:config.media[item.image],name:locale.productText[item.id].name,summary:locale.productText[item.id].summary})),covers:['categoryAir','categoryPetAir','categoryCarAir','categoryHairDryer','categoryFilter'].map(key=>config.media[key]),hero:config.media.airHero};
const template=fs.readFileSync(path.join(__dirname,'template.html'),'utf8');
for(const variant of ['integrated','expandable']){
 const target=path.join(__dirname,variant);fs.mkdirSync(target,{recursive:true});
 fs.writeFileSync(path.join(target,'index.html'),template.replaceAll('__VARIANT__',variant).replace('__DATA__',JSON.stringify(data).replaceAll('<','\\u003c')));
}
