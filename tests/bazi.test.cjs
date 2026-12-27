'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
const scripts=[...html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)].map(m=>m[1]);
const fields={};
const field=id=>fields[id]??=( {value:'',checked:false,innerHTML:'',textContent:''} );
const ctx=vm.createContext({document:{readyState:'loading',addEventListener(){},getElementById:field},location:{hash:''},URLSearchParams,console});
scripts.forEach(s=>vm.runInContext(s,ctx));
const core=vm.runInContext('BaziCore',ctx),offset=vm.runInContext('historicalOffset',ctx),calculate=vm.runInContext('calculate',ctx);
const chars='甲乙丙丁戊己庚辛壬癸',branches='子丑寅卯辰巳午未申酉戌亥';
const pair=p=>chars[p.s]+branches[p.b], pillars=chart=>Array.from(chart.ps,pair).join(' ');
const natal=(date,time='12:00',tz=8,extra={})=>core.natal({date,time,tz,lon:116.4,...extra});
// Reference pairs: Pillarwise date/hour records and Bazitao worked example.
// https://pillarwise.io/bazi-chart/1999/12/31/wu-hour
// https://pillarwise.io/bazi-chart/2000/01/07/si-hour
// https://pillarwise.io/bazi-chart/2024/02/03/wu-hour
// https://pillarwise.io/bazi-chart/2024/02/06/wu-hour
// https://bazitao.com/knowledge/luck-cycles
for(const [date,time,expected] of [
 ['1999-12-31','12:00','己卯 丙子 丁巳 丙午'],
 ['2000-01-01','12:00','己卯 丙子 戊午 戊午'],
 ['2000-01-07','10:00','己卯 丁丑 甲子 己巳'],
 ['2024-02-03','12:00','癸卯 乙丑 丁酉 丙午'],
 ['2024-02-06','12:00','甲辰 丙寅 庚子 壬午']
])test('reference chart '+date,()=>assert.equal(pillars(natal(date,time)),expected));
// Published calendar: https://www.waishihui.com/solar-terms/2024 (China UTC+8); seconds rounded by source.
const term2024=['01-06T04:49:22','01-20T22:07:22','02-04T16:27:07','02-19T12:13:12','03-05T10:22:45','03-20T11:06:25','04-04T15:02:17','04-19T21:59:47','05-05T08:10:05','05-20T20:59:31','06-05T12:09:54','06-21T04:51:00','07-06T22:20:03','07-22T15:44:26','08-07T08:09:16','08-22T22:55:03','09-07T11:11:20','09-22T20:43:42','10-08T02:59:57','10-23T06:14:47','11-07T06:20:04','11-22T03:56:31','12-06T23:17:03','12-21T17:20:35'];
test('24 externally published solar terms 2024, tolerance 60 sec',()=>{
 const errors=core.solarTerms(2024).map((t,i)=>Math.abs(t.utc-Date.parse('2024-'+term2024[i]+'+08:00'))/1000);
 console.log('2024 max abs error seconds =',Math.max(...errors).toFixed(2));
 assert.equal(errors.length,24);assert.ok(Math.max(...errors)<60);
});
// Historical equinoxes and solstices from timeanddate UTC, published to minutes.
// https://www.timeanddate.com/calendar/seasons.html?n=1440&year=1950
// https://www.timeanddate.com/calendar/seasons.html?n=1440&year=2000
for(const [year,expected] of [[1950,['03-21T04:35','06-21T23:35','09-23T14:43','12-22T10:13']],[2000,['03-20T07:35','06-21T01:47','09-22T17:27','12-21T13:37']]]){
 test('published equinoxes/solstices '+year,()=>{
  const errs=[5,11,17,23].map((k,i)=>Math.abs(core.solarTerms(year)[k].utc-Date.parse(year+'-'+expected[i]+':00Z'))/1000);
  console.log(year,'max difference seconds =',Math.max(...errs).toFixed(2));assert.ok(Math.max(...errs)<90);
 });
}
test('Lichun boundary: Beijing 2024-02-04 16:25 vs 16:29',()=>{
 assert.equal(pillars(natal('2024-02-04','16:25')).split(' ').slice(0,2).join(' '),'癸卯 乙丑');
 assert.equal(pillars(natal('2024-02-04','16:29')).split(' ').slice(0,2).join(' '),'甲辰 丙寅');
});
test('Jingzhe boundary: Beijing 2024-03-05 10:20 vs 10:25',()=>{
 assert.equal(pair(natal('2024-03-05','10:20').ps[1]),'丙寅');assert.equal(pair(natal('2024-03-05','10:25').ps[1]),'丁卯');
});
test('same UTC instant: independent of civil or solar clock and timezone for year/month',()=>{
 const a=natal('2024-02-04','16:29',8),b=natal('2024-02-04','11:29',3,{mode:'solar',lon:37.62});
 assert.equal(a.utc,b.utc);assert.equal(pair(a.ps[0]),pair(b.ps[0]));assert.equal(pair(a.ps[1]),pair(b.ps[1]));
});
test('zi late hour convention',()=>{
 assert.equal(pair(natal('2000-01-07','23:00').ps[2]),'甲子');
 assert.equal(pair(natal('2000-01-07','23:00',8,{boundary:'zi'}).ps[2]),'乙丑');
});
test('solar time date rollover',()=>{
 assert.equal(pair(natal('2000-01-08','00:10',8,{lon:90,mode:'solar'}).ps[2]),'甲子');
});
test('known day auto-adjusts dependent hour without contradicting interpretation',()=>{
 const chart=natal('2000-01-08');const {ps,warnings}=core.reconcile(chart.ps,[null,null,{s:0,b:0},null],true);
 assert.equal(pair(ps[2]),'甲子');assert.equal(pair(ps[3]),'庚午');assert.equal(warnings.length,1);
});
test('known year adjusts dependent month; explicit inconsistent month is not silently changed',()=>{
 const chart=natal('2024-02-06'),k={s:9,b:3};
 const a=core.reconcile(chart.ps,[k,null,null,null],true);assert.equal(pair(a.ps[1]),'甲寅');
 const b=core.reconcile(chart.ps,[k,chart.ps[1],null,null],true);assert.equal(pair(b.ps[1]),'丙寅');assert.equal(b.warnings.length,1);
});
test('Da Yun independent worked example: 2000-01-01',()=>{
 const c=natal('2000-01-01'),m=core.luck(c,c.ps,'male'),f=core.luck(c,c.ps,'female');
 assert.equal(m.direction,-1);assert.equal(f.direction,1);
 assert.equal(pair(m.cycles[0]),'乙亥');assert.equal(pair(m.cycles[1]),'甲戌');assert.equal(pair(f.cycles[0]),'丁丑');assert.equal(pair(f.cycles[1]),'戊寅');
 assert.ok(Math.abs(m.age-8.2)<.15);assert.ok(Math.abs(f.age-1.6)<.15);assert.equal(core.luck(c,c.ps,'unknown'),null);
 console.log('start ages',m.age.toFixed(3),f.age.toFixed(3));
});
test('all seasonal ranks distinct; spring wood, summer fire, autumn metal, winter water, transitional earth',()=>{
 for(const [branch,el] of [[2,0],[5,1],[8,3],[11,4],[4,2]]){const rows=core.seasonal(branch);assert.equal(rows[el].rank,5);assert.equal(rows[(el+1)%5].rank,4);assert.equal(new Set(rows.map(x=>x.rank)).size,5)}
});
test('historical Moscow offsets',()=>{
 for(const [d,o] of [['2010-01-01',180],['2011-07-01',240],['2015-01-01',180]])assert.equal(offset(d,'12:00','Europe/Moscow').offset,o);
});
test('New York DST repeat and gap',()=>{
 assert.deepEqual(Array.from(offset('2021-11-07','01:30','America/New_York').candidates),[-240,-300]);
 assert.equal(offset('2021-03-14','02:30','America/New_York').candidates.length,0);
});
test('invalid input and out-of-range dates rejected',()=>{
 for(const d of ['1899-12-31','2024-02-30','2101-01-01'])assert.throws(()=>natal(d));assert.throws(()=>natal('2024-01-01',''));assert.throws(()=>natal('2024-01-01','12:00',15));
});
test('UI integration: manual day coherent in all outputs, solar time formatted, invalid data clears result',()=>{
 Object.assign(field('date'),{value:'2000-01-08'});field('time').value='12:00';field('tz').value='8';field('lon').value='116.4';field('zone').value='Asia/Shanghai';field('mode').value='civil';field('boundary').value='midnight';field('sex').value='female';field('useKnown').checked=true;
 field('knownS2').value='0';field('knownB2').value='0';calculate();
 assert.match(field('reading').innerHTML,/<strong>甲 Цзя/);assert.match(field('minli').innerHTML,/<strong>甲 Цзя/);assert.match(field('luck').innerHTML,/Прямое направление/);assert.match(field('seasonStrength').innerHTML,/Дерево/);
 field('mode').value='solar';calculate();assert.match(field('summary').textContent,/11:46/);assert.doesNotMatch(field('summary').textContent,/\.0000/);
 field('time').value='';calculate();assert.match(field('summary').textContent,/Ошибка/);assert.equal(field('result').innerHTML,'');
});
