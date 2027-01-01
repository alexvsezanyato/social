'use strict';

const $ = id => document.getElementById(id);
const names = {chat:'Личные сообщения', direct:'Прямая запись в Messaging', history:'Чтение истории', bot:'Диалоги с ботами'};
const reasons = new Map([
    ['generator capacity','Генератор пропустил запросы'],
    ['HTTP errors','Превышен порог ошибок'],
    ['HTTP p95','Задержка p95 выше порога'],
    ['SSE closed','Закрылись соединения SSE'],
    ['bot backlog','Накопились вопросы без ответа'],
    ['bot failure','Ошибка генерации или сохранения ответов']
]);
const escapeHTML = value => String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const num = value => Number.isFinite(value) ? value.toLocaleString('ru-RU',{maximumFractionDigits:2}) : '—';
const issues = s => (s.Reasons || []).map(key => escapeHTML(reasons.get(key) || key)).join(' · ');
const total = s => Object.values(s.Status).reduce((a,b) => a+b,0);
const valid = n => Number.isFinite(n) && n >= 0;
const pipelineOK = p => p && ['Queued','Outbox','Processing','Replies','Done','Failed'].every(k => valid(p[k]));

function parse(text) {
    const rows = text.trim().split(/\r?\n/).filter(line => line.trim()).map((line,i) => {
        try { return JSON.parse(line); }
        catch { throw Error('Некорректный JSON в строке ' + (i+1)); }
    });
    const config = rows.shift();
    if (!config || !Object.hasOwn(names,config.Scenario) || !Array.isArray(config.Rates) ||
        !config.Rates.every(valid) || !valid(config.ErrorLimitPct)) throw Error('Нет параметров теста в первой строке.');
    const summary = rows.at(-1)?.FirstExceededRPS !== undefined ? rows.pop() : null;
    if (summary && (!valid(summary.FirstExceededRPS) || !valid(summary.LastPassingRPS) ||
        (summary.Final && !pipelineOK(summary.Final)))) throw Error('Некорректный итоговый результат.');
    for (const [i,s] of rows.entries()) {
        if (!s || !['TargetRPS','SentRPS','GoodRPS','ErrorPct','P50ms','P95ms','P99ms','Skipped'].every(k => valid(s[k])) ||
            !s.Status || typeof s.Status !== 'object' || !Object.values(s.Status).every(valid) ||
            (s.Reasons != null && !Array.isArray(s.Reasons)) || (s.Pipeline && !pipelineOK(s.Pipeline))) {
            throw Error('Некорректные данные ступени ' + (i+1));
        }
    }
    return {config, stages:rows, summary};
}

function card(title,value,hint,style='') {
    return `<div class="card"><h3>`+title+`</h3><strong class="`+style+`">`+value+`</strong><small>`+hint+`</small></div>`;
}
function metrics(entries) {
    return '<div class="metrics">'+entries.map(([key,value]) =>
        '<div><small>'+escapeHTML(key)+'</small><b>'+escapeHTML(typeof value==='number'?num(value):value)+'</b></div>').join('')+'</div>';
}
function pipeline(p) {
    return metrics([['Outbox',p.Outbox],['В очереди',p.Queued],['В работе',p.Processing],['Завершено',p.Done],['Ошибки',p.Failed],['Ответы',p.Replies]]);
}

function chart(title,series,stages,index) {
    const max = stages.reduce((m,s)=>Math.max(m,...series.map(([key])=>s[key])),1);
    const unit = 10**Math.floor(Math.log10(max));
    const top = Math.ceil(max/unit*2)*unit/2;
    const legend = series.map(([,label,color])=>`<span class="${color}"><i></i>${label}</span>`).join('');
    const ticks = [4,3,2,1,0].map(n=>`<span>${num(n*top/4)}</span>`).join('');
    const bars = stages.map((s,i)=>{
        const desc = series.map(([key,label])=>label+' '+num(s[key])).join(', ');
        return `<button class="group" data-step="${i}" aria-pressed="${index===i}" title="${desc}" aria-label="Ступень ${i+1}, ${desc}">
            <span class="bars">${series.map(([key,,color])=>`<i class="${color}" style="height:${s[key]/top*100}%"></i>`).join('')}</span>
            ${num(s.TargetRPS)}</button>`;
    }).join('');
    return `<section class="card"><div class="heading"><h2>${title}</h2><div class="legend">${legend}</div></div>
        <div class="chart"><div class="scale">${ticks}</div><div class="plot">${bars}</div></div>
        <small class="axis">Плановая нагрузка, зап/с</small></section>`;
}

