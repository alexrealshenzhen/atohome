'use strict';
const fs = require('node:fs');
const path = require('node:path');
const {build} = require('../../scripts/build-site.cjs');
const root = path.resolve(__dirname, '../..');
const source = path.join(root, 'artifacts/company-preview-source');
build({outDir:source});
const style = fs.readFileSync(path.join(__dirname, 'preview.css'), 'utf8');
for (const variant of ['editorial', 'minimal']) {
  const directory = path.join(__dirname, variant);
  fs.mkdirSync(directory, {recursive:true});
  for (const page of ['about', 'contact']) for (const language of ['en','es']) {
    const prefix = language === 'es' ? 'es/' : '';
    let html = fs.readFileSync(path.join(source, prefix + page + '/index.html'), 'utf8');
    // The preview keeps existing text and shell, without running live form code.
    html = html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')
      .replace('</head>', '<meta name="robots" content="noindex"><style>' + style + '</style></head>')
      .replace('class="company-document"', `class="company-document preview-${variant} preview-${page}"`)
      .replace(/(src|href|poster)="\/(assets\/[^"?#]+|[^"/]+\.(?:css|js))"/g, '$1="../../../$2"');
    html = html.replace(/(<article class="company-page page-width"><h1>[\s\S]*?<\/h1>)([\s\S]*?)(<\/article>)/, '$1<div class="company-original-copy">$2</div>$3');
    html = html.replace(/href="\/(es\/)?(about|contact)\/"/g, (_, es, kind) => `href="${kind}${es ? '-es' : ''}.html"`);
    html = html.replace('</body>', `<script>
document.querySelectorAll('form').forEach(form=>form.addEventListener('submit',event=>event.preventDefault()));
document.querySelectorAll('[data-language]').forEach(select=>select.addEventListener('change',()=>location.assign('${page}'+(select.value==='es'?'-es':'')+'.html')));
document.querySelectorAll('a[href="#inquiry"]').forEach(link=>link.addEventListener('click',()=>document.querySelector('#inquiry')?.scrollIntoView()));
</script></body>`);
    fs.writeFileSync(path.join(directory, page + (language === 'es' ? '-es' : '') + '.html'), html);
  }
}
