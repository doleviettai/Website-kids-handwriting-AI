import { expect,test } from '@playwright/test'
import { randomUUID } from 'node:crypto'
import { spawnSync } from 'node:child_process'
import process from 'node:process'
import { settings,syntheticFamilyCleanupSql } from './local-settings'

type Choice={id:string;label:string;quantity:number|null;audioText?:string|null}
type Question={type:string;quantity:number|null;numbers:(number|null)[];choices:Choice[];leftItems:Choice[];rightItems:Choice[];parts:string[];maskedText:string|null;audioText:string|null;readingItem?:{id:string;text:string};memoryCards:{id:string;faceUp:boolean;matched:boolean;label:string|null;audioText:string|null}[]}
type Session={id:string;answered:number;correct:number;completed:boolean;question:Question|null;stars:number}
const email='e2e-'+randomUUID()+'@example.test'
let token='',studentId=0
const headers=()=>({Authorization:'Bearer '+token})

test.beforeAll(async({request})=>{
 const registered=await request.post('/api/auth/register',{data:{email,password:'Learning-'+randomUUID(),fullName:'Gia đình kiểm thử vương quốc số'}})
 expect(registered.status()).toBe(201);token=(await registered.json()).accessToken
 const student=await request.post('/api/students',{headers:headers(),data:{nickname:'Bé khám phá số',birthYear:2020,gradeLevel:'LOP_1'}})
 expect(student.status()).toBe(201);studentId=(await student.json()).id
})
test.beforeEach(async({page})=>{await page.addInitScript((value)=>{sessionStorage.setItem('netxinh.access-token.v2',value)},token)})
test.afterAll(()=>{
 const r=spawnSync(process.env.MYSQL_CLI||'mysql',['--host='+settings['db.host'],'--port='+settings['db.port'],'--user='+settings['db.username'],'--database='+settings['db.name'],'--execute',syntheticFamilyCleanupSql(email)],{encoding:'utf8',env:{...process.env,MYSQL_PWD:settings['db.password']},windowsHide:true})
 expect(r.status,'Only learning UUID fixture family is removed').toBe(0)
})

test('number kingdom has age-based catalogs, genuine writing and responsive parent settings',async({page,request})=>{
 test.setTimeout(180000)
 await page.goto('/vuong-quoc-so');await expect(page.getByTestId('numbers-home')).toBeVisible()
 await page.goto('/vuong-quoc-so/so');await expect(page.getByTestId('number-card')).toHaveCount(11)
 await page.goto('/vuong-quoc-so/ba-me')
  await page.getByLabel('Nhóm tuổi').selectOption('6-7');await page.getByRole('combobox',{name:/^Mức độ/}).selectOption('3');await page.getByLabel('Thời lượng một ngày').selectOption('10')
 await page.getByRole('button',{name:'Lưu lộ trình của bé',exact:true}).click();await expect(page.getByRole('status')).toContainText('Đã lưu lộ trình')
 await page.reload();await expect(page.getByLabel('Nhóm tuổi')).toHaveValue('6-7')
 const catalog=await(await request.get('/api/learning/numbers?ageBand=6-7',{headers:headers()})).json();expect(catalog.items).toHaveLength(101)
 expect(catalog.items[21].spokenText).toBe('hai mươi mốt');expect(catalog.items[25].spokenText).toBe('hai mươi lăm')
 const routes=['/vuong-quoc-so','/vuong-quoc-so/so','/vuong-quoc-so/so/100','/vuong-quoc-so/hanh-trinh','/vuong-quoc-so/ba-me']
 for(const width of [1440,768,390,360])for(const [index,route]of routes.entries()){
  await page.setViewportSize({width,height:960});await page.goto(route);await expect(page.getByTestId('numbers-module')).toBeVisible()
  await expect(page.locator('.numbers-module .request-loading')).toHaveCount(0)
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),route+' width'+width).toBeTruthy()
  if(width===1440||width===390)await page.screenshot({path:'test-results/numbers-'+width+'-'+index+'.png',fullPage:true,animations:'disabled'})
 }
 await page.setViewportSize({width:1440,height:960});await page.goto('/vuong-quoc-so/so/1')
 const canvas=page.locator('.numbers-module canvas');await canvas.scrollIntoViewIfNeeded();const box=(await canvas.boundingBox())!
 await page.mouse.move(box.x+box.width*.5,box.y+box.height*.25);await page.mouse.down();await page.mouse.move(box.x+box.width*.5,box.y+box.height*.75,{steps:15});await page.mouse.up()
 const button=page.getByTestId('number-writing-send');await expect(button).toBeEnabled({timeout:15000})
 const response=page.waitForResponse(r=>r.url().endsWith('/api/submissions')&&r.request().method()==='POST',{timeout:110000});await button.click()
 expect((await response).status()).toBe(201);await expect(page.locator('.submission-result')).toBeVisible()
 await page.goto('/vuong-quoc-so/so/10');await expect(page.getByTestId('number-writing-send')).toHaveCount(0)
 await expect(page.locator('.nm-trace-note')).toContainText('chưa được chấm tự động')
})