const headings = ['План, зап/с','Отправлено/с','Успешно/с','p50, мс','p95, мс','p99, мс','Ошибки','Результат'];
function table(stages,index) {
    return `<section><div class="heading"><h2>Ступени нагрузки</h2><small>Выберите строку для подробностей</small></div>
        <div class="card table"><div class="scroll"><table><thead><tr>
        ${headings.map(label=>'<th>'+label+'</th>').join('')}
        </tr></thead><tbody>${stages.map((s,i)=>`<tr data-step="${i}" aria-selected="${i===index}">
        <td data-label="${headings[0]}"><button aria-label="Ступень ${i+1}, ${num(s.TargetRPS)} запросов в секунду">${num(s.TargetRPS)}</button></td>
        ${['SentRPS','GoodRPS','P50ms','P95ms','P99ms'].map((k,j)=>'<td data-label="'+headings[j+1]+'">'+num(s[k])+'</td>').join('')}
        <td data-label="Ошибки">${num(s.ErrorPct)}%</td><td class="${issues(s)?'bad':'good'}">${issues(s)||'Пройдена'}</td></tr>`).join('')}
        </tbody></table></div></div></section>`;
}

function details(s,index,c) {
    const codes = {timeout:'Тайм-аут',network:'Сетевая ошибка',incomplete:'Обрыв ответа'};
    const counts = Object.entries(s.Status).map(([k,v])=>[Object.hasOwn(codes,k)?codes[k]:'HTTP '+k,v]);
    return `<section><div class="heading"><h2>Ступень ${index+1} · ${num(s.TargetRPS)} зап/с</h2>
        <small>${num(total(s))} из ${num(total(s)+s.Skipped)} запросов отправлено</small></div>
        <div class="detail"><div class="card"><h3>Ответы и пропуски</h3>${metrics([...counts,['Пропущено',s.Skipped]])}
        ${s.Status.timeout?'<p class="meta">Тайм-аут не исключает сохранения сообщения.</p>':''}
        ${s.Skipped?'<p class="meta">Генератор отстал от расписания или достиг лимита параллельных запросов.</p>':''}</div>
        <div class="card"><h3>События SSE</h3>${metrics([['Подписки',c.SSE],['Получено',s.SSEEvents],['Закрытия',s.SSEClosed]])}</div></div>
        ${s.Pipeline?`<div class="card queue"><h3>Обработка вопросов к концу ступени</h3>${pipeline(s.Pipeline)}
        <p class="meta">Порог ожидания · ${num(c.MaxPending)} вопросов. В очереди и в работе · ${num(s.Pipeline.Queued+s.Pipeline.Processing)}. Outbox может пересекаться с очередью.</p></div>`:''}</section>`;
}

let report, selected = 0, pinned = false;
function render() {
    const {stages,summary,config:c} = report;
    const first = stages.findIndex(s=>s.Reasons?.length);
    if (!pinned) selected = first<0 ? stages.length-1 : first;
    const label = !summary?'Нет итоговой строки':first<0?'Все ступени пройдены':'Порог превышен';
    const last = summary?.LastPassingRPS ?? stages[first<0?stages.length-1:first-1]?.TargetRPS;
    const title = names[c.Scenario] + (c.Scenario==='chat'?' через шлюз':'');
    const configOpen = $('config')?.open;
    const final = summary?.Final;
    const count = stages.reduce((sum,s)=>sum+total(s),0);
    const skipped = stages.reduce((sum,s)=>sum+s.Skipped,0);
    const peak = stages.reduce((max,s)=>Math.max(max,s.GoodRPS),0);
    $('report').innerHTML = `<section class="intro"><div><h1>${title}</h1>
        <div class="meta">${num(c.Users)} пользователей · ${num(c.SSE)} SSE · Ступеней ${stages.length} из ${c.Rates.length} · Шаг ${escapeHTML(c.Step)}</div></div>
        <span class="badge ${!summary?'':first<0?'good':'bad'}">${label}</span></section>
        ${stages.length ? `<section class="cards">
            ${card('Последняя успешная',last?num(last):'—','зап/с до нарушения','good')}
            ${card('Первое нарушение',first<0?'—':num(stages[first].TargetRPS),first<0?'Пороги не превышены':'зап/с · ступень '+(first+1),first<0?'':'bad')}
            ${card('Пик успешных ответов',num(peak),'ответов в секунду')}
            ${card('Всего отправлено',num(count),'Пропущено · '+num(skipped))}
        </section>
        <div class="charts">
            ${chart('Пропускная способность, зап/с',[['SentRPS','Отправлено','blue'],['GoodRPS','Успешно','green']],stages,selected)}
            ${chart('Задержка HTTP, мс',[['P50ms','p50','grey'],['P95ms','p95','blue'],['P99ms','p99','pink']],stages,selected)}
        </div>
        ${table(stages,selected)}
        ${details(stages[selected],selected,c)}` : '<p>Пока нет завершённых ступеней.</p>'}
        ${final?`<section class="card"><div class="heading"><h2>После снятия нагрузки</h2>
            <span class="${summary.Drained?'good':'bad'}">${summary.Drained?'Очередь разобрана за':'Остались задания спустя'} ${num(summary.DrainSeconds)} с</span></div>${pipeline(final)}</section>`:''}
        <details class="card" id="config" ${configOpen?'open':''}><summary>Параметры прогона</summary>
            ${metrics([['Параллельность',c.Concurrency],['Тайм-аут',c.Timeout],['Предел p95',c.P95],['Порог ошибок',num(c.ErrorLimitPct)+'%'],
                ...(c.Scenario==='bot'?[['Воркеры',c.Workers],['Задержка модели',c.ModelDelay],['Порог очереди',c.MaxPending]]:[])])}
            <p class="meta">План, зап/с · ${c.Rates.map(num).join(' → ')}</p>
        </details>`;
    document.title = title+' · Нагрузочные тесты';
}

