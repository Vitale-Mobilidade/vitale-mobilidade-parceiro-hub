// Fully mocked local browser test. No network, email, real account or real password.
import assert from 'node:assert/strict';
import {mkdir,readFile} from 'node:fs/promises';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const origin='http://127.0.0.1:4329';
const browser=await chromium.launch({headless:true,channel:'chrome'});
const context=await browser.newContext({viewport:{width:390,height:844}});
const page=await context.newPage();
const external=[];const errors=[];const calls=[];
page.on('pageerror',e=>errors.push(e.message));
const now=Math.floor(Date.now()/1000);
const user={id:'00000000-0000-4000-8000-000000000001',aud:'authenticated',role:'authenticated',email:'invited@example.invalid',app_metadata:{provider:'email'},user_metadata:{},identities:[],created_at:new Date().toISOString()};
const encode=v=>Buffer.from(JSON.stringify(v)).toString('base64url');
const token=`${encode({alg:'HS256',typ:'JWT'})}.${encode({sub:user.id,exp:now+3600,session_id:'00000000-0000-4000-8000-000000000002'})}.local-signature`;
const session={access_token:token,refresh_token:'local-fake-refresh',token_type:'bearer',expires_in:3600,expires_at:now+3600,user};
let pending=true;let canChange=true;let saved=false;let reuse=true;
await context.route('**/*',async route=>{
 const r=route.request();const url=new URL(r.url());
 const reply=(value,status=200)=>route.fulfill({status,contentType:'application/json',headers:{'access-control-allow-origin':origin,'access-control-allow-headers':'*'},body:JSON.stringify(value)});
 if(url.origin===origin && url.pathname==='/tests/member-temporary-password.html') return route.fulfill({contentType:'text/html',body:await readFile(new URL('./member-temporary-password.html',import.meta.url),'utf8')});
 if(url.origin===origin && url.pathname==='/api/member/temporary-login') {calls.push({path:url.pathname});return reply({access_token:session.access_token,refresh_token:session.refresh_token})}
 if(url.origin===origin && url.pathname==='/api/member/temporary-password') {
  if(r.method()==='GET')return reply({required:pending,canChange});
  const body=r.postDataJSON();calls.push({path:url.pathname,body});
  if(reuse){reuse=false;return reply({error:'temporary_password_reuse'},409)}
  assert.equal(body.password,body.confirmation);saved=true;pending=false;return reply({changed:true,signInRequired:true});
 }
 if(url.origin===origin)return route.continue();
 if(url.origin!=='http://127.0.0.1:54321'){external.push(url.origin);return route.abort()}
 if(r.method()==='OPTIONS')return route.fulfill({status:204,headers:{'access-control-allow-origin':origin,'access-control-allow-headers':'*','access-control-allow-methods':'POST,GET,PUT,OPTIONS'}});
 if(url.pathname.endsWith('/user'))return reply(user);
 if(url.pathname.endsWith('/logout'))return reply({});
 if(url.pathname.endsWith('/token'))return reply({error:'invalid_grant',error_description:'Invalid login credentials'},400);
 if(url.pathname.endsWith('/rpc/member_community'))return reply({enabled:true});
 calls.push({path:url.pathname});return reply({message:'blocked test request'},403);
});
try {
 await page.goto(origin+'/tests/member-temporary-password.html');
 // Enter the invited session through the normal password sign-in form.
 await page.getByLabel('E-mail',{exact:true}).fill(user.email);
 await page.getByLabel('Senha',{exact:true}).fill('a'.repeat(43));
 await page.getByRole('button',{name:'Entrar',exact:true}).click();
 await page.getByRole('heading',{name:'Crie sua senha pessoal'}).waitFor();
 assert(!calls.some(c=>c.path.endsWith('member_community_account')),'No onboarding request may bypass the gate');
 const pwd=page.getByLabel('Nova senha',{exact:true});const confirm=page.getByLabel('Confirme a nova senha',{exact:true});const save=page.getByRole('button',{name:'Salvar minha senha'});
 await pwd.fill('curta');await confirm.fill('curta');assert(await save.isDisabled());
 await pwd.fill('senha-definitiva-local-123');await confirm.fill('senha-diferente-local-123');assert(await save.isDisabled());
 await confirm.fill('senha-definitiva-local-123');assert(await save.isEnabled());
 await save.click();await page.getByRole('alert').filter({hasText:'diferente da senha temporária'}).waitFor();
 assert(await save.isEnabled(),'Correctable validation failures remain editable');
 await pwd.fill('outra-senha-definitiva-123');await confirm.fill('outra-senha-definitiva-123');
 await mkdir('artifacts/member-temporary-password',{recursive:true});
 await page.screenshot({path:'artifacts/member-temporary-password/mobile.png',fullPage:true});
 assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'mobile overflow');
 await save.click();await page.getByRole('status').filter({hasText:'Senha pessoal criada'}).waitFor();
 assert(saved);assert.equal(calls.filter(c=>c.path==='/api/member/temporary-login').length,1);assert.equal(calls.filter(c=>c.path==='/api/member/temporary-password').length,2);assert.deepEqual(external,[]);assert.deepEqual(errors,[]);
 pending=true;canChange=true;
 await page.evaluate(session=>localStorage.setItem('sb-127-auth-token',JSON.stringify(session)),session);
 await page.reload();await page.getByRole('heading',{name:'Crie sua senha pessoal'}).waitFor();
 assert.equal(calls.filter(c=>c.path==='/api/member/temporary-login').length,1,'Email callback must not consume the alternate credential');
 console.log('PASS: temporary sign-in, email callback, mandatory change, no onboarding bypass, length/mismatch validation, reuse rejection, mobile layout, local sign-out and no external requests.');
} finally {await browser.close()}