test('nine number activities verify actual answers and persist genuine awards',async({page,request})=>{
 test.setTimeout(240000)
 const activities=['dem-do-vat','noi-so-luong','so-sanh','sap-xep-tang','sap-xep-giam','nghe-chon-so','tim-so-thieu','phep-cong','phep-tru']
 for(const slug of activities){
  await page.goto('/vuong-quoc-so/hoat-dong/'+slug)
  const created=page.waitForResponse(r=>r.url().endsWith('/api/learning/sessions')&&r.request().method()==='POST');await page.getByRole('button',{name:/Bắt đầu khám phá/}).click()
  let session:Session=await(await created).json()
  for(let index=0;index<5;index++){
   const q=session.question!;let expected=0
   if(q.type==='ORDER_ASC'||q.type==='ORDER_DESC'){
    const choices=[...q.choices].sort((a,b)=>Number(a.label)-Number(b.label));if(q.type==='ORDER_DESC')choices.reverse()
    for(const choice of choices)await page.locator('.nm-answer-options').getByRole('button',{name:choice.label,exact:true}).click()
   }else if(q.type==='MATCH'){
    for(const left of q.leftItems){await page.locator('.nm-pair-grid>div').nth(0).getByRole('button').filter({has:page.locator('[data-quantity="'+left.quantity+'"]')}).count().then(async(count)=>{
      if(count)await page.locator('.nm-pair-grid>div').nth(0).getByRole('button').filter({has:page.locator('[data-quantity="'+left.quantity+'"]')}).click()
      else await page.locator('.nm-pair-grid>div').nth(0).getByRole('button').nth(q.leftItems.indexOf(left)).click()
    });await page.locator('.nm-pair-grid>div').nth(1).getByRole('button',{name:String(left.quantity),exact:true}).click()}
   }
   const received=page.waitForResponse(r=>r.url().endsWith('/answers')&&r.request().method()==='POST')
   if(q.type==='ORDER_ASC'||q.type==='ORDER_DESC')await page.getByRole('button',{name:/Xếp xong rồi/}).click()
   else if(q.type==='MATCH')await page.getByRole('button',{name:/Gửi các cặp/}).click()
   else if(q.type==='COMPARE'){const [a,b]=q.numbers as number[];await page.getByRole('button',{name:a<b?'Bé hơn':a>b?'Lớn hơn':'Bằng nhau',exact:true}).click()}
   else {
    if(q.type==='COUNT')expected=q.quantity!
    else if(q.type==='ADD')expected=q.numbers[0]!+q.numbers[1]!
    else if(q.type==='SUB')expected=q.numbers[0]!-q.numbers[1]!
    else if(q.type==='MISSING_NUMBER'){const blank=q.numbers.indexOf(null);expected=blank===0?q.numbers[1]!-1:q.numbers[0]!+blank}
    else {const target=q.choices.find(c=>c.audioText===q.audioText) as Choice&{audioText:string};expected=target?Number(target.label):Number(q.choices.find(c=>c.label===q.audioText)?.label);}
    const choice=q.choices.find(c=>Number(c.label)===expected);expect(choice,'Question '+q.type+' correct choice').toBeTruthy()
    await page.locator('.nm-answer-options').getByRole('button',{name:choice!.label,exact:true}).click()
   }
   const response=await received;expect(response.ok(),await response.text()).toBeTruthy();session=await response.json();expect(session.correct).toBe(index+1)
  }
  await expect(page.getByRole('heading',{name:'Hoàn thành rồi, bé ơi!'})).toBeVisible();expect(session.stars).toBe(3)
 }
 const summary=await(await request.get('/api/learning/students/'+studentId+'/summary',{headers:headers()})).json()
 expect(summary.numbers.completedSessions).toBeGreaterThanOrEqual(9);expect(summary.rewards.stars).toBeGreaterThanOrEqual(27)
 await page.goto('/vuong-quoc-so/hanh-trinh');await expect(page.locator('.nm-learning-history article')).toHaveCount(9)
})

