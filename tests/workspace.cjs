// Run after npm run build with Playwright available (BROWSER_CHANNEL=msedge for Edge).
const { chromium } = require('playwright');
const path = require('node:path');
const fs = require('node:fs');
const assert = require('node:assert/strict');

async function run() {
  const { build } = await import('vite');
  const entry = path.resolve('test-entry.tsx').replaceAll('\\','/');
  const source = [
      "import { createRoot } from 'react-dom/client'; import { useState } from 'react';",
      ...['Dashboard','StudyPlanner','BrainMap','UploadKnowledge','AskYourBrain'].map(name =>
        "import { "+name+" } from './src/pages/"+name+"';"),
      "import { Sidebar } from './src/components/Sidebar';",
      "import { MemoryHeatmap } from './src/components/MemoryHeatmap';",
      "const Page = {Dashboard,MemoryHeatmap,StudyPlanner,BrainMap,UploadKnowledge,AskYourBrain}[location.hash.slice(1)];",
      "function App(){const [query,setQuery]=useState(''); const [open,setOpen]=useState(false); if(location.hash==='#Sidebar') return <><button onClick={()=>setOpen(true)}>Open menu</button><Sidebar currentPage='dashboard' open={open} onClose={()=>setOpen(false)} onNavigate={()=>setOpen(false)}/><div style={{height:3000}}>Background</div></>; return <Page query={query} setQuery={setQuery}/>}",
      "createRoot(document.querySelector('main')).render(<App/>);",
    ].join('\n');
  const bundle = await build({
    configFile:false,envFile:false,logLevel:'error',esbuild:{jsx:'automatic'},
    resolve:{alias:{'@':path.resolve('src')}},
    define:{'import.meta.env.VITE_API_URL':"'http://localhost'"},
    build:{write:false,rollupOptions:{input:entry,output:{format:'iife',inlineDynamicImports:true}}},
    plugins:[{name:'test-fixtures',enforce:'pre',
      resolveId(id){if(id===entry)return id;if(id.endsWith('/lib/firebase'))return '\0auth';if(id.endsWith('/hooks/useAuth'))return '\0userhook'},
      load(id){if(id===entry)return source;if(id==='\0auth')return 'export const auth={currentUser:null}';if(id==='\0userhook')return 'export const useAuth=()=>({user:null,signOut:()=>{}})'}
    }],
  });
  const browser = await chromium.launch({channel:process.env.BROWSER_CHANNEL || (process.platform==='win32' ? 'msedge' : undefined)});
  try {
    const page = await browser.newPage();
    page.setDefaultTimeout(5000);
    const errors=[];
    page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)});
    const css = fs.readFileSync('dist/assets/'+fs.readdirSync('dist/assets').find(f=>f.endsWith('.css')),'utf8');
    let retentionData=[];
    let due = new Date(Date.now()+600000).toISOString();
    let saved=false, submissions=0, failSave=false;
    const nodes=['Flutter','Dart','Hive','Widgets'].map((label,i)=>({id:String(i),label,category:'General',strength:0,
      connections:[['1','3'],['0','3'],[],['0','1']][i]}));
    await page.route('**/*',async route=>{
      const path=new URL(route.request().url()).pathname;
      if(path==='/') return route.fulfill({contentType:'text/html',body:'<style>'+css+'</style><main></main>'});
      if(path==='/api/review/submit'){
        if(failSave) return route.fulfill({status:500,json:{detail:"Hugging Face HTTP 402"}});
        submissions++;
        await new Promise(r=>setTimeout(r,800));
        saved=true;
      }
      const data={
        '/api/dashboard':{retentionData,metrics:{knowledgeScore:0,retentionRate:0,conceptsMastered:0,studyStreakDays:0}},
        '/api/ai/insights':[],
        '/api/memory/heatmap':[
          {topic:'Flutter',strength:0,category:'critical'},
          {topic:'Dart',strength:82,category:'moderate'},
          {topic:'Hive',strength:100,category:'strong'},
        ],
        '/api/knowledge-graph':{nodes},
        '/api/uploads/recent':[],
        '/api/upload/text':{concepts:['Flutter','Dart'],relationshipsFound:1,warnings:['Hugging Face HTTP 402. Retry after BGE recovers.']},
        '/api/ask':{answer:'## Notes\n\n| Topic | Use |\n|---|---|\n| **Dart** | Code |\n\n'+'Long answer.\n\n'.repeat(60)},
        '/api/study-plan':{upcoming:saved?[{concept:'Flutter',nextReviewAt:due}]:[],recommendations:saved?[]:[{concept:'Flutter',priority:'critical',strength:0,time:'15 min'}],
          stats:{completed:Number(saved),totalReviews:Number(saved),remainingMinutes:0,avgScore:0},weekSchedule:[],milestones:[]},
        '/api/review/quiz':{questions:[{question:'What language?',options:['Dart','Java'],correctIndex:0}]},
        '/api/review/submit':{success:true,newStrength:100,nextReviewAt:due},
      };
      return data[path]?route.fulfill({json:data[path]}):route.abort();
    });
    async function open(name){
      await page.goto('http://localhost/?page='+name+'#'+name);
      await page.addScriptTag({content:bundle.output[0].code});
    }
    await open('Dashboard');
    await page.getByText('Finish a review to see your scores here.').waitFor();
    for(const retention of [67,0,100]){
      retentionData=[{date:'27 Sep',retention}];
      await open('Dashboard');
      const ring=page.getByRole('meter',{name:'Daily average quiz score'});
      await ring.waitFor();
      await page.getByText('27 Sep',{exact:true}).waitFor();
      assert.equal(await ring.getAttribute('aria-valuenow'),String(retention));
      assert.equal(await ring.locator('strong').innerText(),retention+'%');
      assert.equal(await ring.locator('circle[stroke-dasharray]').count(),retention?1:0);
      assert((await ring.boundingBox()).width>=150);
    }
    retentionData.push({date:'28 Sep',retention:75});
    await open('Dashboard');
    await page.locator('.recharts-area-curve').first().waitFor();
    assert.equal(await page.getByRole('meter').count(),0);
    console.log('PASS dashboard empty, single day at 67%, 0%, 100%, and multiple days');
    await open('MemoryHeatmap');
    const bars=page.getByRole('progressbar');
    await bars.last().waitFor();
    await page.waitForFunction(()=>document.querySelector('[aria-valuenow="100"]')?.firstElementChild.style.width==='100%');
    for(const dark of [false,true]){
      await page.evaluate(mode=>document.documentElement.classList.toggle('dark',mode),dark);
      const tracks=await bars.evaluateAll(items=>items.map(el=>({
        bg:getComputedStyle(el).backgroundColor, text:el.textContent,
        width:el.clientWidth, height:el.clientHeight,
        percent:Math.round(100*el.firstElementChild.clientWidth/el.clientWidth),
      })));
      assert.deepEqual(tracks.map(t=>t.percent),[0,82,100]);
      assert(tracks.every(t=>t.width===tracks[0].width && t.height>0 && !t.text && t.bg!=='rgba(0, 0, 0, 0)'));
    }
    console.log('PASS light and dark heatmap tracks at 0%, 82% and 100%');
    await open('StudyPlanner');
    await page.getByLabel('Start review for Flutter').click();
    await page.getByText('Start Quiz').click();
    await page.getByText('Dart',{exact:true}).click();
    await page.getByText('Finish Review').click();
    const done=page.getByText('Done',{exact:true});
    await done.waitFor();
    assert(await done.isDisabled());
    await page.locator('time').first().waitFor();
    await done.click();
    await page.getByText('No reviews due right now.').waitFor();
    await page.getByText('Upcoming reviews').waitFor();
    assert.equal(await page.locator('time').first().getAttribute('datetime'),due);
    assert.equal(await page.getByLabel('Start review for Flutter').count(),0);
    assert.equal(submissions,1);
    console.log('PASS delayed quiz save and planner refresh');
    due = new Date(Date.now()+1800).toISOString();
    await open('StudyPlanner');
    await page.getByText('Upcoming reviews').waitFor();
    saved=false;
    await page.getByLabel('Start review for Flutter').waitFor();
    console.log('PASS scheduled review reappears without changing tabs');
    saved=false;
    failSave=true;
    await open('StudyPlanner');
    await page.getByLabel('Start review for Flutter').click();
    await page.getByText('Start Quiz').click();
    await page.getByText('Dart',{exact:true}).click();
    await page.getByText('Finish Review').click();
    await page.getByText(/Could not confirm/).waitFor();
    await done.click();
    await page.getByLabel('Start review for Flutter').waitFor();
    assert.doesNotMatch(await page.locator('main').innerText(),/402|BGE|Hugging Face/);
    console.log('PASS failed save leaves review pending');
    await open('UploadKnowledge');
    await page.locator('textarea').fill('Flutter uses Dart. '.repeat(5));
    await page.getByText('Process Text').click();
    await page.getByText('Upload complete').waitFor();
    assert.doesNotMatch(await page.locator('main').innerText(),/402|BGE|Hugging Face/);
    console.log('PASS upload status');
    await open('BrainMap');
    await page.locator('button[title="Dart"]').click();
    await page.getByText(/Dart .*shared topic/).waitFor();
    assert.equal(await page.locator('path[stroke-dasharray]').count(),1);
    await page.locator('button[title="Widgets"]').click();
    await page.getByText(/Widgets .*shared topic/).waitFor();
    console.log('PASS circular graph shared links switch between topics');
    const input=page.getByRole('searchbox');
    await input.fill('Hive');
    await input.press('Enter');
    await page.getByText('Explore other topics').waitFor();
    assert.equal(await page.getByRole('button',{name:'Add connection'}).count(),0);
    console.log('PASS graph picker and isolated topic');
    await page.setViewportSize({width:390,height:800});
    await open('Sidebar');
    await page.getByText('Open menu').waitFor();
    await page.evaluate(()=>window.scrollTo(0,400));
    await page.waitForFunction(()=>window.scrollY===400);
    await page.getByText('Open menu').evaluate(el=>el.click());
    await page.getByRole('button',{name:'Close menu'}).waitFor();
    assert.equal(await page.evaluate(()=>document.body.style.position),'fixed');
    await page.getByRole('button',{name:'Close menu'}).click();
    await page.waitForFunction(()=>document.body.style.position!=='fixed');
    await page.waitForFunction(()=>window.scrollY===400);
    console.log('PASS mobile drawer locks and restores page scroll');
    await open('AskYourBrain');
    await page.locator('textarea').fill('Summarize my notes');
    await page.locator('textarea').press('Enter');
    await page.locator('table td strong').waitFor();
    assert.equal(await page.locator('table th').count(),2);
    const pane=page.locator('.overscroll-contain');
    await page.waitForTimeout(850);
    assert(await pane.evaluate(el=>el.scrollHeight>el.clientHeight && el.scrollTop<100 && el.scrollWidth<=el.clientWidth));
    assert.deepEqual(errors,[]);
    console.log('PASS mobile table, wrapping and scroll position');
  } finally {await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1});
