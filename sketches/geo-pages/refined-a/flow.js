'use strict';
(()=>{
 const params=new URLSearchParams(location.search),file=location.pathname.split('/').pop(),isHome=/^home(?:-es)?\.html$/.test(file),isProduct=file==='product.html';
 const data=window.FLOW_DATA,es=()=>document.documentElement.lang==='es',home=()=>es()?'home-es.html':'home.html';
 const esc=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
 const collection=id=>'collection.html?category='+encodeURIComponent(id||'all')+'&lang='+(es()?'es':'en');
 const detail=(id,from='all')=>'product.html?id='+encodeURIComponent(id)+'&lang='+(es()?'es':'en')+'&from='+encodeURIComponent(from);
 const policy=data.policies;
 let timer;
 function toast(text){let el=document.querySelector('.flow-preview-toast');if(!el){el=document.createElement('div');el.className='flow-preview-toast';el.setAttribute('role','status');document.body.append(el)}el.textContent=text;el.hidden=false;clearTimeout(timer);timer=setTimeout(()=>el.hidden=true,3400)}
 function links(){
  document.querySelectorAll('[data-shop]').forEach(el=>{
   if(el.tagName!=='A'){
    const link=document.createElement('a');for(const attr of el.attributes)link.setAttribute(attr.name,attr.value);link.innerHTML=el.innerHTML;el.replaceWith(link);el=link;
   }
   el.href=collection(el.dataset.shop);
  });
  document.querySelectorAll('a[href]').forEach(el=>{
   const url=new URL(el.href,location.href),match=url.pathname.match(/\/(?:es\/)?products\/([^/]+)\/$/);
   if(match)el.href=detail(match[1],params.get('from')||'all');
   if(/\/about\/$/.test(url.pathname))el.href=home()+'#manufacturing';
   if(/\/contact\/$/.test(url.pathname))el.href=home()+'#inquiry';
   if(/\/stories\/$/.test(url.pathname))el.href=home()+'#brand-journal';
  });
  document.querySelectorAll('.logo,.footer-brand>a,[data-config-aria-label="ui.shared.homeLabel"]').forEach(el=>{if(el.tagName==='A')el.href=home()});
  document.querySelectorAll('.logo img').forEach(el=>el.src=el.closest('.site-header')?'/assets/atohome-logo-light.svg':'/assets/atohome-logo.svg');
  document.querySelectorAll('.desktop-nav a[href="#factory-gallery"],.site-nav a[href*="#factory-gallery"]').forEach(el=>el.href=home()+'#factory-gallery');
  document.querySelectorAll('[data-pd-collection]').forEach(el=>{
   const link=document.createElement('a');link.className=el.className;link.href=collection(el.dataset.pdCollection);link.innerHTML=el.innerHTML;el.replaceWith(link);
  });
  document.querySelectorAll('[data-pd-quote]').forEach(el=>{
   if(el.tagName==='A')el.href=home()+'#inquiry';
  });
 }
 function footer(){
  const lang=es()?'es':'en',l=es(),target=document.querySelector('#flow-footer');if(!target)return;
  const products=l?'Productos':'Products',inquiry=l?'Enviar una consulta':'Send an enquiry';
   target.innerHTML=`<footer class="flow-footer flow-footer--compact"><div class="flow-width">
    <div class="flow-compact-grid">
     <div class="flow-compact-brand"><a href="${home()}" aria-label="atohome home"><img src="/assets/atohome-logo-light.svg" alt="atohome" width="143" height="39"></a></div>
     <nav class="flow-compact-products" aria-label="${products}">${data.categories.map(c=>`<a href="${collection(c.id)}">${esc(c[lang])}</a>`).join('')}</nav>
     <div class="flow-compact-contact"><a class="flow-footer-email" href="mailto:info.atohome@gmail.com">info.atohome@gmail.com</a><a class="flow-footer-contact-link" href="${home()}#inquiry">${inquiry} ↗</a></div>
    </div>
    <div class="flow-footer-bottom"><span>Copyright © 2026 Atohome.</span><nav><a href="#privacy" data-flow-policy="privacy">${l?'Privacidad':'Privacy policy'}</a><a href="#terms" data-flow-policy="terms">${l?'Condiciones':'Terms of use'}</a><span class="flow-footer-lang"><a href="#english" data-flow-language="en" ${!l?'aria-current="page"':''}>English</a> / <a href="#espanol" data-flow-language="es" ${l?'aria-current="page"':''}>Español</a></span></nav></div>
   </div></footer>`;
 }
 window.updateFlowFooter=()=>{footer();links()};
 footer();links();
 document.querySelector('.review')?.remove();
 const review=document.createElement('aside');review.className='flow-review';review.setAttribute('aria-label','设计评审导航');review.innerHTML='<span>A · 修订稿</span><a href="'+home()+'" '+(isHome?'aria-current="page"':'')+'>首页</a><a href="'+collection('air')+'" '+(file==='collection.html'?'aria-current="page"':'')+'>分类</a><a href="'+detail('jh06-pro','air')+'" '+(isProduct?'aria-current="page"':'')+'>详情</a><a href="404.html?page=404&lang='+(es()?'es':'en')+'" '+(file==='404.html'?'aria-current="page"':'')+'>404</a>';document.body.append(review);
 if(isProduct){
  const productPage=document.querySelector('#product-page'),footerSlot=document.querySelector('#flow-footer');
  if(productPage&&footerSlot)productPage.after(footerSlot);
  document.querySelectorAll('[data-pd-back],[data-pd-home]').forEach(el=>el.addEventListener('click',event=>{event.preventDefault();location.href=el.hasAttribute('data-pd-home')?home():collection(params.get('from')||'air')}));
 }
 document.querySelectorAll('form').forEach(form=>form.addEventListener('submit',event=>{event.preventDefault();toast('设计预览：表单未发送，不会产生真实询盘或订阅。')}));
 document.addEventListener('click',event=>{
  const policyLink=event.target.closest('[data-flow-policy]');
  if(policyLink){event.preventDefault();let dialog=document.querySelector('.flow-footer-policy');if(!dialog){dialog=document.createElement('dialog');dialog.className='flow-footer-policy';document.body.append(dialog)}const content=policy[es()?'es':'en'][policyLink.dataset.flowPolicy],format=value=>value.replaceAll('{brand}','atohome').replaceAll('{contactEmail}','info.atohome@gmail.com');dialog.innerHTML='<button aria-label="Close">×</button><h2>'+esc(format(content.title))+'</h2><p>'+esc(format(content.copy))+'</p>';dialog.querySelector('button').onclick=()=>dialog.close();dialog.showModal();return}
  const language=event.target.closest('[data-flow-language]');
  if(language){event.preventDefault();const lang=language.dataset.flowLanguage;if(isHome){location.href=lang==='es'?'home-es.html':'home.html';return}if(isProduct){const url=new URL(location.href);url.searchParams.set('lang',lang);location.href=url.href;return}document.querySelector('#language')?.click();return}
  const menuButton=event.target.closest('#mobile-menu-toggle');if(menuButton){const menu=document.querySelector('#mobile-menu');if(menu){menu.hidden=!menu.hidden;menuButton.setAttribute('aria-expanded',String(!menu.hidden))}}
  const info=event.target.closest('[data-info]');if(info){event.preventDefault();toast('设计预览：此入口沿用现有站点功能。')}
 });
 const langSelect=document.querySelector('#language-select');if(langSelect)langSelect.addEventListener('change',()=>location.href=langSelect.value==='es'?'home-es.html':'home.html');
 if(isHome&&location.hash){requestAnimationFrame(()=>document.querySelector(location.hash)?.scrollIntoView())}
 window.__flowReady=true;
})();