$('report').onclick = event => {
    const target = event.target.closest('[data-step]');
    if (!target || !report) return;
    selected = Number(target.dataset.step);
    pinned = true;
    document.querySelectorAll('[data-step]').forEach(node => {
        node.setAttribute(node.tagName==='TR'?'aria-selected':'aria-pressed', Number(node.dataset.step)===selected);
    });
    $('report').querySelector('.detail').parentElement.outerHTML = details(report.stages[selected], selected, report.config);
};

function showError(message) {
    $('error').textContent = message;
    $('error').hidden = !message;
}
let files = [], current, version, manual, request = 0;
let preferred = new URLSearchParams(location.search).get('report');
const stamp = f => f.modified+'-'+f.size;
function fillList() {
    const select = $('reports');
    const options = files.map(f => {
        const label = f.name.startsWith('social-load-')
            ? new Date(f.modified).toLocaleString('ru-RU') + ' · ' + f.name
            : f.name;
        return new Option(label, f.name);
    });
    if (manual) options.unshift(new Option(manual.name+' · файл',''));
    select.replaceChildren(...options);
    select.disabled = !options.length;
    select.value = manual?'':current;
}
async function load(file,local=false) {
    const id = ++request;
    const changed = local || manual || current!==file.name;
    manual = local ? file : null;
    current = file.name;
    version = stamp(file);
    fillList();
    showError('');
    if (changed) {
        report = null;
        pinned = false;
        $('report').textContent = 'Загрузка отчёта…';
    }
    try {
        if (file.size>8*1024*1024) throw Error('Размер отчёта превышает 8 МиБ.');
        let text;
        if (local) text = await file.text();
        else {
            const response = await fetch('/reports/'+encodeURIComponent(file.name));
            if (!response.ok) { version = null; throw Error('Не удалось прочитать отчёт.'); }
            text = await response.text();
        }
        if (id!==request) return;
        if (!text.trim() && !local) {
            $('report').textContent = 'Ожидание данных прогона…';
            return;
        }
        report = parse(text);
        if (selected>=report.stages.length) pinned = false;
        render();
        $('sync').textContent = local?'Файл открыт в браузере':'Обновлено '+new Date(file.modified).toLocaleString('ru-RU');
    } catch (e) {
        if (id!==request) return;
        showError(e.message);
        if (!report) $('report').textContent = 'Выберите другой отчёт или откройте файл JSONL.';
    }
}

async function refresh() {
    try {
        const response = await fetch('/reports');
        if (!response.ok) throw Error();
        const next = await response.json();
        if (JSON.stringify(next)!==JSON.stringify(files) || version===null) {
            const follow = !manual && !preferred && current===files[0]?.name;
            files = next;
            fillList();
            if (manual) return;
            const active = (!follow && files.find(f=>f.name===(preferred || current))) || files[0];
            if (active && (active.name!==current || stamp(active)!==version)) await load(active);
        }
        if (!files.length && !manual) {
            current = undefined;
            $('report').innerHTML = '<div class="card empty"><h1>Пока нет отчётов</h1><p>Запустите tests/load/run.sh или откройте JSONL с компьютера.</p></div>';
        }
    } catch {
        $('sync').textContent = 'Нет связи с локальным сервером';
    }
}
$('theme').onclick = () => {
    const root = document.documentElement;
    root.dataset.theme = root.dataset.theme==='light'?'dark':'light';
    localStorage.setItem('load-theme',root.dataset.theme);
};
document.documentElement.dataset.theme = localStorage.getItem('load-theme') || 'dark';
$('reports').onchange = e => {
    const file = files.find(f=>f.name===e.target.value);
    if (file) {
        preferred = file.name;
        history.replaceState(null,'','?report='+encodeURIComponent(preferred));
        load(file);
    }
};
$('open').onclick = () => $('upload').click();
$('upload').onchange = e => {
    if (e.target.files[0]) load(e.target.files[0],true);
    e.target.value = '';
};
async function poll() {
    if (!document.hidden) await refresh();
    setTimeout(poll, 3000);
}
poll();
