const root=document.getElementById('app');
const cfg=window.SIPB_CONFIG;
let client=null,session=null,profile=null;
let currentPage='dashboard';
let renderVersion=0;
const esc=v=>String(v??'').replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#039;'}[m]));
const idCollator=new Intl.Collator('id-ID',{numeric:true,sensitivity:'base'});
function normalizeSearchText(value){return String(value??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('id-ID').replace(/\s+/g,' ').trim()}
function matchesSearch(value,query){const terms=normalizeSearchText(query).split(/\s+/).filter(Boolean);if(!terms.length)return true;const hay=normalizeSearchText(value);return terms.every(term=>hay.includes(term))}
const isTestBarangName=value=>(/(^|[^a-z0-9])(tes|test|dummy|percobaan)(?=$|[^a-z0-9])/.test(normalizeSearchText(value)));
const rupiah=v=>new Intl.NumberFormat('id-ID',{style:'currency',currency:'IDR',maximumFractionDigits:0}).format(Number(v)||0);
const formatAngka=v=>{const n=Number(v);return Number.isFinite(n)?Math.trunc(n).toLocaleString('id-ID'):''};
const parseAngka=v=>{const s=String(v??'').replace(/[^0-9-]/g,'');return s?Number(s):0};
const formatInputAngka=input=>{if(!input)return;const raw=String(input.value??'').replace(/[^0-9]/g,'');input.value=raw?Number(raw).toLocaleString('id-ID'):''};
document.addEventListener('input',e=>{
  const el=e.target;
  if(!el?.matches?.('[data-number-format="integer"]'))return;
  const before=String(el.value??'');
  const start=typeof el.selectionStart==='number'?el.selectionStart:before.length;
  const end=typeof el.selectionEnd==='number'?el.selectionEnd:start;
  const digitIndex=pos=>before.slice(0,pos).replace(/[^0-9]/g,'').length;
  const startDigits=digitIndex(start),endDigits=digitIndex(end);
  formatInputAngka(el);
  if(before!==el.value){
    const positionFor=index=>{
      if(index<=0)return 0;
      let seen=0;
      for(let i=0;i<el.value.length;i++){
        if(/[0-9]/.test(el.value[i]))seen++;
        if(seen>=index)return i+1;
      }
      return el.value.length;
    };
    try{el.setSelectionRange(positionFor(startDigits),positionFor(endDigits))}catch(_){}
  }
});
const fmtDate=v=>{if(!v)return '-';const s=String(v);const m=s.match(/^(\d{4})-(\d{2})-(\d{2})$/);const d=m?new Date(Number(m[1]),Number(m[2])-1,Number(m[3])):new Date(v);return Number.isNaN(d.getTime())?'-':new Intl.DateTimeFormat('id-ID',{dateStyle:'medium'}).format(d)};
const localDate=()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')};
const isoDateToDMY=value=>{const m=String(value??'').match(/^(\d{4})-(\d{2})-(\d{2})$/);return m?m[3]+'/'+m[2]+'/'+m[1]:''};
const dmyDateToISO=value=>{
  const m=String(value??'').trim().match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if(!m)return '';
  const day=Number(m[1]),month=Number(m[2]),year=Number(m[3]);
  if(year<1000||year>9999||month<1||month>12)return '';
  const maxDay=new Date(Date.UTC(year,month,0)).getUTCDate();
  if(day<1||day>maxDay)return '';
  return String(year).padStart(4,'0')+'-'+String(month).padStart(2,'0')+'-'+String(day).padStart(2,'0');
};
const dateInputToISO=value=>{const raw=String(value??'').trim();return /^\d{4}-\d{2}-\d{2}$/.test(raw)?raw:dmyDateToISO(raw)};
function bindCalendarDatePicker(textId){
  const textInput=$(textId),picker=$(textId+'_picker'),trigger=document.querySelector('[data-date-picker="'+textId+'"]');
  if(!textInput||!picker||!trigger||trigger.dataset.wired==='1')return;
  trigger.dataset.wired='1';
  const syncPicker=()=>{picker.value=dateInputToISO(textInput.value)||localDate()};
  trigger.addEventListener('click',()=>{
    syncPicker();
    if(typeof picker.showPicker==='function'){try{picker.showPicker();return}catch(_){}}
    picker.click();
  });
  picker.addEventListener('change',()=>{
    if(!picker.value)return;
    textInput.value=isoDateToDMY(picker.value);
    textInput.dispatchEvent(new Event('input',{bubbles:true}));
    textInput.dispatchEvent(new Event('change',{bubbles:true}));
  });
}
function bindDMYDateInput(input){
  if(!input||input.dataset.dmyBound==='1')return;
  input.dataset.dmyBound='1';
  input.addEventListener('input',()=>{
    const before=String(input.value??'');
    const start=typeof input.selectionStart==='number'?input.selectionStart:before.length;
    const digitIndex=before.slice(0,start).replace(/\D/g,'').length;
    const digits=before.replace(/\D/g,'').slice(0,8);
    const formatted=digits.length>4?digits.slice(0,2)+'/'+digits.slice(2,4)+'/'+digits.slice(4):digits.length>2?digits.slice(0,2)+'/'+digits.slice(2):digits;
    if(before===formatted)return;
    input.value=formatted;
    let seen=0,position=0;
    if(digitIndex>0){
      for(let i=0;i<formatted.length;i++){
        if(/\d/.test(formatted[i]))seen++;
        if(seen>=digitIndex){position=i+1;break}
      }
    }
    try{input.setSelectionRange(position,position)}catch(_){}
  });
}
const $=id=>document.getElementById(id);
function setTableRowMatch(row,matched){if(!row)return;row.dataset.tableFilterMatch=matched?'1':'0';row.style.display=matched?'':'none'}
function refreshTableFilter(tableId){const table=$(tableId);if(!table)return;table.dataset.page='1';table.refreshPagination?.()}
const BANTEN_LOGO='assets/logo_banten.png';
let sidebarOpen=false;
let uiTheme=localStorage.getItem('sipb-theme')||'light';
document.documentElement.dataset.theme=uiTheme;
const toast=(message,type='success')=>{let box=$('toastBox');if(!box){box=document.createElement('div');box.id='toastBox';box.className='toast-box';document.body.appendChild(box)}const el=document.createElement('div');el.className='toast '+type;el.textContent=message;box.appendChild(el);setTimeout(()=>el.remove(),3500)};
const sipbDialog=(type,message,options={})=>new Promise(resolve=>{
  const old=document.getElementById('sipbDialog');
  if(old)old.remove();
  const title=options.title||(type==='confirm'?'Konfirmasi':type==='prompt'?'Input':'Informasi');
  const okText=options.okText||(type==='confirm'?'Ya':'OK');
  const cancelText=options.cancelText||'Batal';
  const wrap=document.createElement('div');
  wrap.id='sipbDialog';
  wrap.className='sipb-dialog-backdrop';
  wrap.innerHTML='<div class="sipb-dialog" role="dialog" aria-modal="true" aria-labelledby="sipbDialogTitle">'+
    '<div class="sipb-dialog-icon">'+(type==='confirm'?'?':type==='prompt'?'✎':'i')+'</div>'+
    '<div class="sipb-dialog-body"><h3 id="sipbDialogTitle">'+esc(title)+'</h3><p>'+esc(message)+'</p>'+
    (type==='prompt'?'<input class="sipb-dialog-input" id="sipbDialogInput" type="text" value="'+esc(options.value||'')+'" autocomplete="off">':'')+
    '</div><div class="sipb-dialog-actions">'+
    (type==='confirm'||type==='prompt'?'<button type="button" class="ghost sipb-dialog-cancel">'+esc(cancelText)+'</button>':'')+
    '<button type="button" class="primary sipb-dialog-ok">'+esc(okText)+'</button></div></div>';
  document.body.appendChild(wrap);
  const ok=wrap.querySelector('.sipb-dialog-ok'), cancel=wrap.querySelector('.sipb-dialog-cancel'), input=wrap.querySelector('.sipb-dialog-input');
  const finish=value=>{wrap.remove();resolve(value)};
  ok.onclick=()=>finish(type==='prompt'?(input?.value??''):true);
  cancel&&(cancel.onclick=()=>finish(type==='prompt'?null:false));
  wrap.addEventListener('click',e=>{if(e.target===wrap&&type!=='prompt')finish(type==='confirm'?false:undefined)});
  if(input){
    input.focus();
    input.select();
    input.addEventListener('keydown',e=>{if(e.key==='Enter')finish(input.value);if(e.key==='Escape')finish(null)});
  }else ok.focus();
});
const sipbAlert=message=>sipbDialog('alert',message,{title:'Pemberitahuan'});
const sipbConfirm=message=>sipbDialog('confirm',message);
const sipbPrompt=(message,value='')=>sipbDialog('prompt',message,{value});
window.SIPBDialog={alert:sipbAlert,confirm:sipbConfirm,prompt:sipbPrompt};
const fail=e=>{console.error(e);const duplicateCode=e?.code==='23505'&&/uq_barang_kode_barang/i.test(e?.message||'');toast(duplicateCode?'Kode Barang sudah digunakan. Gunakan kode yang unik untuk setiap Data Barang.':(e?.message||'Terjadi kesalahan.'),'error')};
const loading=label=>'<div class="loading-state"><div class="spinner"></div><span>'+esc(label||'Memuat...')+'</span></div>';

function sortableValue(text){
  const raw=String(text||'').trim();
  if(!raw)return '';
  const normalized=raw.toLowerCase().replace(/\s+/g,' ');
  const months={jan:0,feb:1,mar:2,apr:3,mei:4,jun:5,jul:6,agu:7,sep:8,okt:9,nov:10,des:11};
  const dm=normalized.match(/^(\d{1,2})\s+(jan|feb|mar|apr|mei|jun|jul|agu|sep|okt|nov|des)\s+(\d{4})$/i);
  if(dm)return new Date(Number(dm[3]),months[dm[2]],Number(dm[1])).getTime();
  if(/^\d{4}-\d{2}-\d{2}(?:[T ][\d:.+-]*)?$/.test(raw))return new Date(raw).getTime();
  const numeric=raw.replace(/[^\d,.-]/g,'').replace(/\.(?=\d{3}(?:\.|$))/g,'').replace(',','.');
  if(numeric&&/^-?\d+(?:\.\d+)?$/.test(numeric))return Number(numeric);
  return normalized;
}
function compareSortableValues(av,bv){if(typeof av==='number'&&typeof bv==='number')return av-bv;return idCollator.compare(String(av??''),String(bv??''))}
function sortTable(table,col,dir=1){
  const tbody=table.tBodies[0]; if(!tbody)return;
  const rows=[...tbody.rows];
  rows.forEach((row,index)=>{if(row.dataset.sortOriginalIndex===undefined)row.dataset.sortOriginalIndex=String(index)});
  const stableKey=row=>sortableValue(row.dataset.sortKey??row.dataset.sortId??(row.cells[0]?.textContent||'').replace(/^#/,''));
  rows.sort((a,b)=>{
    const av=sortableValue(a.cells[col]?.textContent||''),bv=sortableValue(b.cells[col]?.textContent||'');
    const primary=compareSortableValues(av,bv);
    if(primary)return primary*dir;
    const secondary=compareSortableValues(stableKey(a),stableKey(b));
    if(secondary)return secondary;
    return Number(a.dataset.sortOriginalIndex)-Number(b.dataset.sortOriginalIndex);
  });
  rows.forEach(r=>tbody.appendChild(r));
  [...table.tHead.rows[0].cells].forEach((th,i)=>{
    const indicator=th.querySelector('.sort-indicator');
    if(indicator)indicator.textContent=i===col?(dir===1?'↑':'↓'):'↕';
  });
}
function tableFileName(table){
  const card=table.closest('.page-card,.recent,.modal-card');
  const title=card?.querySelector('h2,h3')?.textContent?.trim()||document.title||'SIPB';
  const slug=title.replace(/[^\w\s-]/g,'').trim().replace(/\s+/g,'-').toLowerCase()||'tabel';
  return 'SIPB-'+slug+'-'+localDate();
}
function tableExportData(table){
  const headers=[...(table.tHead?.rows?.[0]?.cells||[])]
    .map((th,i)=>({i,label:th.textContent.replace(/[↑↓↕]/g,'').trim()}))
    .filter(x=>x.label&&x.label!=='Aksi');
  const bodyRows=[...(table.tBodies?.[0]?.rows||[])];
  const pagedHidden=bodyRows.filter(row=>row.classList.contains('table-pagination-hidden'));
  pagedHidden.forEach(row=>row.classList.remove('table-pagination-hidden'));
  const rows=bodyRows.filter(row=>!row.querySelector('.empty')&&row.dataset.tableSearchMatch!=='0'&&row.dataset.tableFilterMatch!=='0'&&getComputedStyle(row).display!=='none');
  pagedHidden.forEach(row=>row.classList.add('table-pagination-hidden'));
  return {
    headers:headers.map(x=>x.label),
    rows:rows.map(row=>headers.map(x=>String(row.cells[x.i]?.innerText||'').replace(/\s+/g,' ').trim()))
  };
}
function downloadTableBlob(blob,fileName){
  const a=document.createElement('a');
  a.href=URL.createObjectURL(blob);
  a.download=fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(()=>URL.revokeObjectURL(a.href),1000);
}
function exportTableCSV(table){
  const data=tableExportData(table);
  if(!data.rows.length){toast('Tidak ada data yang dapat diekspor.','error');return}
  const csv=[data.headers,...data.rows].map(row=>row.map(v=>'"'+String(v).replace(/"/g,'""')+'"').join(',')).join('\r\n');
  downloadTableBlob(new Blob(['\uFEFF'+csv],{type:'text/csv;charset=utf-8'}),tableFileName(table)+'.csv');
  toast('CSV berhasil diekspor.');
}
function exportTableExcel(table){
  const data=tableExportData(table);
  if(!data.rows.length){toast('Tidak ada data yang dapat diekspor.','error');return}
  if(window.XLSX){
    const ws=window.XLSX.utils.aoa_to_sheet([data.headers,...data.rows]);
    const wb=window.XLSX.utils.book_new();
    window.XLSX.utils.book_append_sheet(wb,ws,'Data');
    window.XLSX.writeFile(wb,tableFileName(table)+'.xlsx');
    toast('Excel berhasil diekspor.');
    return;
  }
  const head=data.headers.map(v=>'<th>'+esc(v)+'</th>').join('');
  const body=data.rows.map(row=>'<tr>'+row.map(v=>'<td>'+esc(v)+'</td>').join('')+'</tr>').join('');
  const html='<!doctype html><html><head><meta charset="utf-8"></head><body><table border="1"><thead><tr>'+head+'</tr></thead><tbody>'+body+'</tbody></table></body></html>';
  downloadTableBlob(new Blob([html],{type:'application/vnd.ms-excel;charset=utf-8'}),tableFileName(table)+'.xls');
  toast('Excel kompatibel berhasil diekspor.');
}
function enhanceTables(scope=document){
  const isDocument=scope===document;
  const rootScope=scope?.querySelectorAll?scope:document;
  const tables=isDocument?document.querySelectorAll('#content table'):rootScope.querySelectorAll('table');
  tables.forEach(table=>{
    if(table.dataset.sortReady!=='1'){
      [...(table.tHead?.rows?.[0]?.cells||[])].forEach((th,col)=>{
        const label=th.textContent.trim();
        if(!label||label==='Aksi')return;
        th.classList.add('sortable-th');
        th.dataset.sortCol=String(col);
        const indicator=document.createElement('span');
        indicator.className='sort-indicator';
        indicator.textContent='↕';
        th.appendChild(indicator);
        th.addEventListener('click',()=>{
          const currentCol=Number(table.dataset.sortCol??'-1');
          const currentDir=Number(table.dataset.sortDir||'1');
          const nextDir=currentCol===col?-currentDir:1;
          table.dataset.sortCol=String(col);
          table.dataset.sortDir=String(nextDir);
          sortTable(table,col,nextDir);
          const card=table.closest('.page-card,.recent,.modal-card');
          const sel=card?.querySelector('.table-sort-select');
          const dir=card?.querySelector('.table-sort-direction');
          if(sel)sel.value=String(col);
          if(dir)dir.value=nextDir===1?'asc':'desc';
          table.refreshPagination?.();
        });
      });
      table.dataset.sortReady='1';
    }
    const card=table.closest('.page-card,.recent,.modal-card');
    if(!card)return;
    let toolbar=card.querySelector(':scope > .table-tools');
    if(!toolbar){
      const tableWrap=table.closest('.table-wrap');
      const existing=tableWrap?.previousElementSibling?.classList?.contains('filter-bar')
        ?tableWrap.previousElementSibling:null;
      if(existing)toolbar=existing;
      else{
        toolbar=document.createElement('div');
        toolbar.className='filter-bar table-tools';
        tableWrap?.parentNode?.insertBefore(toolbar,tableWrap);
      }
    }
    if(!toolbar.querySelector('.table-sort-select')){
      const sortWrap=document.createElement('label');
      sortWrap.className='table-sort-control';
      sortWrap.innerHTML='<span>Urutkan</span><select class="table-sort-select"><option value="">Kolom…</option></select>';
      const sortSel=sortWrap.querySelector('select');
      [...(table.tHead?.rows?.[0]?.cells||[])].forEach((th,col)=>{
        const label=th.textContent.replace(/[↑↓↕]/g,'').trim();
        if(!label||label==='Aksi')return;
        const opt=document.createElement('option');
        opt.value=String(col);opt.textContent=label;sortSel.appendChild(opt);
      });
      const dirWrap=document.createElement('label');
      dirWrap.className='table-sort-control';
      dirWrap.innerHTML='<span>Arah</span><select class="table-sort-direction"><option value="asc">Naik</option><option value="desc">Turun</option></select>';
      toolbar.appendChild(sortWrap);
      toolbar.appendChild(dirWrap);
      sortSel.addEventListener('change',()=>{
        if(sortSel.value==='')return;
        const direction=dirWrap.querySelector('select').value==='desc'?-1:1;
        table.dataset.sortCol=sortSel.value;
        table.dataset.sortDir=String(direction);
        sortTable(table,Number(sortSel.value),direction);
        table.refreshPagination?.();
      });
      dirWrap.querySelector('select').addEventListener('change',()=>{
        if(sortSel.value==='')return;
        const direction=dirWrap.querySelector('select').value==='desc'?-1:1;
        table.dataset.sortCol=sortSel.value;
        table.dataset.sortDir=String(direction);
        sortTable(table,Number(sortSel.value),direction);
        table.refreshPagination?.();
      });
    }
    if(table.dataset.customFilter!=='1'&&!toolbar.querySelector('.table-filter-search')&&!toolbar.querySelector('.search-box')){
      const search=document.createElement('div');
      search.className='search-box table-filter-search-box';
      search.innerHTML='<span aria-hidden="true">⌕</span><input class="table-filter-search" type="search" placeholder="Cari di tabel...">';
      toolbar.insertBefore(search,toolbar.firstChild);
      const searchInput=search.querySelector('input');
      const reset=document.createElement('button');
      reset.type='button';reset.className='btn-sm ghost table-filter-reset';reset.textContent='Reset';reset.title='Hapus pencarian tabel';
      search.appendChild(reset);
      const applyGenericSearch=()=>{
        const q=searchInput.value;
        table.tBodies?.[0]?.querySelectorAll('tr').forEach(row=>{
          if(row.querySelector('.empty'))return;
          const searchable=row.dataset.search??row.textContent;
          row.dataset.tableSearchMatch=matchesSearch(searchable,q)?'1':'0';
        });
        table.dataset.page='1';table.refreshPagination?.();
      };
      searchInput.addEventListener('input',applyGenericSearch);
      reset.addEventListener('click',()=>{searchInput.value='';applyGenericSearch();searchInput.focus()});
    }
    if(!toolbar.querySelector('.table-export-actions')){
      const actions=document.createElement('div');
      actions.className='table-export-actions';
      actions.innerHTML='<button type="button" class="btn-sm table-export-excel" title="Ekspor seluruh data hasil filter ke Excel">Excel</button><button type="button" class="btn-sm table-export-csv" title="Ekspor seluruh data hasil filter ke CSV">CSV</button>';
      toolbar.appendChild(actions);
      actions.querySelector('.table-export-excel').onclick=()=>exportTableExcel(table);
      actions.querySelector('.table-export-csv').onclick=()=>exportTableCSV(table);
    }
    if(table.dataset.paginationReady!=='1'){
      const tableWrap=table.closest('.table-wrap');
      const pager=document.createElement('div');
      pager.className='table-pagination';
      pager.innerHTML='<div class="pagination-info"></div><div class="pagination-controls"><button type="button" class="pagination-prev" aria-label="Halaman sebelumnya">‹</button><span class="pagination-pages"></span><button type="button" class="pagination-next" aria-label="Halaman berikutnya">›</button><label class="pagination-size"><span>Tampilkan</span><select><option value="10">10</option><option value="25">25</option><option value="50">50</option><option value="100">100</option><option value="all">Semua</option></select></label></div>';
      tableWrap?.parentNode?.insertBefore(pager,tableWrap.nextSibling);
      const pageSize=pager.querySelector('select');
      const info=pager.querySelector('.pagination-info');
      const pages=pager.querySelector('.pagination-pages');
      const prev=pager.querySelector('.pagination-prev');
      const next=pager.querySelector('.pagination-next');
      const visibleRows=()=>{
        table.tBodies?.[0]?.querySelectorAll('tr').forEach(row=>{
          if(!row.querySelector('.empty'))row.classList.remove('table-pagination-hidden');
        });
        return [...(table.tBodies?.[0]?.rows||[])].filter(row=>!row.querySelector('.empty')&&row.dataset.tableSearchMatch!=='0'&&row.dataset.tableFilterMatch!=='0'&&getComputedStyle(row).display!=='none');
      };
      const drawPager=(total,page,totalPages)=>{
        info.textContent=total?((page-1)*Number(pageSize.value==='all'?total:pageSize.value)+1)+'–'+Math.min(page*Number(pageSize.value==='all'?total:pageSize.value),total)+' dari '+total:'0 data';
        pages.innerHTML='';
        if(pageSize.value==='all'||totalPages<=1){
          prev.disabled=true;next.disabled=true;return;
        }
        const addPage=(n,label=n)=>{
          const b=document.createElement('button');b.type='button';b.className='pagination-page'+(n===page?' active':'');b.textContent=String(label);b.onclick=()=>{table.dataset.page=String(n);table.refreshPagination?.()};pages.appendChild(b);
        };
        const set=new Set([1,totalPages,page-1,page,page+1]);
        [...set].filter(n=>n>=1&&n<=totalPages).sort((a,b)=>a-b).forEach((n,idx,arr)=>{
          if(idx&&n-arr[idx-1]>1){const dots=document.createElement('span');dots.className='pagination-dots';dots.textContent='…';pages.appendChild(dots)}
          addPage(n);
        });
        prev.disabled=page<=1;next.disabled=page>=totalPages;
      };
      table.refreshPagination=()=>{
        const rows=visibleRows();
        const total=rows.length;
        const rawSize=pageSize.value;
        const size=rawSize==='all'?Math.max(total,1):Number(rawSize)||10;
        const totalPages=Math.max(1,Math.ceil(total/size));
        let page=Math.min(Math.max(Number(table.dataset.page||1),1),totalPages);
        table.dataset.page=String(page);
        const start=(page-1)*size,end=rawSize==='all'?total:start+size;
        rows.forEach((row,i)=>{if(rawSize!=='all'&&(i<start||i>=end))row.classList.add('table-pagination-hidden')});
        drawPager(total,page,totalPages);
      };
      pageSize.addEventListener('change',()=>{table.dataset.page='1';table.refreshPagination()});
      prev.onclick=()=>{table.dataset.page=String(Math.max(1,Number(table.dataset.page||1)-1));table.refreshPagination()};
      next.onclick=()=>{table.dataset.page=String(Number(table.dataset.page||1)+1);table.refreshPagination()};
      table.dataset.paginationReady='1';
      // Hanya amati perubahan baris/data tabel. Jangan mengamati atribut/class,
      // karena refreshPagination sendiri mengubah class dan dapat memicu loop refresh.
      const observer=new MutationObserver(()=>window.requestAnimationFrame(()=>table.refreshPagination()));
      if(table.tBodies?.[0])observer.observe(table.tBodies[0],{subtree:true,childList:true});
    }
    table.refreshPagination?.();
  });
}
async function cancelOutgoing(id,reason){
  const result=await client.rpc('cancel_barang_keluar_audited',{
    p_transaksi_id:Number(id),p_alasan:String(reason||'').trim()
  });
  if(result.error)throw result.error;
  return result.data;
}
function showLogin(message=''){
 root.innerHTML=`<main class="login"><button class="login-theme-toggle theme-toggle top-action-icon" id="loginThemeToggle" type="button" aria-label="${uiTheme==='dark'?'Mode terang':'Mode gelap'}"><span class="theme-icon">${uiTheme==='dark'?'☀':'☾'}</span><span class="top-action-label">${uiTheme==='dark'?'Mode terang':'Mode gelap'}</span></button><section class="login-shell"><aside class="login-aside"><div class="login-emblem"><img src="${BANTEN_LOGO}" alt="Lambang Provinsi Banten"></div><div class="login-org">PEMERINTAH PROVINSI BANTEN</div><h1>UPTD PENGELOLAAN PENDAPATAN DAERAH MALINGPING</h1><p>Sistem Informasi Pengurus Barang</p><div class="login-rule"></div><small>Portal internal pengelolaan persediaan barang.</small></aside><section class="login-card"><div class="brand"><div><h2>Sistem Informasi Pengurus Barang</h2><p>UPTD PPD Malingping</p></div></div><div class="login-title">Masuk ke sistem</div><p class="login-desc">Gunakan akun yang terdaftar untuk melanjutkan.</p><form id="loginForm"><label for="identifier">Email / Username</label><input id="identifier" type="text" required autocomplete="username" placeholder="akun@instansi.go.id atau username"><label for="password">Password</label><div class="password-wrap"><input id="password" type="password" required autocomplete="current-password" placeholder="••••••••"><button type="button" class="password-toggle" id="togglePassword" aria-label="Tampilkan password" title="Tampilkan password"><svg class="eye-svg" viewBox="0 0 24 24" aria-hidden="true"><path d="M2.5 12s3.4-6 9.5-6 9.5 6 9.5 6-3.4 6-9.5 6-9.5-6-9.5-6Z"></path><circle cx="12" cy="12" r="2.8"></circle></svg></button></div><button class="primary login-btn" type="submit"><span>Masuk</span><span aria-hidden="true">→</span></button>${message?`<div class="alert">${esc(message)}</div>`:''}</form><div class="login-footer">© ${new Date().getFullYear()} UPTD PPD Malingping</div></section></section></main>`;
 $('togglePassword').onclick=()=>{const p=$('password'),b=$('togglePassword');p.type=p.type==='password'?'text':'password';const shown=p.type==='text';b.setAttribute('aria-label',shown?'Sembunyikan password':'Tampilkan password');b.setAttribute('title',shown?'Sembunyikan password':'Tampilkan password');b.innerHTML="<svg class=\"eye-svg\" viewBox=\"0 0 24 24\" aria-hidden=\"true\"><path d=\"M2.5 12s3.4-6 9.5-6 9.5 6 9.5 6-3.4 6-9.5 6-9.5-6-9.5-6Z\"></path><circle cx=\"12\" cy=\"12\" r=\"2.8\"></circle></svg>"};
 $('loginThemeToggle').onclick=()=>{changeSipbTheme(null,message)};
 $('loginForm').addEventListener('submit',async e=>{e.preventDefault();const identifier=$('identifier').value.trim(),password=$('password').value,btn=e.submitter;btn.disabled=true;btn.textContent='Memproses...';
    try{
      const {data,error}=await client.functions.invoke('login-user',{body:{identifier,password}});
      if(error){
        let msg=error.message||'Login gagal.';
        try{const payload=await error.context?.json();msg=payload?.error||payload?.message||msg}catch(_){}
        return showLogin(msg);
      }
      const accessToken=data?.access_token,refreshToken=data?.refresh_token;
      if(!accessToken||!refreshToken)return showLogin('Respons login tidak lengkap.');
      const {error:setError}=await client.auth.setSession({access_token:accessToken,refresh_token:refreshToken});
      if(setError)return showLogin(setError.message);
      sidebarOpen=false;renderApp('dashboard');
    }catch(err){
      showLogin(err?.message||'Login gagal.');
    }finally{
      btn.disabled=false;btn.innerHTML='<span>Masuk</span><span aria-hidden="true">→</span>';
    }});
}

async function loadProfile(){
  const active=await client.rpc('sipb_is_active_user');
  if(active.error)throw active.error;
  if(active.data!==true){
    await client.auth.signOut();
    session=null;profile=null;
    throw new Error('Akun SIPB tidak aktif atau tidak memiliki akses.');
  }
  const {data,error}=await client.from('user_profiles').select('*').eq('id',session.user.id).maybeSingle();
  if(error)throw error;
  if(!data||data.is_active!==true){
    await client.auth.signOut();
    session=null;profile=null;
    throw new Error('Profil akun SIPB tidak ditemukan atau tidak aktif.');
  }
  profile=data;
}
async function count(t){const {count,error}=await client.from(t).select('*',{count:'exact',head:true});if(error)throw error;return count||0}
async function dashboard(){
  const now=new Date();
  const since=new Date(now.getFullYear(),now.getMonth()-5,1).toISOString();
  const [barangRows,masukRows,keluarRows,categoryBarangRows,masukCategoryRows,outgoingMonthRows,kuasiRows]=await Promise.all([
    fetchAllSipbRows('barang','id,kode_barang,nama_barang,keterangan,satuan,sisa,stok_minimum,harga_terakhir',q=>q.eq('is_archived',false).order('nama_barang',{ascending:true}).order('id',{ascending:true})),
    fetchAllSipbRows('barang_masuk','id,barang_id,jumlah,harga_satuan,keterangan,tanggal_masuk,barang:barang_id(id,nama_barang,satuan,keterangan)',q=>q.order('tanggal_masuk',{ascending:false}).order('id',{ascending:false})),
    fetchAllSipbRows('transaksi_keluar','id,status',q=>q.order('id',{ascending:true})),
    fetchAllSipbRows('barang','id,sisa,harga_terakhir,kategori_id,kategori:kategori_id(nama_kategori)',q=>q.eq('is_archived',false).order('id',{ascending:true})),
    fetchAllSipbRows('barang_masuk','id,barang_id,jumlah,harga_satuan,barang:barang_id(id,kategori_id,kategori:kategori_id(nama_kategori))',q=>q.order('id',{ascending:true})),
    fetchAllSipbRows('transaksi_keluar','tanggal_keluar,status',q=>q.gte('tanggal_keluar',since).order('tanggal_keluar').order('id',{ascending:true})),
    fetchAllSipbRows('stok_kuasi','id,barang_id,sisa_lembar,barang:barang_id(nama_barang,satuan)',q=>q.gt('sisa_lembar',0).order('id',{ascending:true}))
  ]);
  const barangQ={data:barangRows},masukQ={data:masukRows},keluarQ={data:keluarRows},catQ={data:categoryBarangRows},masukCatQ={data:masukCategoryRows},outQ={data:outgoingMonthRows},kuasiQ={data:kuasiRows};

  const barangData=barangQ.data||[];
  const masukData=masukQ.data||[];
  const keluarData=(keluarQ.data||[]).filter(x=>(x.status||'AKTIF')!=='DIBATALKAN');

  const totalBarang=barangData.length;
  const totalSisa=barangData.reduce((n,r)=>n+(Number(r.sisa)||0),0);
  const totalMasuk=masukData.reduce((n,r)=>n+(Number(r.jumlah)||0),0);
  const nominalMasuk=masukData.reduce((n,r)=>n+((Number(r.jumlah)||0)*(Number(r.harga_satuan)||0)),0);
  const totalKeluar=keluarData.length;

  const stockAlerts=barangData.filter(r=>Number(r.sisa||0)<=Number(r.stok_minimum||0)).sort((a,b)=>(Number(a.sisa)||0)-(Number(b.sisa)||0)||idCollator.compare(a.nama_barang||'',b.nama_barang||'')||Number(a.id)-Number(b.id));
  const outOfStock=stockAlerts.filter(r=>Number(r.sisa||0)<=0);
  const lowStock=stockAlerts.filter(r=>Number(r.sisa||0)>0);

  const kuasiMap={};
  (kuasiQ.data||[]).forEach(r=>{
    const id=r.barang_id;
    if(!kuasiMap[id])kuasiMap[id]={nama:r.barang?.nama_barang||'-',satuan:r.barang?.satuan||'',sisa:0};
    kuasiMap[id].sisa+=Number(r.sisa_lembar)||0;
  });
  const kuasiLow=Object.values(kuasiMap).filter(r=>r.sisa<=20).sort((a,b)=>a.sisa-b.sisa||idCollator.compare(a.nama||'',b.nama||''));

  const catMap={};
  (masukCatQ.data||[]).forEach(x=>{
    const n=x.barang?.kategori?.nama_kategori||'Tanpa Kategori';
    if(!catMap[n])catMap[n]={jenis:new Set(),jumlah:0,nilai:0};
    if(x.barang?.id!=null)catMap[n].jenis.add(x.barang.id);
    catMap[n].jumlah+=Number(x.jumlah)||0;
    catMap[n].nilai+=(Number(x.jumlah)||0)*(Number(x.harga_satuan)||0);
  });
  const catEntries=Object.entries(catMap)
    .map(([name,v])=>[name,{jenis:v.jenis.size,jumlah:v.jumlah,nilai:v.nilai}])
    .sort((a,b)=>b[1].nilai-a[1].nilai||idCollator.compare(a[0],b[0]));
  const catSummaryRows=catEntries.map(([name,v])=>
    '<tr><td><strong>'+esc(name)+'</strong></td><td class="right">'+v.jenis.toLocaleString('id-ID')+'</td><td class="right">'+v.jumlah.toLocaleString('id-ID')+'</td><td class="right">'+rupiah(v.nilai)+'</td></tr>'
  ).join('');

  // Keterangan pada form Barang Masuk bersifat per-transaksi.
  // Karena itu Dashboard harus membaca barang_masuk.keterangan, bukan hanya barang.keterangan.
  // Baris hanya digabung bila nama + keterangan + harga + satuan benar-benar sama.
  const masterById=new Map(barangData.map(r=>[Number(r.id),r]));
  const rekapMap=new Map();

  masukData.forEach(r=>{
    const master=masterById.get(Number(r.barang_id))||r.barang||{};
    const nama=String(master.nama_barang||'-').trim();
    const keterangan=String(r.keterangan||master.keterangan||'').trim();
    const satuan=String(master.satuan||r.barang?.satuan||'-').trim();
    const harga=Number(r.harga_satuan)||0;
    const jumlah=Number(r.jumlah)||0;
    const kode=String(master.kode_barang||'').trim();
    const key=[
      kode.toLocaleLowerCase('id-ID'),
      String(master.id??r.barang_id??'').trim(),
      nama.toLocaleLowerCase('id-ID'),
      keterangan.toLocaleLowerCase('id-ID'),
      String(harga),
      satuan.toLocaleLowerCase('id-ID')
    ].join('¦');

    const existing=rekapMap.get(key);
    if(existing){
      existing.jumlah+=jumlah;
      existing.sourceCount++;
    }else{
      rekapMap.set(key,{
        kode:String(master.kode_barang||'').trim(),
        nama,keterangan,satuan,harga,jumlah,
        sourceCount:1,
        barangIds:new Set([Number(r.barang_id)])
      });
    }
  });

  // Master lama yang belum memiliki histori Barang Masuk tetap ditampilkan.
  barangData.filter(r=>!masukData.some(m=>Number(m.barang_id)===Number(r.id))).forEach(r=>{
    const kode=String(r.kode_barang||'').trim();
    const nama=String(r.nama_barang||'-').trim();
    const keterangan=String(r.keterangan||'').trim();
    const satuan=String(r.satuan||'-').trim();
    const harga=Number(r.harga_terakhir)||0;
    const key=[
      nama.toLocaleLowerCase('id-ID'),
      keterangan.toLocaleLowerCase('id-ID'),
      String(harga),
      satuan.toLocaleLowerCase('id-ID')
    ].join('¦');
    if(!rekapMap.has(key)){
      rekapMap.set(key,{kode,nama,keterangan,satuan,harga,jumlah:0,sourceCount:0,barangIds:new Set([Number(r.id)])});
    }
  });

  const rekapBarang=[...rekapMap.values()].sort((a,b)=>
    a.nama.localeCompare(b.nama,'id',{sensitivity:'base'})||
    a.keterangan.localeCompare(b.keterangan,'id',{sensitivity:'base'})||
    a.harga-b.harga
  );

  const rekapRows=rekapBarang.map((r,i)=>
    '<tr><td class="id-cell">'+(i+1)+'</td>'+
    '<td><strong>'+esc(r.nama)+'</strong>'+(r.kode?'<small class="rekap-kode">'+esc(r.kode)+'</small>':'')+'</td>'+
    '<td>'+esc(r.keterangan||'-')+'</td>'+
    '<td class="right">'+rupiah(r.harga)+'</td>'+
    '<td class="right">'+r.jumlah.toLocaleString('id-ID')+'</td>'+
    '<td>'+esc(r.satuan)+'</td>'+
    '<td class="right">'+rupiah(r.jumlah*r.harga)+'</td></tr>'
  ).join('');

  const rekapTotalQty=rekapBarang.reduce((n,r)=>n+r.jumlah,0);

  const monthMap={};
  for(let i=5;i>=0;i--){
    const d=new Date(now.getFullYear(),now.getMonth()-i,1);
    const key=d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0');
    monthMap[key]=0;
  }
  (outQ.data||[]).filter(x=>(x.status||'AKTIF')!=='DIBATALKAN').forEach(x=>{
    const d=new Date(x.tanggal_keluar);
    const key=d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0');
    if(key in monthMap)monthMap[key]++;
  });
  const monthLabels=Object.keys(monthMap).map(k=>{
    const [y,m]=k.split('-');
    return new Intl.DateTimeFormat('id-ID',{month:'short'}).format(new Date(Number(y),Number(m)-1,1));
  });

  window.SIPB_DASHBOARD_CHARTS={
    categoryLabels:catEntries.slice(0,8).map(x=>x[0]),
    categoryData:catEntries.slice(0,8).map(x=>x[1].jenis),
    monthLabels,
    monthData:Object.values(monthMap)
  };

  const alertList=stockAlerts.slice(0,6).map(r=>{
    const zero=Number(r.sisa||0)<=0;
    return '<div class="stock-alert-row '+(zero?'danger':'warning')+'"><span class="stock-alert-icon">'+navSvg(zero?'barang_keluar':'barang')+'</span><div><strong>'+esc(r.nama_barang)+'</strong><small>Stok '+(Number(r.sisa)||0)+' '+esc(r.satuan||'')+' · Minimum '+(Number(r.stok_minimum)||0)+'</small></div><span class="stock-alert-value">'+(zero?'Habis':'Menipis')+'</span></div>';
  }).join('');

  return '<section class="welcome card"><div class="welcome-copy"><span class="eyebrow">DASHBOARD</span><h2>Selamat Datang</h2><p>Sistem Informasi Pengurus Barang untuk administrasi persediaan UPTD PPD Malingping.</p><div class="welcome-meta"><span class="top-separator" aria-hidden="true"></span><span>•</span><span>'+new Intl.DateTimeFormat('id-ID',{dateStyle:'full'}).format(now)+'</span></div></div><div class="welcome-emblem"><img src="'+BANTEN_LOGO+'" alt="Lambang Provinsi Banten"><div><strong>PEMERINTAH PROVINSI BANTEN</strong><span>UPTD PPD MALINGPING</span></div></div></section>'+
  '<section class="stats-grid"><div class="stat-card blue"><span class="stat-icon">'+navSvg('barang')+'</span><div><small>Total Barang</small><strong>'+totalBarang+'</strong><em>Data barang</em></div></div><div class="stat-card blue"><span class="stat-icon">'+navSvg('barang_masuk')+'</span><div><small>Nilai Barang Masuk</small><strong>'+rupiah(nominalMasuk)+'</strong><em>Total nilai penerimaan</em></div></div><div class="stat-card green"><span class="stat-icon">'+navSvg('barang_masuk')+'</span><div><small>Jumlah Barang Masuk</small><strong>'+totalMasuk.toLocaleString('id-ID')+'</strong><em>Total kuantitas masuk</em></div></div><div class="stat-card red"><span class="stat-icon">'+navSvg('barang_keluar')+'</span><div><small>Barang Keluar</small><strong>'+totalKeluar+'</strong><em>Transaksi aktif</em></div></div><div class="stat-card purple"><span class="stat-icon">'+navSvg('stock_opname')+'</span><div><small>Sisa Stok</small><strong>'+totalSisa.toLocaleString('id-ID')+'</strong><em>Total stok saat ini</em></div></div></section>'+
  '<section class="stock-alert-center card"><div class="section-head"><div><span class="eyebrow">PERINGATAN PERSEDIAAN</span><h3>Pusat Peringatan Stok</h3><p>Barang yang sudah habis atau berada di bawah batas stok minimum.</p></div><div class="stock-alert-counts"><span class="alert-count danger"><strong>'+outOfStock.length+'</strong><small>Habis</small></span><span class="alert-count warning"><strong>'+lowStock.length+'</strong><small>Menipis</small></span><span class="alert-count kuasi"><strong>'+kuasiLow.length+'</strong><small>Kuasi ≤ 20</small></span></div></div><div class="stock-alert-layout"><div class="stock-alert-list">'+(alertList||'<div class="stock-alert-empty"><span>✓</span><div><strong>Stok aman</strong><small>Tidak ada barang yang berada di bawah batas minimum.</small></div></div>')+'</div><div class="stock-alert-side"><div class="stock-alert-side-title">Ringkasan cepat</div><div class="stock-alert-metric"><span>Barang perlu perhatian</span><strong>'+stockAlerts.length+'</strong></div><div class="stock-alert-metric"><span>Batch Kuasi menipis</span><strong>'+kuasiLow.length+'</strong></div><button class="ghost" data-page="barang">Buka Data Barang <span aria-hidden="true">→</span></button></div></div></section>'+
  '<section class="card page-card category-summary-card"><div class="section-head"><div><span class="eyebrow">RINGKASAN KATEGORI</span><h3>Jumlah Barang dan Nominal Berdasarkan Kategori</h3><p>Rekap jenis barang, jumlah masuk, dan nilai penerimaan berdasarkan transaksi Barang Masuk.</p></div></div><div class="table-wrap"><table><thead><tr><th>Kategori</th><th>Jenis Barang</th><th>Jumlah Masuk</th><th>Nominal Barang Masuk</th></tr></thead><tbody>'+(catSummaryRows||emptyRow(4))+'</tbody></table></div></section>'+
  '<section class="charts-grid"><article class="card chart-card"><div class="section-head"><div><span class="eyebrow">DISTRIBUSI</span><h3>Barang berdasarkan kategori</h3><p>Delapan kategori dengan jumlah barang terbanyak.</p></div></div><div class="chart-wrap"><canvas id="categoryChart"></canvas></div></article><article class="card chart-card"><div class="section-head"><div><span class="eyebrow">AKTIVITAS</span><h3>Barang keluar per bulan</h3><p>Enam bulan terakhir, transaksi aktif.</p></div></div><div class="chart-wrap"><canvas id="outgoingChart"></canvas></div></article></section>'+
  '<section class="card recent dashboard-rekap-barang"><div class="section-head"><div><span class="eyebrow">REKAP BARANG MASUK</span><h3>Daftar / Rekap Barang</h3><p>Keterangan diambil langsung dari transaksi Barang Masuk. Nama barang yang sama dibedakan berdasarkan satuan dan spesifikasi; perbedaan harga dicatat pada penerimaan dan lapisan FIFO.</p></div><div class="kartu-head-actions"><span class="status-pill">'+rekapBarang.length+' baris</span><span class="status-pill">'+rekapTotalQty.toLocaleString('id-ID')+' masuk</span></div></div><div class="table-wrap"><table id="dashboardBarangTable"><thead><tr><th>No.</th><th>Nama Barang</th><th>Keterangan</th><th>Harga Satuan</th><th>Jumlah Masuk</th><th>Satuan</th><th>Nilai Masuk</th></tr></thead><tbody>'+(rekapRows||emptyRow(7))+'</tbody></table></div></section>';
}
async function barangPage(){
  const [data,k,masuk]=await Promise.all([
    fetchAllSipbRows('barang','*, kategori:kategori_id(nama_kategori)',q=>q.order('nama_barang',{ascending:true}).order('keterangan',{ascending:true,nullsFirst:false}).order('kode_barang',{ascending:true,nullsFirst:false}).order('id',{ascending:true})),
    fetchAllSipbRows('kategori','*',q=>q.order('nama_kategori').order('id',{ascending:true})),
    fetchAllSipbRows('barang_masuk','id,barang_id,keterangan,harga_satuan,tanggal_masuk',q=>q.order('tanggal_masuk',{ascending:false}).order('id',{ascending:false}))
  ]);

  // Keterangan pada Barang Masuk merupakan keterangan per-transaksi.
  // Untuk Data Barang, tampilkan seluruh keterangan unik yang pernah
  // tercatat untuk barang tersebut; keterangan Master tetap menjadi fallback.
  const ketMap=new Map();
  (masuk||[]).forEach(r=>{
    const id=Number(r.barang_id);
    const ket=String(r.keterangan||'').trim();
    if(!id||!ket)return;
    if(!ketMap.has(id))ketMap.set(id,[]);
    const arr=ketMap.get(id);
    if(!arr.some(x=>x.toLocaleLowerCase('id-ID')===ket.toLocaleLowerCase('id-ID')))arr.push(ket);
  });

  const rows=(data||[]).map(r=>{
    const fromMasuk=ketMap.get(Number(r.id))||[];
    const masterKet=String(r.keterangan||'').trim();
    const merged=[...fromMasuk];
    if(masterKet&&!merged.some(x=>x.toLocaleLowerCase('id-ID')===masterKet.toLocaleLowerCase('id-ID')))merged.unshift(masterKet);
    return {...r,keterangan_tampil:merged.join(' · ')};
  });

  return `<section class="card page-card"><div class="section-head"><div><span class="eyebrow">MASTER DATA</span><h2>Data Barang</h2><p>Kelola data barang, kode sumber, dan stok persediaan.</p></div>${profile?.role==='admin'?'<div class="kartu-head-actions"><button type="button" class="ghost" id="importPersediaan">⇧ Import Persediaan</button><button class="primary" id="addBarang">＋ Tambah Barang</button></div>':''}</div><div class="filter-bar"><div class="search-box">⌕<input id="barangSearch" placeholder="Cari kode, nama, keterangan, tipe, merk, atau satuan..."></div><select id="barangFilter"><option value="">Semua kategori</option>${(k||[]).map(x=>`<option value="${x.id}">${esc(x.nama_kategori)}</option>`).join('')}</select><select id="barangStatus"><option value="active">Barang Aktif</option><option value="archived">Barang Diarsipkan</option><option value="all">Semua Status</option></select><button type="button" class="ghost btn-sm filter-reset" id="barangResetFilters">Reset Filter</button><span id="barangCount" class="result-count">${data?.length||0} data</span></div><div class="table-wrap master-barang-table-wrap"><table id="barangTable" class="master-barang-table"><thead><tr><th>ID</th><th>Kode Barang</th><th>Nama Barang</th><th>Keterangan</th><th>Kategori</th><th>Tipe</th><th>Merk</th><th>Satuan</th><th>Harga Terakhir</th><th>Stok</th><th>Aksi</th></tr></thead><tbody>${rows.map(barangRow).join('')||emptyRow(11)}</tbody></table></div></section>`
}
function barangRow(r){
  const low=Number(r.sisa??0)<=Number(r.stok_minimum??0);
  const ket=String(r.keterangan_tampil??r.keterangan??'').trim();
  const archived=!!r.is_archived;
  const archiveAction=profile?.role==='admin'
    ?'<button class="btn-sm '+(archived?'':'danger')+' archive-barang" data-id="'+r.id+'" data-archived="'+(archived?'1':'0')+'">'+(archived?'Pulihkan':'Arsipkan')+'</button>'
    :'';
  const purgeAction=profile?.role==='admin'&&isTestBarangName(r.nama_barang)
    ?'<button class="btn-sm danger purge-test-barang" data-id="'+r.id+'" data-name="'+esc(r.nama_barang)+'" title="Hapus permanen khusus data uji">Hapus Data Uji</button>'
    :'';
  return `<tr data-sort-key="${r.id}" data-search="${esc([r.kode_barang,r.nama_barang,ket,r.tipe,r.merk,r.satuan,r.kategori?.nama_kategori].join(' '))}" data-kategori="${r.kategori_id||''}" data-archived="${archived?'1':'0'}"><td class="id-cell">#${r.id}<br><small>${archived?'Diarsipkan':'Aktif'}</small></td><td><small>${esc(r.kode_barang||"-")}</small></td><td><strong>${esc(r.nama_barang)}</strong></td><td>${esc(ket||'-')}</td><td>${esc(r.kategori?.nama_kategori||'-')}</td><td>${esc(r.tipe||'-')}</td><td>${esc(r.merk||'-')}</td><td>${esc(r.satuan||'-')}</td><td>${rupiah(r.harga_terakhir)}</td><td><span class="stock ${low?'low':''}">${formatAngka(r.sisa??0)}</span></td><td>${profile?.role==='admin'?'<div class="actions"><button class="btn-sm edit-barang" data-id="'+r.id+'">Edit</button>'+archiveAction+purgeAction+'</div>':'<span class="badge-soft">Lihat</span>'}</td></tr>`;
}
function emptyRow(n){return `<tr><td colspan="${n}" class="empty">Belum ada data.</td></tr>`}
async function showImportPersediaanModal(){
  const old=document.getElementById('importPersediaanModal');if(old)old.remove();
  const wrap=document.createElement('div');wrap.id='importPersediaanModal';wrap.className='modal-backdrop';
  wrap.innerHTML='<div class="modal-card user-create-modal"><div class="modal-head"><div><span class="eyebrow">MASTER DATA</span><h2>Import Persediaan</h2><p>Import saldo awal dan penambahan barang dari Excel.</p></div><button type="button" class="modal-close" aria-label="Tutup">×</button></div>'+
    '<div class="form-grid"><label>File Excel <input id="importPersediaanFile" type="file" accept=".xlsx,.xls"></label><div class="field-wide"><button type="button" class="ghost" id="downloadImportTemplate">↓ Unduh Template Excel</button><small class="field-hint">Template memiliki judul kolom yang dikenali sistem dan lembar petunjuk.</small></div></div>'+
    '<div class="alert-box"><strong>Format tanggal wajib:</strong> <b>DD/MM/YYYY</b> (tanggal/bulan/tahun), contohnya <b>02/01/2026</b>. Isi kolom <b>Tanggal Saldo Awal</b> dan <b>Tanggal Bertambah</b> pada setiap baris. Tanggal tidak akan diisi otomatis; baris dengan tanggal kosong akan ditolak.</div>'+
    '<div id="importPersediaanPreview" class="import-preview"><div class="badge-soft">Belum ada file dipilih.</div></div>'+
    '<div class="form-actions"><button type="button" class="primary" id="runImportPersediaan" disabled>Import ke SIPB</button><button type="button" class="ghost modal-cancel">Batal</button></div></div>';
  document.body.appendChild(wrap);
  const close=()=>wrap.remove();
  wrap.querySelector('.modal-close').onclick=close;
  wrap.querySelector('.modal-cancel').onclick=close;
  wrap.onclick=e=>{if(e.target===wrap)close()};
  const fileInput=wrap.querySelector('#importPersediaanFile'),preview=wrap.querySelector('#importPersediaanPreview'),run=wrap.querySelector('#runImportPersediaan');
  wrap.querySelector('#downloadImportTemplate').onclick=()=>{
    if(!window.XLSX)return toast('Library Excel belum tersedia. Muat ulang SIPB.','error');
    const headers=['Kode Barang','Nama Barang','Kategori','Satuan','Tipe','Merk','Keterangan','Tanggal Saldo Awal','Saldo Awal (Qty)','Saldo Awal (Nilai)','Tanggal Bertambah','Bertambah (Qty)','Bertambah (Nilai)'];
    const wb=window.XLSX.utils.book_new(),ws=window.XLSX.utils.aoa_to_sheet([headers]);
    ws['!cols']=headers.map((h,i)=>({wch:[0,1,2,4,5,6].includes(i)?26:(i===7||i===10?20:18)}));
    window.XLSX.utils.book_append_sheet(wb,ws,'Import SIPB');
    const guide=window.XLSX.utils.aoa_to_sheet([
      ['PETUNJUK IMPORT SIPB'],
      ['Isi data pada sheet Import SIPB di bawah baris judul kolom.'],
      ['Tanggal wajib DD/MM/YYYY, misalnya 31/12/2025.'],
      ['Tanggal Saldo Awal dan Tanggal Bertambah wajib diisi pada setiap baris.'],
      ['Qty harus bilangan bulat nol atau lebih. Nilai diisi dalam rupiah, tanpa teks Rp.'],
      ['Kode Barang wajib unik dan tidak boleh berulang dalam file atau Data Barang.'],
      ['Identitas ditentukan oleh Nama, Satuan, Keterangan/Spesifikasi, Tipe, dan Merk; harga bukan identitas barang.'],
      ['Nama sama dengan satuan atau spesifikasi berbeda boleh diimpor sebagai barang terpisah.'],
      ['Jika Qty bernilai 0, Nilai pada bagian tersebut juga harus 0.'],
      ['Maksimal 500 barang untuk satu kali import.']
    ]);
    guide['!cols']=[{wch:100}];
    window.XLSX.utils.book_append_sheet(wb,guide,'Petunjuk');
    window.XLSX.writeFile(wb,'Template-Import-Persediaan-SIPB.xlsx');
    toast('Template Excel berhasil diunduh.');
  };
  let importRows=[];
  fileInput.onchange=async()=>{
    importRows=[];run.disabled=true;
    const file=fileInput.files?.[0];
    if(!file){preview.innerHTML='<div class="badge-soft">Belum ada file dipilih.</div>';return}
    preview.innerHTML='<div class="loading-state"><div class="spinner"></div><span>Membaca file...</span></div>';
    try{
      if(!window.XLSX)throw new Error('Library Excel belum tersedia. Muat ulang SIPB.');
      // Baca tanggal Excel sebagai nomor serial, bukan Date lokal, untuk menghindari tanggal bergeser sehari karena zona waktu.
      const wb=window.XLSX.read(await file.arrayBuffer(),{type:'array',cellDates:false});
      const sheet=wb.Sheets['Import SIPB']||wb.Sheets[wb.SheetNames[0]];
      if(!sheet)throw new Error('Sheet Excel tidak ditemukan.');
      const raw=window.XLSX.utils.sheet_to_json(sheet,{defval:''});
      const excelDate=v=>{
        const makeISO=(year,month,day)=>{
          const y=Number(year),m=Number(month),d=Number(day);
          const dt=new Date(Date.UTC(y,m-1,d));
          if(dt.getUTCFullYear()!==y||dt.getUTCMonth()!==m-1||dt.getUTCDate()!==d)return '';
          return String(y).padStart(4,'0')+'-'+String(m).padStart(2,'0')+'-'+String(d).padStart(2,'0');
        };
        if(v instanceof Date&&!Number.isNaN(v.getTime())){
          return makeISO(v.getFullYear(),v.getMonth()+1,v.getDate());
        }
        if(typeof v==='number'&&Number.isFinite(v)&&v>20000){
          const dt=new Date(Date.UTC(1899,11,30)+Math.round(v)*86400000);
          if(!Number.isNaN(dt.getTime()))return makeISO(dt.getUTCFullYear(),dt.getUTCMonth()+1,dt.getUTCDate());
        }
        const s=String(v??'').trim();
        if(!s)return '';
        // Teks tanggal ditafsirkan sebagai DD/MM/YYYY (tanggal/bulan/tahun).
        let m=s.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})$/);
        if(m)return makeISO(m[3],m[2],m[1]);
        m=s.match(/^(\d{4})[\/.-](\d{1,2})[\/.-](\d{1,2})$/);
        return m?makeISO(m[1],m[2],m[3]):'';
      };
      const isValidImportISODate=v=>{
        if(!/^\d{4}-\d{2}-\d{2}$/.test(String(v||'')))return false;
        const parts=String(v).split('-').map(Number);
        const d=new Date(Date.UTC(parts[0],parts[1]-1,parts[2]));
        return d.getUTCFullYear()===parts[0]&&d.getUTCMonth()===parts[1]-1&&d.getUTCDate()===parts[2];
      };
      const formatImportDate=v=>{
        const m=String(v||'').match(/^(\d{4})-(\d{2})-(\d{2})$/);
        return m?m[3]+'/'+m[2]+'/'+m[1]:'-';
      };
      const excelNumber=v=>{
        if(typeof v==='number'&&Number.isFinite(v))return v;
        const s=String(v??'').trim().replace(/\s/g,'');
        if(!s)return 0;
        // Angka Indonesia: titik untuk ribuan, koma untuk desimal.
        // "1.234" dibaca 1234, sedangkan "1,25" dibaca 1.25.
        if(s.includes(',')){
          const normalized=s.replace(/\./g,'').replace(',','.');
          return /^-?\d+(?:\.\d+)?$/.test(normalized)?Number(normalized):NaN;
        }
        if((s.match(/\./g)||[]).length>1){
          const normalized=s.replace(/\./g,'');
          return /^-?\d+$/.test(normalized)?Number(normalized):NaN;
        }
        if(/^-?\d+\.\d{3}$/.test(s)){
          return Number(s.replace(/\./g,''));
        }
        return /^-?\d+(?:\.\d+)?$/.test(s)?Number(s):NaN;
      };
      const req=['Kode Barang','Nama Barang','Kategori','Satuan','Saldo Awal (Qty)','Saldo Awal (Nilai)','Bertambah (Qty)','Bertambah (Nilai)'];
      const missing=req.filter(h=>!Object.prototype.hasOwnProperty.call(raw[0]||{},h));
      if(missing.length)throw new Error('Kolom Excel kurang: '+missing.join(', '));
      const header=raw[0]||{};
      const hasSaldoDate=['Tanggal Saldo Awal','Tanggal Saldo'].some(h=>Object.prototype.hasOwnProperty.call(header,h));
      const hasAddDate=['Tanggal Bertambah','Tanggal Penambahan'].some(h=>Object.prototype.hasOwnProperty.call(header,h));
      if(!hasSaldoDate||!hasAddDate)throw new Error('Kolom tanggal wajib tersedia: Tanggal Saldo Awal dan Tanggal Bertambah. Format tanggal DD/MM/YYYY.');
      importRows=raw.map(r=>({
        kode_barang:String(r['Kode Barang']||'').trim(),
        nama_barang:String(r['Nama Barang']||'').trim(),
        kategori:String(r['Kategori']||'').trim(),
        satuan:String(r['Satuan']||'').trim(),
        tipe:String(r['Tipe']||'').trim(),
        merk:String(r['Merk']||'').trim(),
        keterangan:String(r['Keterangan']||r['Keterangan / Spesifikasi']||'').trim(),
        tanggal_saldo_awal:excelDate(r['Tanggal Saldo Awal']||r['Tanggal Saldo']),
        tanggal_bertambah:excelDate(r['Tanggal Bertambah']||r['Tanggal Penambahan']),
        saldo_qty:excelNumber(r['Saldo Awal (Qty)']),
        saldo_value:excelNumber(r['Saldo Awal (Nilai)']),
        bertambah_qty:excelNumber(r['Bertambah (Qty)']),
        bertambah_value:excelNumber(r['Bertambah (Nilai)'])
      })).filter(r=>r.kode_barang||r.nama_barang);
      if(!importRows.length)throw new Error('File Excel tidak berisi baris barang untuk diimpor. Tambahkan data di bawah judul kolom lalu pilih file kembali.');
      if(importRows.length>500)throw new Error('Maksimal 500 barang untuk satu kali import. Bagi file menjadi beberapa bagian.');
      const missingDate=importRows.findIndex(r=>!r.tanggal_saldo_awal||!r.tanggal_bertambah);
      if(missingDate>=0)throw new Error('Baris Excel '+(missingDate+2)+': Tanggal Saldo Awal dan Tanggal Bertambah wajib diisi dalam format DD/MM/YYYY (tanggal/bulan/tahun). Tidak ada tanggal otomatis.');
      const bad=importRows.findIndex(r=>{
        const nums=[r.saldo_qty,r.saldo_value,r.bertambah_qty,r.bertambah_value];
        return !r.kode_barang||!r.nama_barang||!r.kategori||!r.satuan||
          !nums.every(n=>Number.isFinite(n)&&n>=0)||
          !Number.isInteger(r.saldo_qty)||!Number.isInteger(r.bertambah_qty)||
          (r.saldo_qty===0&&r.saldo_value!==0)||
          (r.bertambah_qty===0&&r.bertambah_value!==0)||
          !isValidImportISODate(r.tanggal_saldo_awal)||
          !isValidImportISODate(r.tanggal_bertambah);
      });
      if(bad>=0)throw new Error('Data Excel pada baris '+(bad+2)+' tidak lengkap atau tidak valid. Periksa angka dan pastikan tanggal benar dengan format DD/MM/YYYY.');
      const dateOrderError=importRows.findIndex(r=>r.bertambah_qty>0&&r.tanggal_bertambah<r.tanggal_saldo_awal);
      if(dateOrderError>=0)throw new Error('Baris Excel '+(dateOrderError+2)+': Tanggal Bertambah tidak boleh lebih awal dari Tanggal Saldo Awal.');
      const seen=new Set();const dup=importRows.find(r=>{const k=r.kode_barang.toLowerCase();if(seen.has(k))return true;seen.add(k);return false});
      if(dup)throw new Error('Kode Barang duplikat di file: '+dup.kode_barang);
       const identitySeen=new Map();
       const duplicateIdentityInFile=importRows.find(r=>{
         const key=barangIdentityKey(r);
         if(identitySeen.has(key))return true;
         identitySeen.set(key,true);
         return false;
       });
       if(duplicateIdentityInFile)throw new Error('Ada identitas barang yang berulang di file (nama, satuan, dan spesifikasi sama). Satukan menjadi satu barang; perbedaan harga dicatat melalui transaksi Barang Masuk.');
       const existingItems=await fetchAllSipbRows('barang','id,kode_barang,nama_barang,keterangan,tipe,merk,satuan,is_archived',q=>q.order('id',{ascending:true}));
       const existingIdentity=importRows.map(r=>({row:r,match:existingItems.find(item=>barangIdentityKey(item)===barangIdentityKey(r))})).find(x=>x.match);
       if(existingIdentity)throw new Error(duplicateBarangIdentityMessage(existingIdentity.match)+' Import dibatalkan agar barang tidak terduplikasi.');
      const saldo=importRows.reduce((n,r)=>n+r.saldo_qty,0),tambah=importRows.reduce((n,r)=>n+r.bertambah_qty,0);
      const saldoNilai=importRows.reduce((n,r)=>n+r.saldo_value,0),tambahNilai=importRows.reduce((n,r)=>n+r.bertambah_value,0);
      const sample=importRows.slice(0,10).map((r,i)=>'<tr><td>'+(i+1)+'</td><td><small>'+esc(r.kode_barang)+'</small></td><td>'+esc(r.nama_barang)+'</td><td>'+esc(r.satuan||'-')+'</td><td>'+esc(r.keterangan||'-')+'</td><td>'+esc(r.tipe||'-')+'</td><td>'+esc(r.merk||'-')+'</td><td>'+formatImportDate(r.tanggal_saldo_awal)+'</td><td>'+formatImportDate(r.tanggal_bertambah)+'</td><td class="right">'+r.saldo_qty.toLocaleString('id-ID')+'</td><td class="right">'+rupiah(r.saldo_value)+'</td><td class="right">'+r.bertambah_qty.toLocaleString('id-ID')+'</td><td class="right">'+rupiah(r.bertambah_value)+'</td></tr>').join('');
      preview.innerHTML='<div class="detail-grid"><div><small>Barang</small><strong>'+importRows.length+'</strong></div><div><small>Qty Saldo Awal</small><strong>'+saldo.toLocaleString('id-ID')+'</strong></div><div><small>Nilai Saldo Awal</small><strong>'+rupiah(saldoNilai)+'</strong></div><div><small>Qty Bertambah</small><strong>'+tambah.toLocaleString('id-ID')+'</strong></div><div><small>Nilai Bertambah</small><strong>'+rupiah(tambahNilai)+'</strong></div></div><div class="table-wrap"><table><thead><tr><th>No</th><th>Kode</th><th>Barang</th><th>Satuan</th><th>Keterangan</th><th>Tipe</th><th>Merk</th><th>Tgl Saldo</th><th>Tgl Bertambah</th><th>Qty Saldo</th><th>Nilai Saldo</th><th>Qty Tambah</th><th>Nilai Tambah</th></tr></thead><tbody>'+sample+'</tbody></table></div><p class="note">Tanggal dibaca dari Excel per baris. Kolom Keterangan bersifat opsional. Preview 10 baris pertama. Harga bukan identitas barang; seluruh '+importRows.length+' barang akan diproses.</p>';
      run.disabled=false;
    }catch(err){preview.innerHTML='<div class="alert">'+esc(err?.message||String(err))+'</div>'}
  };
  run.onclick=async()=>{
    if(!importRows.length)return;
    run.disabled=true;run.textContent='Mengimpor...';
    try{
      const {data,error}=await client.rpc('import_rekap_persediaan',{p_rows:importRows});
      if(error)throw error;
      toast('Import berhasil: '+(data?.barang||importRows.length)+' barang dan '+(data?.penerimaan||0)+' histori penerimaan.');
      close();renderApp('barang');
    }catch(err){run.disabled=false;run.textContent='Import ke SIPB';fail(err)}
  };
}
function normalizeBarangIdentityPart(value, dashIsBlank=false){
  let normalized=String(value??'').trim().replace(/\s+/g,' ').toLocaleLowerCase('id-ID');
  if(dashIsBlank&&normalized==='-')normalized='';
  return normalized;
}
function barangIdentityKey(row){
  return [normalizeBarangIdentityPart(row?.nama_barang),normalizeBarangIdentityPart(row?.satuan),
    normalizeBarangIdentityPart(row?.keterangan),normalizeBarangIdentityPart(row?.tipe,true),
    normalizeBarangIdentityPart(row?.merk,true)].join('¦');
}
async function findDuplicateBarangIdentity(payload, excludeId=null){
  if(!normalizeBarangIdentityPart(payload?.nama_barang)||!normalizeBarangIdentityPart(payload?.satuan))return null;
  const rows=await fetchAllSipbRows('barang','id,kode_barang,nama_barang,keterangan,tipe,merk,satuan,is_archived',q=>q.order('id',{ascending:true}));
  const key=barangIdentityKey(payload);
  return rows.find(row=>String(row.id)!==String(excludeId??'')&&barangIdentityKey(row)===key)||null;
}
function duplicateBarangIdentityMessage(row){
  const code=row.kode_barang?' · Kode '+row.kode_barang:'';
  return 'Identitas barang ini sudah terdaftar pada Data Barang (ID #'+row.id+code+'). Nama, satuan, dan spesifikasinya sama. Gunakan data tersebut; harga pembelian yang berbeda dicatat melalui Barang Masuk dan dihitung FIFO.'+(row.is_archived?' Data tersebut sedang diarsipkan; pulihkan terlebih dahulu.':'');
}
async function barangForm(id=null){
  let row={kode_barang:'',nama_barang:'',keterangan:'',kategori_id:'',tipe:'',merk:'',satuan:'',stok_minimum:0};
  if(id){
    const {data,error}=await client.from('barang').select('*').eq('id',id).single();
    if(error)throw error;
    row=data;
  }
  const k=await fetchAllSipbRows('kategori','*',q=>q.order('nama_kategori').order('id',{ascending:true}));
  return `<section class="card page-card"><div class="section-head"><div><span class="eyebrow">DATA BARANG</span><h2>${id?'Edit Barang':'Tambah Barang'}</h2><p>Informasi operasional persediaan.</p></div><button class="ghost" id="backBarang">← Kembali</button></div><div class="form-grid">
  <label>Kode Barang <input id="b_kode" value="${esc(row.kode_barang||"")}" maxlength="80" placeholder="Kode barang sumber"></label>
  <label>Nama Barang <input id="b_nama" value="${esc(row.nama_barang||'')}" maxlength="255"></label>
  <label style="grid-column:1/-1">Keterangan <textarea id="b_keterangan" rows="3" maxlength="500" placeholder="Keterangan khusus barang, spesifikasi, atau pembeda barang dengan nama yang sama...">${esc(row.keterangan||'')}</textarea></label>
  <label>Kategori <select id="b_kat"><option value="">- Pilih kategori -</option>${(k||[]).map(x=>`<option value="${x.id}" ${String(x.id)===String(row.kategori_id)?'selected':''}>${esc(x.nama_kategori)}</option>`).join('')}</select></label>
  <label>Tipe <input id="b_tipe" value="${esc(row.tipe||'')}"></label>
  <label>Merk <input id="b_merk" value="${esc(row.merk||'')}"></label>
  <label>Satuan <input id="b_satuan" value="${esc(row.satuan||'')}" required placeholder="Contoh: buah, rim, dus"></label>
  <label>Harga Terakhir (per unit) <input id="b_harga" type="text" inputmode="numeric" autocomplete="off" data-number-format="integer" min="0" value="${formatAngka(row.harga_terakhir||0)}"></label>
  <label>Stok Minimum <input id="b_min" type="text" inputmode="numeric" data-number-format="integer" min="0" value="${formatAngka(row.stok_minimum||0)}"></label>
  </div><p class="field-hint"><strong>Aturan identitas:</strong> Nama + Satuan + Keterangan/Spesifikasi + Tipe + Merk menentukan identitas barang. Nama yang sama boleh menjadi beberapa data jika satuan atau spesifikasinya berbeda. Harga tidak menjadi identitas; harga pembelian dicatat per transaksi Barang Masuk dan dihitung FIFO.</p><p class="field-hint">Harga Terakhir hanya merupakan nilai referensi. Perubahan harga pembelian berikutnya dicatat melalui Barang Masuk, bukan dengan membuat Data Barang baru.</p><div class="form-actions">${id?'<button type="button" class="ghost" id="correctStock">Koreksi Stok (Stock Opname)</button>':''}<button class="primary" id="saveBarang">${id?'Simpan Perubahan':'Simpan Barang'}</button><button class="ghost" id="cancelBarang">Batal</button></div></section>`
}
async function simple(title,table,cols){const {data,error}=await client.from(table).select('*').order('id',{ascending:false}).limit(200);if(error)throw error;return `<section class="card page-card"><div class="section-head"><div><span class="eyebrow">DATA SIPB</span><h2>${title}</h2><p>Maksimal 200 data terbaru.</p></div></div><div class="table-wrap"><table><thead><tr>${cols.map(x=>`<th>${x[1]}</th>`).join('')}</tr></thead><tbody>${(data||[]).map(row=>`<tr>${cols.map(x=>`<td>${esc(row[x[0]])}</td>`).join('')}</tr>`).join('')||emptyRow(cols.length)}</tbody></table></div></section>`}

async function barangMasukForm(){
  const canCreate=profile?.role==='admin';
  const [items,kats]=await Promise.all([
    fetchAllSipbRows('barang','id,nama_barang,satuan,kategori_id,tipe,merk,kode_barang,keterangan,kategori:kategori_id(id,nama_kategori)',q=>q.eq('is_archived',false).order('nama_barang',{ascending:true}).order('keterangan',{ascending:true,nullsFirst:false}).order('kode_barang',{ascending:true,nullsFirst:false}).order('id',{ascending:true})),
    fetchAllSipbRows('kategori','*',q=>q.order('nama_kategori').order('id',{ascending:true}))
  ]);
  return `<section class="card page-card"><div class="section-head"><div><span class="eyebrow">PENERIMAAN</span><h2>Rekam Barang Masuk</h2><p>Stok, transaksi penerimaan, dan batch Kuasi disimpan atomik. Untuk memperbaiki penerimaan yang sudah tersimpan, buka Riwayat Transaksi lalu pilih Koreksi Penerimaan.</p></div><div class="actions"><button type="button" class="primary" id="bulkMasuk">＋ Input Massal per Kategori</button><button type="button" class="ghost" data-page="riwayat">Riwayat & Koreksi</button><button class="ghost" id="backMasuk">← Kembali</button></div></div><div class="form-grid">
  <label>Barang yang sudah ada <select id="m_barang">${canCreate?'<option value="">＋ Barang baru</option>':''}${items.map(x=>`<option value="${x.id}" data-kode="${esc(x.kode_barang||'')}" data-kuasi="${String(x.kategori?.nama_kategori||'').toLowerCase().includes('kuasi')?'1':'0'}" data-kategori="${x.kategori_id||''}" data-satuan="${esc(x.satuan||'')}" data-tipe="${esc(x.tipe||'')}" data-merk="${esc(x.merk||'')}">${esc(x.nama_barang)} — ${esc(x.kode_barang||'Tanpa Kode')} · ${esc(x.satuan||'-')}</option>`).join('')}</select></label>
  <label>Kode Barang <input id="m_kode" maxlength="80" placeholder="Contoh: 01.01.01.001"><small class="field-hint">Barang lama ditampilkan otomatis; barang baru dapat diisi di sini.</small></label>
  <label${canCreate?'':' style="display:none"'}>Nama Barang Baru <input id="m_nama" placeholder="Isi jika memilih Barang baru"></label>
  <label${canCreate?'':' style="display:none"'}>Kategori Barang Baru <select id="m_kat"><option value="">- Pilih kategori -</option>${kats.map(x=>`<option value="${x.id}" data-kuasi="${String(x.nama_kategori||'').toLowerCase().includes('kuasi')?'1':'0'}">${esc(x.nama_kategori)}</option>`).join('')}</select></label>
  <label>Tipe <input id="m_tipe" value="-"></label><label>Merk <input id="m_merk" value="-"></label><label>Satuan <input id="m_satuan" placeholder="BUAH / PCS / KOTAK"></label>
  <label>Jumlah Masuk <input id="m_jumlah" type="text" inputmode="numeric" autocomplete="off" data-number-format="integer" min="1" value="1"></label><label>Harga Satuan <input id="m_harga" type="text" inputmode="numeric" autocomplete="off" data-number-format="integer" min="0" value="0"></label>
  <label>Sumber Dana <select id="m_sumber"><option>APBD</option><option>APBN</option><option>Lainnya</option></select></label>
  <label>Tanggal Masuk <div class="date-entry"><input id="m_tanggal" type="text" inputmode="numeric" maxlength="10" autocomplete="off" placeholder="DD/MM/YYYY" value="${isoDateToDMY(localDate())}" required><button type="button" class="ghost date-picker-trigger" data-date-picker="m_tanggal" title="Pilih tanggal" aria-label="Pilih tanggal masuk">▦</button><input class="native-date-picker" id="m_tanggal_picker" type="date" tabindex="-1" aria-hidden="true"></div><small class="field-hint">Format DD/MM/YYYY. Ketik tanggal atau pilih melalui ikon kalender.</small></label>
  <label>Nama Penyerah <input id="m_penyerah" required placeholder="Pihak ke Tiga"></label><label>Nama Penerima <input id="m_penerima" value="${esc(profile?.nama_lengkap||'')}"></label>
  <label class="field-wide">Keterangan / Spesifikasi <textarea id="m_keterangan" rows="3" maxlength="500" placeholder="Contoh: ukuran, warna, model, jenis, bahan, atau keterangan lain untuk membedakan nama barang yang sama"></textarea><small class="field-hint">Keterangan ini melekat pada transaksi Barang Masuk, bukan Data Barang.</small></label>
  </div><div id="masukKuasi" class="kuasi-box" style="display:none"><strong>📑 Batch Kuasi</strong><span>Isi rentang nomor seri yang diterima. Jumlah harus sama dengan rentang.</span><div class="form-grid"><label>No. Dus <input id="m_dus" placeholder="Contoh: 411"></label><label>No. Seri Awal <input id="m_awal" placeholder="A-001"></label><label>No. Seri Akhir <input id="m_akhir" placeholder="A-100"></label></div></div><div class="form-actions"><button class="primary" id="saveMasuk">Rekam & Tambah Stok</button><button class="ghost" id="cancelMasuk">Batal</button></div></section>`;
}

async function barangMasukBatchForm(){
  const items=await fetchAllSipbRows('barang','id,kode_barang,nama_barang,keterangan,satuan,kategori_id,harga_terakhir,kategori:kategori_id(id,nama_kategori)',q=>q.eq('is_archived',false).order('nama_barang',{ascending:true}).order('keterangan',{ascending:true,nullsFirst:false}).order('kode_barang',{ascending:true,nullsFirst:false}).order('id',{ascending:true}));
  const categoryMap=new Map();
  (items||[]).forEach(item=>{
    const id=Number(item.kategori_id);
    if(!id)return;
    const name=item.kategori?.nama_kategori||'Tanpa Kategori';
    const group=categoryMap.get(id)||{id,name,items:[]};
    group.items.push(item);
    categoryMap.set(id,group);
  });
  const groups=[...categoryMap.values()].sort((a,b)=>idCollator.compare(a.name,b.name));
  window.__sipbBatchReceiptGroups=groups;
  return '<section class="card page-card bulk-receipt-page">'+
    '<div class="section-head"><div><span class="eyebrow">PENERIMAAN MASSAL</span><h2>Barang Masuk per Kategori</h2><p>Pilih satu kategori, satu tanggal penerimaan, lalu isi jumlah dan harga untuk semua barang yang masuk pada hari tersebut.</p></div><div class="actions"><button type="button" class="ghost" id="cancelMasukBatch">← Kembali ke Barang Masuk</button></div></div>'+
    '<div class="bulk-receipt-guidance"><strong>Petunjuk:</strong> daftar barang akan otomatis menampilkan semua Master Barang aktif dari kategori yang dipilih. Isi jumlah pada barang yang diterima; barang yang tidak masuk biarkan kosong atau 0. Setiap barang tetap dibuat sebagai transaksi Barang Masuk tersendiri.</div>'+
    '<div class="form-grid bulk-receipt-common-fields">'+
      '<label>Kategori Barang<select id="mbKategori"><option value="">— Pilih kategori —</option>'+groups.map(g=>'<option value="'+g.id+'">'+esc(g.name)+' ('+g.items.length+' jenis)</option>').join('')+'</select></label>'+
      '<label>Tanggal Masuk<div class="date-entry"><input id="mbTanggal" type="text" inputmode="numeric" maxlength="10" autocomplete="off" placeholder="DD/MM/YYYY" value="'+isoDateToDMY(localDate())+'" required><button type="button" class="ghost date-picker-trigger" data-date-picker="mbTanggal" title="Pilih tanggal" aria-label="Pilih tanggal masuk">▦</button><input class="native-date-picker" id="mbTanggal_picker" type="date" tabindex="-1" aria-hidden="true"></div><small class="field-hint">Tanggal yang sama akan digunakan untuk seluruh barang.</small></label>'+
      '<label>Sumber Dana<select id="mbSumber"><option>APBD</option><option>APBN</option><option>Lainnya</option></select></label>'+
      '<label>Nama Penyerah<input id="mbPenyerah" value="Pihak ke Tiga" required></label>'+
      '<label>Nama Penerima<input id="mbPenerima" value="'+esc(profile?.nama_lengkap||'')+'" required></label>'+
    '</div>'+
    '<div class="bulk-receipt-toolbar"><div><strong>Daftar barang dalam kategori</strong><small id="mbCategoryDescription">Pilih kategori untuk memuat daftar barang.</small></div><div class="bulk-receipt-search"><span>⌕</span><input id="mbSearch" type="search" placeholder="Cari nama, kode, atau spesifikasi barang..." disabled></div></div>'+
    '<div id="mbKuasiHint" class="alert-box" style="display:none"><strong>Kategori Kuasi:</strong> isi nomor dus dan rentang seri pada setiap baris yang diterima. Jumlah harus sama dengan rentang nomor seri.</div>'+
    '<div id="mbItemsArea" class="bulk-receipt-items-area"><div class="bulk-receipt-empty">Pilih kategori terlebih dahulu untuk menampilkan barang.</div></div>'+
    '<div class="bulk-receipt-summary"><div><small>Jenis barang terisi</small><strong id="mbItemCount">0</strong></div><div><small>Total kuantitas</small><strong id="mbTotalQty">0</strong></div><div><small>Estimasi nilai penerimaan</small><strong id="mbTotalValue">Rp0</strong></div></div>'+
    '<div class="form-actions"><button type="button" class="primary" id="saveMasukBatch" disabled>Rekam Semua Barang & Tambah Stok</button><button type="button" class="ghost" id="cancelMasukBatchBottom">Batal</button></div>'+
    '<p class="field-hint">Penyimpanan dilakukan sekaligus. Bila salah satu barang tidak valid, seluruh batch dibatalkan dan tidak ada stok yang berubah.</p></section>';
}
function bulkReceiptRows(items,isKuasi){
  const rows=(items||[]).map((item,index)=>{
    const search=[item.kode_barang,item.nama_barang,item.keterangan,item.satuan].join(' ');
    return '<tr data-barang-id="'+Number(item.id)+'" data-search="'+esc(search)+'">'+
      '<td class="bulk-receipt-item"><strong>'+esc(item.nama_barang||'-')+'</strong><small>'+esc(item.kode_barang||'Tanpa Kode')+' · '+esc(item.satuan||'-')+'</small>'+(item.keterangan?'<span>'+esc(item.keterangan)+'</span>':'')+'</td>'+
      '<td><input class="mbJumlah" type="text" inputmode="numeric" autocomplete="off" data-number-format="integer" placeholder="0" aria-label="Jumlah masuk '+esc(item.nama_barang)+'"></td>'+
      '<td><input class="mbHarga" type="text" inputmode="numeric" autocomplete="off" data-number-format="integer" value="'+formatAngka(item.harga_terakhir||0)+'" aria-label="Harga satuan '+esc(item.nama_barang)+'"></td>'+
      (isKuasi?'<td><input class="mbDus" type="text" placeholder="No. dus"></td><td><input class="mbAwal" type="text" placeholder="A-001"></td><td><input class="mbAkhir" type="text" placeholder="A-100"></td>':'')+
      '<td><input class="mbKeterangan" type="text" maxlength="500" placeholder="Opsional"></td></tr>';
  }).join('');
  const count=isKuasi?7:4;
  return '<div class="bulk-receipt-table-wrap"><table id="mbItemsTable"><thead><tr><th>Nama Barang / Kode / Satuan</th><th>Jumlah Masuk</th><th>Harga Satuan (Rp)</th>'+(isKuasi?'<th>No. Dus</th><th>Seri Awal</th><th>Seri Akhir</th>':'')+'<th>Keterangan</th></tr></thead><tbody>'+ (rows||emptyRow(count)) +'</tbody></table></div>';
}
async function bindMasukBatchForm(){
  bindDMYDateInput($('mbTanggal'));
  bindCalendarDatePicker('mbTanggal');
  const groups=window.__sipbBatchReceiptGroups||[];
  const area=$('mbItemsArea'),category=$('mbKategori'),search=$('mbSearch'),save=$('saveMasukBatch');
  $('cancelMasukBatch').onclick=()=>renderApp('barang_masuk');
  $('cancelMasukBatchBottom').onclick=()=>renderApp('barang_masuk');
  const calculate=()=>{
    const rows=[...(area.querySelectorAll('tr[data-barang-id]')||[])];
    let selected=0,totalQty=0,totalValue=0;
    rows.forEach(row=>{
      const qty=parseAngka(row.querySelector('.mbJumlah')?.value||'');
      const price=parseAngka(row.querySelector('.mbHarga')?.value||'');
      const subtotal=qty>0?qty*price:0;
      if(qty>0)selected++;
      totalQty+=qty>0?qty:0;
      totalValue+=subtotal;
      const amount=row.querySelector('.mbSubtotal');
      if(amount)amount.textContent=rupiah(subtotal);
    });
    $('mbItemCount').textContent=selected.toLocaleString('id-ID');
    $('mbTotalQty').textContent=totalQty.toLocaleString('id-ID');
    $('mbTotalValue').textContent=rupiah(totalValue);
    save.disabled=selected===0;
  };
  const filterRows=()=>{
    const query=search.value||'';
    let shown=0;
    area.querySelectorAll('tr[data-barang-id]').forEach(row=>{
      const ok=matchesSearch(row.dataset.search||'',query);
      row.style.display=ok?'':'none';
      if(ok)shown++;
    });
    const total=category.value?groups.find(g=>String(g.id)===category.value)?.items.length||0:0;
    $('mbCategoryDescription').textContent=category.value
      ?shown.toLocaleString('id-ID')+' dari '+total.toLocaleString('id-ID')+' jenis barang ditampilkan. Isi hanya barang yang benar-benar diterima.'
      :'Pilih kategori untuk memuat daftar barang.';
  };
  const renderCategory=()=>{
    const group=groups.find(g=>String(g.id)===String(category.value));
    search.disabled=!group;
    search.value='';
    if(!group){
      area.innerHTML='<div class="bulk-receipt-empty">Pilih kategori terlebih dahulu untuk menampilkan barang.</div>';
      $('mbKuasiHint').style.display='none';
      $('mbCategoryDescription').textContent='Pilih kategori untuk memuat daftar barang.';
      calculate();
      return;
    }
    const isKuasi=/kuasi/i.test(group.name);
    area.innerHTML=bulkReceiptRows(group.items,isKuasi);
    $('mbKuasiHint').style.display=isKuasi?'block':'none';
    filterRows();
    area.querySelectorAll('.mbJumlah,.mbHarga').forEach(input=>input.addEventListener('input',calculate));
    calculate();
  };
  category.addEventListener('change',renderCategory);
  search.addEventListener('input',filterRows);
  save.onclick=async()=>{
    const kategoriId=Number(category.value);
    if(!kategoriId)return toast('Pilih kategori barang terlebih dahulu.','error');
    const tanggal=dateInputToISO($('mbTanggal').value);
    if(!tanggal)return toast('Tanggal Masuk wajib diisi dengan format DD/MM/YYYY yang benar.','error');
    const penyerah=$('mbPenyerah').value.trim(),penerima=$('mbPenerima').value.trim();
    if(!penyerah)return toast('Nama penyerah wajib diisi.','error');
    if(!penerima)return toast('Nama penerima wajib diisi.','error');
    const group=groups.find(g=>Number(g.id)===kategoriId);
    const isKuasi=/kuasi/i.test(group?.name||'');
    const items=[];
    for(const row of area.querySelectorAll('tr[data-barang-id]')){
      const qtyRaw=String(row.querySelector('.mbJumlah')?.value||'').trim();
      const jumlah=parseAngka(qtyRaw);
      if(!qtyRaw||jumlah===0)continue;
      if(!Number.isInteger(jumlah)||jumlah<1)return toast('Jumlah masuk harus bilangan bulat positif pada semua baris terisi.','error');
      const harga=parseAngka(row.querySelector('.mbHarga')?.value||'');
      if(!Number.isFinite(harga)||harga<0)return toast('Harga satuan tidak valid.','error');
      const item={
        barang_id:Number(row.dataset.barangId),
        jumlah,
        harga_satuan:harga,
        keterangan:row.querySelector('.mbKeterangan')?.value.trim()||null
      };
      if(item.keterangan&&item.keterangan.length>500)return toast('Keterangan maksimal 500 karakter.','error');
      if(isKuasi){
        item.nomor_dus=row.querySelector('.mbDus')?.value.trim()||null;
        item.nomor_awal=row.querySelector('.mbAwal')?.value.trim()||null;
        item.nomor_akhir=row.querySelector('.mbAkhir')?.value.trim()||null;
        if(!item.nomor_dus||!item.nomor_awal||!item.nomor_akhir)return toast('No. Dus, Seri Awal, dan Seri Akhir wajib diisi untuk setiap barang Kuasi yang diterima.','error');
      }
      items.push(item);
    }
    if(!items.length)return toast('Isi jumlah masuk pada minimal satu jenis barang.','error');
    if(items.length>100)return toast('Maksimal 100 jenis barang dalam satu batch.','error');
    save.disabled=true;save.textContent='Menyimpan '+items.length+' barang...';
    try{
      const result=await client.rpc('record_barang_masuk_batch',{
        p_kategori_id:kategoriId,
        p_items:items,
        p_sumber_dana:$('mbSumber').value,
        p_tanggal:tanggal,
        p_nama_penyerah:penyerah,
        p_nama_penerima:penerima
      });
      if(result.error)throw result.error;
      const count=Number(result.data?.count)||items.length;
      toast('Berhasil merekam '+count+' jenis barang masuk sekaligus. Seluruh stok dan FIFO diperbarui.');
      renderApp('barang_masuk');
    }catch(error){
      save.disabled=false;save.textContent='Rekam Semua Barang & Tambah Stok';
      fail(error);
    }
  };
}

async function barangKeluarForm(){const [items,pegawai]=await Promise.all([fetchAllSipbRows('barang','id,kode_barang,nama_barang,keterangan,satuan,sisa,kategori:kategori_id(id,nama_kategori)',q=>q.eq('is_archived',false).order('nama_barang',{ascending:true}).order('keterangan',{ascending:true,nullsFirst:false}).order('kode_barang',{ascending:true,nullsFirst:false}).order('id',{ascending:true})),fetchAllSipbRows('pegawai','id,nama_pegawai,nip,status_pegawai,jabatan,unit_kerja',q=>q.order('nama_pegawai').order('id',{ascending:true}))]);return `<section class="card page-card"><div class="section-head"><div><span class="eyebrow">DISTRIBUSI</span><h2>Rekam Barang Keluar</h2><p>Tanggal mundur didukung. Sistem memeriksa stok pada tanggal transaksi dan saldo saat ini, lalu menyusun ulang FIFO otomatis.</p></div><button class="ghost" id="backKeluar">← Kembali</button></div><div class="form-grid"><label>Tanggal Keluar <div class="date-entry"><input id="k_tanggal" type="text" inputmode="numeric" maxlength="10" autocomplete="off" placeholder="DD/MM/YYYY" value="${isoDateToDMY(localDate())}" required><button type="button" class="ghost date-picker-trigger" data-date-picker="k_tanggal" title="Pilih tanggal" aria-label="Pilih tanggal keluar">▦</button><input class="native-date-picker" id="k_tanggal_picker" type="date" tabindex="-1" aria-hidden="true"></div><small class="field-hint">Format DD/MM/YYYY. Ketik tanggal atau pilih melalui ikon kalender.</small></label><label>Penyerah (Gudang) <select id="k_penyerah"><option value="">- Pilih penyerah -</option>${pegawai.map(p=>`<option value="${esc(p.nama_pegawai)}" data-nip="${esc(p.nip||'')}" data-jabatan="${esc(p.jabatan||'')}" data-status="${esc(p.status_pegawai||'')}">${esc(p.nama_pegawai)}</option>`).join('')}</select></label><label>Jabatan Penyerah <input id="k_penyerah_jabatan" readonly></label><label>NIP Penyerah <input id="k_penyerah_nip" readonly></label><label>Penerima (Pemohon) <select id="k_penerima"><option value="">- Pilih pegawai -</option>${pegawai.map(p=>`<option value="${esc(p.nama_pegawai)}" data-nip="${esc(p.nip||'')}" data-jabatan="${esc(p.jabatan||'')}" data-status="${esc(p.status_pegawai||'')}">${esc(p.nama_pegawai)}</option>`).join('')}</select></label><label>Jabatan Penerima <input id="k_jabatan" readonly></label><label>NIP Penerima <input id="k_nip" readonly></label><label>Tujuan / Ruangan <input id="k_tujuan" placeholder="Otomatis dari Unit Kerja/Ruangan Penerima; dapat diedit" required></label></div><div class="section-head compact"><div><h3>Daftar Barang</h3><p>Tambahkan satu atau beberapa item.</p></div><button class="ghost" id="addItemKeluar">＋ Tambah Item</button></div><div id="keluarItems"></div><div class="form-actions"><button class="primary" id="saveKeluar">Rekam Transaksi & Kurangi Stok</button><button class="ghost" id="cancelKeluar">Batal</button></div></section>`}

function keluarItemRow(items){
  const id='ki_'+Math.random().toString(36).slice(2,9);
  const options=items.map(x=>{
    const kat=String(x.kategori?.nama_kategori||'').toLowerCase(),isKuasi=kat.includes('kuasi');
    return '<option value="'+x.id+'" data-stock="'+x.sisa+'" data-unit="'+esc(x.satuan||'')+'" data-kode="'+esc(x.kode_barang||'')+'" data-nama="'+esc(x.nama_barang||'')+'" data-keterangan="'+esc(x.keterangan||'')+'" data-kuasi="'+(isKuasi?'kuasi':'')+'">'+esc(x.nama_barang)+(x.kode_barang?' — '+esc(x.kode_barang):'')+(x.keterangan?' · '+esc(x.keterangan):'')+' — stok '+x.sisa+' '+esc(x.satuan||'')+(isKuasi?' — FIFO Kuasi':'')+'</option>';
  }).join('');
  return '<div class="transaction-row" data-row="'+id+'">'+
    '<div class="barang-picker">'+
      '<div class="barang-search-wrap"><span class="barang-search-icon">⌕</span><input class="ki-search" type="search" autocomplete="off" placeholder="Cari kode, nama, atau keterangan barang..."><button type="button" class="ki-clear" title="Hapus pilihan" aria-label="Hapus pilihan">×</button></div>'+
      '<div class="ki-selected-info" aria-live="polite"></div>'+
      '<div class="ki-results" role="listbox"></div>'+
      '<select class="ki-barang" aria-hidden="true" tabindex="-1" style="display:none"><option value="">- Pilih barang -</option>'+options+'</select>'+
    '</div>'+
    '<input class="ki-jumlah" type="text" inputmode="numeric" data-number-format="integer" value="1" placeholder="Jumlah">'+
    '<span class="kuasi-hint" aria-live="polite"></span>'+
    '<button type="button" class="btn-sm danger remove-item" title="Hapus baris barang" aria-label="Hapus baris barang">×</button>'+
  '</div>';
}

async function stockOpnamePage(){
  const [rows,items]=await Promise.all([
    fetchAllSipbRows('riwayat_opname','*,barang:barang_id(kode_barang,nama_barang,satuan,keterangan)',q=>q.order('tanggal_opname',{ascending:false}).order('id',{ascending:false})),
    fetchAllSipbRows('barang','id,nama_barang,sisa,satuan',q=>q.order('nama_barang',{ascending:true}).order('id',{ascending:true}))
  ]);
  const tableRows=(rows||[]).map(r=>{
    const search=[r.tanggal_opname,r.id,r.barang?.kode_barang,r.barang?.nama_barang,r.barang?.keterangan,r.petugas,r.keterangan,r.stok_sistem,r.stok_fisik,r.selisih].join(' ');
    return '<tr data-date="'+esc(r.tanggal_opname||'')+'" data-search="'+esc(search)+'">'+
      '<td>'+fmtDate(r.tanggal_opname)+'</td><td><strong>'+esc(r.barang?.nama_barang||'-')+'</strong><br><small>'+esc(r.barang?.kode_barang||'')+'</small></td>'+
      '<td>'+r.stok_sistem+'</td><td>'+r.stok_fisik+'</td><td><span class="stock '+(r.selisih<0?'low':'')+'">'+(r.selisih>0?'+':'')+r.selisih+'</span></td>'+
      '<td>'+esc(r.petugas||'-')+'</td><td>'+esc(r.keterangan||'-')+'</td>'+
      '<td>'+(profile?.role==='admin'?'<button class="btn-sm opname-correct" data-id="'+r.id+'">Koreksi</button>':'-')+'</td></tr>';
  }).join('');
  return '<section class="card page-card"><div class="section-head"><div><span class="eyebrow">PERSEDIAAN</span><h2>Stock Opname</h2><p>Penyesuaian stok fisik terhadap stok sistem.</p></div><button class="primary" id="addOpname">＋ Rekam Stock Opname</button></div>'+
    '<div class="filter-bar"><div class="search-box">⌕<input id="opnameSearch" type="search" placeholder="Cari tanggal, barang, kode, petugas, atau keterangan..."></div>'+
    '<label class="table-sort-control"><span>Dari</span><input id="opnameFrom" type="date"></label><label class="table-sort-control"><span>Sampai</span><input id="opnameTo" type="date"></label><button type="button" class="ghost btn-sm filter-reset" id="opnameResetFilters">Reset Filter</button><span class="result-count" id="opnameResultCount">'+(rows||[]).length+' data</span></div><div id="opnameRangeWarning" class="alert-box warning" style="display:none"></div>'+
    '<div class="table-wrap"><table id="stockOpnameTable"><thead><tr><th>Tanggal</th><th>Barang</th><th>Sistem</th><th>Fisik</th><th>Selisih</th><th>Petugas</th><th>Keterangan</th><th>Aksi</th></tr></thead><tbody>'+(tableRows||emptyRow(8))+'</tbody></table></div></section>';
}

async function kuasiPage(){
  const rows=await fetchAllSipbRows('stok_kuasi','id,barang_id,prefix_huruf,panjang_digit,digit_awal,digit_akhir,digit_sekarang,sisa_lembar,tanggal_masuk,nomor_dus,barang:barang_id(nama_barang,satuan)',q=>q.gt('sisa_lembar',0).order('tanggal_masuk',{ascending:true}).order('id',{ascending:true}));
  const grouped={};
  rows.forEach(r=>{const k=r.barang_id;if(!grouped[k])grouped[k]=[];grouped[k].push(r)});
  const totalLembar=rows.reduce((n,r)=>n+(Number(r.sisa_lembar)||0),0);
  const itemCount=Object.keys(grouped).length;
  const firstByBarang=new Set(Object.values(grouped).map(g=>g[0]?.id));
  const batchRows=rows.map(r=>{
    const pad=Number(r.panjang_digit)||0,p=r.prefix_huruf||'';
    const awal=p+String(r.digit_awal).padStart(pad,'0'),akhir=p+String(r.digit_akhir).padStart(pad,'0'),sekarang=p+String(r.digit_sekarang).padStart(pad,'0');
    const first=firstByBarang.has(r.id);
    return '<tr class="kuasi-batch-row" data-id="'+r.id+'"><td><strong>'+esc(r.barang?.nama_barang||'-')+'</strong><br><small>'+esc(r.barang?.satuan||'')+'</small></td><td>'+fmtDate(r.tanggal_masuk)+'</td><td>'+esc(awal)+' → '+esc(akhir)+'</td><td><strong>'+esc(sekarang)+' → '+esc(akhir)+'</strong></td><td><span class="stock '+(Number(r.sisa_lembar)<=20?'low':'')+'">'+r.sisa_lembar+'</span></td><td>'+esc(r.nomor_dus||'-')+'</td><td>'+(first?'<span class="badge-soft success">FIFO berikutnya</span>':'<span class="badge-soft">Menunggu</span>')+'</td><td><button class="btn-sm view-kuasi" data-id="'+r.id+'">Detail</button></td></tr>';
  }).join('');
  return '<section class="card page-card"><div class="section-head"><div><span class="eyebrow">PERSEDIAAN BERSERI</span><h2>Stok Kuasi</h2><p>Pantau batch, rentang nomor, saldo lembar, dan antrean FIFO secara terperinci.</p></div><span class="status-pill">'+rows.length+' batch aktif</span></div>'+
  '<div class="kuasi-summary-grid"><div class="kartu-summary"><span class="kartu-summary-icon">'+navSvg('barang')+'</span><div><small>Item Kuasi</small><strong>'+itemCount+'</strong></div></div><div class="kartu-summary"><span class="kartu-summary-icon">'+navSvg('kartu')+'</span><div><small>Batch Aktif</small><strong>'+rows.length+'</strong></div></div><div class="kartu-summary"><span class="kartu-summary-icon">'+navSvg('stock_opname')+'</span><div><small>Total Lembar</small><strong>'+totalLembar.toLocaleString('id-ID')+'</strong></div></div><div class="kartu-summary '+(rows.some(r=>Number(r.sisa_lembar)<=20)?'attention':'')+'"><span class="kartu-summary-icon">'+navSvg('barang_keluar')+'</span><div><small>Batch Menipis</small><strong>'+rows.filter(r=>Number(r.sisa_lembar)<=20).length+'</strong></div></div></div>'+
  '<div class="alert-box kuasi-fifo-banner"><strong>FIFO aktif:</strong> batch paling lama pada masing-masing barang berada paling depan dalam antrean distribusi. Klik <b>Detail</b> untuk melihat informasi batch dan riwayat distribusi.</div>'+
  '<div class="table-wrap"><table id="kuasiTable"><thead><tr><th>Barang</th><th>Tgl Masuk</th><th>Rentang Batch</th><th>Nomor Berikutnya</th><th>Sisa</th><th>No. Dus</th><th>Status</th><th>Aksi</th></tr></thead><tbody>'+(batchRows||emptyRow(8))+'</tbody></table></div></section>';
}

async function showKuasiDetail(id){
  const {data:batch,error:be}=await client.from('stok_kuasi')
    .select('id,barang_id,prefix_huruf,panjang_digit,digit_awal,digit_akhir,digit_sekarang,sisa_lembar,tanggal_masuk,nomor_dus,barang:barang_id(nama_barang,satuan,merk,tipe)')
    .eq('id',id).single();
  if(be)throw be;
  const [allocations,legacy,batchRows]=await Promise.all([
    fetchAllSipbRows('transaksi_kuasi_alokasi','id,transaksi_keluar_id,detail_barang_keluar_id,jumlah,digit_awal,digit_akhir,created_at,transaksi:transaksi_keluar_id(id,tanggal_keluar,penerima_nama,penerima_jabatan,tujuan_ruangan,status,jenis_dokumen),detail:detail_barang_keluar_id(nomor_awal,nomor_akhir,nomor_dus)',q=>q.eq('stok_kuasi_id',id).order('id',{ascending:false})),
    fetchAllSipbRows('detail_barang_keluar','id,jumlah,nomor_awal,nomor_akhir,nomor_dus,transaksi:transaksi_keluar_id(id,status)',q=>q.eq('barang_id',batch.barang_id).order('id',{ascending:true})),
    fetchAllSipbRows('stok_kuasi','id',q=>q.eq('barang_id',batch.barang_id).order('id',{ascending:true}))
  ]);
  const batchIds=(batchRows||[]).map(r=>Number(r.id)).filter(Number.isFinite);
  const allAllocationRows=batchIds.length?await fetchAllSipbRowsByValues('transaksi_kuasi_alokasi','detail_barang_keluar_id','stok_kuasi_id',batchIds):[];
  const pad=Number(batch.panjang_digit)||0,p=batch.prefix_huruf||'';
  const awal=p+String(batch.digit_awal).padStart(pad,'0'),akhir=p+String(batch.digit_akhir).padStart(pad,'0'),sekarang=p+String(batch.digit_sekarang).padStart(pad,'0');
  const related=(allocations||[]).filter(r=>(r.transaksi?.status||'AKTIF')==='AKTIF');
  const allocatedDetailIds=new Set(allAllocationRows.map(r=>Number(r.detail_barang_keluar_id)));
  const legacyUntracked=(legacy||[]).filter(r=>(r.transaksi?.status||'AKTIF')==='AKTIF'&&!allocatedDetailIds.has(Number(r.id)));
  const box=document.createElement('div');box.className='modal-backdrop';
  box.innerHTML='<div class="modal-card kuasi-detail-modal"><div class="modal-head"><div><span class="eyebrow">DETAIL BATCH KUASI</span><h2>'+esc(batch.barang?.nama_barang||'-')+'</h2><p>'+esc(batch.barang?.satuan||'')+' · '+esc(batch.barang?.merk||'-')+' / '+esc(batch.barang?.tipe||'-')+'</p></div><button class="modal-close" aria-label="Tutup">×</button></div>'+
  '<div class="kuasi-detail-summary"><div><small>Tanggal Masuk</small><strong>'+fmtDate(batch.tanggal_masuk)+'</strong></div><div><small>No. Dus</small><strong>'+esc(batch.nomor_dus||'-')+'</strong></div><div><small>Rentang</small><strong>'+esc(awal)+' → '+esc(akhir)+'</strong></div><div><small>Nomor Berikutnya</small><strong>'+esc(sekarang)+'</strong></div><div><small>Sisa Lembar</small><strong>'+batch.sisa_lembar+'</strong></div></div>'+
  '<div class="alert-box"><strong>FIFO:</strong> histori di bawah diambil langsung dari <b>transaksi_kuasi_alokasi</b>, sehingga hubungan batch dan transaksi tidak lagi ditebak dari nomor dus/seri.</div>'+
  '<div class="section-head compact"><div><h3>Riwayat Distribusi Batch</h3><p>'+related.length+' alokasi tercatat secara exact.</p></div></div>'+
  '<div class="table-wrap"><table><thead><tr><th>Tanggal</th><th>Transaksi</th><th>Jumlah</th><th>Nomor Seri</th><th>No. Dus</th><th>Penerima</th><th>Tujuan</th></tr></thead><tbody>'+
  (related.map(r=>'<tr><td>'+fmtDate(r.transaksi?.tanggal_keluar)+'</td><td>#'+r.transaksi_keluar_id+'</td><td>'+r.jumlah+'</td><td>'+esc(r.detail?.nomor_awal&&r.detail?.nomor_akhir?r.detail.nomor_awal+' → '+r.detail.nomor_akhir:'-')+'</td><td>'+esc(r.detail?.nomor_dus||batch.nomor_dus||'-')+'</td><td>'+esc(r.transaksi?.penerima_nama||'-')+'</td><td>'+esc(r.transaksi?.tujuan_ruangan||'-')+'</td></tr>').join('')||emptyRow(7))+
  '</tbody></table></div>'+
  (legacyUntracked.length?'<div class="alert-box kuasi-legacy-warning"><strong>Catatan data lama:</strong> '+legacyUntracked.length+' detail Barang Keluar lama belum memiliki alokasi batch. Data tersebut tidak dimasukkan ke histori batch agar tidak menghasilkan hubungan yang keliru.</div>':'')+
  '</div>';
  document.body.appendChild(box);
  enhanceTables(box);
  const close=()=>box.remove();
  box.querySelector('.modal-close').onclick=close;
  box.onclick=e=>{if(e.target===box)close()};
}

async function kartuPage(){
  const items=await fetchAllSipbRows('barang','id,kode_barang,nama_barang,keterangan,satuan,merk,tipe,sisa,stok_minimum,harga_terakhir,kategori_id,kategori:kategori_id(id,nama_kategori)',q=>q.order('nama_barang',{ascending:true}).order('keterangan',{ascending:true,nullsFirst:false}).order('kode_barang',{ascending:true,nullsFirst:false}).order('id',{ascending:true}));
  const fifoMissing=e=>['42P01','PGRST205'].includes(e?.code)||/does not exist|could not find the table/i.test(e?.message||'');
  let fifoReady=true,layers=[];
  try{layers=await fetchAllSipbRows('sipb_fifo_layers','barang_id,sisa,harga_satuan',q=>q.order('id',{ascending:true}))}catch(e){if(!fifoMissing(e))throw e;fifoReady=false;}
  const fifoValues=new Map();
  layers.forEach(l=>{
    const key=Number(l.barang_id),value=(Number(l.sisa)||0)*(Number(l.harga_satuan)||0);
    fifoValues.set(key,(fifoValues.get(key)||0)+value);
  });
  const isKuasi=r=>/kuasi/i.test(r.kategori?.nama_kategori||'');
  const itemValue=r=>isKuasi(r)
    ?(Number(r.sisa)||0)*(Number(r.harga_terakhir)||0)
    :(fifoReady?(fifoValues.get(Number(r.id))||0):(Number(r.sisa)||0)*(Number(r.harga_terakhir)||0));
  const totalNilai=items.reduce((n,r)=>n+itemValue(r),0);
  const totalStok=items.reduce((n,r)=>n+(Number(r.sisa)||0),0);
  const needAttention=items.filter(r=>Number(r.sisa||0)<=Number(r.stok_minimum||0)).length;
  const categories=[...new Map(items.map(r=>[r.kategori_id,r.kategori?.nama_kategori||'Tanpa Kategori'])).entries()].sort((a,b)=>idCollator.compare(String(a[1]),String(b[1]))||Number(a[0]||0)-Number(b[0]||0));
  const fifoNote=fifoReady?'Nilai stok barang umum dihitung dari sisa lapisan FIFO.':'FIFO belum diaktifkan di database; nilai sementara memakai harga terakhir.';
  return '<section class="card page-card"><div class="section-head"><div><span class="eyebrow">PERSEDIAAN</span><h2>Kartu Persediaan</h2><p>Rekap saldo, harga pokok FIFO, dan seluruh mutasi per barang.</p><small>'+esc(fifoNote)+'</small></div><div class="kartu-head-actions"><span class="status-pill">'+items.length+' barang</span></div></div>'+
  '<div class="kartu-summary-grid"><div class="kartu-summary"><span class="kartu-summary-icon">'+navSvg('barang')+'</span><div><small>Total Barang</small><strong>'+items.length+'</strong></div></div><div class="kartu-summary"><span class="kartu-summary-icon">'+navSvg('stock_opname')+'</span><div><small>Total Saldo</small><strong>'+totalStok.toLocaleString('id-ID')+'</strong></div></div><div class="kartu-summary"><span class="kartu-summary-icon">'+navSvg('barang_masuk')+'</span><div><small>Nilai Persediaan</small><strong>'+rupiah(totalNilai)+'</strong></div></div><div class="kartu-summary '+(needAttention?'attention':'')+'"><span class="kartu-summary-icon">'+navSvg('barang_keluar')+'</span><div><small>Perlu Perhatian</small><strong>'+needAttention+'</strong></div></div></div>'+
  '<div class="filter-bar"><div class="search-box">⌕<input id="kartuSearch" placeholder="Cari kode, nama, keterangan, tipe, merk, atau kategori..."></div><select id="kartuFilterKategori"><option value="">Semua kategori</option>'+categories.map(x=>'<option value="'+esc(x[0]??'')+'">'+esc(x[1])+'</option>').join('')+'</select><select id="kartuFilterStatus"><option value="">Semua stok</option><option value="aman">Stok aman</option><option value="menipis">Stok menipis</option><option value="habis">Stok habis</option></select><button type="button" class="ghost btn-sm filter-reset" id="kartuResetFilters">Reset Filter</button><span id="kartuCount" class="result-count">'+items.length+' barang</span><select id="kartuBarang"><option value="">-- Pilih barang --</option>'+items.map(r=>'<option value="'+r.id+'">'+esc(r.nama_barang)+' — '+esc(r.satuan||'-')+'</option>').join('')+'</select></div>'+
  '<div id="kartuDetail"></div><div class="table-wrap"><table id="kartuTable" data-custom-filter="1"><thead><tr><th>Barang</th><th>Kategori</th><th>Satuan</th><th>Saldo</th><th>Minimum</th><th>Harga Terakhir</th><th>Nilai Sisa FIFO</th><th>Status</th><th>Aksi</th></tr></thead><tbody>'+
  (items.map(r=>{const s=Number(r.sisa)||0,m=Number(r.stok_minimum)||0,status=s<=0?'habis':s<=m?'menipis':'aman';return '<tr data-sort-key="'+r.id+'" data-kategori="'+(r.kategori_id??'')+'" data-status="'+status+'" data-search="'+esc([r.kode_barang,r.nama_barang,r.keterangan,r.merk,r.tipe,r.satuan,r.kategori?.nama_kategori].join(' ').toLowerCase())+'"><td><strong>'+esc(r.nama_barang)+'</strong><br><small>'+esc([r.tipe,r.merk].filter(Boolean).join(' · '))+'</small></td><td>'+esc(r.kategori?.nama_kategori||'-')+'</td><td>'+esc(r.satuan||'-')+'</td><td><span class="stock '+(s<=m?'low':'')+'">'+s+'</span></td><td>'+m+'</td><td>'+rupiah(r.harga_terakhir)+'</td><td>'+rupiah(itemValue(r))+'</td><td><span class="badge-soft '+(status==='aman'?'success':'')+'">'+(status==='habis'?'Habis':status==='menipis'?'Menipis':'Aman')+'</span></td><td><button class="btn-sm view-kartu" data-id="'+r.id+'">Lihat Kartu</button></td></tr>'}).join('')||emptyRow(9))+
  '</tbody></table></div></section>';
}

async function loadKartuDetail(id){
  const {data:item,error:itemError}=await client.from('barang').select('id,nama_barang,satuan,merk,tipe,sisa,stok_minimum,harga_terakhir,kategori:kategori_id(nama_kategori)').eq('id',id).single();
  if(itemError)throw itemError;
  const [masuk,keluar,opname]=await Promise.all([
    fetchAllSipbRows('barang_masuk','id,tanggal_masuk,jumlah,harga_satuan,nama_penyerah,nip_penyerah,nama_penerima,keterangan,nomor_awal,nomor_akhir,nomor_dus',q=>q.eq('barang_id',id).order('tanggal_masuk',{ascending:true}).order('id',{ascending:true})),
    fetchAllSipbRows('detail_barang_keluar','id,transaksi_keluar_id,jumlah,nomor_awal,nomor_akhir,nomor_dus,transaksi:transaksi_keluar_id(id,tanggal_keluar,penerima_nama,penerima_jabatan,penerima_nip,tujuan_ruangan,status,jenis_dokumen)',q=>q.eq('barang_id',id).order('id',{ascending:true})),
    fetchAllSipbRows('riwayat_opname','id,tanggal_opname,stok_sistem,stok_fisik,selisih,keterangan,petugas',q=>q.eq('barang_id',id).order('tanggal_opname',{ascending:true}).order('id',{ascending:true}))
  ]);
  const fifoMissing=e=>['42P01','PGRST205'].includes(e?.code)||/does not exist|could not find the table/i.test(e?.message||'');
  let fifoReady=true,fifoLayers=[];
  try{fifoLayers=await fetchAllSipbRows('sipb_fifo_layers','id,barang_masuk_id,source_type,tanggal_masuk,jumlah_masuk,sisa,harga_satuan,harga_estimasi,catatan',q=>q.eq('barang_id',id).order('tanggal_masuk',{ascending:true}).order('id',{ascending:true}))}catch(e){if(!fifoMissing(e))throw e;fifoReady=false;}
  let allocations=[];
  if(fifoReady){
    const detailIds=keluar.map(r=>r.id);
    const opnameIds=opname.filter(r=>Number(r.selisih)<0).map(r=>r.id);
    const [detailAllocations,opnameAllocations]=await Promise.all([
      fetchAllSipbRowsByValues('sipb_fifo_allocations','detail_barang_keluar_id,jumlah,harga_satuan,reversed_at','detail_barang_keluar_id',detailIds,q=>q.is('reversed_at',null)),
      fetchAllSipbRowsByValues('sipb_fifo_allocations','riwayat_opname_id,jumlah,harga_satuan,reversed_at','riwayat_opname_id',opnameIds,q=>q.is('reversed_at',null))
    ]);
    allocations.push(...detailAllocations,...opnameAllocations);
  }
  const byDetail=new Map(),byOpname=new Map();
  allocations.forEach(a=>{
    const key=a.detail_barang_keluar_id??a.riwayat_opname_id;
    const map=a.detail_barang_keluar_id!=null?byDetail:byOpname;
    const v=map.get(key)||{qty:0,value:0};
    v.qty+=Number(a.jumlah)||0;v.value+=(Number(a.jumlah)||0)*(Number(a.harga_satuan)||0);map.set(key,v);
  });
  const itemKuasi=/kuasi/i.test(item.kategori?.nama_kategori||'');
  const rows=[
    ...masuk.map(r=>({date:r.tanggal_masuk,type:'MASUK',qtyIn:Number(r.jumlah)||0,qtyOut:0,price:Number(r.harga_satuan)||0,desc:'Penerimaan dari '+(r.nama_penyerah||'-')+(r.nip_penyerah?' · NIP '+r.nip_penyerah:'')+(r.keterangan?' [Keterangan: '+r.keterangan+']':'')+(r.nomor_awal?' [Seri: '+r.nomor_awal+' - '+(r.nomor_akhir||'-')+']':'')+(r.nomor_dus?' [Dus: '+r.nomor_dus+']':''),id:r.id})),
    ...keluar.filter(r=>(r.transaksi?.status||'AKTIF')==='AKTIF').map(r=>{const c=byDetail.get(r.id)||{qty:0,value:0};return {date:r.transaksi?.tanggal_keluar,type:'KELUAR',qtyIn:0,qtyOut:Number(r.jumlah)||0,price:c.qty?c.value/c.qty:0,desc:'Distribusi ke '+(r.transaksi?.penerima_nama||'-')+' ('+(r.transaksi?.tujuan_ruangan||'Umum')+')'+(r.nomor_awal?' [Seri: '+r.nomor_awal+(r.nomor_akhir?' - '+r.nomor_akhir:'')+']':'')+(r.nomor_dus?' [Dus '+r.nomor_dus+']':''),id:r.id}}),
    ...opname.map(r=>{const c=byOpname.get(r.id)||{qty:0,value:0};return {date:r.tanggal_opname,type:r.selisih>0?'OPNAME IN':r.selisih<0?'OPNAME OUT':'OPNAME',qtyIn:r.selisih>0?Number(r.selisih):0,qtyOut:r.selisih<0?Math.abs(Number(r.selisih)):0,price:c.qty?c.value/c.qty:0,desc:'Penyesuaian opname: '+(r.keterangan||'-')+' · Petugas '+(r.petugas||'-'),id:r.id}})
  ].filter(r=>r.date).sort((x,y)=>String(x.date).localeCompare(String(y.date))||Number(x.id)-Number(y.id));
  const net=rows.reduce((n,r)=>n+r.qtyIn-r.qtyOut,0);
  const opening=Number(item.sisa||0)-net;
  let saldo=opening;
  rows.forEach(r=>{saldo+=r.qtyIn-r.qtyOut;r.saldo=saldo});
  const totalIn=rows.reduce((n,r)=>n+r.qtyIn,0);
  const totalOut=rows.reduce((n,r)=>n+r.qtyOut,0);
  const adj=rows.reduce((n,r)=>n+(r.type==='OPNAME IN'?r.qtyIn:r.type==='OPNAME OUT'?-r.qtyOut:0),0);
  const nilai=fifoReady&&!itemKuasi
    ?fifoLayers.reduce((n,l)=>n+(Number(l.sisa)||0)*(Number(l.harga_satuan)||0),0)
    :(Number(item.sisa)||0)*(Number(item.harga_terakhir)||0);
  const status=Number(item.sisa||0)<=0?'Habis':Number(item.sisa||0)<=Number(item.stok_minimum||0)?'Menipis':'Aman';
  const movementRows=rows.map((r,i)=>'<tr><td>'+(i+1)+'</td><td>'+fmtDate(r.date)+'</td><td><span class="badge-soft '+(r.type==='MASUK'||r.type==='OPNAME IN'?'success':'')+'">'+r.type+'</span></td><td>'+esc(r.desc)+'</td><td>'+(r.price?rupiah(r.price):'-')+'</td><td>'+(r.qtyIn||'-')+'</td><td>'+(r.qtyOut||'-')+'</td><td><strong>'+r.saldo+'</strong></td></tr>').join('');
  const sourceLabel=l=>l.source_type==='BARANG_MASUK'?'Penerimaan #'+l.barang_masuk_id:l.source_type==='OPNAME'?'Stock Opname #'+l.id:l.source_type==='MIGRASI_LEGACY'?'Saldo historis hasil rekonstruksi':'Penyesuaian saldo FIFO';
  const layerRows=fifoLayers.map(l=>'<tr><td>'+fmtDate(l.tanggal_masuk)+'</td><td>'+esc(sourceLabel(l))+'</td><td>'+Number(l.jumlah_masuk||0).toLocaleString('id-ID')+'</td><td>'+Number(l.sisa||0).toLocaleString('id-ID')+'</td><td>'+rupiah(l.harga_satuan)+'</td><td>'+rupiah((Number(l.sisa)||0)*(Number(l.harga_satuan)||0))+'</td><td>'+(l.harga_estimasi?'<span class="badge-soft warning">Estimasi</span>':'Pasti')+'</td><td>'+esc(l.catatan||'-')+'</td></tr>').join('');
  const fifoSection=itemKuasi
    ?'<p class="muted">Barang Kuasi tetap menggunakan FIFO nomor seri/batch khusus.</p>'
    :fifoReady?'<div class="table-wrap"><table><thead><tr><th>Tanggal</th><th>Sumber Lapisan</th><th>Jumlah Masuk</th><th>Sisa</th><th>Harga Satuan</th><th>Nilai Sisa</th><th>Harga</th><th>Catatan</th></tr></thead><tbody>'+(layerRows||emptyRow(8))+'</tbody></table></div>'
    :'<p class="muted">Lapisan FIFO belum tersedia. Jalankan migrasi FIFO sebelum menggunakan penilaian per lapisan.</p>';
  $('kartuDetail').innerHTML=`<section class="card page-card kartu-detail-card" data-barang-id="${id}"><div class="section-head"><div><span class="eyebrow">KARTU PERSEDIAAN · MUTASI FIFO</span><h3>${esc(item.nama_barang)}</h3><p>${esc(item.kategori?.nama_kategori||'-')} · ${esc(item.merk||'-')} / ${esc(item.tipe||'-')}</p></div><div class="row-actions"><span class="badge-soft ${status==='Aman'?'success':''}">${status}</span><button class="ghost" id="closeKartu">Tutup Detail</button></div></div><div class="kartu-detail-summary"><div><small>Saldo Sekarang</small><strong>${item.sisa} ${esc(item.satuan||'')}</strong></div><div><small>Saldo Awal Berdasarkan Mutasi</small><strong>${opening}</strong></div><div><small>Total Masuk</small><strong>${totalIn}</strong></div><div><small>Total Keluar</small><strong>${totalOut}</strong></div><div><small>Penyesuaian</small><strong>${adj}</strong></div><div><small>Nilai Sisa FIFO</small><strong>${rupiah(nilai)}</strong></div></div><div class="kartu-legend"><span><i class="in"></i> Masuk</span><span><i class="out"></i> Keluar</span><span><i class="adj"></i> Opname</span></div><h4>Lapisan Persediaan FIFO</h4>${fifoSection}<h4>Riwayat Mutasi</h4><div class="table-wrap kartu-mutasi-wrap"><table class="kartu-mutasi-table"><thead><tr><th>No.</th><th>Tanggal</th><th>Jenis</th><th>Uraian / Kronologi</th><th>Harga Satuan / HPP</th><th>Masuk</th><th>Keluar</th><th>Sisa Saldo</th></tr></thead><tbody>${movementRows||emptyRow(8)}</tbody></table></div></section>`;
  $('closeKartu').onclick=()=>$('kartuDetail').innerHTML='';
  enhanceTables($('kartuDetail'));
}

async function fetchAllSipbRows(table,select='*',configure=null){
  const all=[],pageSize=1000;
  let offset=0;
  while(true){
    let query=client.from(table).select(select);
    if(typeof configure==='function')query=configure(query)||query;
    else query=query.order('id',{ascending:true});
    const q=await query.range(offset,offset+pageSize-1);
    if(q.error)throw q.error;
    const rows=q.data||[];
    all.push(...rows);
    if(rows.length<pageSize)break;
    offset+=pageSize;
  }
  return all;
}
async function fetchAllSipbRowsByValues(table,select,column,values,configure=null){
  const all=[],batchSize=150,unique=[...new Set((values||[]).filter(v=>v!==null&&v!==undefined))];
  for(let i=0;i<unique.length;i+=batchSize){
    const batch=unique.slice(i,i+batchSize);
    const rows=await fetchAllSipbRows(table,select,q=>{
      q=q.in(column,batch).order('id',{ascending:true});
      return typeof configure==='function'?(configure(q)||q):q;
    });
    all.push(...rows);
  }
  return all;
}
function sipbBackupTables(){
  return ['kategori','pegawai','barang','barang_masuk','stok_kuasi','transaksi_keluar','detail_barang_keluar','transaksi_kuasi_alokasi','riwayat_opname'];
}
async function createSipbBackup(){
  if(profile?.role!=='admin')return toast('Hanya admin yang dapat membuat backup.','error');
  try{
    toast('Membuat backup SIPB...');
    const payload={format:'SIPB_BACKUP',format_version:'1',application:'SIPB · UPTD PPD Malingping',created_at:new Date().toISOString(),scope:'data persediaan; akun Supabase Auth tidak termasuk',tables:{}};
    for(const table of sipbBackupTables())payload.tables[table]=await fetchAllSipbRows(table);
    const stamp=new Date().toISOString().replace(/[:.]/g,'-');
    downloadTableBlob(new Blob([JSON.stringify(payload,null,2)],{type:'application/json;charset=utf-8'}),'SIPB-backup-'+stamp+'.json');
    toast('Backup berhasil dibuat.');
  }catch(e){fail(e)}
}
async function restoreSipbBackup(file){
  if(profile?.role!=='admin')return toast('Hanya admin yang dapat melakukan restore.','error');
  if(!file)return;
  try{
    const payload=JSON.parse(await file.text());
    const required=sipbBackupTables();
    if(payload?.format!=='SIPB_BACKUP'||payload?.format_version!=='1'||!payload?.tables)throw new Error('File backup SIPB tidak valid.');
    const missing=required.filter(t=>!Array.isArray(payload.tables[t]));
    if(missing.length)throw new Error('Backup tidak lengkap: '+missing.join(', '));
    const total=required.reduce((n,t)=>n+(payload.tables[t]?.length||0),0);
    if(!(await sipbConfirm('Restore akan mengganti seluruh data persediaan SIPB dengan isi backup. Data yang ada saat ini akan diganti. Akun login Supabase Auth tidak diubah. Lanjutkan dengan '+total.toLocaleString('id-ID')+' baris?')))return;
    const btn=$('restoreBackup');
    if(btn){btn.disabled=true;btn.textContent='Memulihkan...';}
    const result=await client.rpc('restore_sipb_backup',{p_backup:payload});
    if(result.error)throw result.error;
    toast('Restore berhasil.');
    renderApp('dashboard');
  }catch(e){fail(e)}
  finally{
    const btn=$('restoreBackup');
    if(btn){btn.disabled=false;btn.textContent='Restore dari File';}
  }
}

const REPORT_DEFAULT_FROM='2026-01-01';
function reportDateISO(date){return date.getFullYear()+'-'+String(date.getMonth()+1).padStart(2,'0')+'-'+String(date.getDate()).padStart(2,'0')}
function reportPrevDate(value){
  const p=String(value||'').split('-').map(Number);
  if(p.length!==3||!p.every(Number.isFinite))return '';
  const d=new Date(p[0],p[1]-1,p[2]);d.setDate(d.getDate()-1);return reportDateISO(d);
}
async function laporanPage(){
  const [barang,masuk,keluar,opname,details,layers,allocations]=await Promise.all([
    fetchAllSipbRows('barang','id,kode_barang,nama_barang,keterangan,satuan,merk,tipe,harga_terakhir,jumlah_total,terpakai,sisa,stok_minimum,is_archived,kategori_id,kategori:kategori_id(id,nama_kategori)',q=>q.order('kode_barang',{ascending:true,nullsFirst:false}).order('nama_barang',{ascending:true}).order('id',{ascending:true})),
    fetchAllSipbRows('barang_masuk','id,barang_id,jumlah,harga_satuan,sumber_dana,tanggal_masuk,keterangan,nomor_awal,nomor_akhir,nomor_dus'),
    fetchAllSipbRows('transaksi_keluar','id,tanggal_keluar,status,dibatalkan_pada,penerima_nama,tujuan_ruangan,jenis_dokumen'),
    fetchAllSipbRows('riwayat_opname','id,tanggal_opname,barang_id,stok_sistem,stok_fisik,selisih,keterangan,petugas'),
    fetchAllSipbRows('detail_barang_keluar','id,transaksi_keluar_id,barang_id,jumlah,nomor_awal,nomor_akhir,nomor_dus'),
    fetchAllSipbRows('sipb_fifo_layers','id,barang_id,barang_masuk_id,source_type,source_ref_id,tanggal_masuk,jumlah_masuk,sisa,harga_satuan,harga_estimasi,catatan'),
    fetchAllSipbRows('sipb_fifo_allocations','id,layer_id,source_type,detail_barang_keluar_id,riwayat_opname_id,jumlah,harga_satuan,reversed_at,created_at')
  ]);
  const receiptMap=new Map((masuk||[]).map(r=>[Number(r.id),r]));
  const txMap=new Map((keluar||[]).map(r=>[Number(r.id),r]));
  const detailMap=new Map((details||[]).map(r=>[Number(r.id),r]));
  const opnameMap=new Map((opname||[]).map(r=>[Number(r.id),r]));
  const layersByBarang=new Map(),allocationsByLayer=new Map(),layersBySourceRef=new Map();
  (layers||[]).forEach(layer=>{
    const id=Number(layer.barang_id),list=layersByBarang.get(id)||[];list.push(layer);layersByBarang.set(id,list);
    if(layer.source_type==='OPNAME'&&layer.source_ref_id!=null){
      const ref=Number(layer.source_ref_id),byRef=layersBySourceRef.get(ref)||[];byRef.push(layer);layersBySourceRef.set(ref,byRef);
    }
  });
  const allocationEvents=(allocations||[]).map(a=>{
    const eventType=String(a.source_type||'');
    let eventDate='',reverseDate=String(a.reversed_at||'').slice(0,10);
    if(eventType==='BARANG_KELUAR'){
      const d=detailMap.get(Number(a.detail_barang_keluar_id)),tx=d?txMap.get(Number(d.transaksi_keluar_id)):null;
      eventDate=tx?.tanggal_keluar||'';
      if(!reverseDate&&tx?.status==='DIBATALKAN')reverseDate=String(tx.dibatalkan_pada||'').slice(0,10);
    }else if(eventType==='OPNAME'){
      eventDate=opnameMap.get(Number(a.riwayat_opname_id))?.tanggal_opname||'';
    }else eventDate=String(a.created_at||'').slice(0,10);
    const event={...a,eventDate,reverseDate,eventType};
    const key=Number(a.layer_id),list=allocationsByLayer.get(key)||[];list.push(event);allocationsByLayer.set(key,list);
    return event;
  });
  const activeAtDate=(event,cutoff)=>!!event.eventDate&&event.eventDate<=cutoff&&(!event.reverseDate||event.reverseDate>cutoff);
  const remainingLayerAt=(layer,cutoff)=>{
    if(!layer.tanggal_masuk||layer.tanggal_masuk>cutoff)return 0;
    const used=(allocationsByLayer.get(Number(layer.id))||[]).filter(e=>activeAtDate(e,cutoff)).reduce((n,e)=>n+(Number(e.jumlah)||0),0);
    return Math.max(0,(Number(layer.jumlah_masuk)||0)-used);
  };
  const openingLayerQty=(layer,from)=>{
    const receipt=receiptMap.get(Number(layer.barang_masuk_id));
    const source=normalizeSearchText(receipt?.sumber_dana||'');
    if(!(layer.tanggal_masuk<from||(source==='saldo awal'&&layer.tanggal_masuk===from)))return 0;
    const used=(allocationsByLayer.get(Number(layer.id))||[]).filter(e=>e.eventDate&&e.eventDate<from&&(!e.reverseDate||e.reverseDate>=from)).reduce((n,e)=>n+(Number(e.jumlah)||0),0);
    return Math.max(0,(Number(layer.jumlah_masuk)||0)-used);
  };
  const isActiveAtEnd=(tx,end)=>{
    // Laporan historis memakai status transaksi terkini:
    // transaksi yang sudah dibatalkan tidak lagi mengurangi saldo pada tanggal mana pun.
    return !!tx&&!!tx.tanggal_keluar&&tx.tanggal_keluar<=end&&
      String(tx.status||'AKTIF').toUpperCase()==='AKTIF';
  };
  const categories=[...new Map((barang||[]).map(b=>[String(b.kategori_id??''),b.kategori?.nama_kategori||'Tanpa Kategori'])).entries()].sort((a,b)=>idCollator.compare(a[1],b[1]));
  const today=localDate();
  window.__sipbInventoryReportData={barang,masuk,keluar,opname,details,layers,allocations,allocationEvents,receiptMap,txMap,detailMap,opnameMap,layersByBarang,allocationsByLayer,activeAtDate,remainingLayerAt,openingLayerQty,isActiveAtEnd,layersBySourceRef,categories};
  const categoryOptions=categories.map(([id,name])=>'<option value="'+esc(id)+'">'+esc(name)+'</option>').join('');
  return '<section class="card page-card report-page inventory-report-page">'+
    '<div class="report-print-header"><img src="assets/logo_banten.png" alt="Lambang Provinsi Banten"><div class="report-print-heading"><div>PEMERINTAH PROVINSI BANTEN</div><div>BADAN PENDAPATAN DAERAH</div><strong>UPTD PENGELOLAAN PENDAPATAN DAERAH MALINGPING</strong><h1>LAPORAN POSISI PERSEDIAAN BARANG</h1><p id="reportPrintPeriod">Periode dan posisi stok.</p></div></div>'+
    '<div class="section-head"><div><span class="eyebrow">PELAPORAN PERSEDIAAN</span><h2>Laporan Persediaan</h2><p>Posisi saldo awal, penambahan, pengeluaran, penyesuaian, dan nilai sisa per barang.</p></div><div class="kartu-head-actions"><span class="status-pill" id="reportResultCount">0 barang</span><button class="primary" type="button" id="reportExportRemaining">↓ Ekspor Sisa Barang</button><button class="ghost" type="button" id="reportPrint">Cetak Laporan</button></div></div>'+
    '<div class="report-filter-bar inventory-report-filters">'+
      '<label>Tanggal Awal<input id="reportFrom" type="date" value="'+REPORT_DEFAULT_FROM+'"></label>'+
      '<label>Tanggal Akhir / Posisi Stok<input id="reportTo" type="date" value="'+today+'"></label>'+
      '<div class="search-box"><span aria-hidden="true">⌕</span><input id="reportSearch" type="search" placeholder="Cari kode, nama, spesifikasi barang..."></div>'+
      '<label>Kategori<select id="reportCategory"><option value="">Semua kategori</option>'+categoryOptions+'</select></label>'+
      '<label>Status Stok<select id="reportStockStatus"><option value="">Semua status</option><option value="Aman">Stok aman</option><option value="Menipis">Stok menipis</option><option value="Habis">Stok habis</option><option value="Diarsipkan">Barang diarsipkan</option></select></label>'+
      '<button type="button" class="ghost btn-sm report-reset-button" id="reportResetFilters">Reset Filter</button>'+
    '</div>'+
    '<div class="report-period-caption" id="reportPeriodCaption">Periode '+fmtDate(REPORT_DEFAULT_FROM)+' s.d. '+fmtDate(today)+'</div>'+
    '<div id="reportRangeWarning" class="alert-box warning" style="display:none"></div><div id="reportFifoWarning" class="alert-box warning" style="display:none"></div>'+
    '<div class="report-summary-grid inventory-report-summary">'+
      '<div class="kartu-summary"><small>Jenis Barang</small><strong id="reportTotalItems">0</strong></div>'+
      '<div class="kartu-summary"><small>Nilai Saldo Awal</small><strong id="reportOpeningValue">Rp0</strong></div>'+
      '<div class="kartu-summary"><small>Nilai Penambahan</small><strong id="reportAddedValue">Rp0</strong></div>'+
      '<div class="kartu-summary"><small>Nilai Pengeluaran / HPP</small><strong id="reportIssuedValue">Rp0</strong></div>'+
      '<div class="kartu-summary"><small>Nilai Penyesuaian</small><strong id="reportAdjustmentValue">Rp0</strong></div>'+
      '<div class="kartu-summary"><small>Nilai Sisa Persediaan</small><strong id="reportEndingValue">Rp0</strong></div>'+
      '<div class="kartu-summary"><small>Barang Menipis / Habis</small><strong id="reportLowCount">0</strong></div>'+
    '</div>'+
    '<section class="report-unit-breakdown inventory-unit-breakdown"><div class="section-head"><div><h3>Rekap Jumlah per Satuan</h3><p>Kuantitas dijumlahkan hanya untuk satuan yang sama agar jumlah buah, dus, rim, dan satuan lainnya tidak tercampur.</p></div></div>'+
      '<div class="table-wrap"><table id="laporanSatuanTable"><thead><tr><th>Satuan</th><th>Saldo Awal</th><th>Penambahan</th><th>Pengeluaran</th><th>Penyesuaian (+/-)</th><th>Sisa Akhir</th></tr></thead><tbody></tbody></table></div></section>'+
    '<section class="report-detail-breakdown inventory-position-breakdown"><div class="section-head"><div><h3>Rincian Posisi Persediaan per Barang</h3><p>Rincian jumlah dan nominal per barang, termasuk sisa akhir dan nilai persediaan pada tanggal laporan.</p></div></div>'+
      '<div class="table-wrap"><table id="laporanPosisiTable" data-custom-filter="1"><thead><tr>'+
        '<th>No.</th><th>Kode Barang</th><th>Nama Barang</th><th>Keterangan</th><th>Kategori</th><th>Satuan</th>'+
        '<th>Saldo Awal (Jumlah)</th><th>Saldo Awal (Nominal)</th><th>Penambahan (Jumlah)</th><th>Penambahan (Nominal)</th>'+
        '<th>Pengeluaran (Jumlah)</th><th>Pengeluaran (Nominal / HPP)</th><th>Penyesuaian (Jumlah +/-)</th><th>Penyesuaian (Nominal)</th>'+
        '<th>Sisa Akhir (Jumlah)</th><th>Sisa Akhir (Nominal)</th><th>Status Stok</th>'+
      '</tr></thead><tbody></tbody><tfoot><tr>'+
        '<th colspan="6">TOTAL NOMINAL · KUANTITAS TIDAK DIJUMLAHKAN</th>'+
        '<th>—</th><th id="reportTotalOpeningValue">Rp0</th><th>—</th><th id="reportTotalIncomingValue">Rp0</th>'+
        '<th>—</th><th id="reportTotalOutgoingValue">Rp0</th><th>—</th><th id="reportTotalAdjustmentValue">Rp0</th>'+
        '<th>—</th><th id="reportTotalEndingValue">Rp0</th><th>—</th>'+
      '</tr></tfoot></table></div>'+
      '<p class="report-footnote">* Nominal pengeluaran yang tidak memiliki alokasi FIFO lengkap tidak diperkirakan. Kuantitas agregat disediakan di tabel Rekap Jumlah per Satuan.</p></section></section>';
}
function applyLaporanFilter(){
  const data=window.__sipbInventoryReportData;if(!data)return;
  const from=$('reportFrom')?.value||REPORT_DEFAULT_FROM,to=$('reportTo')?.value||localDate();
  const search=$('reportSearch')?.value||'',category=$('reportCategory')?.value||'',selectedStatus=$('reportStockStatus')?.value||'';
  const invalidRange=!!(from&&to&&from>to);
  const rangeWarning=$('reportRangeWarning');
  if(rangeWarning){rangeWarning.style.display=invalidRange?'block':'none';rangeWarning.textContent=invalidRange?'Tanggal awal tidak boleh melewati tanggal akhir. Periksa kembali rentang tanggal laporan.':'';}
  const visible=[];let missingFifo=0,missingLayers=0;
  if(!invalidRange)(data.barang||[]).forEach(item=>{
    const itemId=Number(item.id),itemLayers=data.layersByBarang.get(itemId)||[],isKuasi=/kuasi/i.test(item.kategori?.nama_kategori||'');
    let openingQty=0,openingValue=0,endingQty=0,endingValue=0;
    itemLayers.forEach(layer=>{
      const q0=data.openingLayerQty(layer,from),q1=data.remainingLayerAt(layer,to);
      openingQty+=q0;openingValue+=q0*(Number(layer.harga_satuan)||0);
      endingQty+=q1;endingValue+=q1*(Number(layer.harga_satuan)||0);
    });
    const receipts=(data.masuk||[]).filter(r=>Number(r.barang_id)===itemId&&r.tanggal_masuk>=from&&r.tanggal_masuk<=to&&
      !(normalizeSearchText(r.sumber_dana||'')==='saldo awal'&&r.tanggal_masuk===from));
    const incomingQty=receipts.reduce((n,r)=>n+(Number(r.jumlah)||0),0);
    const incomingValue=receipts.reduce((n,r)=>n+(Number(r.jumlah)||0)*(Number(r.harga_satuan)||0),0);
    const outgoing=(data.details||[]).filter(detail=>{
      if(Number(detail.barang_id)!==itemId)return false;
      const tx=data.txMap.get(Number(detail.transaksi_keluar_id));
      return !!tx&&tx.tanggal_keluar>=from&&tx.tanggal_keluar<=to&&data.isActiveAtEnd(tx,to);
    });
    let outgoingQty=0,outgoingValue=0,itemMissingFifo=0;
    outgoing.forEach(detail=>{
      const qty=Number(detail.jumlah)||0;
      const allocs=(data.allocationEvents||[]).filter(a=>a.eventType==='BARANG_KELUAR'&&Number(a.detail_barang_keluar_id)===Number(detail.id)&&data.activeAtDate(a,to));
      const allocatedQty=allocs.reduce((n,a)=>n+(Number(a.jumlah)||0),0);
      const allocatedValue=allocs.reduce((n,a)=>n+(Number(a.jumlah)||0)*(Number(a.harga_satuan)||0),0);
      outgoingQty+=qty;
      if(isKuasi)outgoingValue+=qty*(Number(item.harga_terakhir)||0);
      else if(allocatedQty===qty)outgoingValue+=allocatedValue;
      else itemMissingFifo++;
    });
    missingFifo+=itemMissingFifo;
    const opnameRows=(data.opname||[]).filter(r=>Number(r.barang_id)===itemId&&r.tanggal_opname>=from&&r.tanggal_opname<=to);
    const adjustmentQty=opnameRows.reduce((n,r)=>n+(Number(r.selisih)||0),0);
    let adjustmentValue=0;
    opnameRows.forEach(record=>{
      const delta=Number(record.selisih)||0;
      if(delta>0){
        const addLayers=data.layersBySourceRef.get(Number(record.id))||[];
        adjustmentValue+=addLayers.filter(layer=>Number(layer.barang_id)===itemId&&layer.tanggal_masuk<=to)
          .reduce((n,layer)=>n+(Number(layer.jumlah_masuk)||0)*(Number(layer.harga_satuan)||0),0);
      }else if(delta<0){
        const consumed=(data.allocationEvents||[]).filter(a=>a.eventType==='OPNAME'&&Number(a.riwayat_opname_id)===Number(record.id)&&data.activeAtDate(a,to));
        adjustmentValue-=consumed.reduce((n,a)=>n+(Number(a.jumlah)||0)*(Number(a.harga_satuan)||0),0);
      }
    });
    if(!itemLayers.length){
      missingLayers++;
      const inBefore=(data.masuk||[]).filter(r=>Number(r.barang_id)===itemId&&(r.tanggal_masuk<from||(r.tanggal_masuk===from&&normalizeSearchText(r.sumber_dana||'')==='saldo awal'))).reduce((n,r)=>n+(Number(r.jumlah)||0),0);
      const outBefore=(data.details||[]).filter(d=>{
        if(Number(d.barang_id)!==itemId)return false;
        const tx=data.txMap.get(Number(d.transaksi_keluar_id));
        return !!tx&&tx.tanggal_keluar<from&&data.isActiveAtEnd(tx,reportPrevDate(from));
      }).reduce((n,r)=>n+(Number(r.jumlah)||0),0);
      const opBefore=(data.opname||[]).filter(r=>Number(r.barang_id)===itemId&&r.tanggal_opname<from).reduce((n,r)=>n+(Number(r.selisih)||0),0);
      openingQty=inBefore-outBefore+opBefore;
      const inEnd=(data.masuk||[]).filter(r=>Number(r.barang_id)===itemId&&r.tanggal_masuk<=to).reduce((n,r)=>n+(Number(r.jumlah)||0),0);
      const outEnd=(data.details||[]).filter(d=>{
        if(Number(d.barang_id)!==itemId)return false;
        const tx=data.txMap.get(Number(d.transaksi_keluar_id));return !!tx&&data.isActiveAtEnd(tx,to);
      }).reduce((n,r)=>n+(Number(r.jumlah)||0),0);
      const opEnd=(data.opname||[]).filter(r=>Number(r.barang_id)===itemId&&r.tanggal_opname<=to).reduce((n,r)=>n+(Number(r.selisih)||0),0);
      endingQty=inEnd-outEnd+opEnd;
      const price=Number(item.harga_terakhir)||0;openingValue=openingQty*price;endingValue=endingQty*price;
    }
    if(isKuasi&&!itemLayers.length&&to>=localDate()){endingQty=Number(item.sisa??endingQty);endingValue=endingQty*(Number(item.harga_terakhir)||0)}
    const status=item.is_archived?'Diarsipkan':endingQty<=0?'Habis':endingQty<=Number(item.stok_minimum||0)?'Menipis':'Aman';
    const haystack=[item.kode_barang,item.nama_barang,item.keterangan,item.satuan,item.merk,item.tipe,item.kategori?.nama_kategori].join(' ');
    if(category&&String(item.kategori_id??'')!==category)return;
    if(selectedStatus&&status!==selectedStatus)return;
    if(!matchesSearch(haystack,search))return;
    visible.push({item,openingQty,openingValue,incomingQty,incomingValue,outgoingQty,outgoingValue:itemMissingFifo?null:outgoingValue,
      adjustmentQty,adjustmentValue,endingQty,endingValue,status,itemMissingFifo,sortCode:item.kode_barang||item.nama_barang||''});
  });
  visible.sort((a,b)=>idCollator.compare(a.sortCode,b.sortCode)||idCollator.compare(a.item.nama_barang||'',b.item.nama_barang||''));
  window.__sipbVisibleInventoryReport=visible;
  const body=$('laporanPosisiTable')?.tBodies?.[0];
  if(body)body.innerHTML=visible.length?visible.map((r,index)=>{
    const money=v=>rupiah(Number(v)||0),outValue=r.outgoingValue===null?'<span class="badge-soft warning">FIFO belum lengkap</span>':money(r.outgoingValue);
    return '<tr data-sort-key="'+Number(r.item.id)+'">'+
      '<td>'+formatAngka(index+1)+'</td><td><strong>'+esc(r.item.kode_barang||'-')+'</strong></td><td><strong>'+esc(r.item.nama_barang||'-')+'</strong></td>'+
      '<td>'+esc(r.item.keterangan||'-')+'</td><td>'+esc(r.item.kategori?.nama_kategori||'Tanpa Kategori')+'</td><td>'+esc(r.item.satuan||'-')+'</td>'+
      '<td class="num">'+formatAngka(r.openingQty)+'</td><td class="num">'+money(r.openingValue)+'</td>'+
      '<td class="num">'+formatAngka(r.incomingQty)+'</td><td class="num">'+money(r.incomingValue)+'</td>'+
      '<td class="num">'+formatAngka(r.outgoingQty)+'</td><td class="num">'+outValue+'</td>'+
      '<td class="num '+(r.adjustmentQty<0?'stock low':'')+'">'+(r.adjustmentQty>0?'+':'')+formatAngka(r.adjustmentQty)+'</td>'+
      '<td class="num">'+money(r.adjustmentValue)+'</td><td class="num '+(r.endingQty<=Number(r.item.stok_minimum||0)?'stock low':'')+'">'+formatAngka(r.endingQty)+'</td>'+
      '<td class="num">'+money(r.endingValue)+'</td><td><span class="badge-soft '+(r.status==='Aman'?'success':r.status==='Diarsipkan'?'':'warning')+'">'+esc(r.status)+'</span></td></tr>';
  }).join(''):emptyRow(17);
  const sum=key=>visible.reduce((n,r)=>n+(Number(r[key])||0),0);
  const unitTotals=new Map();
  visible.forEach(r=>{
    const unit=String(r.item.satuan||'-').trim()||'-';
    const bucket=unitTotals.get(unit)||{opening:0,incoming:0,outgoing:0,adjustment:0,ending:0};
    bucket.opening+=Number(r.openingQty)||0;bucket.incoming+=Number(r.incomingQty)||0;
    bucket.outgoing+=Number(r.outgoingQty)||0;bucket.adjustment+=Number(r.adjustmentQty)||0;
    bucket.ending+=Number(r.endingQty)||0;unitTotals.set(unit,bucket);
  });
  const unitBody=[...unitTotals.entries()].sort((a,b)=>idCollator.compare(a[0],b[0])).map(([unit,v])=>
    '<tr><td><strong>'+esc(unit)+'</strong></td><td class="num">'+formatAngka(v.opening)+'</td><td class="num">'+formatAngka(v.incoming)+'</td><td class="num">'+formatAngka(v.outgoing)+'</td><td class="num">'+(v.adjustment>0?'+':'')+formatAngka(v.adjustment)+'</td><td class="num">'+formatAngka(v.ending)+'</td></tr>'
  ).join('');
  const unitBodyEl=$('laporanSatuanTable')?.tBodies?.[0];
  if(unitBodyEl){unitBodyEl.innerHTML=unitBody||emptyRow(6);$('laporanSatuanTable').dataset.page='1';$('laporanSatuanTable').refreshPagination?.()}
  $('reportTotalOpeningValue').textContent=rupiah(sum('openingValue'));
  $('reportTotalIncomingValue').textContent=rupiah(sum('incomingValue'));
  $('reportTotalOutgoingValue').textContent=rupiah(visible.reduce((n,r)=>n+(r.outgoingValue===null?0:Number(r.outgoingValue)||0),0));
  $('reportTotalAdjustmentValue').textContent=rupiah(sum('adjustmentValue'));
  $('reportTotalEndingValue').textContent=rupiah(sum('endingValue'));
  $('reportTotalItems').textContent=visible.length.toLocaleString('id-ID');
  $('reportOpeningValue').textContent=rupiah(sum('openingValue'));
  $('reportAddedValue').textContent=rupiah(sum('incomingValue'));
  $('reportIssuedValue').textContent=rupiah(visible.reduce((n,r)=>n+(r.outgoingValue===null?0:Number(r.outgoingValue)||0),0));
  $('reportAdjustmentValue').textContent=rupiah(sum('adjustmentValue'));
  $('reportEndingValue').textContent=rupiah(sum('endingValue'));
  $('reportLowCount').textContent=visible.filter(r=>['Menipis','Habis'].includes(r.status)).length.toLocaleString('id-ID');
  $('reportResultCount').textContent=visible.length.toLocaleString('id-ID')+' barang';
  const warning=$('reportFifoWarning');
  if(warning){
    warning.style.display=missingFifo||missingLayers?'block':'none';
    warning.textContent=[missingFifo?missingFifo+' rincian pengeluaran belum memiliki alokasi FIFO lengkap; nominalnya tidak diperkirakan.':'',
      missingLayers?missingLayers+' barang tidak memiliki lapisan FIFO; nominal saldo fallback memakai harga terakhir.':''].filter(Boolean).join(' ');
  }
  const period='Periode '+fmtDate(from)+' s.d. '+fmtDate(to)+' · Posisi stok per '+fmtDate(to);
  $('reportPeriodCaption').textContent=period;$('reportPrintPeriod').textContent=period;
  const table=$('laporanPosisiTable');if(table){table.dataset.page='1';table.refreshPagination?.()}
}



function saldoOpnameBuildRange(){
  const from=$('soFrom')?.value||'';
  const to=$('soTo')?.value||'';
  if(!from||!to)return {from,to,label:'Tanggal awal dan tanggal akhir belum lengkap',valid:false,error:'Silakan isi Tanggal Awal dan Tanggal Akhir.'};
  if(from>to)return {from,to,label:'Rentang tanggal tidak valid',valid:false,error:'Tanggal Awal tidak boleh lebih besar daripada Tanggal Akhir.'};
  return {from,to,label:'Tanggal '+fmtDate(from)+' s.d. '+fmtDate(to),valid:true};
}
async function saldoOpnamePage(){
  await laporanPage();
  const data=window.__sipbInventoryReportData;
  if(!data)throw new Error('Sumber data laporan persediaan tidak tersedia.');
  const now=new Date(),today=reportDateISO(now),defaultFrom=reportDateISO(new Date(now.getFullYear(),0,1));
  const categoryOptions=(data.categories||[]).filter(([id,name])=>! /kuasi/i.test(String(name||'')))
    .map(([id,name])=>'<option value="'+esc(id)+'">'+esc(name)+'</option>').join('');
  return '<section class="card page-card report-page saldo-opname-page">'+
    '<div class="report-print-header"><img src="assets/logo_banten.png" alt="Lambang Provinsi Banten"><div class="report-print-heading"><div>PEMERINTAH PROVINSI BANTEN</div><div>BADAN PENDAPATAN DAERAH</div><strong>UPTD PENGELOLAAN PENDAPATAN DAERAH MALINGPING</strong><h1>LAPORAN SALDO HASIL STOCK OPNAME</h1><p id="soPrintPeriod">Periode laporan</p></div></div>'+
    '<div class="section-head"><div><span class="eyebrow">PELAPORAN PERSEDIAAN</span><h2>Saldo Hasil Stock Opname</h2><p>Laporan posisi persediaan berdasarkan rentang tanggal yang Anda tentukan sendiri.</p></div><div class="kartu-head-actions saldo-opname-actions"><span class="status-pill" id="soResultCount">0 barang</span><button class="ghost" type="button" id="saldoOpnameExcel">↓ Ekspor Excel</button><button class="primary" type="button" id="saldoOpnamePrint">▤ Cetak Laporan</button></div></div>'+
    '<div class="report-filter-bar inventory-report-filters saldo-opname-filters">'+
      '<label>Tanggal Awal<input id="soFrom" type="date" value="'+defaultFrom+'"></label>'+
      '<label>Tanggal Akhir<input id="soTo" type="date" value="'+today+'"></label>'+
      '<div class="search-box"><span aria-hidden="true">⌕</span><input id="soSearch" type="search" placeholder="Cari kode, nama, atau spesifikasi barang..."></div>'+
      '<label>Kategori<select id="soCategory"><option value="">Semua kategori</option>'+categoryOptions+'</select></label>'+
    '</div>'+
    '<div class="report-period-caption" id="soPeriodCaption">Periode laporan</div>'+
    '<div id="soWarning" class="alert-box warning" style="display:none"></div>'+
    '<div class="saldo-opname-info-strip"><span class="saldo-opname-info-icon">▤</span><div><strong>Ikhtisar saldo persediaan</strong><small>Saldo Awal menunjukkan posisi sebelum Tanggal Awal. Masuk, Keluar, dan Selisih Opname hanya menghitung transaksi dalam rentang Tanggal Awal sampai Tanggal Akhir. Saldo Akhir menunjukkan posisi stok pada Tanggal Akhir. Pengaturan tanggal juga diterapkan pada hasil cetak dan ekspor Excel.</small></div><span class="saldo-opname-period-chip" id="soPeriodChip">Periode aktif</span></div><div class="report-summary-grid inventory-report-summary saldo-opname-summary">'+
      '<div class="kartu-summary"><small>Jenis Barang</small><strong id="soTotalItems">0</strong></div>'+
      '<div class="kartu-summary"><small>Barang Diopname</small><strong id="soOpnameItems">0</strong></div>'+
      '<div class="kartu-summary"><small>Transaksi Stock Opname</small><strong id="soOpnameEvents">0</strong></div>'+
      '<div class="kartu-summary"><small>Nilai Saldo Akhir</small><strong id="soEndingValue">Rp0</strong></div>'+
    '</div>'+
    '<section class="report-detail-breakdown saldo-opname-breakdown"><div class="section-head"><div><h3>Rincian Saldo Akhir per Barang</h3><p>Saldo akhir merupakan posisi persediaan pada tanggal terakhir periode yang dipilih. Hasil fisik menampilkan opname terakhir yang tercatat dalam rentang tanggal yang dipilih.</p></div></div>'+
      '<div class="table-wrap saldo-opname-table-wrap"><table id="saldoOpnameTable"><thead><tr>'+
        '<th>No.</th><th>Kode Barang</th><th>Nama Barang</th><th>Spesifikasi</th><th>Kategori</th><th>Satuan</th>'+
        '<th>Saldo Awal</th><th>Masuk</th><th>Keluar</th><th>Selisih Opname</th><th>Saldo Akhir</th>'+
        '<th>Tgl. Opname Terakhir</th><th>Stok Fisik</th><th>Status Stok</th><th>Nilai Saldo Akhir</th>'+
      '</tr></thead><tbody></tbody><tfoot><tr><th colspan="14">TOTAL NILAI SALDO AKHIR</th><th id="soTotalFooter">Rp0</th></tr></tfoot></table></div>'+
      '<p class="report-footnote saldo-opname-footnote">Catatan: kuantitas dari satuan yang berbeda tidak dijumlahkan menjadi satu total. Saldo akhir memperhitungkan transaksi aktif dan penyesuaian Stock Opname sampai tanggal akhir periode. Barang Kuasi tidak ditampilkan karena pengelolaannya menggunakan batch/nomor seri khusus.</p></section></section>';
}
function applySaldoOpnameFilter(){
  const data=window.__sipbInventoryReportData;
  if(!data)return;
  const range=saldoOpnameBuildRange();
  if(!range.valid){
    window.__sipbVisibleSaldoOpname=[];
    const body=$('saldoOpnameTable')?.tBodies?.[0];
    if(body)body.innerHTML=emptyRow(15);
    ['soTotalItems','soOpnameItems','soOpnameEvents'].forEach(id=>{if($(id))$(id).textContent='0';});
    ['soEndingValue','soTotalFooter'].forEach(id=>{if($(id))$(id).textContent='Rp0';});
    if($('soResultCount'))$('soResultCount').textContent='0 barang';
    if($('soPeriodCaption'))$('soPeriodCaption').textContent=range.label;
    if($('soPrintPeriod'))$('soPrintPeriod').textContent=range.label;
    if($('soPeriodChip'))$('soPeriodChip').textContent='Tanggal belum valid';
    const warning=$('soWarning');
    if(warning){warning.style.display='block';warning.textContent=range.error;}
    return;
  }
  const search=$('soSearch')?.value||'',category=$('soCategory')?.value||'';
  const visible=[];
  let totalOpnameEvents=0,missingLayers=0;
  (data.barang||[]).forEach(item=>{
    if(/kuasi/i.test(item.kategori?.nama_kategori||''))return;
    const itemId=Number(item.id),itemLayers=data.layersByBarang.get(itemId)||[];
    const receipts=(data.masuk||[]).filter(r=>Number(r.barang_id)===itemId&&r.tanggal_masuk&&r.tanggal_masuk<=range.to);
    const itemOpnameHistory=(data.opname||[]).filter(r=>Number(r.barang_id)===itemId&&r.tanggal_opname&&r.tanggal_opname<=range.to);
    const itemDetails=(data.details||[]).filter(d=>{
      if(Number(d.barang_id)!==itemId)return false;
      const tx=data.txMap.get(Number(d.transaksi_keluar_id));
      return !!tx&&tx.tanggal_keluar&&tx.tanggal_keluar<=range.to&&data.isActiveAtEnd(tx,range.to);
    });
    const hasHistory=itemLayers.some(layer=>layer.tanggal_masuk&&layer.tanggal_masuk<=range.to)||receipts.length>0||itemOpnameHistory.length>0||itemDetails.length>0;
    if(!hasHistory)return;
    let openingQty=0,endingQty=0,endingValue=0;
    if(itemLayers.length){
      itemLayers.forEach(layer=>{
        openingQty+=data.openingLayerQty(layer,range.from);
        const remaining=data.remainingLayerAt(layer,range.to);
        endingQty+=remaining;
        endingValue+=remaining*(Number(layer.harga_satuan)||0);
      });
    }else{
      missingLayers++;
      const openingReceipts=receipts.filter(r=>r.tanggal_masuk<range.from||
        (r.tanggal_masuk===range.from&&normalizeSearchText(r.sumber_dana||'')==='saldo awal'));
      const outgoingBefore=(data.details||[]).filter(d=>{
        if(Number(d.barang_id)!==itemId)return false;
        const tx=data.txMap.get(Number(d.transaksi_keluar_id));
        return !!tx&&tx.tanggal_keluar<range.from&&data.isActiveAtEnd(tx,reportPrevDate(range.from));
      }).reduce((n,d)=>n+(Number(d.jumlah)||0),0);
      const opnameBefore=itemOpnameHistory.filter(r=>r.tanggal_opname<range.from).reduce((n,r)=>n+(Number(r.selisih)||0),0);
      openingQty=openingReceipts.reduce((n,r)=>n+(Number(r.jumlah)||0),0)-outgoingBefore+opnameBefore;
      const incomingToDate=receipts.reduce((n,r)=>n+(Number(r.jumlah)||0),0);
      const outgoingToDate=itemDetails.reduce((n,d)=>n+(Number(d.jumlah)||0),0);
      const opnameToDate=itemOpnameHistory.reduce((n,r)=>n+(Number(r.selisih)||0),0);
      endingQty=incomingToDate-outgoingToDate+opnameToDate;
      endingValue=endingQty*(Number(item.harga_terakhir)||0);
    }
    const periodReceipts=receipts.filter(r=>r.tanggal_masuk>=range.from&&r.tanggal_masuk<=range.to&&
      !(normalizeSearchText(r.sumber_dana||'')==='saldo awal'&&r.tanggal_masuk===range.from));
    const incomingQty=periodReceipts.reduce((n,r)=>n+(Number(r.jumlah)||0),0);
    const periodOutgoing=(data.details||[]).filter(d=>{
      if(Number(d.barang_id)!==itemId)return false;
      const tx=data.txMap.get(Number(d.transaksi_keluar_id));
      return !!tx&&tx.tanggal_keluar>=range.from&&tx.tanggal_keluar<=range.to&&data.isActiveAtEnd(tx,range.to);
    });
    const outgoingQty=periodOutgoing.reduce((n,d)=>n+(Number(d.jumlah)||0),0);
    const opnameRows=itemOpnameHistory.filter(r=>r.tanggal_opname>=range.from&&r.tanggal_opname<=range.to)
      .sort((a,b)=>String(b.tanggal_opname).localeCompare(String(a.tanggal_opname))||Number(b.id)-Number(a.id));
    const adjustmentQty=opnameRows.reduce((n,r)=>n+(Number(r.selisih)||0),0);
    const latestOpname=opnameRows[0]||null;
    const haystack=[item.kode_barang,item.nama_barang,item.keterangan,item.satuan,item.merk,item.tipe,item.kategori?.nama_kategori].join(' ');
    if(category&&String(item.kategori_id??'')!==category)return;
    if(!matchesSearch(haystack,search))return;
    totalOpnameEvents+=opnameRows.length;
    const status=item.is_archived?'Diarsipkan':endingQty<=0?'Habis':endingQty<=Number(item.stok_minimum||0)?'Menipis':'Aman';
    visible.push({item,openingQty,incomingQty,outgoingQty,adjustmentQty,endingQty,endingValue,latestOpname,opnameCount:opnameRows.length,status,sortCode:item.kode_barang||item.nama_barang||''});
  });
  // Gabungkan master barang yang namanya sama, satuan dan kategorinya sama.
  // Perhitungan tetap menjumlahkan mutasi dari seluruh ID master agar riwayat lama tidak hilang.
  const groupedItems=new Map();
  visible.forEach(row=>{
    const groupKey=[
      normalizeSearchText(row.item.nama_barang),
      normalizeSearchText(row.item.satuan||''),
      String(row.item.kategori_id??'')
    ].join('|');
    const current=groupedItems.get(groupKey);
    if(!current){
      groupedItems.set(groupKey,{
        ...row,
        item:{...row.item,kode_barang:row.item.kode_barang||'-'},
        itemIds:[Number(row.item.id)]
      });
      return;
    }
    current.itemIds.push(Number(row.item.id));
    current.item.kode_barang=[...new Set(String(current.item.kode_barang||'').split(' / ').concat(row.item.kode_barang||'-'))].join(' / ');
    current.item.keterangan=[...new Set([current.item.keterangan,row.item.keterangan].filter(Boolean))].join(' / ');
    ['openingQty','openingValue','incomingQty','outgoingQty','adjustmentQty','endingQty','endingValue'].forEach(key=>{
      current[key]=(Number(current[key])||0)+(Number(row[key])||0);
    });
    current.opnameCount=(Number(current.opnameCount)||0)+(Number(row.opnameCount)||0);
    if(row.latestOpname&&(!current.latestOpname||
       String(row.latestOpname.tanggal_opname||'')>String(current.latestOpname.tanggal_opname||'')||
       (row.latestOpname.tanggal_opname===current.latestOpname.tanggal_opname&&Number(row.latestOpname.id)>Number(current.latestOpname.id)))){
      current.latestOpname=row.latestOpname;
    }
    current.item.stok_minimum=(Number(current.item.stok_minimum)||0)+(Number(row.item.stok_minimum)||0);
    current.item.is_archived=!!current.item.is_archived&&!!row.item.is_archived;
  });
  visible.splice(0,visible.length,...groupedItems.values());
  visible.forEach(row=>{
    row.status=row.item.is_archived?'Diarsipkan':row.endingQty<=0?'Habis':
      row.endingQty<=Number(row.item.stok_minimum||0)?'Menipis':'Aman';
  });
  visible.sort((a,b)=>idCollator.compare(a.sortCode,b.sortCode)||idCollator.compare(a.item.nama_barang||'',b.item.nama_barang||''));
  window.__sipbVisibleSaldoOpname=visible;
  const body=$('saldoOpnameTable')?.tBodies?.[0];
  if(body)body.innerHTML=visible.length?visible.map((r,index)=>{
    const opname=r.latestOpname;
    return '<tr data-sort-key="'+Number(r.item.id)+'">'+
      '<td>'+formatAngka(index+1)+'</td><td><strong>'+esc(r.item.kode_barang||'-')+'</strong></td>'+
      '<td><strong>'+esc(r.item.nama_barang||'-')+'</strong></td><td>'+esc(r.item.keterangan||'-')+'</td>'+
      '<td>'+esc(r.item.kategori?.nama_kategori||'Tanpa Kategori')+'</td><td>'+esc(r.item.satuan||'-')+'</td>'+
      '<td class="num">'+formatAngka(r.openingQty)+'</td><td class="num">'+formatAngka(r.incomingQty)+'</td>'+
      '<td class="num">'+formatAngka(r.outgoingQty)+'</td><td class="num '+(r.adjustmentQty<0?'stock low':'')+'">'+(r.adjustmentQty>0?'+':'')+formatAngka(r.adjustmentQty)+'</td>'+
      '<td class="num"><strong>'+formatAngka(r.endingQty)+'</strong></td>'+
      '<td>'+(opname?fmtDate(opname.tanggal_opname):'-')+'</td><td class="num">'+(opname?formatAngka(opname.stok_fisik):'-')+'</td>'+
      '<td><span class="badge-soft '+(r.status==='Aman'?'success':r.status==='Diarsipkan'?'':'warning')+'">'+esc(r.status)+'</span></td>'+
      '<td class="num">'+rupiah(r.endingValue)+'</td></tr>';
  }).join(''):emptyRow(15);
  const totalValue=visible.reduce((n,r)=>n+(Number(r.endingValue)||0),0);
  $('soTotalItems').textContent=visible.length.toLocaleString('id-ID');
  $('soOpnameItems').textContent=visible.filter(r=>r.opnameCount>0).length.toLocaleString('id-ID');
  $('soOpnameEvents').textContent=totalOpnameEvents.toLocaleString('id-ID');
  $('soEndingValue').textContent=rupiah(totalValue);
  $('soTotalFooter').textContent=rupiah(totalValue);
  $('soResultCount').textContent=visible.length.toLocaleString('id-ID')+' barang';
  const period='Periode '+fmtDate(range.from)+' s.d. '+fmtDate(range.to)+' · Posisi saldo akhir per '+fmtDate(range.to)+' ('+range.label+')';
  $('soPeriodCaption').textContent=period;$('soPrintPeriod').textContent=period;
  if($('soPeriodChip'))$('soPeriodChip').textContent=range.label;
  const warning=$('soWarning');
  if(warning){warning.style.display=missingLayers?'block':'none';warning.textContent=missingLayers?missingLayers+' barang tidak memiliki lapisan FIFO; nilai saldo akhirnya menggunakan harga terakhir sebagai nilai referensi.':'';}
  const table=$('saldoOpnameTable');if(table){table.dataset.page='1';table.refreshPagination?.()}
}


function exportSaldoOpnameExcel(){
  const rows=window.__sipbVisibleSaldoOpname||[];
  if(!window.XLSX){toast('Komponen Excel belum tersedia. Muat ulang SIPB lalu coba lagi.','error');return;}
  const range=saldoOpnameBuildRange();
  if(!range.valid){toast(range.error,'error');return;}
  const periodText=range.label+' · Posisi saldo per '+fmtDate(range.to);
  const totalValue=rows.reduce((n,r)=>n+(Number(r.endingValue)||0),0);
  const opnameItems=rows.filter(r=>r.opnameCount>0).length;
  const totalEvents=rows.reduce((n,r)=>n+(Number(r.opnameCount)||0),0);
  const totals={
    Aman:rows.filter(r=>r.status==='Aman').length,
    Menipis:rows.filter(r=>r.status==='Menipis').length,
    Habis:rows.filter(r=>r.status==='Habis').length,
    Diarsipkan:rows.filter(r=>r.status==='Diarsipkan').length
  };
  const categories=new Map();
  rows.forEach(r=>{
    const name=r.item.kategori?.nama_kategori||'Tanpa Kategori';
    const current=categories.get(name)||{items:0,opname:0,value:0};
    current.items++;
    if(r.opnameCount>0)current.opname++;
    current.value+=Number(r.endingValue)||0;
    categories.set(name,current);
  });
  const wb=XLSX.utils.book_new();
  wb.Props={
    Title:'Laporan Saldo Hasil Stock Opname',
    Subject:periodText,
    Author:'UPTD PPD Malingping',
    Company:'Pemerintah Provinsi Banten',
    Category:'Laporan Persediaan'
  };
  const titleRows=[
    ['PEMERINTAH PROVINSI BANTEN'],
    ['BADAN PENDAPATAN DAERAH'],
    ['UPTD PENGELOLAAN PENDAPATAN DAERAH MALINGPING'],
    ['LAPORAN SALDO HASIL STOCK OPNAME'],
    [periodText],
    [],
    ['RINGKASAN LAPORAN'],
    ['Jenis Barang',rows.length,'Barang Diopname',opnameItems,'Transaksi Opname',totalEvents,'Nilai Saldo Akhir',totalValue],
    ['Stok Aman',totals.Aman,'Stok Menipis',totals.Menipis,'Stok Habis',totals.Habis,'Barang Diarsipkan',totals.Diarsipkan],
    [],
    ['RINCIAN SALDO AKHIR PER BARANG'],
    ['No.','Kode Barang','Nama Barang','Spesifikasi / Keterangan','Kategori','Satuan','Saldo Awal','Masuk','Keluar','Selisih Opname','Saldo Akhir','Tanggal Opname Terakhir','Stok Fisik Opname Terakhir','Status Stok','Nilai Saldo Akhir']
  ];
  const detailRows=rows.map((r,i)=>[
    i+1,
    r.item.kode_barang||'',
    r.item.nama_barang||'',
    r.item.keterangan||'',
    r.item.kategori?.nama_kategori||'Tanpa Kategori',
    r.item.satuan||'',
    Number(r.openingQty)||0,
    Number(r.incomingQty)||0,
    Number(r.outgoingQty)||0,
    Number(r.adjustmentQty)||0,
    Number(r.endingQty)||0,
    (r.latestOpname?.tanggal_opname?String(r.latestOpname.tanggal_opname).split('-').reverse().join('/'):'') ,
    r.latestOpname?Number(r.latestOpname.stok_fisik)||0:'',
    r.status||'',
    Number(r.endingValue)||0
  ]);
  const ws=XLSX.utils.aoa_to_sheet([...titleRows,...detailRows]);
  ws['!cols']=[
    {wch:7},{wch:16},{wch:34},{wch:38},{wch:22},{wch:12},
    {wch:14},{wch:12},{wch:12},{wch:15},{wch:14},
    {wch:19},{wch:21},{wch:16},{wch:22}
  ];
  ws['!merges']=[
    {s:{r:0,c:0},e:{r:0,c:14}},
    {s:{r:1,c:0},e:{r:1,c:14}},
    {s:{r:2,c:0},e:{r:2,c:14}},
    {s:{r:3,c:0},e:{r:3,c:14}},
    {s:{r:4,c:0},e:{r:4,c:14}},
    {s:{r:6,c:0},e:{r:6,c:14}},
    {s:{r:10,c:0},e:{r:10,c:14}}
  ];
  const headerRow=11,firstDataRow=12,lastDataRow=firstDataRow+detailRows.length-1;
  ws['!autofilter']={ref:'A'+(headerRow+1)+':O'+(lastDataRow+1)};
  ws['!freeze']={xSplit:0,ySplit:headerRow+1,topLeftCell:'A'+(headerRow+2),activePane:'bottomLeft',state:'frozen'};
  ws['!pageSetup']={orientation:'landscape',paperSize:9,fitToWidth:1,fitToHeight:0,scale:0};
  ws['!margins']={left:0.25,right:0.25,top:0.45,bottom:0.45,header:0.2,footer:0.2};
  ws['!printOptions']={horizontalCentered:true,verticalCentered:false};
  ws['!printArea']='A1:O'+(lastDataRow+1);
  const qtyCols=[6,7,8,9,10,12];
  for(let i=0;i<detailRows.length;i++){
    const rowNo=firstDataRow+i;
    qtyCols.forEach(col=>{
      const cell=ws[XLSX.utils.encode_cell({r:rowNo,c:col})];
      if(cell&&typeof cell.v==='number')cell.z='#,##0;[Red]-#,##0;"-"';
    });
    const valueCell=ws[XLSX.utils.encode_cell({r:rowNo,c:14})];
    if(valueCell)valueCell.z='"Rp" #,##0;[Red]("Rp" #,##0);"-"';
    const dateCell=ws[XLSX.utils.encode_cell({r:rowNo,c:11})];
    if(dateCell&&dateCell.v&&String(dateCell.v).includes('/'))dateCell.z='@';
  }
  const summaryValueCell=ws['H8'];
  if(summaryValueCell)summaryValueCell.z='"Rp" #,##0;[Red]("Rp" #,##0);"-"';
  XLSX.utils.book_append_sheet(wb,ws,'Rincian Saldo');
  const summaryRows=[
    ['PEMERINTAH PROVINSI BANTEN'],
    ['BADAN PENDAPATAN DAERAH'],
    ['UPTD PENGELOLAAN PENDAPATAN DAERAH MALINGPING'],
    ['RINGKASAN SALDO HASIL STOCK OPNAME'],
    [periodText],
    [],
    ['INDIKATOR','JUMLAH / NILAI'],
    ['Jenis Barang',rows.length],
    ['Barang Diopname',opnameItems],
    ['Transaksi Stock Opname',totalEvents],
    ['Nilai Saldo Akhir',totalValue],
    [],
    ['STATUS STOK','JUMLAH BARANG'],
    ['Aman',totals.Aman],
    ['Menipis',totals.Menipis],
    ['Habis',totals.Habis],
    ['Diarsipkan',totals.Diarsipkan],
    [],
    ['REKAP KATEGORI','JENIS BARANG','BARANG DIOPNAME','NILAI SALDO AKHIR']
  ];
  [...categories.entries()].sort((a,b)=>idCollator.compare(a[0],b[0])).forEach(([name,v])=>summaryRows.push([name,v.items,v.opname,v.value]));
  const summary=XLSX.utils.aoa_to_sheet(summaryRows);
  summary['!cols']=[{wch:38},{wch:20},{wch:22},{wch:24}];
  summary['!merges']=[
    {s:{r:0,c:0},e:{r:0,c:3}},
    {s:{r:1,c:0},e:{r:1,c:3}},
    {s:{r:2,c:0},e:{r:2,c:3}},
    {s:{r:3,c:0},e:{r:3,c:3}},
    {s:{r:4,c:0},e:{r:4,c:3}}
  ];
  summary['!pageSetup']={orientation:'portrait',paperSize:9,fitToWidth:1,fitToHeight:1,scale:0};
  summary['!margins']={left:0.35,right:0.35,top:0.5,bottom:0.5,header:0.2,footer:0.2};
  ['B11','D20'].forEach(ref=>{if(summary[ref])summary[ref].z='"Rp" #,##0;[Red]("Rp" #,##0);–'});
  for(let r=19;r<summaryRows.length;r++){const c=summary[XLSX.utils.encode_cell({r,c:3})];if(c)c.z='"Rp" #,##0;[Red]("Rp" #,##0);"-"';}
  XLSX.utils.book_append_sheet(wb,summary,'Ringkasan');
  const year=range.from.slice(0,4),safe=range.label.replace(/[^A-Za-z0-9]+/g,'_').replace(/^_|_$/g,'');
  XLSX.writeFile(wb,'Laporan_Saldo_Stock_Opname_'+safe+'_'+year+'.xlsx',{compression:true});
  toast('Excel berhasil dibuat: '+rows.length.toLocaleString('id-ID')+' baris rincian.');
}

function exportRemainingStockExcel(){
  const rows=(window.__sipbVisibleInventoryReport||[]).filter(r=>Number(r.endingQty)>0&&!r.item.is_archived);
  if(!rows.length){toast('Tidak ada sisa barang untuk diekspor.','error');return}
  if(!window.XLSX){toast('Komponen Excel belum termuat. Muat ulang aplikasi lalu coba lagi.','error');return}
  const to=$('reportTo')?.value||localDate();
  const headers=['No.','Kode Barang','Nama Barang','Spesifikasi','Kategori','Satuan','Saldo Awal','Jumlah Masuk','Jumlah Keluar','Penyesuaian','Sisa Barang','Harga Satuan Rata-rata','Nilai Sisa'];
  const data=rows.map((r,i)=>{
    const qty=Number(r.endingQty)||0,value=Number(r.endingValue)||0;
    return [i+1,r.item.kode_barang||'',r.item.nama_barang||'',r.item.keterangan||'',r.item.kategori?.nama_kategori||'Tanpa Kategori',r.item.satuan||'',
      Number(r.openingQty)||0,Number(r.incomingQty)||0,Number(r.outgoingQty)||0,Number(r.adjustmentQty)||0,qty,qty?value/qty:0,value];
  });
  const ws=window.XLSX.utils.aoa_to_sheet([['REKAP SISA PERSEDIAAN BARANG'],['Posisi stok per '+fmtDate(to)],[],headers,...data]);
  ws['!cols']=[{wch:7},{wch:16},{wch:38},{wch:42},{wch:22},{wch:12},{wch:14},{wch:14},{wch:14},{wch:14},{wch:14},{wch:22},{wch:20}];
  const wb=window.XLSX.utils.book_new();
  window.XLSX.utils.book_append_sheet(wb,ws,'Sisa Barang');
  window.XLSX.writeFile(wb,'Rekap_Sisa_Barang_'+to+'.xlsx');
  toast(rows.length+' jenis barang berhasil diekspor ke Excel.');
}

async function backupPage(){
  if(profile?.role!=='admin')return '<section class="card error-card"><h2>Akses ditolak</h2><p>Halaman Backup & Restore hanya dapat diakses admin.</p></section>';
  const names=sipbBackupTables();
  const counts=await Promise.all(names.map(t=>count(t)));
  const total=counts.reduce((n,x)=>n+x,0);
  return '<section class="card page-card backup-page"><div class="section-head"><div><span class="eyebrow">ADMINISTRASI DATA</span><h2>Backup & Restore</h2><p>Simpan dan pulihkan data persediaan SIPB melalui file JSON.</p></div><span class="status-pill">'+total.toLocaleString('id-ID')+' baris data</span></div>'+
    '<div class="backup-summary"><div class="kartu-summary"><small>Total Baris Data</small><strong>'+total.toLocaleString('id-ID')+'</strong></div><div class="kartu-summary"><small>Tabel</small><strong>'+names.length+'</strong></div><div class="kartu-summary"><small>Akses</small><strong>Admin</strong></div></div>'+
    '<div class="backup-actions"><button class="primary" id="downloadBackup">↓ Buat Backup</button><button class="ghost" id="restoreBackup">Restore dari File</button><input id="restoreBackupFile" type="file" accept=".json,application/json" hidden></div>'+
    '<div class="alert-box"><strong>Penting:</strong> Restore mengganti data persediaan pada tabel SIPB berdasarkan file backup. Akun login Supabase Auth tidak termasuk dan tidak diubah.</div>'+
    '<div class="table-wrap"><table><thead><tr><th>Tabel</th><th>Data</th></tr></thead><tbody>'+names.map((n,i)=>'<tr><td><strong>'+n+'</strong></td><td>'+counts[i].toLocaleString('id-ID')+'</td></tr>').join('')+'</tbody></table></div></section>';
}

async function kategoriPage(){const data=await fetchAllSipbRows('kategori','*',q=>q.order('id'));return `<section class="card page-card"><div class="section-head"><div><span class="eyebrow">DATA REFERENSI</span><h2>Kategori</h2><p>Kelola klasifikasi barang.</p></div>${profile?.role==='admin'?'<button class="primary" id="addKategori">＋ Tambah Kategori</button>':''}</div><div class="table-wrap"><table><thead><tr><th>ID</th><th>Nama Kategori</th><th>Aksi</th></tr></thead><tbody>${data.map(r=>`<tr><td>#${r.id}</td><td><strong>${esc(r.nama_kategori)}</strong></td><td>${profile?.role==='admin'?'<div class="actions"><button class="btn-sm edit-kat" data-id="'+r.id+'">Edit</button><button class="btn-sm danger delete-kat" data-id="'+r.id+'">Hapus</button></div>':'<span class="badge-soft">Lihat</span>'}</td></tr>`).join('')||emptyRow(3)}</tbody></table></div></section>`}
async function penggunaPage(){
  if(profile?.role!=='admin')return '<section class="card error-card"><h2>Akses ditolak</h2><p>Halaman ini hanya dapat diakses admin.</p></section>';
  const rows=await fetchAllSipbRows('user_profiles','id,legacy_user_id,username,nama_lengkap,role,is_active,created_at',q=>q.order('nama_lengkap').order('id',{ascending:true}));
  const active=rows.filter(u=>u.is_active).length;
  const admins=rows.filter(u=>u.is_active&&u.role==='admin').length;
  return '<section class="card page-card"><div class="section-head"><div><span class="eyebrow">ADMINISTRASI</span><h2>Kelola Pengguna</h2><p>Kelola akun SIPB, peran, dan status pengguna.</p></div><div class="kartu-head-actions"><span class="status-pill">'+rows.length+' pengguna</span><button class="primary" id="addUser">＋ Tambah Pengguna</button></div></div>'+
  '<div class="user-summary-grid"><div class="kartu-summary"><span class="kartu-summary-icon">'+navSvg('pengguna')+'</span><div><small>Total Pengguna</small><strong>'+rows.length+'</strong></div></div><div class="kartu-summary"><span class="kartu-summary-icon">'+navSvg('stock_opname')+'</span><div><small>Aktif</small><strong>'+active+'</strong></div></div><div class="kartu-summary"><span class="kartu-summary-icon">'+navSvg('dashboard')+'</span><div><small>Admin Aktif</small><strong>'+admins+'</strong></div></div></div>'+
  '<div class="alert-box"><strong>Keamanan:</strong> akun baru otomatis dibuat sebagai <b>User</b>. Pembuatan akun Auth dilakukan di server agar password tidak tersimpan atau diproses sebagai kredensial admin di browser.</div>'+
  '<div class="filter-bar"><div class="search-box">⌕<input id="userSearch" placeholder="Cari nama atau username..."></div><select id="userRoleFilter"><option value="">Semua role</option><option value="admin">Admin</option><option value="user">User</option></select><select id="userStatusFilter"><option value="">Semua status</option><option value="active">Aktif</option><option value="inactive">Nonaktif</option></select><button type="button" class="ghost btn-sm filter-reset" id="userResetFilters">Reset Filter</button><span id="userCount" class="result-count">'+rows.length+' data</span></div>'+
  '<div class="table-wrap"><table id="userTable"><thead><tr><th>Pengguna</th><th>Username</th><th>Dibuat</th><th>Role</th><th>Status</th><th>Aksi</th></tr></thead><tbody>'+
  (rows.map(u=>'<tr data-search="'+esc([u.nama_lengkap,u.username,u.id].join(' ').toLowerCase())+'" data-role="'+esc(u.role||'user')+'" data-status="'+(u.is_active?'active':'inactive')+'"><td><strong>'+esc(u.nama_lengkap||'-')+'</strong><br><small>'+esc(u.id)+'</small></td><td>'+esc(u.username||'-')+'</td><td>'+fmtDate(u.created_at)+'</td><td><select class="user-role" data-id="'+u.id+'"><option value="admin" '+(u.role==='admin'?'selected':'')+'>Admin</option><option value="user" '+(u.role==='user'?'selected':'')+'>User</option></select></td><td><button type="button" class="status-toggle '+(u.is_active?'on':'')+'" data-id="'+u.id+'" data-active="'+(u.is_active?'1':'0')+'"><span></span>'+(u.is_active?'Aktif':'Nonaktif')+'</button></td><td><div class="actions"><button type="button" class="btn-sm edit-user" data-id="'+u.id+'">Edit Profil</button><button class="btn-sm user-save" data-id="'+u.id+'">Simpan</button></div></td></tr>').join('')||emptyRow(7))+
  '</tbody></table></div></section>';
}

async function showUserEditModal(id){
  const target=String(id||'');
  if(!target)return;
  const {data:user,error}=await client.from('user_profiles')
    .select('id,username,nama_lengkap,role,is_active')
    .eq('id',target)
    .maybeSingle();
  if(error)throw error;
  if(!user)return toast('Profil pengguna tidak ditemukan.','error');

  const old=document.getElementById('editUserModal');
  if(old)old.remove();
  const wrap=document.createElement('div');
  wrap.id='editUserModal';
  wrap.className='modal-backdrop';
  wrap.innerHTML='<div class="modal-card user-create-modal"><div class="modal-head"><div><span class="eyebrow">ADMINISTRASI</span><h2>Edit Profil User</h2><p>Perbarui identitas dan kredensial akun pengguna.</p></div><button type="button" class="modal-close" aria-label="Tutup">×</button></div>'+
    '<form id="editUserForm"><div class="form-grid">'+
    '<label>Nama Lengkap <input id="editUserName" required maxlength="120" value="'+esc(user.nama_lengkap||'')+'"></label>'+
    '<label>Username <input id="editUserUsername" required maxlength="50" value="'+esc(user.username||'')+'"></label>'+
    '<label>Email Baru <input id="editUserEmail" type="email" maxlength="160" placeholder="Biarkan kosong jika tidak diubah"></label>'+
    '<label>Password Baru <input id="editUserPassword" type="password" minlength="8" autocomplete="new-password" placeholder="Kosongkan jika tidak diubah"></label>'+
    '<label>Status <input value="'+(user.is_active?'Aktif':'Nonaktif')+'" readonly></label>'+
    '<label>Role <input value="'+(user.role==='admin'?'Admin':'User')+'" readonly></label>'+
    '</div><div class="alert-box"><strong>Catatan:</strong> password hanya perlu diisi apabila ingin menggantinya. Role dan status tetap dikelola melalui kontrol pada tabel.</div>'+
    '<div class="form-actions"><button type="submit" class="primary" id="saveEditUser">Simpan Perubahan</button><button type="button" class="ghost modal-cancel">Batal</button></div></form></div>';
  document.body.appendChild(wrap);

  const close=()=>wrap.remove();
  wrap.querySelector('.modal-close').onclick=close;
  wrap.querySelector('.modal-cancel').onclick=close;
  wrap.onclick=e=>{if(e.target===wrap)close()};

  wrap.querySelector('#editUserForm').addEventListener('submit',async e=>{
    e.preventDefault();e.stopPropagation();
    const name=$('editUserName').value.trim();
    const username=$('editUserUsername').value.trim();
    const email=$('editUserEmail').value.trim().toLowerCase();
    const password=$('editUserPassword').value;
    const save=$('saveEditUser');
    if(!name||!username)return toast('Nama dan username wajib diisi.','error');
    if(password && password.length<8)return toast('Password baru minimal 8 karakter.','error');
    save.disabled=true;save.textContent='Menyimpan...';
    try{
      const {data,error}=await client.functions.invoke('update-user',{body:{user_id:target,name,username,email,password}});
      if(error){
        let msg=error.message||'Gagal memperbarui profil.';
        try{const payload=await error.context?.json();msg=payload?.error||payload?.message||msg}catch(_){}
        throw new Error(msg);
      }
      toast(data?.message||'Profil pengguna berhasil diperbarui.');
      close();
      renderApp('pengguna');
    }catch(err){
      save.disabled=false;save.textContent='Simpan Perubahan';
      toast(err?.message||'Gagal memperbarui profil.','error');
    }
  });
  setTimeout(()=>wrap.querySelector('#editUserName')?.focus(),20);
}

function showUserCreateModal(){
  const old=document.getElementById('createUserModal');
  if(old)old.remove();
  const wrap=document.createElement('div');
  wrap.id='createUserModal';
  wrap.className='modal-backdrop';
  wrap.innerHTML='<div class="modal-card user-create-modal"><div class="modal-head"><div><span class="eyebrow">ADMINISTRASI</span><h2>Tambah Pengguna</h2><p>Buat akun partner Pengurus Barang baru.</p></div><button type="button" class="modal-close" aria-label="Tutup">×</button></div>'+
    '<form id="createUserForm"><div class="form-grid">'+
    '<label>Nama Lengkap <input id="newUserName" required maxlength="120" autocomplete="name" placeholder="Nama partner"></label>'+
    '<label>Username <input id="newUserUsername" required maxlength="50" autocomplete="username" placeholder="partner_barang"></label>'+
    '<label>Email <input id="newUserEmail" type="email" required maxlength="160" autocomplete="email" placeholder="partner@instansi.go.id"></label>'+
    '<label>Password <input id="newUserPassword" type="password" required minlength="8" autocomplete="new-password" placeholder="Minimal 8 karakter"></label>'+
    '<label>Konfirmasi Password <input id="newUserPassword2" type="password" required minlength="8" autocomplete="new-password" placeholder="Ulangi password"></label>'+
    '<label>Role <input value="User" readonly></label>'+
    '</div><div class="alert-box"><strong>Info:</strong> akun akan dibuat <b>Aktif</b> dan partner dapat langsung masuk menggunakan email serta password yang Anda tetapkan.</div>'+
    '<div class="form-actions"><button type="submit" class="primary" id="saveNewUser">Simpan Pengguna</button><button type="button" class="ghost modal-cancel">Batal</button></div></form></div>';
  document.body.appendChild(wrap);
  const close=()=>wrap.remove();
  wrap.querySelector('.modal-close').onclick=close;
  wrap.querySelector('.modal-cancel').onclick=close;
  wrap.onclick=e=>{if(e.target===wrap)close()};
  wrap.querySelector('#createUserForm').addEventListener('submit',async e=>{
    e.preventDefault();e.stopPropagation();
    const name=$('newUserName').value.trim();
    const username=$('newUserUsername').value.trim();
    const email=$('newUserEmail').value.trim().toLowerCase();
    const password=$('newUserPassword').value;
    const password2=$('newUserPassword2').value;
    const save=$('saveNewUser');
    if(password!==password2)return toast('Konfirmasi password tidak sama.','error');
    if(password.length<8)return toast('Password minimal 8 karakter.','error');
    save.disabled=true;save.textContent='Membuat akun...';
    try{
      const {data,error}=await client.functions.invoke('create-user',{body:{name,username,email,password}});
      if(error)throw error;
      toast(data?.message||'Pengguna baru berhasil dibuat.');
      close();
      renderApp('pengguna');
    }catch(err){
      save.disabled=false;save.textContent='Simpan Pengguna';
      let message=err?.message||'Gagal membuat pengguna.';
      try{
        if(err?.context){
          const payload=await err.context.json();
          message=payload?.error||payload?.message||message;
        }
      }catch(_){}
      toast(message,'error');
    }
  });
  setTimeout(()=>wrap.querySelector('#newUserName')?.focus(),20);
}

async function pegawaiPage(){
  const data=await fetchAllSipbRows('pegawai','*',q=>q.order('nama_pegawai').order('id',{ascending:true}));
  return '<section class="card page-card"><div class="section-head"><div><span class="eyebrow">DATA REFERENSI</span><h2>Pegawai</h2><p>Kelola data pegawai untuk kebutuhan penyerah dan penerima barang.</p></div>'+
    (profile?.role==='admin'?'<button class="primary" id="addPegawai">＋ Tambah Pegawai</button>':'')+
    '</div><div class="filter-bar"><div class="search-box">⌕<input id="pegawaiSearch" placeholder="Cari nama, NIP, status, jabatan, atau unit kerja..."></div><button type="button" class="ghost btn-sm filter-reset" id="pegawaiResetFilters">Reset Filter</button><span id="pegawaiCount" class="result-count">'+(data?.length||0)+' data</span></div>'+
    '<div class="table-wrap"><table id="pegawaiTable"><thead><tr><th>ID</th><th>Nama</th><th>NIP</th><th>Status</th><th>Jabatan</th><th>Unit Kerja / Ruangan</th><th>Aksi</th></tr></thead><tbody>'+
    ((data||[]).map(r=>'<tr data-search="'+esc([r.nama_pegawai,r.nip,r.status_pegawai,r.jabatan,r.unit_kerja].join(' ').toLowerCase())+'"><td class="id-cell">#'+r.id+'</td><td><strong>'+esc(r.nama_pegawai)+'</strong></td><td>'+esc(r.nip||'-')+'</td><td>'+esc(r.status_pegawai||'-')+'</td><td>'+esc(r.jabatan||'-')+'</td><td>'+esc(r.unit_kerja||'-')+'</td><td>'+(profile?.role==='admin'?'<div class="actions"><button class="btn-sm edit-pegawai" data-id="'+r.id+'">Edit</button><button class="btn-sm danger delete-pegawai" data-id="'+r.id+'">Hapus</button></div>':'<span class="badge-soft">Lihat</span>')+'</td></tr>').join('')||emptyRow(7))+
    '</tbody></table></div></section>';
}
async function pegawaiForm(id=null){
  let row={nama_pegawai:'',nip:'',status_pegawai:'Non-ASN',jabatan:'',unit_kerja:''};
  if(id){
    const {data,error}=await client.from('pegawai').select('*').eq('id',id).single();
    if(error)throw error; row=data;
  }
  return '<section class="card page-card"><div class="section-head"><div><span class="eyebrow">DATA REFERENSI</span><h2>'+ (id?'Edit Pegawai':'Tambah Pegawai') +'</h2><p>Data ini digunakan pada transaksi barang masuk dan barang keluar.</p></div><button class="ghost" id="backPegawai">← Kembali</button></div>'+
    '<div class="form-grid"><label>Nama Pegawai <input id="p_nama" maxlength="100" value="'+esc(row.nama_pegawai||'')+'"></label>'+
    '<label>NIP <input id="p_nip" maxlength="50" value="'+esc(row.nip||'')+'"></label>'+
    '<label>Status Kepegawaian <select id="p_status"><option value="ASN" '+(row.status_pegawai==='ASN'?'selected':'')+'>ASN</option><option value="PPPK" '+(row.status_pegawai==='PPPK'?'selected':'')+'>PPPK</option><option value="PNS" '+(row.status_pegawai==='PNS'?'selected':'')+'>PNS</option><option value="Non-ASN" '+(row.status_pegawai==='Non-ASN'||!row.status_pegawai?'selected':'')+'>Non-ASN</option></select></label>'+
    '<label>Jabatan <input id="p_jabatan" maxlength="100" value="'+esc(row.jabatan||'')+'"></label><label>Unit Kerja / Ruangan <input id="p_unit" maxlength="150" value="'+esc(row.unit_kerja||'')+'" placeholder="Contoh: Subbag Tata Usaha"></label></div>'+
    '<div class="form-actions"><button class="primary" id="savePegawai">'+(id?'Simpan Perubahan':'Simpan Pegawai')+'</button><button class="ghost" id="cancelPegawai">Batal</button></div></section>';
}

async function showKeluarImportModal(){
 const w=document.createElement('div');w.className='modal-backdrop';w.innerHTML='<div class="modal-card user-create-modal"><div class="modal-head"><h2>Import Pengeluaran</h2><button class="modal-close">×</button></div><input id="keluarFile" type="file" accept=".xlsx,.xls,.csv"><button type="button" class="ghost" id="downloadKeluarTemplate">↓ Unduh Template Excel</button><p class="field-hint">Kolom wajib: Tanggal Keluar, Nama Barang, Spesifikasi/Uraian, Satuan, Jumlah Keluar, Penerima. Format tanggal DD/MM/YYYY.</p><div id="keluarPreview">Pilih file.</div><div class="form-actions"><button class="primary" id="keluarRun" disabled>Import</button><button class="ghost modal-cancel">Batal</button></div></div>';document.body.appendChild(w);const close=()=>w.remove();w.querySelector('.modal-close').onclick=close;w.querySelector('.modal-cancel').onclick=close;
 const norm=v=>normalizeSearchText(v).replace(/[^a-z0-9]/g,'');let parsed=[],submitterIdentity=null;
 $('downloadKeluarTemplate').onclick=()=>{const heads=['Tanggal Keluar','Nama Barang','Spesifikasi/Uraian','Satuan','Jumlah Keluar','Penerima','Penyerah'];const wb=window.XLSX.utils.book_new();window.XLSX.utils.book_append_sheet(wb,window.XLSX.utils.aoa_to_sheet([heads]),'Pengeluaran');window.XLSX.writeFile(wb,'Template-Import-Pengeluaran-SIPB.xlsx')};
 $('keluarFile').onchange=async e=>{try{const wb=window.XLSX.read(await e.target.files[0].arrayBuffer(),{type:'array'}),raw=window.XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]],{defval:''}),[goods,people]=await Promise.all([fetchAllSipbRows('barang','id,nama_barang,keterangan,satuan,sisa,kategori:kategori_id(nama_kategori)',q=>q.eq('is_archived',false)),fetchAllSipbRows('pegawai','id,nama_pegawai,nip,jabatan,unit_kerja')]);const accountName=String(profile?.nama_lengkap||profile?.nama_pegawai||session?.user?.email?.split('@')[0]||'').trim(),identityKeys=[profile?.nama_lengkap,profile?.nama_pegawai,profile?.username,session?.user?.email?.split('@')[0]].map(v=>norm(v||'')).filter(v=>v.length>=4);submitterIdentity=people.find(p=>identityKeys.includes(norm(p.nama_pegawai)))||null;const get=(o,k)=>o[Object.keys(o).find(x=>norm(x)===k)]??'',dt=v=>{let y,mo,d;if(v instanceof Date&&!isNaN(v)){y=v.getUTCFullYear();mo=v.getUTCMonth()+1;d=v.getUTCDate()}else if(typeof v==='number'&&Number.isFinite(v)){const z=new Date(Date.UTC(1899,11,30)+Math.round(v)*86400000);y=z.getUTCFullYear();mo=z.getUTCMonth()+1;d=z.getUTCDate()}else{const s=String(v??'').trim(),iso=s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/),m=s.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})$/);if(iso){y=+iso[1];mo=+iso[2];d=+iso[3]}else if(m){y=+m[3];mo=+m[2];d=+m[1]}else return ''}const z=new Date(Date.UTC(y,mo-1,d));return z.getUTCFullYear()===y&&z.getUTCMonth()===mo-1&&z.getUTCDate()===d?y+'-'+String(mo).padStart(2,'0')+'-'+String(d).padStart(2,'0'):''};
 parsed=raw.map((o,i)=>{const date=dt(get(o,'tanggalkeluar')),name=String(get(o,'namabarang')).trim(),spec=String(get(o,'spesifikasiuraian')||get(o,'uraian')).trim(),unit=String(get(o,'satuan')).trim(),qty=Number(String(get(o,'jumlahkeluar')||get(o,'jumlah')).replace(/\./g,'')),recipient=String(get(o,'penerima')).trim(),b=goods.filter(x=>norm(x.nama_barang)===norm(name)&&norm(x.keterangan||'')===norm(spec)&&norm(x.satuan||'')===norm(unit)),p=people.find(x=>norm(x.nama_pegawai)===norm(recipient));return {line:i+2,date,name,spec,unit,qty,recipient,b:b[0],p,penyerah:String(get(o,'penyerah')).trim(),error:!date?'Tanggal salah':!Number.isInteger(qty)||qty<1?'Jumlah salah':b.length!==1?'Barang tidak cocok':!p?'Penerima tidak cocok':!String(p.unit_kerja||'').trim()?'Unit kerja penerima belum diisi':''}});
 const good=parsed.filter(x=>!x.error).length,why={};parsed.filter(x=>x.error).forEach(x=>why[x.error]=(why[x.error]||0)+1);const reasons=Object.entries(why).map(([k,v])=>'<li>'+esc(k)+': '+v+' baris</li>').join('');const samples=parsed.filter(x=>x.error).slice(0,8).map(x=>'<tr><td>'+x.line+'</td><td>'+esc(x.name||'-')+'</td><td>'+esc(x.recipient||'-')+'</td><td>'+esc(x.error)+'</td></tr>').join('');$('keluarPreview').innerHTML='<p><strong>'+parsed.length+' baris; '+good+' valid; '+(parsed.length-good)+' dilewati.</strong></p>'+(reasons?'<p>Rincian alasan:</p><ul>'+reasons+'</ul>':'<p>Semua baris lolos validasi awal.</p>')+(samples?'<div class="table-wrap"><table><thead><tr><th>Baris</th><th>Barang</th><th>Penerima</th><th>Alasan</th></tr></thead><tbody>'+samples+'</tbody></table></div>':'');$('keluarRun').disabled=!good;
 }catch(err){fail(err)}};
 $('keluarRun').onclick=async()=>{const valid=parsed.filter(x=>!x.error);if(!(await sipbConfirm('Import '+valid.length+' baris valid?')))return;const account=String(submitterIdentity?.nama_pegawai||profile?.nama_lengkap||profile?.nama_pegawai||session?.user?.email||''),groups=new Map();valid.sort((a,b)=>a.date.localeCompare(b.date)).forEach(x=>{const k=x.date+'|'+norm(x.recipient);if(!groups.has(k))groups.set(k,[]);groups.get(k).push(x)});let ok=0,skip=0;const report=[['Baris','Tanggal','Barang','Jumlah','Penerima','Status','Catatan']];
 for(const g of groups.values()){const f=g[0],qty=new Map();g.forEach(x=>qty.set(x.b.id,(qty.get(x.b.id)||0)+x.qty));let error=[...qty].some(([id,n])=>Number(g.find(x=>x.b.id===id).b.sisa||0)<n)?'Stok tidak cukup':'';if(!error)try{const r=await client.rpc('record_barang_keluar_reconciled',{p_tanggal:f.date,p_penyerah_nama:account,p_penyerah_jabatan:submitterIdentity?.jabatan||profile?.jabatan||profile?.jabatan_pegawai||null,p_penyerah_nip:submitterIdentity?.nip||profile?.nip||profile?.nip_pegawai||null,p_penerima_nama:f.p.nama_pegawai,p_penerima_jabatan:f.p.jabatan||null,p_penerima_nip:f.p.nip||null,p_tujuan_ruangan:f.p.unit_kerja,p_jenis_dokumen:'Nota Dinas',p_items:[...qty].map(([barang_id,jumlah])=>({barang_id:Number(barang_id),jumlah}))});if(r.error)throw r.error;ok++}catch(e){error=e.message||'Gagal'}if(error)skip++;g.forEach(x=>report.push([x.line,x.date,x.name,x.qty,x.recipient,error?'DILEWATI':'BERHASIL',error]))}
 const out=window.XLSX.utils.book_new();window.XLSX.utils.book_append_sheet(out,window.XLSX.utils.aoa_to_sheet(report),'Hasil Import');window.XLSX.writeFile(out,'Hasil-Import-Pengeluaran.xlsx');toast('Berhasil '+ok+' transaksi; dilewati '+skip+'.',skip?'error':'success');close();renderApp('riwayat')};
}
async function exportPengeluaran(format){const ts=await fetchAllSipbRows('transaksi_keluar','id,tanggal_keluar,penyerah_nama,penerima_nama,tujuan_ruangan,jenis_dokumen,status,detail_barang_keluar(jumlah,barang:barang_id(nama_barang,keterangan,satuan))',q=>q.order('tanggal_keluar',{ascending:true}));const a=[['Tanggal Keluar','No. Transaksi','Nama Barang','Spesifikasi/Uraian','Satuan','Jumlah Keluar','Penerima','Penyerah','Tujuan/Ke','Jenis Dokumen','Status']];ts.filter(t=>(t.status||'AKTIF')==='AKTIF').forEach(t=>(t.detail_barang_keluar||[]).forEach(d=>a.push([t.tanggal_keluar,t.id,d.barang?.nama_barang||'',d.barang?.keterangan||'',d.barang?.satuan||'',d.jumlah,t.penerima_nama||'',t.penyerah_nama||'',t.tujuan_ruangan||'',t.jenis_dokumen||'',t.status||'AKTIF'])));if(a.length===1)return toast('Tidak ada pengeluaran.','error');if(format==='csv'){const csv=a.map(r=>r.map(v=>'"'+String(v??'').replace(/"/g,'""')+'"').join(',')).join('\r\n');downloadTableBlob(new Blob(['\uFEFF'+csv],{type:'text/csv;charset=utf-8'}),'SIPB-Pengeluaran.csv')}else{const b=window.XLSX.utils.book_new();window.XLSX.utils.book_append_sheet(b,window.XLSX.utils.aoa_to_sheet(a),'Pengeluaran');window.XLSX.writeFile(b,'SIPB-Pengeluaran.xlsx')}toast('Export berhasil')}

async function riwayatPage(){
  const [keluar,masuk,opname]=await Promise.all([
    fetchAllSipbRows('transaksi_keluar','*,detail_barang_keluar(id,jumlah,nomor_awal,nomor_akhir,nomor_dus,barang:barang_id(kode_barang,nama_barang,keterangan,satuan,harga_terakhir,kategori:kategori_id(nama_kategori)))',q=>q.order('tanggal_keluar',{ascending:false}).order('id',{ascending:false})),
    fetchAllSipbRows('barang_masuk','*,barang:barang_id(kode_barang,nama_barang,keterangan,satuan,kategori:kategori_id(nama_kategori))',q=>q.order('tanggal_masuk',{ascending:false}).order('id',{ascending:false})),
    fetchAllSipbRows('riwayat_opname','*,barang:barang_id(kode_barang,nama_barang,keterangan,satuan,kategori:kategori_id(nama_kategori))',q=>q.order('tanggal_opname',{ascending:false}).order('id',{ascending:false}))
  ]);
  const activeHistoryDetails=(keluar||[]).filter(r=>(r.status||'AKTIF')==='AKTIF').flatMap(r=>r.detail_barang_keluar||[]);
  let historyAllocations=[];
  try{
    historyAllocations=await fetchAllSipbRowsByValues(
      'sipb_fifo_allocations','detail_barang_keluar_id,jumlah,harga_satuan,reversed_at',
      'detail_barang_keluar_id',activeHistoryDetails.map(d=>d.id),
      q=>q.eq('source_type','BARANG_KELUAR').is('reversed_at',null)
    );
  }catch(error){
    console.warn('Data HPP FIFO pada Riwayat belum dapat dimuat:',error);
  }
  const historyFifoByDetail=new Map();
  (historyAllocations||[]).forEach(a=>{
    const key=Number(a.detail_barang_keluar_id),current=historyFifoByDetail.get(key)||{qty:0,value:0};
    const qty=Number(a.jumlah)||0;current.qty+=qty;current.value+=qty*(Number(a.harga_satuan)||0);
    historyFifoByDetail.set(key,current);
  });
  const rows=[
    ...(masuk||[]).map(r=>({
      type:'MASUK',date:r.tanggal_masuk,id:r.id,party:r.nama_penyerah||'-',partyNip:r.nip_penyerah||'',
      target:r.nama_penerima||'-',doc:'Penerimaan',status:'AKTIF',
      items:[{code:r.barang?.kode_barang||'',name:r.barang?.nama_barang||'-',category:r.barang?.kategori?.nama_kategori||'',unit:r.barang?.satuan||'',qty:r.jumlah,
        price:Number(r.harga_satuan)||0,total:(Number(r.jumlah)||0)*(Number(r.harga_satuan)||0),
        keterangan:[r.barang?.keterangan,r.keterangan].filter(Boolean).join(' · '),serial:r.nomor_awal&&r.nomor_akhir?r.nomor_awal+' → '+r.nomor_akhir:''}]
    })),
    ...(keluar||[]).filter(r=>(r.status||'AKTIF')==='AKTIF').map(r=>({
      type:'KELUAR',date:r.tanggal_keluar,id:r.id,party:r.penerima_nama||'-',
      target:r.tujuan_ruangan||'-',doc:r.jenis_dokumen||'Nota Dinas',status:r.status||'AKTIF',
      items:(r.detail_barang_keluar||[]).map(d=>{
        const b=d.barang||{},qty=Number(d.jumlah)||0,allocation=historyFifoByDetail.get(Number(d.id));
        const isKuasi=String(b.kategori?.nama_kategori||'').toLowerCase().includes('kuasi');
        const fifoComplete=!!allocation&&allocation.qty===qty;
        const price=(r.status||'AKTIF')!=='AKTIF'?null:isKuasi?(Number(b.harga_terakhir)||0):(fifoComplete&&qty>0?allocation.value/qty:null);
        const total=price===null?null:(isKuasi?qty*price:allocation.value);
        return {detailId:d.id,code:b.kode_barang||'',name:b.nama_barang||'-',category:b.kategori?.nama_kategori||'',unit:b.satuan||'',qty,
          price,total,keterangan:b.keterangan||'',
          costNote:(r.status||'AKTIF')!=='AKTIF'?'Transaksi dibatalkan':isKuasi?'Harga referensi Kuasi':!fifoComplete?'Alokasi FIFO belum lengkap':'',
          serial:d.nomor_awal&&d.nomor_akhir?d.nomor_awal+' → '+d.nomor_akhir:''};
      })
    })),
    ...(opname||[]).map(r=>({
      type:'OPNAME',date:r.tanggal_opname,id:r.id,party:r.petugas||'-',
      target:r.barang?.nama_barang||'-',doc:'Stock Opname',status:'DICATAT',
      items:[{code:r.barang?.kode_barang||'',name:r.barang?.nama_barang||'-',category:r.barang?.kategori?.nama_kategori||'',unit:r.barang?.satuan||'',qty:r.stok_fisik,
        keterangan:r.keterangan||'',serial:'Sistem '+(r.stok_sistem??0)+' → Fisik '+(r.stok_fisik??0)+' (Selisih '+(r.selisih??0)+')'}]
    }))
  ].sort((a,b)=>String(b.date).localeCompare(String(a.date))||Number(b.id)-Number(a.id));
  window.__sipbHistory=Object.fromEntries(rows.map(r=>[r.type+'_'+r.id,r]));
  const historyCategories=[...new Set(rows.flatMap(r=>r.items.map(i=>i.category).filter(Boolean)))].sort((a,b)=>a.localeCompare(b,'id'));
  const historyCounts={total:rows.length,masuk:rows.filter(r=>r.type==='MASUK').length,keluar:rows.filter(r=>r.type==='KELUAR').length,opname:rows.filter(r=>r.type==='OPNAME').length};

  const tableRows=rows.map(r=>{
    const canCorrect=profile?.role==='admin'&&(r.type==='OPNAME'||(r.status==='AKTIF'&&(r.type==='KELUAR'||(r.type==='MASUK'&&!r.items.some(i=>i.serial)))));
    const correctionAction=canCorrect
      ?'<button class="btn-sm history-correct" data-type="'+r.type+'" data-id="'+r.id+'">'+(r.type==='MASUK'?'Koreksi Penerimaan':'Koreksi')+'</button>'
      :(profile?.role==='admin'&&r.type==='MASUK'&&r.items.some(i=>i.serial)?'<span class="badge-soft">Koreksi batch khusus</span>':'');
    const cancelAction=profile?.role==='admin'&&r.type==='KELUAR'&&r.status==='AKTIF'
      ?'<button class="btn-sm danger history-cancel" data-id="'+r.id+'">Batalkan</button>':'';
    const printAction=r.type==='KELUAR'&&r.status==='AKTIF'
      ?'<button class="btn-sm sipb-inline-print" data-id="'+r.id+'">Cetak</button>':'';
    const searchable=[r.date,r.id,r.type,r.party,r.target,r.doc,r.status,...r.items.flatMap(i=>[i.code,i.name,i.category,i.keterangan,i.serial])].join(' ');
    const categories=[...new Set(r.items.map(i=>i.category).filter(Boolean))].join('|');
    return '<tr data-type="'+r.type+'" data-status="'+r.status+'" data-date="'+esc(r.date||'')+'" data-category="'+esc(categories)+'" data-search="'+esc(searchable)+'">'+
      '<td><span class="badge-soft '+(r.type==='MASUK'?'success':'')+'">'+r.type+'</span></td>'+
      '<td>'+fmtDate(r.date)+'</td><td>#'+r.id+'</td><td><strong>'+esc(r.party)+'</strong>'+(r.partyNip?'<small>NIP: '+esc(r.partyNip)+'</small>':'')+'</td>'+
      '<td>'+esc(r.target)+'</td><td>'+esc(r.doc)+'</td><td>'+r.items.length+'</td>'+
      '<td><span class="badge-soft '+(r.status==='AKTIF'?'success':'')+'">'+r.status+'</span></td>'+
      '<td><div class="actions"><button class="btn-sm history-detail" data-key="'+r.type+'_'+r.id+'">Detail</button>'+
      correctionAction+cancelAction+printAction+'</div></td></tr>';
  }).join('');

  return '<section class="card page-card history-page"><div class="section-head"><div><span class="eyebrow">RIWAYAT PERSEDIAAN</span><h2>Riwayat Transaksi</h2><p>Riwayat penerimaan, pengeluaran, dan Stock Opname.</p></div><div class="kartu-head-actions">'+'<button class="ghost" id="importPengeluaran">⇧ Import Pengeluaran</button><button class="ghost" id="exportPengeluaranCsv">↓ Export CSV</button><button class="ghost" id="exportPengeluaranExcel">↓ Export Excel</button></div></div>'+
    '<div class="history-summary-grid"><div class="history-summary-card"><small>Total Transaksi</small><strong>'+historyCounts.total.toLocaleString('id-ID')+'</strong></div><div class="history-summary-card"><small>Barang Masuk</small><strong>'+historyCounts.masuk.toLocaleString('id-ID')+'</strong></div><div class="history-summary-card"><small>Barang Keluar Aktif</small><strong>'+historyCounts.keluar.toLocaleString('id-ID')+'</strong></div><div class="history-summary-card"><small>Stock Opname</small><strong>'+historyCounts.opname.toLocaleString('id-ID')+'</strong></div></div>'+
    '<div class="filter-bar history-filter-bar"><div class="search-box">⌕<input id="historySearch" type="search" placeholder="Cari nomor, kode, nama barang, pihak, tujuan, atau dokumen..."></div>'+
    '<select id="historyType"><option value="">Semua transaksi</option><option value="MASUK">Barang Masuk</option><option value="KELUAR">Barang Keluar</option><option value="OPNAME">Stock Opname</option></select>'+
    '<select id="historyStatus"><option value="">Semua status</option><option value="AKTIF">Aktif</option><option value="DICATAT">Dicatat</option></select>'+
    '<select id="historyCategory"><option value="">Semua kategori</option>'+historyCategories.map(c=>'<option value="'+esc(c)+'">'+esc(c)+'</option>').join('')+'</select>'+
    '<label class="table-sort-control"><span>Dari</span><input id="historyFrom" type="date"></label><label class="table-sort-control"><span>Sampai</span><input id="historyTo" type="date"></label><button type="button" class="ghost btn-sm" id="historyResetFilters">Reset Filter</button><span class="result-count" id="historyResultCount">'+rows.length+' transaksi</span></div><div id="historyRangeWarning" class="alert-box warning" style="display:none"></div>'+
    '<div class="table-wrap"><table id="historyTable"><thead><tr><th>Jenis</th><th>Tanggal</th><th>No.</th><th>Pihak</th><th>Tujuan/Penerima</th><th>Dokumen</th><th>Item</th><th>Status</th><th>Aksi</th></tr></thead>'+
    '<tbody>'+tableRows+(tableRows?'':emptyRow(9))+'</tbody></table></div></section>';
}
function showHistoryDetail(k){
  const r=window.__sipbHistory?.[k];if(!r)return;
  const canCorrectReceipt=profile?.role==='admin'&&r.type==='MASUK'&&!r.items.some(i=>i.serial);
  const box=document.createElement('div');box.className='modal-backdrop';
  box.innerHTML='<div class="modal-card"><div class="modal-head"><div><span class="eyebrow">'+(r.type==='MASUK'?'PENERIMAAN':r.type==='OPNAME'?'STOCK OPNAME':'PENGELUARAN')+'</span><h2>Detail Transaksi #'+r.id+'</h2></div><button class="modal-close" aria-label="Tutup">×</button></div>'+
    '<div class="detail-grid"><div><small>Tanggal</small><strong>'+fmtDate(r.date)+'</strong></div><div><small>Pihak</small><strong>'+esc(r.party)+'</strong>'+(r.partyNip?'<small>NIP: '+esc(r.partyNip)+'</small>':'')+'</div><div><small>Tujuan/Penerima</small><strong>'+esc(r.target)+'</strong></div><div><small>Status</small><strong><span class="badge-soft '+(r.status==='AKTIF'?'success':'')+'">'+r.status+'</span></strong></div></div>'+
    '<div class="table-wrap"><table><thead><tr><th>Kode</th><th>Barang</th><th>Kategori</th><th>Keterangan</th><th>Satuan</th><th>Jumlah</th><th>Harga Satuan / HPP</th><th>Nilai / HPP</th><th>Nomor Seri / Keterangan</th></tr></thead><tbody>'+
    r.items.map(i=>'<tr><td>'+esc(i.code||'-')+'</td><td><strong>'+esc(i.name)+'</strong></td><td>'+esc(i.category||'-')+'</td><td>'+esc(i.keterangan||'-')+'</td><td>'+esc(i.unit||'-')+'</td><td>'+i.qty+'</td><td>'+(i.price!==null&&i.price!==undefined?rupiah(i.price):'-')+'</td><td>'+(i.total!==null&&i.total!==undefined?rupiah(i.total):'-')+'</td><td>'+esc([i.serial,i.costNote].filter(Boolean).join(' · ')||'-')+'</td></tr>').join('')+
    '</tbody></table></div>'+(canCorrectReceipt?'<div class="form-actions"><button type="button" class="primary" id="detailCorrectReceipt">Koreksi Penerimaan</button></div>':'')+'</div>';
  document.body.appendChild(box);enhanceTables(box);
  const close=()=>box.remove();box.querySelector('.modal-close').onclick=close;box.onclick=e=>{if(e.target===box)close()};
  const correct=box.querySelector('#detailCorrectReceipt');
  if(correct)correct.onclick=()=>{close();showCorrectionModal('MASUK',r.id).catch(fail)};
}

async function showOpnameCorrectionModal(id){
  const {data:r,error}=await client.from('riwayat_opname')
    .select('*,barang:barang_id(id,kode_barang,nama_barang,satuan,is_archived,kategori:kategori_id(nama_kategori))')
    .eq('id',id).single();
  if(error)throw error;
  if(!r||!r.barang)throw new Error('Riwayat Stock Opname atau Master Barang tidak ditemukan.');
  if(r.barang.is_archived)throw new Error('Master Barang sudah diarsipkan dan tidak dapat dikoreksi.');
  const box=document.createElement('div');box.className='modal-backdrop';
  box.innerHTML='<div class="modal-card"><div class="modal-head"><div><span class="eyebrow">KOREKSI STOCK OPNAME</span><h2>Stock Opname #'+r.id+'</h2><p>'+esc(r.barang.nama_barang)+' · '+esc(r.barang.kode_barang||'Tanpa kode')+'</p></div><button class="modal-close" aria-label="Tutup">×</button></div>'+
    '<form id="correctionOpnameForm"><div class="form-grid correction-form-grid">'+
    '<label>Tanggal Opname <input value="'+esc(r.tanggal_opname||'')+'" readonly></label>'+
    '<label>Stok Sistem Saat Opname <input value="'+formatAngka(r.stok_sistem||0)+'" readonly></label>'+
    '<label>Stok Fisik yang Benar <input id="co_fisik" type="text" inputmode="numeric" data-number-format="integer" value="'+formatAngka(r.stok_fisik||0)+'" required></label>'+
    '<label>Petugas <input id="co_petugas" maxlength="100" value="'+esc(r.petugas||'')+'" required></label>'+
    '<label class="field-wide">Keterangan <textarea id="co_keterangan" rows="2" maxlength="500">'+esc(r.keterangan||'')+'</textarea></label>'+
    '<div class="field-wide alert-box">Tanggal tidak diubah agar urutan FIFO tetap konsisten. Koreksi hanya diproses jika belum ada penerimaan, pengeluaran (termasuk yang dibatalkan), atau Stock Opname pada tanggal yang sama atau sesudahnya.</div>'+
    '<label class="field-wide">Alasan Koreksi <textarea id="co_alasan" rows="3" minlength="8" maxlength="500" required placeholder="Jelaskan sebab koreksi Stock Opname."></textarea></label>'+
    '</div><div class="form-actions"><button class="primary" id="co_save" type="submit">Simpan Koreksi</button><button class="ghost co_cancel" type="button">Batal</button></div></form></div>';
  document.body.appendChild(box);
  const close=()=>box.remove();
  box.querySelector('.modal-close').onclick=close;
  box.querySelector('.co_cancel').onclick=close;
  box.onclick=e=>{if(e.target===box)close()};
  box.querySelector('[data-number-format]').addEventListener('blur',e=>{e.target.value=formatAngka(parseAngka(e.target.value))});
  $('correctionOpnameForm').onsubmit=async e=>{
    e.preventDefault();
    const stock=parseAngka($('co_fisik').value),petugas=$('co_petugas').value.trim(),alasan=$('co_alasan').value.trim();
    if(!Number.isInteger(stock)||stock<0)return toast('Stok fisik harus bilangan bulat nol atau lebih.','error');
    if(!petugas)return toast('Nama petugas wajib diisi.','error');
    if(alasan.length<8)return toast('Alasan koreksi wajib diisi minimal 8 karakter.','error');
    const btn=$('co_save');btn.disabled=true;btn.textContent='Menyimpan...';
    try{
      const result=await client.rpc('correct_stock_opname_audited',{
        p_riwayat_opname_id:Number(id),p_stok_fisik:stock,
        p_keterangan:$('co_keterangan').value.trim()||null,
        p_petugas:petugas,p_alasan:alasan
      });
      if(result.error)throw result.error;
      close();toast('Stock Opname #'+id+' berhasil dikoreksi dan masuk ke jejak audit.');
      renderApp('riwayat');
    }catch(err){btn.disabled=false;btn.textContent='Simpan Koreksi';fail(err)}
  };
}

async function showCorrectionModal(type,id){
  if(profile?.role!=='admin')return toast('Hanya admin yang dapat mengoreksi transaksi.','error');
  if(type==='OPNAME')return showOpnameCorrectionModal(id);
  if(type==='MASUK'){
    const [{data:r,error},items]=await Promise.all([
      client.from('barang_masuk').select('*,barang:barang_id(id,nama_barang,satuan,kode_barang,is_archived,kategori:kategori_id(nama_kategori))').eq('id',id).single(),
      fetchAllSipbRows('barang','id,kode_barang,nama_barang,keterangan,satuan,is_archived,kategori:kategori_id(nama_kategori)',q=>q.eq('is_archived',false).order('nama_barang',{ascending:true}).order('keterangan',{ascending:true,nullsFirst:false}).order('kode_barang',{ascending:true,nullsFirst:false}).order('id',{ascending:true}))
    ]);
    if(error)throw error;
    if(!r||!r.barang)throw new Error('Data penerimaan atau Data Barang tidak ditemukan.');
    if(r.barang.is_archived)throw new Error('Data Barang sudah diarsipkan. Pulihkan barang terlebih dahulu.');
    const category=String(r.barang.kategori?.nama_kategori||'').toLowerCase();
    if(category.includes('kuasi')||r.nomor_dus||r.nomor_awal||r.nomor_akhir)
      throw new Error('Transaksi Kuasi/nomor seri belum dapat dikoreksi melalui formulir umum. Nomor seri harus diperiksa dengan prosedur batch khusus.');
    const options=(items||[]).map(x=>'<option value="'+x.id+'" '+(Number(x.id)===Number(r.barang_id)?'selected':'')+'>'+esc(x.kode_barang||'Tanpa kode')+' — '+esc(x.nama_barang)+' · '+esc(x.keterangan||x.satuan||'')+'</option>').join('');
    const sourceOptions=['APBD','APBN','Lainnya','Saldo Awal','Bertambah',r.sumber_dana].filter((v,i,a)=>v&&a.indexOf(v)===i).map(v=>'<option '+(v===r.sumber_dana?'selected':'')+'>'+esc(v)+'</option>').join('');
    const box=document.createElement('div');box.className='modal-backdrop';
    box.innerHTML='<div class="modal-card"><div class="modal-head"><div><span class="eyebrow">KOREKSI PENERIMAAN</span><h2>Barang Masuk #'+r.id+'</h2><p>Perubahan stok dan nilai akan disimpan dalam satu proses.</p></div><button class="modal-close" aria-label="Tutup">×</button></div>'+
      '<form id="correctionMasukForm"><div class="form-grid correction-form-grid">'+
      '<label>Data Barang <select id="cm_barang" required>'+options+'</select></label>'+
      '<label>Tanggal Masuk <input id="cm_tanggal" type="text" inputmode="numeric" maxlength="10" autocomplete="off" placeholder="DD/MM/YYYY" value="'+isoDateToDMY(r.tanggal_masuk)+'" required></label>'+
      '<label>Jumlah <input id="cm_jumlah" type="text" inputmode="numeric" data-number-format="integer" value="'+formatAngka(r.jumlah||0)+'" required></label>'+
      '<label>Harga Satuan <input id="cm_harga" type="text" inputmode="numeric" data-number-format="integer" value="'+formatAngka(r.harga_satuan||0)+'" required></label>'+
      '<label>Sumber Dana <select id="cm_sumber">'+sourceOptions+'</select></label>'+
      '<label>Nama Penyerah <input id="cm_penyerah" value="'+esc(r.nama_penyerah||'')+'" required></label>'+
      '<label>Nama Penerima <input id="cm_penerima" value="'+esc(r.nama_penerima||'')+'" required></label>'+
      '<label class="field-wide">Keterangan <textarea id="cm_keterangan" rows="2" maxlength="500">'+esc(r.keterangan||'')+'</textarea></label>'+
      '<div class="field-wide correction-total"><span>Nilai penerimaan baru</span><strong id="cm_total">'+rupiah((Number(r.jumlah)||0)*(Number(r.harga_satuan)||0))+'</strong></div>'+
      '<label class="field-wide">Alasan Koreksi <textarea id="cm_alasan" rows="3" minlength="8" maxlength="500" required placeholder="Contoh: Kesalahan input jumlah dan harga pada dokumen penerimaan."></textarea><small class="field-hint">Wajib diisi minimal 8 karakter. Data sebelum koreksi tetap disimpan.</small></label>'+
      '</div><div class="form-actions"><button class="primary" id="cm_save" type="submit">Simpan Koreksi</button><button class="ghost cm_cancel" type="button">Batal</button></div></form></div>';
    document.body.appendChild(box);
    bindDMYDateInput($('cm_tanggal'));
    const close=()=>box.remove();box.querySelector('.modal-close').onclick=close;box.querySelector('.cm_cancel').onclick=close;box.onclick=e=>{if(e.target===box)close()};
    const updateTotal=()=>{$('cm_total').textContent=rupiah(parseAngka($('cm_jumlah').value)*parseAngka($('cm_harga').value))};
    $('cm_jumlah').addEventListener('input',updateTotal);$('cm_harga').addEventListener('input',updateTotal);
    box.querySelectorAll('[data-number-format]').forEach(el=>el.addEventListener('blur',()=>{el.value=formatAngka(parseAngka(el.value));updateTotal()}));
    $('correctionMasukForm').onsubmit=async e=>{
      e.preventDefault();
      const tanggal=dmyDateToISO($('cm_tanggal').value);
      if(!tanggal)return toast('Tanggal Masuk wajib diisi dengan tanggal yang valid dalam format DD/MM/YYYY.','error');
      const jumlah=parseAngka($('cm_jumlah').value),harga=parseAngka($('cm_harga').value),alasan=$('cm_alasan').value.trim();
      if(!Number.isInteger(jumlah)||jumlah<1)return toast('Jumlah harus bilangan bulat positif.','error');
      if(!Number.isFinite(harga)||harga<0)return toast('Harga satuan tidak valid.','error');
      if(alasan.length<8)return toast('Alasan koreksi wajib diisi minimal 8 karakter.','error');
      const btn=$('cm_save');btn.disabled=true;btn.textContent='Menyimpan...';
      try{
        const result=await client.rpc('correct_barang_masuk',{
          p_barang_masuk_id:Number(id),p_barang_id:Number($('cm_barang').value),
          p_jumlah:jumlah,p_harga_satuan:harga,p_sumber_dana:$('cm_sumber').value,
          p_tanggal:tanggal,p_nama_penyerah:$('cm_penyerah').value.trim(),
          p_nama_penerima:$('cm_penerima').value.trim(),p_keterangan:$('cm_keterangan').value.trim()||null,
          p_alasan:alasan
        });
        if(result.error)throw result.error;
        close();toast('Barang Masuk #'+id+' berhasil dikoreksi. Saldo stok dan harga referensi diperbarui.');
        renderApp('riwayat');
      }catch(err){btn.disabled=false;btn.textContent='Simpan Koreksi';fail(err)}
    };
    return;
  }

  if(type==='KELUAR'){
    const [{data:tx,error},items]=await Promise.all([
      client.from('transaksi_keluar').select('*,detail_barang_keluar(id,barang_id,jumlah,barang:barang_id(id,nama_barang,satuan,is_archived,kategori:kategori_id(nama_kategori)))').eq('id',id).single(),
      fetchAllSipbRows('barang','id,kode_barang,nama_barang,keterangan,satuan,sisa,is_archived,kategori:kategori_id(nama_kategori)',q=>q.eq('is_archived',false).order('nama_barang',{ascending:true}).order('keterangan',{ascending:true,nullsFirst:false}).order('kode_barang',{ascending:true,nullsFirst:false}).order('id',{ascending:true}))
    ]);
    if(error)throw error;
    if(!tx||tx.status!=='AKTIF')throw new Error('Hanya transaksi Barang Keluar aktif yang dapat dikoreksi.');
    if((tx.detail_barang_keluar||[]).some(d=>d.barang?.is_archived))throw new Error('Transaksi memakai Data Barang yang sudah diarsipkan. Pulihkan barang terlebih dahulu.');
    const optionMarkup=(selected)=>'<option value="">- Pilih barang -</option>'+(items||[]).map(x=>'<option value="'+x.id+'" '+(Number(x.id)===Number(selected)?'selected':'')+'>'+esc(x.kode_barang||'Tanpa kode')+' — '+esc(x.nama_barang)+' · stok '+x.sisa+' '+esc(x.satuan||'')+'</option>').join('');
    const makeRow=(selected,qty)=>'<div class="correction-item-row"><select class="ce_barang" required>'+optionMarkup(selected)+'</select><input class="ce_jumlah" type="text" inputmode="numeric" data-number-format="integer" value="'+formatAngka(qty||1)+'" required><button class="btn-sm danger ce_remove" type="button" title="Hapus item">×</button></div>';
    const box=document.createElement('div');box.className='modal-backdrop';
    box.innerHTML='<div class="modal-card"><div class="modal-head"><div><span class="eyebrow">KOREKSI DISTRIBUSI</span><h2>Barang Keluar #'+tx.id+'</h2><p>Transaksi lama akan berstatus dibatalkan dan sistem membuat transaksi pengganti secara atomik.</p></div><button class="modal-close" aria-label="Tutup">×</button></div>'+
      '<form id="correctionKeluarForm"><div class="form-grid correction-form-grid">'+
      '<label>Tanggal Keluar <input id="ce_tanggal" type="text" inputmode="numeric" maxlength="10" autocomplete="off" placeholder="DD/MM/YYYY" value="'+isoDateToDMY(tx.tanggal_keluar)+'" required></label>'+
      '<label>Penyerah <input id="ce_penyerah" value="'+esc(tx.penyerah_nama||'')+'" required></label>'+
      '<label>Jabatan Penyerah <input id="ce_penyerah_jabatan" value="'+esc(tx.penyerah_jabatan||'')+'"></label>'+
      '<label>NIP Penyerah <input id="ce_penyerah_nip" value="'+esc(tx.penyerah_nip||'')+'"></label>'+
      '<label>Penerima <input id="ce_penerima" value="'+esc(tx.penerima_nama||'')+'" required></label>'+
      '<label>Jabatan Penerima <input id="ce_penerima_jabatan" value="'+esc(tx.penerima_jabatan||'')+'"></label>'+
      '<label>NIP Penerima <input id="ce_penerima_nip" value="'+esc(tx.penerima_nip||'')+'"></label>'+
      '<label>Tujuan / Ruangan <input id="ce_tujuan" value="'+esc(tx.tujuan_ruangan||'')+'" required></label>'+
      '<label>Jenis Dokumen <select id="ce_dokumen"><option '+(tx.jenis_dokumen==='Nota Dinas'?'selected':'')+'>Nota Dinas</option><option '+(tx.jenis_dokumen==='BAST'?'selected':'')+'>BAST</option><option '+(tx.jenis_dokumen==='Lainnya'?'selected':'')+'>Lainnya</option></select></label>'+
      '</div><div class="section-head compact"><div><h3>Barang yang dikeluarkan</h3><p>Periksa kembali item dan jumlah sebelum menyimpan koreksi.</p></div><button class="ghost" id="ce_add" type="button">＋ Tambah Item</button></div>'+
      '<div id="ce_items" class="correction-items">'+(tx.detail_barang_keluar||[]).map(d=>makeRow(d.barang_id,d.jumlah)).join('')+'</div>'+
      '<label class="field-wide">Alasan Koreksi <textarea id="ce_alasan" rows="3" minlength="8" maxlength="500" required placeholder="Contoh: Penerima dan jumlah pada transaksi sebelumnya tidak sesuai Nota Dinas."></textarea><small class="field-hint">Transaksi lama tetap tersimpan sebagai DIBATALKAN. Nomor transaksi pengganti akan dibuat otomatis.</small></label>'+
      '<div class="form-actions"><button class="primary" id="ce_save" type="submit">Simpan Koreksi & Buat Transaksi Pengganti</button><button class="ghost ce_cancel" type="button">Batal</button></div></form></div>';
    document.body.appendChild(box);
    bindDMYDateInput($('ce_tanggal'));
    const close=()=>box.remove();box.querySelector('.modal-close').onclick=close;box.querySelector('.ce_cancel').onclick=close;box.onclick=e=>{if(e.target===box)close()};
    const rowsBox=$('ce_items');
    $('ce_add').onclick=()=>rowsBox.insertAdjacentHTML('beforeend',makeRow('',1));
    rowsBox.addEventListener('click',e=>{const btn=e.target.closest('.ce_remove');if(btn){if(rowsBox.querySelectorAll('.correction-item-row').length<=1)return toast('Minimal satu barang harus ada.','error');btn.closest('.correction-item-row').remove()}});
    rowsBox.addEventListener('focusout',e=>{if(e.target.classList.contains('ce_jumlah'))e.target.value=formatAngka(parseAngka(e.target.value))});
    $('correctionKeluarForm').onsubmit=async e=>{
      e.preventDefault();
      const tanggal=dmyDateToISO($('ce_tanggal').value);
      if(!tanggal)return toast('Tanggal Keluar wajib diisi dengan tanggal yang valid dalam format DD/MM/YYYY.','error');
      const itemRows=[...rowsBox.querySelectorAll('.correction-item-row')].map(row=>({
        barang_id:Number(row.querySelector('.ce_barang').value),
        jumlah:parseAngka(row.querySelector('.ce_jumlah').value)
      }));
      const combined=new Map();
      itemRows.forEach(item=>{
        if(!Number.isInteger(item.barang_id)||item.barang_id<1||!Number.isInteger(item.jumlah)||item.jumlah<1)return;
        combined.set(item.barang_id,(combined.get(item.barang_id)||0)+item.jumlah);
      });
      const p_items=[...combined.entries()].map(([barang_id,jumlah])=>({barang_id,jumlah}));
      if(!p_items.length||p_items.some(x=>!Number.isInteger(x.barang_id)||x.barang_id<1||!Number.isInteger(x.jumlah)||x.jumlah<1))
        return toast('Setiap barang dan jumlah harus diisi dengan benar.','error');
      const alasan=$('ce_alasan').value.trim();
      if(alasan.length<8)return toast('Alasan koreksi wajib diisi minimal 8 karakter.','error');
      const btn=$('ce_save');btn.disabled=true;btn.textContent='Memproses koreksi...';
      try{
        const result=await client.rpc('correct_barang_keluar',{
          p_transaksi_id:Number(id),p_tanggal:tanggal,
          p_penyerah_nama:$('ce_penyerah').value.trim(),
          p_penyerah_jabatan:$('ce_penyerah_jabatan').value.trim()||null,
          p_penyerah_nip:$('ce_penyerah_nip').value.trim()||null,
          p_penerima_nama:$('ce_penerima').value.trim(),
          p_penerima_jabatan:$('ce_penerima_jabatan').value.trim()||null,
          p_penerima_nip:$('ce_penerima_nip').value.trim()||null,
          p_tujuan_ruangan:$('ce_tujuan').value.trim(),
          p_jenis_dokumen:$('ce_dokumen').value,p_items, p_alasan:alasan
        });
        if(result.error)throw result.error;
        close();toast('Koreksi berhasil. Transaksi lama #'+id+' dibatalkan; transaksi pengganti #'+result.data.new_id+' dibuat.');
        renderApp('riwayat');
      }catch(err){btn.disabled=false;btn.textContent='Simpan Koreksi & Buat Transaksi Pengganti';fail(err)}
    };
  }
}

const menu=[['dashboard','Dashboard'],['barang_masuk','Barang Masuk'],['barang_keluar','Barang Keluar'],['stock_opname','Stock Opname'],['barang','Data Barang'],['kategori','Kategori'],['pegawai','Pegawai'],['kartu','Kartu Persediaan'],['kuasi','Stok Kuasi'],['riwayat','Riwayat Transaksi'],['saldo_opname','Saldo Stock Opname'],['laporan','Laporan Persediaan'],['backup','Backup & Restore'],['pengguna','Kelola Pengguna']];
const topNavItems=[
  ['dashboard','Dashboard','dashboard'],
  ['barang_masuk','Barang Masuk','barang_masuk'],
  ['barang_keluar','Barang Keluar','barang_keluar'],
  ['stock_opname','Stock Opname','stock_opname'],
  ['barang','Data Barang','barang'],
  ['kategori','Kategori','kategori'],
  ['pegawai','Pegawai','pegawai'],
  ['kartu','Kartu Persediaan','kartu'],
  ['kuasi','Stok Kuasi','kuasi'],
  ['riwayat','Riwayat Transaksi','riwayat'],
  ['saldo_opname','Saldo Stock Opname','saldo_opname'],
  ['laporan','Laporan Persediaan','laporan'],
  ['backup','Backup & Restore','backup'],
  ['pengguna','Kelola Pengguna','pengguna']
];
async function renderApp(page=currentPage, restoreScrollY=null){
  const renderToken=++renderVersion;
  currentPage=page||'dashboard';
  page=currentPage;
  session=null;
  try{
    const r=await client.auth.getSession();
    if(r.error)throw r.error;
    session=r.data?.session||null;
    if(!session)return showLogin();
    await loadProfile();
  }catch(e){
    if(renderToken!==renderVersion)return;
    if(!session){showLogin(e?.message||'Sesi tidak dapat dimuat. Silakan masuk kembali.');return;}
    root.innerHTML='<section class="card error-card"><h2>Gagal memuat profil pengguna</h2><p>'+esc(e?.message||'Terjadi kesalahan saat memeriksa akses akun.')+'</p><button type="button" class="primary retry" data-page="'+esc(page)+'">Coba lagi</button></section>';
    return;
  }
  if(renderToken!==renderVersion)return;
  document.documentElement.dataset.theme=uiTheme;
  root.innerHTML=`<div class="dashboard top-nav-layout"><main class="main"><header class="top">
    <div class="top-brand"><div class="top-brand-mark"><img src="${BANTEN_LOGO}" alt="Lambang Provinsi Banten"></div><div class="top-brand-copy"><strong>SIPB</strong><span>UPTD PPD Malingping</span></div></div>
    <nav class="top-nav" aria-label="Navigasi utama">${topNavItems.filter(item=>!['pengguna','backup'].includes(item[0])||profile?.role==='admin').map(([key,label,icon])=>`<a href="#${key}" data-page="${key}" data-label="${label}" aria-label="${label}" class="top-nav-icon-link ${page===key?'active':''}"><span class="nav-icon">${navSvg(icon)}</span><span class="nav-label">${label}</span></a>`).join('')}</nav>
    <div class="top-title"><span>Administrasi Persediaan</span><h1>${menu.find(x=>x[0]===page)?.[1]||'Dashboard'}</h1></div>
    <div class="top-actions"><button class="theme-toggle top-action-icon" id="themeToggle" type="button" aria-label="${uiTheme==='dark'?'Mode terang':'Mode gelap'}"><span class="theme-icon">${uiTheme==='dark'?'☀':'☾'}</span><span class="top-action-label">${uiTheme==='dark'?'Mode terang':'Mode gelap'}</span></button><span class="top-separator" aria-hidden="true"></span><button class="top-logout top-action-icon" id="logout" type="button" aria-label="Keluar"><span class="logout-icon">↪</span><span class="top-action-label">Keluar</span></button></div>
  </header><div id="content">${loading('Memuat data...')}</div></main></div>`;
  document.documentElement.dataset.theme=uiTheme;
  $('themeToggle').onclick=()=>{changeSipbTheme(page)};
  $('logout').onclick=async()=>{await client.auth.signOut();sidebarOpen=false;showLogin()};
  try{
    let html=page==='dashboard'?await dashboard():page==='barang'?await barangPage():page==='kategori'?await kategoriPage():page==='pegawai'?await pegawaiPage():page==='barang_masuk'?await barangMasukForm():page==='barang_keluar'?await barangKeluarForm():page==='stock_opname'?await stockOpnamePage():page==='kartu'?await kartuPage():page==='kuasi'?await kuasiPage():page==='riwayat'?await riwayatPage():page==='saldo_opname'?await saldoOpnamePage():page==='laporan'?await laporanPage():page==='backup'?await backupPage():page==='pengguna'?await penggunaPage():await dashboard();
    if(renderToken!==renderVersion)return;
    $('content').innerHTML=html;
    bind(page);
    enhanceTables(document.getElementById('content'));
    if(page==='dashboard')renderDashboardCharts();
    if(Number.isFinite(restoreScrollY)){
      requestAnimationFrame(()=>requestAnimationFrame(()=>{
        window.scrollTo(0,restoreScrollY);
      }));
    }
  }catch(e){
    if(renderToken!==renderVersion)return;
    $('content').innerHTML=`<section class="card error-card"><h2>Gagal memuat data</h2><p>${esc(e.message)}</p><button type="button" class="primary retry" data-page="${page}">Coba lagi</button></section>`;
    if(Number.isFinite(restoreScrollY)){
      requestAnimationFrame(()=>window.scrollTo(0,restoreScrollY));
    }
  }
}
function changeSipbTheme(page=null,loginMessage=''){
  const nextTheme=uiTheme==='dark'?'light':'dark';
  const reduced=window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
  document.querySelector('.theme-transition')?.remove();

  if(reduced){
    uiTheme=nextTheme;
    localStorage.setItem('sipb-theme',uiTheme);
    document.documentElement.dataset.theme=uiTheme;
    page===null?showLogin(loginMessage):renderApp(page);
    return;
  }

  const scene=document.createElement('div');
  scene.className='theme-transition '+(nextTheme==='dark'?'to-dark':'to-light');
  scene.setAttribute('aria-hidden','true');
  scene.innerHTML='<div class="theme-orb"></div><div class="theme-stars"></div><div class="theme-horizon"></div>';
  document.body.appendChild(scene);

  const button=$('themeToggle');
  if(button)button.disabled=true;

  window.setTimeout(()=>{
    uiTheme=nextTheme;
    localStorage.setItem('sipb-theme',uiTheme);
    document.documentElement.dataset.theme=uiTheme;
    page===null?showLogin(loginMessage):renderApp(page);
  },360);

  window.setTimeout(()=>scene.classList.add('is-leaving'),720);
  window.setTimeout(()=>scene.remove(),1080);
}
function navSvg(key){const p={dashboard:'<path d="m3 10 9-7 9 7"/><path d="M5 9.5V21h14V9.5"/><path d="M9 21v-7h6v7"/>',barang_masuk:'<path d="M12 3v12"/><path d="m7 10 5 5 5-5"/><path d="M5 21h14"/>',barang_keluar:'<path d="M12 21V9"/><path d="m7 14 5-5 5 5"/><path d="M5 3h14"/>',stock_opname:'<path d="m5 12 4 4L19 6"/><rect x="3" y="3" width="18" height="18" rx="3"/>',barang:'<path d="M4 6h16v14H4z"/><path d="M8 6V4h8v2"/><path d="M8 11h8"/><path d="M8 15h5"/>',kategori:'<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M8 8h8M8 12h8M8 16h5"/>',pegawai:'<circle cx="12" cy="8" r="3.5"/><path d="M5 21c.8-3.7 3-5.5 7-5.5s6.2 1.8 7 5.5"/><path d="M19 6v4M17 8h4"/>',kartu:'<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 7h8M8 11h8M8 15h5"/><path d="M9 18h6"/>',kuasi:'<path d="M4 7.5 12 4l8 3.5-8 3.5z"/><path d="m4 12 8 3.5 8-3.5"/><path d="m4 16.5 8 3.5 8-3.5"/>',riwayat:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',saldo_opname:'<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 8h8M8 12h8M8 16h5"/>',laporan:'<path d="M4 19V9M10 19V5M16 19v-8M22 19V3"/>',backup:'<path d="M4 7V4h16v3"/><path d="M6 4v16h12V4"/><path d="M9 10h6M9 14h6"/>',pengguna:'<circle cx="9" cy="8" r="3"/><path d="M3.5 21c.8-3.3 2.7-5 5.5-5s4.7 1.7 5.5 5"/><path d="M16 5.5a3 3 0 0 1 0 5.8"/><path d="M18 15.5c1.8.7 2.9 2.1 3.5 4.5"/>'};return '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">'+(p[key]||p.dashboard)+'</svg>'}
function navItem(m,page){return '<a href="#'+m[0]+'" data-page="'+m[0]+'" class="'+(page===m[0]?'active':'')+'"><span class="nav-icon">'+navSvg(m[0])+'</span><span>'+m[1]+'</span></a>'}

function renderDashboardCharts(){
  if(typeof Chart==='undefined')return;
  const data=window.SIPB_DASHBOARD_CHARTS||{};
  const text=getComputedStyle(document.documentElement);
  const muted=text.getPropertyValue('--muted').trim()||'#718096';
  const grid=text.getPropertyValue('--chart-grid').trim()||'rgba(120,140,160,.15)';
  const blue=text.getPropertyValue('--blue-700').trim()||'#0b5cab';
  const accent=text.getPropertyValue('--blue-700').trim()||'#0B5CAB';
  window.SIPBChartInstances?.forEach(x=>x?.destroy?.());
  window.SIPBChartInstances=[];
  const bar=document.getElementById('categoryChart');
  const line=document.getElementById('outgoingChart');
  if(bar){
    window.SIPBChartInstances.push(new Chart(bar,{type:'bar',data:{labels:data.categoryLabels||[],datasets:[{label:'Jumlah barang',data:data.categoryData||[],backgroundColor:accent,borderRadius:7,maxBarThickness:34}]},options:{responsive:true,maintainAspectRatio:false,animation:{duration:900,easing:'easeOutQuart'},plugins:{legend:{display:false}},scales:{x:{ticks:{color:muted,font:{size:11}},grid:{display:false}},y:{beginAtZero:true,ticks:{precision:0,color:muted,font:{size:11}},grid:{color:grid}}}}}));
  }
  if(line){
    window.SIPBChartInstances.push(new Chart(line,{type:'line',data:{labels:data.monthLabels||[],datasets:[{label:'Transaksi aktif',data:data.monthData||[],borderColor:blue,backgroundColor:'rgba(11,92,171,.10)',fill:true,tension:.35,pointRadius:4,pointHoverRadius:6,pointBackgroundColor:accent,pointBorderWidth:2}]},options:{responsive:true,maintainAspectRatio:false,animation:{duration:1100,easing:'easeOutQuart'},plugins:{legend:{display:false}},scales:{x:{ticks:{color:muted,font:{size:11}},grid:{display:false}},y:{beginAtZero:true,ticks:{precision:0,color:muted,font:{size:11}},grid:{color:grid}}}}}));
  }
}

function bind(page){
  if(page==='saldo_opname'){
    const apply=()=>applySaldoOpnameFilter();
    ['soFrom','soTo','soCategory'].forEach(id=>$(id)?.addEventListener('change',apply));
    $('soSearch')?.addEventListener('input',apply);
    $('saldoOpnameExcel')?.addEventListener('click',exportSaldoOpnameExcel);
    $('saldoOpnamePrint')?.addEventListener('click',()=>window.print());
    apply();
  }
  if(page==='laporan'){
    const apply=()=>applyLaporanFilter();
    $('reportSearch')?.addEventListener('input',apply);
    ['reportFrom','reportTo','reportCategory','reportStockStatus'].forEach(id=>$(id)?.addEventListener('change',apply));
    $('reportResetFilters')?.addEventListener('click',()=>{
      if($('reportFrom'))$('reportFrom').value=REPORT_DEFAULT_FROM;
      if($('reportTo'))$('reportTo').value=localDate();
      if($('reportSearch'))$('reportSearch').value='';
      if($('reportCategory'))$('reportCategory').value='';
      if($('reportStockStatus'))$('reportStockStatus').value='';
      apply();
    });
    $('reportExportRemaining')?.addEventListener('click',exportRemainingStockExcel);
    $('reportPrint')?.addEventListener('click',()=>window.print());
    apply();
  }
  if(page==='backup'){
    $('downloadBackup')?.addEventListener('click',createSipbBackup);
    const input=$('restoreBackupFile'),button=$('restoreBackup');
    button?.addEventListener('click',()=>input?.click());
    input?.addEventListener('change',async e=>{
      const file=e.target.files?.[0];
      if(file)await restoreSipbBackup(file);
      e.target.value='';
    });
  }
  if(page==='pengguna'){
    $('addUser')?.addEventListener('click',evt=>{evt.preventDefault();evt.stopPropagation();showUserCreateModal()});

    const apply=()=>{
      const q=$('userSearch').value.toLowerCase().trim();
      const role=$('userRoleFilter').value;
      const status=$('userStatusFilter').value;
      let shown=0;
      document.querySelectorAll('#userTable tbody tr[data-search]').forEach(row=>{
        const ok=matchesSearch(row.dataset.search,q)&&(!role||row.dataset.role===role)&&(!status||row.dataset.status===status);
        setTableRowMatch(row,ok);
        if(ok)shown++;
      });
      $('userCount').textContent=shown+' data';
      refreshTableFilter('userTable');
    };
    $('userSearch').oninput=apply;
    $('userRoleFilter').onchange=apply;
    $('userStatusFilter').onchange=apply;
    $('userResetFilters')?.addEventListener('click',()=>{$('userSearch').value='';$('userRoleFilter').value='';$('userStatusFilter').value='';apply()});
    document.querySelectorAll('.status-toggle').forEach(toggle=>toggle.onclick=()=>{
      const active=toggle.dataset.active==='1';
      const row=toggle.closest('tr');
      if(toggle.dataset.id===session.user.id){
        toast('Akun yang sedang digunakan tidak boleh dinonaktifkan.','error');
        return;
      }
      toggle.dataset.active=active?'0':'1';
      toggle.classList.toggle('on',!active);
      toggle.innerHTML='<span></span>'+(!active?'Aktif':'Nonaktif');
      row.dataset.status=!active?'active':'inactive';
      apply();
    });
    document.querySelectorAll('.edit-user').forEach(btn=>btn.onclick=async evt=>{
      evt.preventDefault();evt.stopPropagation();
      btn.disabled=true;btn.textContent='Memuat...';
      try{await showUserEditModal(btn.dataset.id)}
      catch(e){toast(e?.message||'Gagal memuat profil pengguna.','error')}
      finally{btn.disabled=false;btn.textContent='Edit Profil'}
    });
    document.querySelectorAll('.user-save').forEach(btn=>btn.onclick=async evt=>{evt.preventDefault();evt.stopPropagation();
      const id=btn.dataset.id;
      const role=document.querySelector('.user-role[data-id="'+id+'"]')?.value;
      const active=document.querySelector('.status-toggle[data-id="'+id+'"]')?.dataset.active==='1';
      if(!id||!role)return toast('Data pengguna tidak lengkap.','error');
      if(id===session.user.id&&(role!=='admin'||!active))
        return toast('Akun admin yang sedang digunakan tidak boleh diturunkan atau dinonaktifkan.','error');
      btn.disabled=true;
      btn.textContent='Menyimpan...';
      try{
        const {error}=await client.rpc('manage_user_profile',{p_user_id:id,p_role:role,p_is_active:active});
        if(error)throw error;
        toast('Profil pengguna diperbarui.');
        renderApp('pengguna');
      }catch(e){
        btn.disabled=false;
        btn.textContent='Simpan';
        fail(e);
      }
    });
  }
  if(page==='kartu'){
    const search=$('kartuSearch'),select=$('kartuBarang'),cat=$('kartuFilterKategori'),status=$('kartuFilterStatus');
    const apply=()=>{
      const q=search.value,cv=cat.value,sv=status.value;let shown=0;
      document.querySelectorAll('#kartuTable tbody tr[data-search]').forEach(r=>{
        const ok=matchesSearch(r.dataset.search,q)&&(!cv||r.dataset.kategori===cv)&&(!sv||r.dataset.status===sv);
        setTableRowMatch(r,ok);if(ok)shown++;
      });
      const count=$('kartuCount');if(count)count.textContent=shown+' barang';
      refreshTableFilter('kartuTable');
    };
    search.oninput=apply;cat.onchange=apply;status.onchange=apply;
    $('kartuResetFilters')?.addEventListener('click',()=>{search.value='';cat.value='';status.value='';apply()});
    document.querySelectorAll('.view-kartu').forEach(btn=>btn.onclick=async evt=>{evt.preventDefault();evt.stopPropagation();
      select.value=btn.dataset.id;$('kartuDetail').innerHTML=loading('Memuat kartu persediaan...');
      try{await loadKartuDetail(Number(btn.dataset.id));$('kartuDetail')?.scrollIntoView({behavior:'smooth',block:'start'})}
      catch(e){fail(e);$('kartuDetail').innerHTML=''}
    });
    select.onchange=async()=>{
      if(!select.value){$('kartuDetail').innerHTML='';return}
      $('kartuDetail').innerHTML=loading('Memuat kartu persediaan...');
      try{await loadKartuDetail(Number(select.value));$('kartuDetail')?.scrollIntoView({behavior:'smooth',block:'start'})}
      catch(e){fail(e);$('kartuDetail').innerHTML=''}
    };
  }
  if(page==='kuasi'){
    document.querySelectorAll('.view-kuasi').forEach(btn=>btn.onclick=async evt=>{evt.preventDefault();evt.stopPropagation();
      btn.disabled=true;btn.textContent='Memuat...';
      try{await showKuasiDetail(Number(btn.dataset.id))}
      catch(e){fail(e)}
      finally{btn.disabled=false;btn.textContent='Detail'}
    });
  }
  if(page==='riwayat'){
    const apply=()=>{
      const q=$('historySearch').value, t=$('historyType').value, status=$('historyStatus').value;
      const category=$('historyCategory').value, from=$('historyFrom').value, to=$('historyTo').value;
      const invalidRange=!!(from&&to&&from>to),warning=$('historyRangeWarning');
      if(warning){warning.style.display=invalidRange?'block':'none';warning.textContent=invalidRange?'Tanggal awal tidak boleh melewati tanggal akhir. Periksa kembali filter tanggal.':'';}
      let shown=0;
      document.querySelectorAll('#historyTable tbody tr[data-search]').forEach(r=>{
        const date=r.dataset.date||'';
        const categoryOk=!category||(r.dataset.category||'').split('|').includes(category);
        const ok=!invalidRange&&matchesSearch(r.dataset.search,q)&&(!t||r.dataset.type===t)&&(!status||r.dataset.status===status)&&categoryOk&&(!from||date>=from)&&(!to||date<=to);
        setTableRowMatch(r,ok);if(ok)shown++;
      });
      const count=$('historyResultCount');if(count)count.textContent=shown+' transaksi ditampilkan';
      refreshTableFilter('historyTable');
    };
    ['historySearch','historyType','historyStatus','historyCategory','historyFrom','historyTo'].forEach(id=>{
      const el=$(id);if(!el)return;
      el.addEventListener(el.tagName==='INPUT'?'input':'change',apply);
    });
    $('historyResetFilters')?.addEventListener('click',()=>{
      ['historySearch','historyType','historyStatus','historyCategory','historyFrom','historyTo'].forEach(id=>{const el=$(id);if(el)el.value=''});
      apply();
    });
    $('historyTable').onclick=async e=>{
      const detail=e.target.closest('.history-detail');
      const correction=e.target.closest('.history-correct');
      if(detail){e.preventDefault();e.stopPropagation();showHistoryDetail(detail.dataset.key);return}
      if(correction){
        e.preventDefault();e.stopPropagation();correction.disabled=true;
        try{await showCorrectionModal(correction.dataset.type,Number(correction.dataset.id))}
        catch(err){fail(err)}
        finally{correction.disabled=false}
      }
    };
    document.querySelectorAll('.history-cancel').forEach(btn=>btn.onclick=async()=>{
      const id=Number(btn.dataset.id);if(!id)return;
      const reason=await sipbPrompt('Alasan pembatalan transaksi Barang Keluar #'+id+':');
      if(!reason||reason.trim().length<8)return toast('Alasan pembatalan wajib diisi minimal 8 karakter.','error');
      if(!(await sipbConfirm('Batalkan transaksi #'+id+'? Stok akan dikembalikan, transaksi tetap disimpan dengan status DIBATALKAN, dan alasan pembatalan tetap dicatat.')))return;
      btn.disabled=true;btn.textContent='Memproses...';
      try{
        await cancelOutgoing(id,reason);
        toast('Transaksi #'+id+' dibatalkan. Stok telah dipulihkan dan riwayat tetap tersimpan.');
        renderApp('riwayat');
      }catch(err){btn.disabled=false;btn.textContent='Batalkan';fail(err)}
    });
  }
  if(page==='barang'){
    const importPersediaan=$('importPersediaan');
    if(importPersediaan) importPersediaan.onclick=async e=>{e.preventDefault();e.stopPropagation();await showImportPersediaanModal()};
    const addBarang=$('addBarang');
    if(addBarang) addBarang.onclick=async e=>{
      e.preventDefault();
      e.stopPropagation();
      try{
        $('content').innerHTML=await barangForm();
        bindForm();
      }catch(err){fail(err)}
    };
    const apply=()=>{
      const q=$('barangSearch').value,cat=$('barangFilter').value,status=$('barangStatus').value;
      let shown=0;
      document.querySelectorAll('#barangTable tbody tr[data-search]').forEach(r=>{
        const archived=r.dataset.archived==='1';
        const statusOk=status==='all'||(status==='archived'?archived:!archived);
        const ok=statusOk&&matchesSearch(r.dataset.search,q)&&(!cat||r.dataset.kategori===cat);
        setTableRowMatch(r,ok);
        if(ok)shown++;
      });
      $('barangCount').textContent=shown+' data';
      refreshTableFilter('barangTable');
    };
    $('barangSearch').oninput=apply;
    $('barangFilter').onchange=apply;
    $('barangStatus').onchange=apply;
    $('barangResetFilters')?.addEventListener('click',()=>{$('barangSearch').value='';$('barangFilter').value='';$('barangStatus').value='active';apply()});
    apply();
    document.querySelectorAll('.edit-barang').forEach(btn=>btn.onclick=async e=>{
      e.preventDefault();
      e.stopPropagation();
      const id=Number(btn.dataset.id);
      if(!id)return;
      btn.disabled=true;
      try{
        $('content').innerHTML=loading('Memuat data barang...');
        const html=await barangForm(id);
        $('content').innerHTML=html;
        bindForm(id);
        window.scrollTo({top:0,behavior:'smooth'});
      }catch(err){
        fail(err);
      }finally{
        btn.disabled=false;
      }
    });
    document.querySelectorAll('.archive-barang').forEach(btn=>btn.onclick=async evt=>{
      evt.preventDefault();evt.stopPropagation();
      const id=Number(btn.dataset.id),wasArchived=btn.dataset.archived==='1';
      if(!id)return;
      const question=wasArchived
        ?'Pulihkan barang ini dari arsip agar dapat digunakan kembali pada transaksi?'
        :'Arsipkan barang ini? Stok aktif harus sudah nol. Riwayat transaksi tidak akan dihapus.';
      if(!(await sipbConfirm(question)))return;
      btn.disabled=true;
      try{
        const {error}=await client.rpc('set_barang_archived',{
          p_barang_id:id,p_is_archived:!wasArchived
        });
        if(error)throw error;
        toast(wasArchived?'Barang berhasil dipulihkan.':'Barang berhasil diarsipkan.');
        renderApp('barang');
      }catch(e){
        btn.disabled=false;
        fail(e);
      }
    });
    document.querySelectorAll('.purge-test-barang').forEach(btn=>btn.onclick=async evt=>{
      evt.preventDefault();evt.stopPropagation();
      const id=Number(btn.dataset.id),name=String(btn.dataset.name||'');
      if(!id||!name)return;
      const typed=await sipbPrompt('PENGHAPUSAN PERMANEN DATA UJI. Ketik persis nama barang berikut untuk melanjutkan:',name);
      if(typed===null||typed===undefined)return;
      if(typed.trim()!==name)return toast('Nama barang tidak sama. Data tidak dihapus.','error');
      if(!(await sipbConfirm('Hapus permanen "'+name+'" beserta penerimaan, Stock Opname, dan baris pengeluaran yang sudah dibatalkan? Pengeluaran aktif harus dibatalkan dahulu. Jejak audit koreksi tetap disimpan. Tindakan ini tidak dapat dibatalkan.')))return;
      btn.disabled=true;btn.textContent='Menghapus...';
      try{
        const {data,error}=await client.rpc('purge_test_barang',{p_barang_id:id,p_confirmation:typed.trim()});
        if(error)throw error;
        toast(data?.message||'Data barang uji berhasil dihapus.');
        renderApp('barang');
      }catch(e){
        btn.disabled=false;btn.textContent='Hapus Data Uji';
        fail(e);
      }
    });
  }
  if(page==='pegawai'){
    const add=$('addPegawai');
    if(add) add.onclick=async()=>{try{$('content').innerHTML=await pegawaiForm();bindPegawaiForm()}catch(e){fail(e)}};
    const apply=()=>{const q=$('pegawaiSearch').value;let shown=0;document.querySelectorAll('#pegawaiTable tbody tr[data-search]').forEach(r=>{const ok=matchesSearch(r.dataset.search,q);setTableRowMatch(r,ok);if(ok)shown++});$('pegawaiCount').textContent=shown+' data';refreshTableFilter('pegawaiTable')};
    $('pegawaiSearch').oninput=apply;
    $('pegawaiResetFilters')?.addEventListener('click',()=>{$('pegawaiSearch').value='';apply()});
    document.querySelectorAll('.edit-pegawai').forEach(btn=>btn.onclick=async evt=>{evt.preventDefault();evt.stopPropagation();try{$('content').innerHTML=loading('Memuat pegawai...');$('content').innerHTML=await pegawaiForm(Number(btn.dataset.id));bindPegawaiForm(Number(btn.dataset.id))}catch(e){fail(e)}});
    document.querySelectorAll('.delete-pegawai').forEach(btn=>btn.onclick=async evt=>{evt.preventDefault();evt.stopPropagation();if(!(await sipbConfirm('Hapus data pegawai ini? Data historis transaksi tetap tersimpan.')))return;btn.disabled=true;const {error}=await client.from('pegawai').delete().eq('id',Number(btn.dataset.id));if(error){btn.disabled=false;return fail(error)}toast('Pegawai berhasil dihapus.');renderApp('pegawai')});
  }
  if(page==='kategori'){
    const addKategori=$('addKategori'); if(addKategori) addKategori.onclick=async e=>{e.preventDefault();e.stopPropagation();const n=await sipbPrompt('Nama kategori baru:');if(!n?.trim())return;const {error}=await client.from('kategori').insert({nama_kategori:n.trim()});if(error)return fail(error);toast('Kategori ditambahkan');renderApp('kategori')};
    document.querySelectorAll('.edit-kat').forEach(btn=>btn.onclick=async evt=>{evt.preventDefault();evt.stopPropagation();const {data,error}=await client.from('kategori').select('*').eq('id',+btn.dataset.id).single();if(error)return fail(error);const n=await sipbPrompt('Nama kategori:',data.nama_kategori);if(!n?.trim())return;const {error:e}=await client.from('kategori').update({nama_kategori:n.trim()}).eq('id',+btn.dataset.id);if(e)return fail(e);toast('Kategori diperbarui');renderApp('kategori')});
    document.querySelectorAll('.delete-kat').forEach(btn=>btn.onclick=async evt=>{evt.preventDefault();evt.stopPropagation();if(!(await sipbConfirm('Hapus kategori ini? Barang yang masih memakai kategori ini dapat mencegah penghapusan.')))return;const {error}=await client.from('kategori').delete().eq('id',+btn.dataset.id);if(error)return fail(error);toast('Kategori dihapus');renderApp('kategori')});
  }
  if(page==='barang_masuk'){
    bindMasukForm().catch(fail);
  }
  if(page==='barang_keluar'){
    bindKeluarForm().catch(fail);
  }
  if(page==='riwayat'){
    $('importPengeluaran')?.addEventListener('click',()=>showKeluarImportModal().catch(fail));
    $('exportPengeluaranCsv')?.addEventListener('click',()=>exportPengeluaran('csv').catch(fail));
    $('exportPengeluaranExcel')?.addEventListener('click',()=>exportPengeluaran('xlsx').catch(fail));
  }
  if(page==='stock_opname'){
    $('addOpname').onclick=async()=>{$('content').innerHTML=await stockOpnameForm();bindOpnameForm()};
    const apply=()=>{
      const q=$('opnameSearch').value,from=$('opnameFrom').value,to=$('opnameTo').value;
      const invalidRange=!!(from&&to&&from>to),warning=$('opnameRangeWarning');
      if(warning){warning.style.display=invalidRange?'block':'none';warning.textContent=invalidRange?'Tanggal awal tidak boleh melewati tanggal akhir. Periksa kembali filter tanggal.':'';}
      let shown=0;
      document.querySelectorAll('#stockOpnameTable tbody tr[data-search]').forEach(r=>{
        const date=r.dataset.date||'',ok=!invalidRange&&matchesSearch(r.dataset.search,q)&&(!from||date>=from)&&(!to||date<=to);
        setTableRowMatch(r,ok);if(ok)shown++;
      });
      const count=$('opnameResultCount');if(count)count.textContent=shown+' data';
      refreshTableFilter('stockOpnameTable');
    };
    ['opnameSearch','opnameFrom','opnameTo'].forEach(id=>{
      const el=$(id);if(el)el.addEventListener(id==='opnameSearch'?'input':'change',apply);
    });
    $('opnameResetFilters')?.addEventListener('click',()=>{['opnameSearch','opnameFrom','opnameTo'].forEach(id=>{if($(id))$(id).value=''});apply()});
    apply();
    $('stockOpnameTable')?.addEventListener('click',async e=>{
      const btn=e.target.closest('.opname-correct');if(!btn)return;
      e.preventDefault();e.stopPropagation();btn.disabled=true;
      try{await showCorrectionModal('OPNAME',Number(btn.dataset.id))}
      catch(err){fail(err)}
      finally{btn.disabled=false}
    });
  }
}

function bindForm(id){
  const back=$('backBarang'),cancel=$('cancelBarang'),save=$('saveBarang');
  if(back)back.onclick=e=>{e.preventDefault();e.stopPropagation();renderApp('barang')};
  if(cancel)cancel.onclick=e=>{e.preventDefault();e.stopPropagation();renderApp('barang')};
  const correctStock=$('correctStock');
  if(correctStock)correctStock.onclick=e=>{e.preventDefault();e.stopPropagation();renderApp('stock_opname')};
  if(save)save.onclick=async e=>{
    e.preventDefault();
    e.stopPropagation();
    const payload={
      kode_barang:$('b_kode').value.trim()||null,
      nama_barang:$('b_nama').value.trim(),
      kategori_id:$('b_kat').value?+$('b_kat').value:null,
      keterangan:$('b_keterangan').value.trim()||null,
      tipe:$('b_tipe').value.trim()||'-',
      merk:$('b_merk').value.trim()||'-',
      satuan:$('b_satuan').value.trim(),
      harga_terakhir:parseAngka($('b_harga').value),
      stok_minimum:parseAngka($('b_min').value)
    };
    if(!payload.nama_barang)return toast('Nama barang wajib diisi.','error');
    if(!payload.kategori_id)return toast('Kategori barang wajib dipilih.','error');
    if(!payload.satuan)return toast('Satuan barang wajib diisi agar identitas barang tidak rancu.','error');
    if(payload.kode_barang&&payload.kode_barang.length>80)return toast('Kode Barang maksimal 80 karakter.','error');
    if(payload.keterangan&&payload.keterangan.length>500)return toast('Keterangan maksimal 500 karakter.','error');
    if(!Number.isFinite(payload.harga_terakhir)||payload.harga_terakhir<0||payload.harga_terakhir>9999999999999)return toast('Harga terakhir harus nol atau berada dalam batas nominal database.','error');
    if(!Number.isInteger(payload.stok_minimum)||payload.stok_minimum<0)return toast('Stok minimum harus bilangan bulat nol atau lebih.','error');
    save.disabled=true;
    save.textContent='Menyimpan...';
    try{
      const duplicate=await findDuplicateBarangIdentity(payload,id);
      if(duplicate)throw new Error(duplicateBarangIdentityMessage(duplicate));
      const q=id?client.from('barang').update(payload).eq('id',id):client.from('barang').insert(payload);
      const {error}=await q;
      if(error)throw error;
      toast(id?'Barang diperbarui':'Barang ditambahkan');
      renderApp('barang');
    }catch(err){
      save.disabled=false;
      save.textContent=id?'Simpan Perubahan':'Simpan Barang';
      fail(err);
    }
  };
}
document.addEventListener('click',e=>{
  const target=e.target.closest('[data-page]');
  if(!target)return;

  // Router hanya boleh menangani navigasi yang memang ditujukan untuk pindah halaman.
  // Input/select/filter/tabel dan tombol aksi halaman tidak boleh pernah diroute ke Dashboard.
  const isTopNav=!!target.closest('.top-nav');
  const isRetry=target.classList.contains('retry');
  const insidePageControls=!!target.closest('.table-tools,.filter-bar,.table-wrap,form,table');
  const isActionButton=!!target.closest('button:not(.retry)');
  const isExplicitPageButton=isActionButton&&!!target.dataset.page;

  // Tombol yang sengaja diberi data-page boleh bernavigasi.
  // Tombol aksi tabel/form dan seluruh filter tetap tidak boleh diroute.
  if(insidePageControls||(!isTopNav&&!isRetry&&!isExplicitPageButton))return;

  e.preventDefault();
  e.stopPropagation();
  const page=target.dataset.page;
  if(page){
    document.querySelectorAll('.top-nav-group .top-submenu').forEach(menu=>{
      menu.style.opacity='0';
      menu.style.visibility='hidden';
      menu.style.pointerEvents='none';
      menu.style.transform='translateY(-6px)';
    });
    document.querySelectorAll('.top-nav-group').forEach(group=>{
      group.style.zIndex='';
    });
    const currentScrollY=window.scrollY;
    renderApp(page,currentScrollY);
  }
});
async function init(){if(!cfg||!cfg.supabaseUrl||!cfg.supabaseAnonKey||cfg.supabaseUrl.includes('YOUR-PROJECT'))return showLogin('Konfigurasi Supabase belum tersedia.');client=window.SIPB_SUPABASE_CLIENT||window.supabase.createClient(cfg.supabaseUrl,cfg.supabaseAnonKey,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}});window.SIPB_SUPABASE_CLIENT=client;client.auth.onAuthStateChange(e=>{if(e==='SIGNED_OUT')showLogin()});const r=await client.auth.getSession();session=r.data.session;if(session)renderApp();else showLogin()}
init()
async function stockOpnameForm(){
  const items=await fetchAllSipbRows('barang','id,nama_barang,satuan,sisa,stok_minimum,kategori:kategori_id(nama_kategori)',q=>q.eq('is_archived',false).order('nama_barang',{ascending:true}).order('id',{ascending:true}));
  const eligible=(items||[]).filter(x=>!String(x.kategori?.nama_kategori||'').toLowerCase().includes('kuasi'));
  return '<section class="card page-card"><div class="section-head"><div><span class="eyebrow">PERSEDIAAN</span><h2>Rekam Stock Opname</h2><p>Catat stok fisik dan biarkan database menghitung selisih serta memperbarui saldo secara atomik.</p></div><button class="ghost" id="backOpname">← Kembali</button></div>'+
    '<div class="alert-box"><strong>Catatan:</strong> barang Kuasi tidak ditampilkan karena saldo Kuasi harus direkonsiliasi melalui batch/serial FIFO.</div>'+
    '<div class="form-grid"><label>Barang <select id="o_barang"><option value="">- Pilih barang -</option>'+
    eligible.map(x=>'<option value="'+x.id+'" data-stock="'+(x.sisa??0)+'">'+esc(x.nama_barang)+' — stok '+(x.sisa??0)+' '+esc(x.satuan||'')+'</option>').join('')+
    '</select></label><label>Stok Sistem <input id="o_sistem" type="text" inputmode="numeric" data-number-format="integer" value="0" readonly></label>'+
    '<label>Stok Fisik <input id="o_fisik" type="text" inputmode="numeric" data-number-format="integer" value="0"></label>'+
    '<label>Tanggal Opname <input id="o_tanggal" type="date" value="'+localDate()+'"></label>'+
    '<label>Petugas <input id="o_petugas" value="'+esc(profile?.nama_lengkap||session?.user?.email||'')+'" required></label>'+
    '<label style="grid-column:1/-1">Keterangan <textarea id="o_keterangan" rows="3" placeholder="Contoh: Hasil pemeriksaan fisik gudang"></textarea></label></div>'+
    '<div class="form-actions"><button class="primary" id="saveOpname">Simpan Stock Opname</button><button class="ghost" id="cancelOpname">Batal</button></div></section>';
}
async function bindOpnameForm(){
  $('backOpname').onclick=()=>renderApp('stock_opname');
  $('cancelOpname').onclick=()=>renderApp('stock_opname');
  $('o_barang').onchange=()=>{const o=$('o_barang').selectedOptions[0];$('o_sistem').value=o?formatAngka(o.dataset.stock||0):''};
  $('saveOpname').onclick=async()=>{
    const id=Number($('o_barang').value),fisik=parseAngka($('o_fisik').value);
    if(!id)return toast('Pilih barang.','error');
    if(!Number.isInteger(fisik)||fisik<0)return toast('Stok fisik harus bilangan bulat nol atau lebih.','error');
    const btn=$('saveOpname');btn.disabled=true;btn.textContent='Menyimpan...';
    try{
      const result=await client.rpc('record_stock_opname',{
        p_tanggal:$('o_tanggal').value,p_barang_id:id,p_stok_fisik:fisik,
        p_keterangan:$('o_keterangan').value.trim()||null,
        p_petugas:$('o_petugas').value.trim()||profile.nama_lengkap||session.user.email
      });
      if(result.error)throw result.error;
      toast('Stock opname berhasil disimpan (#'+(result.data&&result.data.id||'')+').');
      renderApp('stock_opname');
    }catch(e){
      btn.disabled=false;btn.textContent='Simpan Stock Opname';fail(e);
    }
  };
}
async function bindKeluarForm(){
  bindDMYDateInput($('k_tanggal'));
  bindCalendarDatePicker('k_tanggal');
  const [items,pegawai,receipts,outgoingHistory,opnameHistory,kuasiBatches]=await Promise.all([
    fetchAllSipbRows('barang','id,kode_barang,nama_barang,keterangan,satuan,sisa,kategori:kategori_id(id,nama_kategori)',q=>q.eq('is_archived',false).order('nama_barang',{ascending:true}).order('keterangan',{ascending:true,nullsFirst:false}).order('kode_barang',{ascending:true,nullsFirst:false}).order('id',{ascending:true})),
    fetchAllSipbRows('pegawai','id,nama_pegawai,nip,status_pegawai,jabatan,unit_kerja',q=>q.order('nama_pegawai').order('id',{ascending:true})),
    fetchAllSipbRows('barang_masuk','barang_id,jumlah,tanggal_masuk',q=>q.order('tanggal_masuk',{ascending:true}).order('id',{ascending:true})),
    fetchAllSipbRows('transaksi_keluar','id,tanggal_keluar,status,detail_barang_keluar(barang_id,jumlah)',q=>q.order('tanggal_keluar',{ascending:true}).order('id',{ascending:true})),
    fetchAllSipbRows('riwayat_opname','barang_id,tanggal_opname,selisih',q=>q.order('tanggal_opname',{ascending:true}).order('id',{ascending:true})),
    fetchAllSipbRows('stok_kuasi','barang_id,tanggal_masuk,sisa_lembar',q=>q.order('tanggal_masuk',{ascending:true}).order('id',{ascending:true}))
  ]);
  $('backKeluar').onclick=()=>renderApp('dashboard');
  $('cancelKeluar').onclick=()=>renderApp('dashboard');

  const fillPegawai=(selectId,jabatanId,nipId,tujuanId=null)=>{
    const select=$(selectId), jabatan=$(jabatanId), nip=$(nipId), tujuan=tujuanId?$(tujuanId):null;
    if(!select)return;
    const opt=select.selectedOptions[0];
    const person=pegawai.find(p=>String(p.nama_pegawai||'')===String(select.value||''));
    jabatan.value=opt?.dataset.jabatan||person?.jabatan||'';
    nip.value=opt?.dataset.nip||person?.nip||'';
    if(tujuan){tujuan.value=person?.unit_kerja||'';tujuan.dataset.auto=person?.unit_kerja?'1':'0';}
  };
  $('k_penyerah').onchange=()=>fillPegawai('k_penyerah','k_penyerah_jabatan','k_penyerah_nip');
  $('k_penerima').onchange=()=>fillPegawai('k_penerima','k_jabatan','k_nip','k_tujuan');
  $('k_tujuan').oninput=()=>{$('k_tujuan').dataset.auto='0';};
  const accountName=String(profile?.nama_lengkap||profile?.nama_pegawai||session?.user?.email||'').trim();
  if(accountName){
    const normalizeIdentity=value=>String(value||'').normalize('NFD').replace(/[\\u0300-\\u036f]/g,'').trim().toLocaleLowerCase('id-ID').replace(/[^a-z0-9]/g,'');
    const identityCandidates=[profile?.nama_lengkap,profile?.nama_pegawai,profile?.username,session?.user?.email?.split('@')[0]]
      .map(normalizeIdentity).filter(Boolean);
    const profileNip=String(profile?.nip||profile?.nip_pegawai||'').trim();
    const exactMatch=pegawai.find(p=>
      (profileNip&&String(p.nip||'').trim()===profileNip) ||
      identityCandidates.includes(normalizeIdentity(p.nama_pegawai))
    );
    // Jika nama akun dan nama pada master pegawai tidak persis sama,
    // gunakan kecocokan kata yang unik agar Jabatan dan NIP tetap terisi tanpa memilih orang secara sembarang.
    const fuzzyMatches=exactMatch?[]:pegawai.map(p=>{
      const normalized=normalizeIdentity(p.nama_pegawai);
      const score=identityCandidates.reduce((best,candidate)=>{
        if(candidate.length<5||normalized.length<5)return best;
        if(normalized.includes(candidate)||candidate.includes(normalized))return Math.max(best,Math.min(normalized.length,candidate.length));
        const parts=String(p.nama_pegawai||'').toLocaleLowerCase('id-ID').split(/\\s+/).filter(x=>x.length>=3);
        const accountParts=[profile?.nama_lengkap,profile?.username,session?.user?.email?.split('@')[0]].filter(Boolean).join(' ').toLocaleLowerCase('id-ID').split(/\\s+/).filter(x=>x.length>=3);
        const overlap=parts.filter(part=>accountParts.some(x=>x===part)).length;
        return overlap>=2?Math.max(best,overlap*10):best;
      },0);
      return {person:p,score};
    }).filter(x=>x.score>0).sort((a,b)=>b.score-a.score);
    const preferred=exactMatch||(
      fuzzyMatches.length&&(!fuzzyMatches[1]||fuzzyMatches[0].score>fuzzyMatches[1].score)
        ?fuzzyMatches[0].person:null
    );
    if(preferred){
      $('k_penyerah').value=preferred.nama_pegawai;
      fillPegawai('k_penyerah','k_penyerah_jabatan','k_penyerah_nip');
      // Ambil langsung dari baris master pegawai sebagai sumber utama.
      $('k_penyerah_jabatan').value=String(preferred.jabatan||'');
      $('k_penyerah_nip').value=String(preferred.nip||'');
    }else{
      const option=document.createElement('option');
      option.value=accountName;
      option.textContent=accountName;
      option.dataset.nip=profileNip;
      option.dataset.jabatan=String(profile?.jabatan||profile?.jabatan_pegawai||'');
      $('k_penyerah').appendChild(option);
      $('k_penyerah').value=accountName;
      fillPegawai('k_penyerah','k_penyerah_jabatan','k_penyerah_nip');
      if(!$('k_penyerah_jabatan').value)$('k_penyerah_jabatan').value=String(profile?.jabatan||profile?.jabatan_pegawai||'');
      if(!$('k_penyerah_nip').value)$('k_penyerah_nip').value=profileNip;
    }
  }

  const box=$('keluarItems');
  const dateLabel=value=>value?String(value).split('-').reverse().join('/'):'-';
  const ledgerByItem=new Map();
  const ledgerFor=id=>{
    const key=Number(id);
    if(!ledgerByItem.has(key))ledgerByItem.set(key,{incoming:[],outgoing:[],opname:[]});
    return ledgerByItem.get(key);
  };
  (receipts||[]).forEach(r=>{
    ledgerFor(r.barang_id).incoming.push({date:String(r.tanggal_masuk||''),qty:Number(r.jumlah)||0});
  });
  (outgoingHistory||[]).forEach(tx=>{
    if(String(tx.status||'AKTIF').toUpperCase()!=='AKTIF')return;
    (tx.detail_barang_keluar||[]).forEach(d=>{
      ledgerFor(d.barang_id).outgoing.push({date:String(tx.tanggal_keluar||''),qty:Number(d.jumlah)||0});
    });
  });
  (opnameHistory||[]).forEach(r=>{
    ledgerFor(r.barang_id).opname.push({date:String(r.tanggal_opname||''),qty:Number(r.selisih)||0});
  });
  const availabilityFor=(item,date)=>{
    const isKuasi=String(item?.kategori?.nama_kategori||'').toLowerCase().includes('kuasi');
    if(isKuasi){
      const itemRows=(kuasiBatches||[]).filter(r=>Number(r.barang_id)===Number(item?.id));
      const eligible=itemRows.filter(r=>String(r.tanggal_masuk||'')<=date);
      const available=eligible.reduce((sum,r)=>sum+Math.max(0,Number(r.sisa_lembar)||0),0);
      const dates=itemRows.map(r=>String(r.tanggal_masuk||'')).filter(Boolean).sort();
      return {available,firstDate:dates[0]||null,isKuasi:true};
    }
    const ledger=ledgerByItem.get(Number(item?.id))||{incoming:[],outgoing:[],opname:[]};
    const received=ledger.incoming.filter(e=>e.date&&e.date<=date).reduce((n,e)=>n+e.qty,0);
    const added=ledger.opname.filter(e=>e.date&&e.date<date&&e.qty>0).reduce((n,e)=>n+e.qty,0);
    const removed=ledger.opname.filter(e=>e.date&&e.date<date&&e.qty<0).reduce((n,e)=>n+Math.abs(e.qty),0);
    const issued=ledger.outgoing.filter(e=>e.date&&e.date<=date).reduce((n,e)=>n+e.qty,0);
    const firstDate=[...ledger.incoming.filter(e=>e.qty>0).map(e=>e.date),...ledger.opname.filter(e=>e.qty>0).map(e=>e.date)].filter(Boolean).sort()[0]||null;
    return {available:Math.max(0,received+added-removed-issued),firstDate,isKuasi:false};
  };
  const updateSelectedAvailability=row=>{
    const select=row.querySelector('.ki-barang');
    const info=row.querySelector('.ki-selected-info');
    const hint=row.querySelector('.kuasi-hint');
    if(!select?.value)return;
    const item=items.find(x=>Number(x.id)===Number(select.value));
    const opt=select.selectedOptions[0];
    if(!item||!opt)return;
    const date=dateInputToISO($('k_tanggal').value);
    const base='<strong>'+esc(opt.dataset.kode||'Tanpa kode')+'</strong><span>'+esc(item.nama_barang||opt.dataset.nama||'')+'</span>'+
      (item.keterangan?'<small>'+esc(item.keterangan)+'</small>':'')+
      '<em>Stok saat ini: '+esc(opt.dataset.stock||'0')+' '+esc(opt.dataset.unit||'')+'</em>';
    if(!date){
      info.innerHTML=base+'<small>Pilih tanggal keluar untuk melihat ketersediaan tanggal tersebut.</small>';
      if(hint){hint.textContent='';hint.className='kuasi-hint'}
      return;
    }
    const availability=availabilityFor(item,date);
    if(availability.available<=0){
      select.value='';
      const search=row.querySelector('.ki-search');
      if(search)search.value='';
      info.innerHTML='<small class="field-hint">Barang tidak tersedia pada tanggal '+dateLabel(date)+' atau stoknya sudah habis.</small>';
      if(hint){hint.textContent='';hint.className='kuasi-hint'}
      return;
    }
    const notYet=availability.firstDate&&date<availability.firstDate;
    info.innerHTML=base+'<em class="'+(availability.available<1?'warning':'')+'">Tersedia pada '+dateLabel(date)+': '+availability.available+' '+esc(item.satuan||'')+'</em>'+
      (notYet?'<small class="field-hint">Penerimaan pertama: '+dateLabel(availability.firstDate)+'. Barang belum tersedia pada tanggal ini.</small>':'');
    if(hint){
      hint.textContent=availability.isKuasi?'Batch Kuasi tersedia pada '+dateLabel(date)+': '+availability.available+' lembar':'';
      hint.className='kuasi-hint'+(availability.isKuasi&&availability.available<1?' warning':'');
    }
  };
  const refreshSelectedAvailability=()=>{
    box.querySelectorAll('.transaction-row').forEach(row=>{
      updateSelectedAvailability(row);
      updatePicker(row,row.querySelector('.ki-search')?.value||'');
    });
  };
  $('k_tanggal').addEventListener('change',refreshSelectedAvailability);
  $('k_tanggal').addEventListener('blur',refreshSelectedAvailability);
  const syncRemoveButtons=()=>{
    const rows=box.querySelectorAll('.transaction-row');
    const allowRemove=rows.length>1;
    box.querySelectorAll('.remove-item').forEach(btn=>{
      btn.disabled=!allowRemove;
      btn.title=allowRemove?'Hapus baris barang':'Minimal satu barang harus tetap ada';
      btn.setAttribute('aria-label',allowRemove?'Hapus baris barang':'Minimal satu barang harus tetap ada');
    });
  };
  box.addEventListener('click',e=>{
    const btn=e.target.closest('.remove-item');
    if(!btn||btn.disabled)return;
    const row=btn.closest('.transaction-row');
    if(row)row.remove();
    syncRemoveButtons();
  });
  const updatePicker=(row,query='')=>{
    const select=row.querySelector('.ki-barang'), search=row.querySelector('.ki-search'), results=row.querySelector('.ki-results'), info=row.querySelector('.ki-selected-info');
    if(!select||!search||!results)return;
    const q=String(query||'').trim();
    const date=dateInputToISO($('k_tanggal').value);
    const normalizedQuery=normalizeSearchText(q);
    const score=o=>{
      if(!normalizedQuery)return 0;
      const code=normalizeSearchText(o.dataset.kode),name=normalizeSearchText(o.dataset.nama),ket=normalizeSearchText(o.dataset.keterangan);
      if(code===normalizedQuery)return 0;
      if(name===normalizedQuery)return 1;
      if(code.startsWith(normalizedQuery))return 2;
      if(name.startsWith(normalizedQuery))return 3;
      if(matchesSearch(code,normalizedQuery))return 4;
      if(matchesSearch(name,normalizedQuery))return 5;
      if(matchesSearch(ket,normalizedQuery))return 6;
      return 7;
    };
    const matches=date?[...select.options].filter(o=>{
      if(!o.value)return false;
      const item=items.find(x=>Number(x.id)===Number(o.value));
      if(!item||availabilityFor(item,date).available<=0)return false;
      const hay=[o.textContent,o.dataset.kode,o.dataset.nama,o.dataset.keterangan].join(' ');
      return matchesSearch(hay,q);
    }).sort((a,b)=>score(a)-score(b)||idCollator.compare(a.dataset.nama||a.textContent,b.dataset.nama||b.textContent)||idCollator.compare(a.dataset.kode||'',b.dataset.kode||'')||Number(a.value)-Number(b.value)):[];
    results.innerHTML=!date?'<div class="ki-no-result">Pilih tanggal keluar terlebih dahulu.</div>':matches.length?matches.map(o=>'<button type="button" class="ki-result" data-value="'+esc(o.value)+'">'+
      '<strong>'+esc(o.dataset.kode||'Tanpa kode')+'</strong>'+
      '<span>'+esc(o.textContent.replace(/^.*?— /,'').replace(/ — stok.*$/,''))+'</span>'+
      (o.dataset.keterangan?'<small>'+esc(o.dataset.keterangan)+'</small>':'')+
      '<em>Stok '+esc(o.dataset.stock||'0')+' '+esc(o.dataset.unit||'')+'</em>'+
      '</button>').join(''):'<div class="ki-no-result">Barang tidak ditemukan.</div>';
    results.classList.toggle('open',document.activeElement===search||!!q);
    if(!select.value)info.innerHTML='<span class="muted">'+(date?'Belum ada barang dipilih':'Pilih tanggal keluar untuk melihat barang yang tersedia')+'</span>';
  };
  const applySelected=(row,value)=>{
    const select=row.querySelector('.ki-barang'),search=row.querySelector('.ki-search'),results=row.querySelector('.ki-results'),info=row.querySelector('.ki-selected-info');
    const opt=[...select.options].find(o=>o.value===String(value));
    if(!opt)return;
    select.value=String(value);
    search.value='';
    info.innerHTML='<span class="muted">Memeriksa ketersediaan berdasarkan tanggal...</span>';
    results.classList.remove('open');
    updateSelectedAvailability(row);
  };
  const wireRows=()=>{
    box.querySelectorAll('.transaction-row').forEach(row=>{
      const search=row.querySelector('.ki-search'),results=row.querySelector('.ki-results'),clear=row.querySelector('.ki-clear');
      if(!search||search.dataset.wired==='1')return;
      search.dataset.wired='1';
      search.addEventListener('focus',()=>updatePicker(row,search.value));
      search.addEventListener('input',()=>updatePicker(row,search.value));
      results.addEventListener('click',e=>{
        const item=e.target.closest('.ki-result');
        if(item){e.preventDefault();applySelected(row,item.dataset.value);}
      });
      clear.addEventListener('click',()=>{row.querySelector('.ki-barang').value='';search.value='';row.querySelector('.ki-selected-info').innerHTML='<span class="muted">Belum ada barang dipilih</span>';results.classList.remove('open');row.querySelector('.kuasi-hint').textContent='';});
      document.addEventListener('click',e=>{if(!row.contains(e.target))results.classList.remove('open')},{once:false});
      updatePicker(row);
    });
    syncRemoveButtons();
  };
  const add=()=>{box.insertAdjacentHTML('beforeend',keluarItemRow(items));wireRows()};
  add();
  $('addItemKeluar').onclick=add;
  $('saveKeluar').onclick=async()=>{
    const tanggal=dateInputToISO($('k_tanggal').value);
    if(!tanggal)return toast('Tanggal Keluar wajib diisi dengan tanggal yang valid dalam format DD/MM/YYYY.','error');
    const penyerah=$('k_penyerah').value.trim(),penerima=$('k_penerima').value.trim(),tujuan=$('k_tujuan').value.trim();
    if(!penyerah)return toast('Pilih penyerah barang.','error');
    if(!penerima)return toast('Pilih penerima barang.','error');
    if(!tujuan)return toast('Tujuan/ruangan wajib diisi.','error');
    const rows=[...box.querySelectorAll('.transaction-row')].map(row=>({barang_id:Number(row.querySelector('.ki-barang').value),jumlah:parseAngka(row.querySelector('.ki-jumlah').value)})).filter(x=>x.barang_id);
    if(!rows.length)return toast('Tambahkan minimal satu barang.','error');
    for(const x of rows)if(!Number.isInteger(x.jumlah)||x.jumlah<1)return toast('Jumlah barang harus bilangan bulat positif.','error');
    // Identitas transaksi selalu menggunakan barang.id, bukan nama/keterangan.
    // Jika barang yang sama dipilih beberapa kali, gabungkan menjadi satu detail agar
    // stok dan riwayat tidak pernah terpecah menjadi dua identitas.
    const mergedRows=Object.values(rows.reduce((acc,x)=>{
      const key=String(x.barang_id);
      if(!acc[key])acc[key]={barang_id:x.barang_id,jumlah:0};
      acc[key].jumlah+=x.jumlah;
      return acc;
    },{}));
    rows.splice(0,rows.length,...mergedRows);
    const totals={};rows.forEach(x=>{totals[x.barang_id]=(totals[x.barang_id]||0)+x.jumlah});
    for(const id in totals){
      const item=items.find(x=>Number(x.id)===Number(id));
      if(!item)return toast('Data barang tidak ditemukan.','error');
      const availability=availabilityFor(item,tanggal);
      if(totals[id]>availability.available){
        const first=availability.firstDate;
        if(first&&tanggal<first){
          return toast('Pengeluaran ditolak: '+item.nama_barang+' belum tersedia pada '+dateLabel(tanggal)+'. Penerimaan pertama tercatat '+dateLabel(first)+'.','error');
        }
        return toast('Stok '+item.nama_barang+' yang tersedia pada '+dateLabel(tanggal)+' hanya '+availability.available+' '+(item.satuan||'')+'. Diminta '+totals[id]+'.','error');
      }
      if(totals[id]>Number(item.sisa||0))return toast('Stok '+item.nama_barang+' saat ini tidak mencukupi.','error');
    }
    const btn=$('saveKeluar');btn.disabled=true;btn.textContent='Memproses transaksi...';
    try{
      const result=await client.rpc('record_barang_keluar_reconciled',{
        p_tanggal:tanggal,
        p_penyerah_nama:penyerah,
        p_penyerah_jabatan:$('k_penyerah_jabatan').value.trim()||null,
        p_penyerah_nip:$('k_penyerah_nip').value.trim()||null,
        p_penerima_nama:penerima,
        p_penerima_jabatan:$('k_jabatan').value.trim()||null,
        p_penerima_nip:$('k_nip').value.trim()||null,
        p_tujuan_ruangan:tujuan,
        p_jenis_dokumen:'Nota Dinas',p_items:rows
      });
      if(result.error)throw result.error;
      toast('Barang keluar berhasil direkam (#'+(result.data?.id||'')+').');
      renderApp('barang_keluar');
    }catch(e){btn.disabled=false;btn.textContent='Rekam Transaksi & Kurangi Stok';fail(e)}
  };
}
async function bindMasukForm(){
  bindDMYDateInput($('m_tanggal'));
  bindCalendarDatePicker('m_tanggal');
  const existingGoods=await fetchAllSipbRows('barang','id,kode_barang,nama_barang');
  $('backMasuk').onclick=()=>renderApp('dashboard');
  $('cancelMasuk').onclick=()=>renderApp('dashboard');
  $('bulkMasuk')?.addEventListener('click',async()=>{
    try{
      $('content').innerHTML=loading('Memuat daftar barang per kategori...');
      $('content').innerHTML=await barangMasukBatchForm();
      bindMasukBatchForm();
      enhanceTables($('content'));
    }catch(error){fail(error)}
  });
  const toggle=()=>{
    const sel=$('m_barang'), opt=sel.selectedOptions[0];
    const isNew=!sel.value;
     const nama=$('m_nama'),kode=$('m_kode'),katSel=$('m_kat'),tipe=$('m_tipe'),merk=$('m_merk'),satuan=$('m_satuan');
    if(isNew){
      kode.disabled=false;
      kode.readOnly=false;
      nama.disabled=false;
      katSel.disabled=false;
      satuan.disabled=false;
      tipe.readOnly=false;
      merk.readOnly=false;
      if(kode.dataset.auto==='1')kode.value='';
      if(nama.dataset.auto==='1')nama.value='';
      if(katSel.dataset.auto==='1')katSel.value='';
      if(satuan.dataset.auto==='1')satuan.value='';
      if(tipe.dataset.auto==='1')tipe.value='-';
      if(merk.dataset.auto==='1')merk.value='-';
      [kode,nama,katSel,satuan,tipe,merk].forEach(el=>{el.dataset.auto='0'});
    }else{
      kode.value=opt?.dataset.kode||'';
      kode.disabled=false;
      kode.readOnly=true;
      nama.value='';
      nama.disabled=true;
      katSel.value=opt?.dataset.kategori||'';
      katSel.disabled=true;
      satuan.value=opt?.dataset.satuan||'';
      satuan.disabled=true;
      tipe.value=opt?.dataset.tipe||'-';
      tipe.readOnly=true;
      merk.value=opt?.dataset.merk||'-';
      merk.readOnly=true;
      [kode,katSel,satuan,tipe,merk].forEach(el=>{el.dataset.auto='1'});
    }
    const kat=katSel.selectedOptions[0];
    const kuasi=isNew?(kat?.dataset.kuasi==='1'):(opt?.dataset.kuasi==='1');
    $('masukKuasi').style.display=kuasi?'block':'none';
    if(!kuasi){$('m_dus').value='';$('m_awal').value='';$('m_akhir').value=''}
  };
  $('m_barang').onchange=toggle;$('m_kat').onchange=toggle;toggle();
  $('saveMasuk').onclick=async()=>{
    const existing=Number($('m_barang').value)||null,nama=$('m_nama').value.trim(),jumlah=parseAngka($('m_jumlah').value),harga=parseAngka($('m_harga').value);
    if(!jumlah||jumlah<1)return toast('Jumlah harus lebih dari 0.','error');
    if(harga<0||Number.isNaN(harga))return toast('Harga tidak valid.','error');
    const kodeInput=$('m_kode').value.trim();
    const keterangan=$('m_keterangan').value.trim();
    const tanggal=dateInputToISO($('m_tanggal').value);
    if(!existing&&!nama)return toast('Pilih barang atau isi nama barang baru.','error');
    if(!existing&&!Number($('m_kat').value))return toast('Kategori barang baru wajib dipilih.','error');
    if(!existing&&!kodeInput)return toast('Kode Barang wajib diisi untuk barang baru.','error');
    if(keterangan.length>500)return toast('Keterangan maksimal 500 karakter.','error');
    if(!tanggal)return toast('Tanggal Masuk wajib diisi dengan tanggal yang valid dalam format DD/MM/YYYY.','error');
    const selected=$('m_barang').selectedOptions[0];
    const masterKode=String(selected?.dataset.kode||'').trim();
    if(existing&&kodeInput.toLowerCase()!==masterKode.toLowerCase())return toast('Kode Barang tidak boleh diubah dari Barang Masuk.','error');
    if(!existing){
      const duplicate=existingGoods.find(x=>String(x.kode_barang||'').trim().toLocaleLowerCase('id-ID')===kodeInput.toLocaleLowerCase('id-ID'));
      if(duplicate)return toast('Kode Barang sudah digunakan oleh '+duplicate.nama_barang+'.','error');
    }
    const btn=$('saveMasuk');btn.disabled=true;btn.textContent='Memproses transaksi...';
    try{
      const result=await client.rpc('record_barang_masuk',{
        p_barang_id:existing,p_kode_barang:kodeInput||null,p_kategori_id:Number($('m_kat').value)||null,
        p_nama_barang:nama,p_tipe:$('m_tipe').value.trim()||'-',p_merk:$('m_merk').value.trim()||'-',
        p_satuan:$('m_satuan').value.trim()||'PCS',p_jumlah:jumlah,p_harga_satuan:harga,
        p_sumber_dana:$('m_sumber').value,p_tanggal:tanggal,
        p_nama_penyerah:$('m_penyerah').value.trim()||'Pihak ke Tiga',
        p_nama_penerima:$('m_penerima').value.trim()||profile?.nama_lengkap||session.user.email,
        p_keterangan:keterangan||null,
        p_nomor_dus:$('m_dus').value.trim()||null,p_nomor_awal:$('m_awal').value.trim()||null,p_nomor_akhir:$('m_akhir').value.trim()||null
      });
      if(result.error)throw result.error;
      toast('Barang masuk berhasil direkam (#'+(result.data?.id||'')+'). Stok diperbarui atomik.');
      renderApp('barang_masuk');
    }catch(e){btn.disabled=false;btn.textContent='Rekam & Tambah Stok';fail(e)}
  };
}


async function bindPegawaiForm(id=null){
  $('backPegawai').onclick=()=>renderApp('pegawai');
  $('cancelPegawai').onclick=()=>renderApp('pegawai');
  $('savePegawai').onclick=async()=>{
    const payload={nama_pegawai:$('p_nama').value.trim(),nip:$('p_nip').value.trim()||null,status_pegawai:$('p_status').value,jabatan:$('p_jabatan').value.trim()||null,unit_kerja:$('p_unit').value.trim()||null};
    if(!payload.nama_pegawai)return toast('Nama pegawai wajib diisi.','error');
    const btn=$('savePegawai');btn.disabled=true;btn.textContent='Menyimpan...';
    try{
      const q=id?client.from('pegawai').update(payload).eq('id',id):client.from('pegawai').insert(payload);
      const {error}=await q;if(error)throw error;
      toast(id?'Data pegawai diperbarui.':'Pegawai berhasil ditambahkan.');renderApp('pegawai');
    }catch(e){btn.disabled=false;btn.textContent=id?'Simpan Perubahan':'Simpan Pegawai';fail(e)}
  };
}