test('advanced phonics, word matching, missing characters and daily challenge use server results',async({page,request})=>{
 test.setTimeout(240000)
 const phonics=await(await request.get('/api/learning/vietnamese',{headers:headers()})).json()
 const examples=phonics.examples as {itemId:string;onset:string;rhyme:string}[]
 const activities=['am-dau','van-vui','ghep-am','hinh-va-tu','chu-cai-con-thieu','con-so-con-thieu','thu-thach-moi-ngay']
 for(const slug of activities){
  await page.goto('/hoc-nang-cao/hoat-dong/'+slug)
  const created=page.waitForResponse(r=>r.url().endsWith('/api/learning/sessions')&&r.request().method()==='POST');await page.getByRole('button',{name:/Bắt đầu khám phá/}).click()
  let session:Session=await(await created).json()
  for(let index=0;index<5;index++){
   const q=session.question!;let choice:Choice|undefined
   const target=examples.find(e=>e.itemId===q.readingItem?.id)
   if(q.type==='INITIAL_SOUND')choice=q.choices.find(c=>c.label===target?.onset)
   else if(q.type==='RHYME')choice=q.choices.find(c=>c.label===target?.rhyme)
   else if(q.type==='BLEND'||q.type==='IMAGE_WORD')choice=q.choices.find(c=>c.id===q.readingItem?.id)
   else if(q.type==='MISSING_LETTER')choice=q.choices.find(c=>c.label===q.readingItem?.text[0])
   else if(q.type==='MISSING_NUMBER'){const blank=q.numbers.indexOf(null),expected=blank===0?q.numbers[1]!-1:q.numbers[0]!+blank;choice=q.choices.find(c=>Number(c.label)===expected)}
   expect(choice,'Correct choice for '+q.type).toBeTruthy()
   const received=page.waitForResponse(r=>r.url().endsWith('/answers')&&r.request().method()==='POST')
   await page.locator('.nm-answer-options').getByRole('button',{name:choice!.label,exact:true}).click()
   const response=await received;expect(response.ok(),await response.text()).toBeTruthy();session=await response.json();expect(session.correct).toBe(index+1)
  }
  expect(session.completed).toBeTruthy();await expect(page.getByRole('heading',{name:'Hoàn thành rồi, bé ơi!'})).toBeVisible()
  if(slug==='thu-thach-moi-ngay'){
   const previous=await(await request.get('/api/learning/students/'+studentId+'/summary',{headers:headers()})).json()
   const again=await request.post('/api/learning/sessions',{headers:headers(),data:{studentId,domain:'VIETNAMESE',activityType:'DAILY_CHALLENGE',ageBand:'6-7',difficulty:3,requestId:randomUUID()}})
   expect(again.ok(),await again.text()).toBeTruthy();expect((await again.json()).id).toBe(session.id)
   const after=await(await request.get('/api/learning/students/'+studentId+'/summary',{headers:headers()})).json();expect(after.rewards).toEqual(previous.rewards)
  }
 }
})

test('audio memory reveals real server cards, conceals unknown faces and records completion',async({page})=>{
 test.setTimeout(180000)
 await page.goto('/hoc-nang-cao/hoat-dong/tri-nho-am-thanh')
 const created=page.waitForResponse(r=>r.url().endsWith('/api/learning/sessions')&&r.request().method()==='POST');await page.getByRole('button',{name:/Bắt đầu khám phá/}).click()
 let session:Session=await(await created).json()
 expect(session.question?.memoryCards.every(card=>card.label===null&&!card.faceUp)).toBeTruthy()
 for(let round=0;round<5;round++){
  const remembered=new Map<string,string>();let moves=0
  while(!session.completed&&session.answered===round&&moves++<50){
   const cards=session.question!.memoryCards
   for(const card of cards)if(card.label)remembered.set(card.id,card.label)
   const unmatched=cards.filter(c=>!c.matched),up=unmatched.filter(c=>c.faceUp)
   let next:string|undefined
   if(up.length===1)next=unmatched.find(c=>!c.faceUp&&remembered.get(c.id)===remembered.get(up[0].id))?.id
   if(!next&&up.length!==1){
    const pair=unmatched.find(c=>unmatched.some(other=>c.id!==other.id&&remembered.has(c.id)&&remembered.get(c.id)===remembered.get(other.id)))
    next=pair?.id
   }
   next??=unmatched.find(c=>!c.faceUp&&!remembered.has(c.id))?.id
   next??=unmatched.find(c=>!c.faceUp)?.id
   expect(next,'A card is available to flip').toBeTruthy()
   const received=page.waitForResponse(r=>r.url().endsWith('/reveal')&&r.request().method()==='POST')
   const position=cards.findIndex(c=>c.id===next);await page.getByTestId('memory-card').nth(position).click()
   const response=await received;expect(response.ok(),await response.text()).toBeTruthy();session=await response.json()
  }
  expect(session.answered).toBe(round+1)
 }
 expect(session.completed).toBeTruthy();await expect(page.getByRole('heading',{name:'Hoàn thành rồi, bé ơi!'})).toBeVisible()
})

test('advanced and numbers screens retain responsive navigation, session and real progress',async({page})=>{
 test.setTimeout(150000)
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message))
 for(const width of[1440,768,390,360])for(const [index,route]of ['/hoc-nang-cao','/hoc-nang-cao/am-va-van','/hoc-nang-cao/hanh-trinh'].entries()){
  await page.setViewportSize({width,height:960});await page.goto(route);await expect(page.getByTestId('advanced-module')).toBeVisible()
  await expect(page.locator('.advanced-module .request-loading')).toHaveCount(0)
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),route+' width '+width).toBeTruthy()
  if(width===1440||width===390)await page.screenshot({path:'test-results/advanced-'+width+'-'+index+'.png',fullPage:true,animations:'disabled'})
 }
 await page.goto('/hoc-doc');await expect(page.getByTestId('reading-home')).toBeVisible()
 await page.goto('/luyen-tap/chu-don');await expect(page.locator('.practice-workspace canvas')).toBeVisible()
 expect(errors).toEqual([])
})
