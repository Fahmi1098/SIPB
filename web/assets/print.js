(() => {
  const cfg = window.SIPB_CONFIG;
  if (!cfg || !window.supabase) return;

  const printClient = window.SIPB_SUPABASE_CLIENT || window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
  });
  window.SIPB_SUPABASE_CLIENT = printClient;

  const esc = v => String(v ?? '').replace(/[&<>"']/g, m => ({
    '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#039;'
  }[m]));

  const dateText = v => v ? new Intl.DateTimeFormat('id-ID', {
    day:'2-digit', month:'long', year:'numeric'
  }).format(new Date(v)) : '-';

  const shortDate = v => v ? new Intl.DateTimeFormat('id-ID', {
    day:'2-digit', month:'2-digit', year:'numeric'
  }).format(new Date(v)) : '-';

  const dayName = v => v ? new Intl.DateTimeFormat('id-ID', {
    weekday:'long'
  }).format(new Date(v)) : '-';

  const dateWithDay = v => v ? `${dayName(v)}, ${dateText(v)}` : '-';

  const titleCase = s => String(s||'').split(' ').map(x=>x?x.charAt(0).toUpperCase()+x.slice(1):x).join(' ');

  const dateFormalBAST = v => {
    if (!v) return '-';
    const d = new Date(v);
    const dayWords = terbilang(d.getDate());
    const month = new Intl.DateTimeFormat('id-ID', {month:'long'}).format(d);
    const yearWords = terbilang(d.getFullYear());
    const titleWords = s => String(s).split(' ').map(x => x ? x.charAt(0).toUpperCase() + x.slice(1) : x).join(' ');
    return 'Pada hari ini ' + titleWords(dayName(v)) + ' tanggal ' + titleWords(dayWords) + ' ' + titleWords(month) + ' ' + titleWords(yearWords);
  };

  const rupiah = v => new Intl.NumberFormat('id-ID', {
    style:'currency', currency:'IDR', maximumFractionDigits:0
  }).format(Number(v) || 0);

  function printNotice(message) {
    const w=window.opener;
    if(w?.SIPBDialog?.alert){ w.SIPBDialog.alert(message); return; }
    const box=document.createElement('div');
    box.style.cssText='position:fixed;inset:0;display:grid;place-items:center;background:rgba(0,0,0,.35);z-index:99999;font-family:Arial,sans-serif';
    box.innerHTML='<div style="width:min(420px,calc(100vw - 32px));background:#fff;border-radius:14px;padding:22px;box-shadow:0 18px 50px rgba(0,0,0,.25)"><strong style="display:block;font-size:16px;margin-bottom:8px">Pemberitahuan</strong><div style="font-size:14px;line-height:1.5;color:#394b5d">'+esc(message)+'</div><button style="margin-top:16px;border:0;border-radius:9px;padding:9px 16px;background:#0b5cab;color:#fff;font-weight:700;cursor:pointer">OK</button></div>';
    document.body.appendChild(box);
    box.querySelector('button').onclick=()=>box.remove();
  }

  function openPrint(title, body, orientation='portrait', existingWindow=null) {
    const w = existingWindow || window.open('about:blank', '_blank');
    if (!w || w.closed) {
      printNotice('Popup diblokir browser. Izinkan popup untuk mencetak dokumen SIPB.');
      return;
    }

    const html = `<!doctype html><html lang="id"><head><meta charset="utf-8">
      <meta name="viewport" content="width=device-width,initial-scale=1">
      <title>${esc(title)}</title>
      <style>
        @page{size:A4 ${orientation};margin:0}
        @page landscape{size:A4 landscape;margin:0}
        @page bend29{size:A4 landscape;margin:0}
        @page folio{size:21.5cm 33cm;margin:0}
        *{box-sizing:border-box}
        html,body{margin:0;padding:0}
        body{background:#eee;font-family:Arial,Helvetica,sans-serif;color:#111;font-size:12pt;line-height:1.45}
        .sheet{width:210mm;min-height:297mm;margin:0 auto;background:#fff;padding:12mm 20mm 16mm 20mm}
        .sheet.landscape{width:297mm;min-height:210mm;padding:12mm 18mm 14mm 18mm;page:landscape}
        .signature-group{display:block;break-inside:avoid;page-break-inside:avoid}
        .signature-group .sign,.signature-group .sign tr,.signature-group .sign td{break-inside:avoid;page-break-inside:avoid}
        .kop,.kop tr,.kop td{break-inside:avoid;page-break-inside:avoid}
        .data tr{break-inside:avoid;page-break-inside:avoid}
        p{orphans:3;widows:3}
        .sheet.folio{width:21.5cm;min-height:33cm;padding:1.35cm 1.5cm 2.5cm 2cm;page:folio}
        .sheet + .sheet{break-before:page;page-break-before:always}
        .toolbar{position:fixed;right:18px;bottom:18px;z-index:10}
        .toolbar button{border:0;border-radius:8px;padding:10px 16px;background:#0b5cab;color:#fff;font-weight:700;cursor:pointer}
        .kop{width:100%;border-collapse:collapse;margin:0 0 8px}
        .kop td{vertical-align:middle}
        .kop-logo-cell{width:15%;text-align:center;padding-right:4px}
        .kop-text{width:85%;text-align:center;padding:0}
        .logo{width:2.15cm;height:auto;display:block;margin:0 auto}
        .kop-text h4,.kop-text h3,.kop-text h2{margin:0;text-align:center;line-height:1.1;font-family:Arial,Helvetica,sans-serif}
        .kop-text h4{font-size:11.5pt;font-weight:400}
        .kop-text h3{font-size:15.3pt;font-weight:700}
        .kop-text h2{font-size:12.5pt;font-weight:700;margin-top:2px}
        .kop .alamat{display:block;width:100%;font-size:9.5pt;font-weight:400;line-height:1.2;margin:4px 0 0;text-align:center !important}
        .line{border-bottom:3px solid #111;margin:6px 0 18px}
        .line.thin{border-bottom-width:1.5px;margin:4px 0 14px}
        .title{text-align:center;font-size:13pt;font-weight:700;text-decoration:underline;margin:0 0 15px}
        .title.no-underline{text-decoration:none}
        .doc-number{text-align:center;font-size:12pt;font-weight:400;margin:-7px 0 16px}
        .meta{width:100%;border-collapse:collapse;font-size:12pt;margin-bottom:10px}
        .meta td{padding:1px 0;vertical-align:top;text-align:left}
        .meta td:first-child{width:17%}.meta td:nth-child(2){width:2%}
        .meta td:nth-child(3){width:81%}
        .meta-tight td:first-child{width:16%}.meta-tight td:nth-child(2){width:2%}.meta-tight td:nth-child(3){width:82%}
        p{font-size:12pt;line-height:1.5;text-align:justify;margin:0 0 10px}
        .intro{text-align:justify;text-indent:0}
        table.data{width:100%;border-collapse:collapse;margin:10px 0 15px;page-break-inside:auto}
        .data th,.data td{border:1px solid #111;padding:5px 6px;font-size:10.5pt;vertical-align:middle}
        .data th{text-align:center;background:#fff;font-weight:700}
        .data td.center{text-align:center}.data td.right{text-align:right}.data td.left{text-align:left}
        .data thead{display:table-header-group}
        .data tfoot{display:table-footer-group}
        .data th,.data td{overflow-wrap:anywhere}
        .data tr{break-inside:avoid;page-break-inside:avoid}
        .sign{width:100%;border-collapse:collapse;margin-top:18px;text-align:center;break-inside:avoid;page-break-inside:avoid}
        .sign td{border:0;width:50%;vertical-align:top;font-size:11pt}
        .sign-3 td{width:33.333%}
        .sign-left td{text-align:left}
        .space{height:68px}
        .space-sm{height:44px}
        .name{font-weight:700;text-decoration:underline}
        .note{font-size:9.5pt;color:#444;margin-top:8px;text-align:left}
        .status{display:inline-block;padding:2px 7px;border:1px solid #777;border-radius:3px;font-size:10pt;font-weight:700;margin-bottom:6px}
        .form-label{font-weight:700}
        .sheet p.made{display:block;width:100%;text-align:right!important;margin-left:auto;margin-right:0}
        .sheet.bend29-landscape{width:297mm;min-height:210mm;padding:6mm 12mm 6mm 12mm;page:bend29}
        .sheet.bend29-landscape .kop{margin-bottom:3px}
        .sheet.bend29-landscape .logo{width:1.45cm}
        .sheet.bend29-landscape .kop-text h4{font-size:9pt}
        .sheet.bend29-landscape .kop-text h3{font-size:12pt}
        .sheet.bend29-landscape .kop-text h2{font-size:10pt}
        .sheet.bend29-landscape .kop .alamat{font-size:8pt;line-height:1.1;margin-top:2px}
        .sheet.bend29-landscape .line{border-bottom-width:2px;margin:3px 0 6px}
        .sheet.bend29-landscape .bend-head{width:100%}
        .bend29-document{break-inside:avoid;page-break-inside:avoid}
        .bend-made{width:max-content;max-width:100%;margin-left:auto;text-align:left}
        .bend-head{width:100%;border-collapse:collapse;margin-bottom:4px}
        .bend-head td{vertical-align:top;font-size:9.5pt}
        .bend-title{font-size:11pt;font-weight:700;line-height:1.15}
        .bend-subtitle{font-size:10pt;font-weight:700;text-transform:uppercase}
        .bend-model{width:30%;border-collapse:collapse;margin-left:auto}
        .bend-model td,.bend-model th{border:1px solid #111;padding:3px 4px;font-size:8.5pt}
        .bend-model th{text-align:center}
        .bend-model td:first-child{width:38%}
        .bend-meta{width:100%;border-collapse:collapse;margin-top:3px}
        .bend-meta td{padding:0;font-size:9pt}
        .bend-meta td:first-child{width:20%}.bend-meta td:nth-child(2){width:2%}.bend-meta td:nth-child(3){width:78%}
        .bend29-landscape .data{margin:5px 0 5px}
        .bend29-landscape .data th,.bend29-landscape .data td{padding:3px 4px;font-size:8.5pt;line-height:1.15}
        .bend29-tail{break-inside:avoid;page-break-inside:avoid;margin-top:2px}
        .bend29-tail .small{font-size:8.5pt;line-height:1.2;margin:3px 0}
        .bend29-tail .tail-meta{width:100%;border-collapse:collapse;margin-top:4px}
        .bend29-tail .tail-meta td{width:50%;font-size:9pt;vertical-align:top}
        .bend29-sign{width:100%;border-collapse:collapse;margin-top:5px;text-align:center}
        .bend29-sign td{width:33.333%;border:0;vertical-align:top;font-size:9pt;line-height:1.2}
        .bend29-sign .sign-space{height:28px}
        .bast-kuasi-sheet{font-family:'Times New Roman',serif;font-size:11pt;padding:12mm 16mm 14mm;min-height:297mm;color:#000}
        .bast-kuasi-sheet .kop{margin-bottom:18px}
        .kuasi-heading{text-align:center;font-weight:bold;font-size:12pt;line-height:1.3;margin:0 0 22px}
        .kuasi-opening{line-height:1.35;margin:0 7px 38px;text-align:justify;text-justify:inter-word}
        .kuasi-data{width:100%;border-collapse:collapse;margin:0 0 26px;font-size:10pt}
        .kuasi-data th,.kuasi-data td{border:1px solid #000;padding:2px 4px;line-height:1.15}
        .kuasi-data th{text-align:center;font-weight:bold}
        .kuasi-terms{margin:0 6% 22px;line-height:1.3;text-align:justify}
        .kuasi-terms ol{margin:0;padding-left:22px}
        .kuasi-terms li{padding-left:3px;margin-bottom:2px}
        .kuasi-sign{width:100%;border-collapse:collapse;text-align:center;font-weight:bold;font-size:10.5pt;margin-top:18px}
        .kuasi-sign td{width:50%;vertical-align:top;border:0;padding:0 4px}
        .kuasi-sign-space{height:88px}
        .bast-parties{font-size:11pt;line-height:1.4;margin:0 0 9px 22px;padding:0}
        .bast-parties li{padding-left:4px;margin-bottom:4px}
        .bast-closing{break-inside:avoid;page-break-inside:avoid}
        .bast-made-layout{width:100%;border-collapse:collapse;margin:8px 0 0}.bast-made-layout td{width:50%;padding:0;vertical-align:top;font-size:10.5pt}.bast-made-layout .bend-made{width:max-content;max-width:100%;margin-left:auto;text-align:left}
        .bast-closing .sign{margin-top:8px}
        .bast-closing .sign td{font-size:10pt}
        .bast-closing .space-sm{height:36px}
        .made{font-size:11pt;text-align:right;margin:18px 0 0}
        .small{font-size:10pt}
        .terbilang{text-transform:capitalize}
        @media print{
          body{background:#fff}
          .sheet,.sheet.landscape,.sheet.folio,.sheet.bend29-landscape{margin:0;box-shadow:none;width:100%;min-height:0}
          .sheet + .sheet{break-before:page;page-break-before:always}
          .signature-group,.signature-group .sign,.bast-closing,.bend29-document,.bend29-tail{break-inside:avoid!important;page-break-inside:avoid!important}
          .data tr{break-inside:avoid;page-break-inside:avoid}
          .toolbar{display:none}
        }
      </style></head><body>
      <div class="toolbar"><button onclick="window.print()">Cetak Dokumen</button></div>
      ${body}
      <script>window.onload=()=>setTimeout(()=>window.print(),350)<\/script>
    </body></html>`;

    const blob = new Blob([html], { type:'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    w.location.replace(url);
    w.addEventListener('load', () => setTimeout(() => URL.revokeObjectURL(url), 1000), { once:true });
  }

  async function getTransaction(id) {
    const [head, details, allocations] = await Promise.all([
      printClient.from('transaksi_keluar').select('*').eq('id', id).single(),
      printClient.from('detail_barang_keluar').select('id,barang_id,jumlah,nomor_awal,nomor_akhir,nomor_dus').eq('transaksi_keluar_id', id).order('id'),
      printClient.from('transaksi_kuasi_alokasi').select('detail_barang_keluar_id,stok_kuasi_id,jumlah,digit_awal,digit_akhir').eq('transaksi_keluar_id', id).order('id')
    ]);
    if (head.error) throw head.error;
    if (details.error) throw details.error;
    if (allocations.error) throw allocations.error;

    const ids = [...new Set((details.data||[]).map(x=>x.barang_id).filter(Boolean))];
    let barang = [];
    if (ids.length) {
      const q = await printClient.from('barang').select('id,nama_barang,merk,tipe,satuan,harga_terakhir,kategori:kategori_id(nama_kategori)').in('id', ids);
      if (q.error) throw q.error;
      barang = q.data || [];
    }

    // Ambil seluruh alokasi, termasuk yang sudah dibalik saat pembatalan,
    // agar cetak ulang dokumen historis tetap memakai HPP aslinya.
    const detailIds = (details.data||[]).map(x=>x.id).filter(Boolean);
    let fifoAllocations = [];
    if (detailIds.length) {
      const fifoQ = await printClient.from('sipb_fifo_allocations')
        .select('detail_barang_keluar_id,jumlah,harga_satuan,source_type,reversed_at')
        .in('detail_barang_keluar_id', detailIds)
        .eq('source_type', 'BARANG_KELUAR');
      if (fifoQ.error) throw fifoQ.error;
      fifoAllocations = fifoQ.data || [];
    }

    const byId = Object.fromEntries(barang.map(x=>[x.id,x]));
    return {
      head:head.data,
      details:(details.data||[]).map(d=>({...d,barang:byId[d.barang_id]||{}})),
      allocations:allocations.data||[],
      fifoAllocations
    };
  }

  async function getPenyerahIdentity(name) {
    const normalize = value => String(value || '').normalize('NFD')
      .replace(/[\\u0300-\\u036f]/g, '')
      .toLocaleLowerCase('id-ID')
      .replace(/[^a-z0-9]/g, '');
    const key = normalize(name);
    if (!key) return null;
    const q = await printClient.from('pegawai').select('nama_pegawai,nip,jabatan');
    if (q.error) return null;
    const matches = (q.data || []).filter(row => normalize(row.nama_pegawai) === key);
    return matches.length === 1 ? matches[0] : null;
  }

  async function getKepala() {
    const q=await printClient.from('pegawai').select('nama_pegawai,nip,jabatan,status_pegawai')
      .ilike('jabatan','%Kepala UPTD%').limit(1);
    if(q.error) return null;
    return q.data?.[0] || null;
  }

  function kop() {
    const logo = new URL('assets/logo_banten.png', location.href).href;
    return `<table class="kop"><tr>
      <td class="kop-logo-cell"><img class="logo" src="${logo}" alt="Lambang Daerah Provinsi Banten"></td>
      <td class="kop-text">
        <h4>PEMERINTAH PROVINSI BANTEN</h4>
        <h3>BADAN PENDAPATAN DAERAH</h3>
        <h2>UPTD PENGELOLAAN PENDAPATAN DAERAH MALINGPING</h2>
        <div class="alamat">Jl. Baru Simpang - Beyeh KM.03 Kec. Malingping, Kabupaten Lebak, Banten 42391<br>
        Telp. (0252) 5605213 &nbsp;|&nbsp; Email: samsat.malingping.official@gmail.com &nbsp;|&nbsp; Kode Pos 42391</div>
      </td>
    </tr></table><div class="line"></div>`;
  }


  function terbilang(n) {
    n = Math.floor(Math.abs(Number(n)||0));
    const angka=['','satu','dua','tiga','empat','lima','enam','tujuh','delapan','sembilan','sepuluh','sebelas'];
    if(n<12)return angka[n];
    if(n<20)return terbilang(n-10)+' belas';
    if(n<100)return terbilang(Math.floor(n/10))+' puluh'+(n%10?' '+terbilang(n%10):'');
    if(n<200)return 'seratus'+(n%100?' '+terbilang(n-100):'');
    if(n<1000)return terbilang(Math.floor(n/100))+' ratus'+(n%100?' '+terbilang(n%100):'');
    if(n<2000)return 'seribu'+(n%1000?' '+terbilang(n-1000):'');
    if(n<1000000)return terbilang(Math.floor(n/1000))+' ribu'+(n%1000?' '+terbilang(n%1000):'');
    if(n<1000000000)return terbilang(Math.floor(n/1000000))+' juta'+(n%1000000?' '+terbilang(n%1000000):'');
    if(n<1000000000000)return terbilang(Math.floor(n/1000000000))+' miliar'+(n%1000000000?' '+terbilang(n%1000000000):'');
    return terbilang(Math.floor(n/1000000000000))+' triliun'+(n%1000000000000?' '+terbilang(n%1000000000000):'');
  }

  function terbilangRupiah(n) {
    const v=Math.floor(Math.abs(Number(n)||0));
    return (v===0?'nol':terbilang(v))+' rupiah';
  }

  function serial(d) {
    if (d.nomor_awal && d.nomor_akhir) return esc(d.nomor_awal)+' s/d '+esc(d.nomor_akhir);
    return d.nomor_dus ? 'Dus '+esc(d.nomor_dus) : '-';
  }

  function buildFifoCostMap(rows, foreignKey) {
    const map = new Map();
    (rows || []).forEach(row => {
      const key = Number(row?.[foreignKey]);
      if (!Number.isSafeInteger(key) || key <= 0) return;
      const qty = Number(row.jumlah) || 0;
      const price = Number(row.harga_satuan) || 0;
      const current = map.get(key) || { qty:0, value:0 };
      current.qty += qty;
      current.value += qty * price;
      map.set(key, current);
    });
    return map;
  }

  function requireFifoCost(costMap, detailId, expectedQty, context='Barang Keluar') {
    const cost = costMap.get(Number(detailId));
    const qty = Number(expectedQty) || 0;
    if (!cost || cost.qty !== qty) {
      const allocated = cost?.qty || 0;
      throw new Error(
        'Nilai '+context+' tidak dapat dihitung dengan aman: alokasi FIFO untuk detail #'+detailId+
        ' baru mencakup '+allocated+' dari '+qty+' unit. Periksa Kartu Persediaan atau lakukan rekonsiliasi FIFO terlebih dahulu. Dokumen tidak dicetak agar nilainya tidak keliru.'
      );
    }
    return { qty:cost.qty, value:cost.value, unitPrice:cost.value / cost.qty };
  }

  async function printTransaction(id) {
    const printWindow = window.open('', '_blank');
    if (!printWindow) {
      printNotice('Popup diblokir browser. Izinkan popup untuk mencetak dokumen SIPB.');
      return;
    }
    printWindow.document.write('<!doctype html><html><body style="font-family:Arial;padding:30px">Menyiapkan dokumen SIPB...</body></html>');
    try {
      const {head,details,allocations,fifoAllocations}=await getTransaction(id);
      const fifoByDetail=buildFifoCostMap(fifoAllocations,'detail_barang_keluar_id');
      const kepala=await getKepala();
      const active=(head.status||'AKTIF')==='AKTIF';
      const regular=details.filter(d=>!String(d.barang?.kategori?.nama_kategori||'').toLowerCase().includes('kuasi'));
      const kuasi=details.filter(d=>String(d.barang?.kategori?.nama_kategori||'').toLowerCase().includes('kuasi'));
      const no=String(id).padStart(3,'0');
      const from=String(head.penyerah_nama||head.penyerah||head.nama_penyerah||head.penyerah_barang||'').trim()||'-', receiver=String(head.penerima_nama||head.penerima||'').trim()||'-';
      const senderIdentity=await getPenyerahIdentity(from);
      const senderNip=String(head.penyerah_nip||head.nip_penyerah||senderIdentity?.nip||'').trim()||'-';
      const receiverNip=String(head.penerima_nip||head.nip_penerima||'').trim()||'-';
      const fromRoom=head.tujuan_ruangan||'Umum';
      const receiverJob=head.penerima_jabatan||'Penerima Barang';
      const statusMark=active?'':'<p><span class="status">DIBATALKAN</span></p>';
      const notaJenis=kuasi.length&&!regular.length?'Kuasi':regular.length&&!kuasi.length?'Habis Pakai':'Barang';

      const rows=(list,withPrice=false)=>list.map((d,i)=>`<tr>
        <td class="center">${i+1}</td><td>${esc(d.barang?.nama_barang||'-')}</td>
        <td>${esc([d.barang?.merk,d.barang?.tipe].filter(Boolean).join(' ')||'-')}</td>
        <td class="center">${d.jumlah}</td><td class="center">${esc(d.barang?.satuan||'-')}</td>
        ${withPrice?'<td class="right">'+rupiah(d.barang?.harga_terakhir)+'</td>':''}
        <td class="center">${serial(d)}</td></tr>`).join('');

      const nota=`<section class="sheet">${kop()}
        <div class="title no-underline">NOTA DINAS</div>
        <table class="meta meta-tight">
          <tr><td>Yth.</td><td>:</td><td>${esc(kepala?.jabatan||'Kepala UPTD PPD Malingping')}</td></tr>
          <tr><td>Dari</td><td>:</td><td>${esc(fromRoom)}</td></tr>
          <tr><td>Tembusan</td><td>:</td><td>Pengurus Barang Pembantu</td></tr>
          <tr><td>Tanggal</td><td>:</td><td>${dateWithDay(head.tanggal_keluar)}</td></tr>
          <tr><td>Nomor</td><td>:</td><td>000.2.3.1/${no}/UPTD.PPD.MLP/${new Date(head.tanggal_keluar).getFullYear()}</td></tr>
          <tr><td>Sifat</td><td>:</td><td>Biasa</td></tr>
          <tr><td>Lampiran</td><td>:</td><td>1 (satu) lembar</td></tr>
          <tr><td>Hal</td><td>:</td><td>Permintaan Barang ${notaJenis}</td></tr>
        </table>
        <div class="line thin"></div>
        ${statusMark}
        <p class="intro">Sehubungan dengan kebutuhan barang ${notaJenis.toLowerCase()} untuk mendukung kelancaran pelaksanaan tugas pada <b>${esc(head.tujuan_ruangan||'Umum')}</b>, dengan ini disampaikan permintaan barang sebagai berikut:</p>
        <table class="data"><thead><tr><th style="width:7%">NO</th><th>NAMA BARANG</th><th style="width:15%">JUMLAH</th><th style="width:15%">SATUAN</th><th>KETERANGAN</th></tr></thead>
        <tbody>${details.map((d,i)=>`<tr><td class="center">${i+1}</td><td>${esc(d.barang?.nama_barang||'-')}</td><td class="center">${d.jumlah}</td><td class="center">${esc(d.barang?.satuan||'-')}</td><td class="center">${serial(d)}</td></tr>`).join('')}</tbody></table>
        <p>Demikian Nota Dinas ini disampaikan untuk dapat dipergunakan sebagaimana mestinya. Atas perhatian dan tindak lanjutnya, diucapkan terima kasih.</p>
        <div class="signature-group"><table class="sign"><tr><td></td><td>${esc(receiverJob)}</td></tr><tr><td></td><td class="space"></td></tr>
        <tr><td></td><td><span class="name">${esc(receiver.toUpperCase())}</span><br>NIP. ${esc(head.penerima_nip||'-')}</td></tr></table></div>
      </section>`;


      const bastRegular=regular.length?`<section class="sheet">${kop()}
        <div class="title">BERITA ACARA SERAH TERIMA BARANG</div>
        <div class="doc-number">NOMOR : ${no}/BAST/UPTD.PPD.MLP/${new Date(head.tanggal_keluar).getFullYear()}</div>
        ${statusMark}
        <p>${dateFormalBAST(head.tanggal_keluar)} bertempat di UPTD Pengelolaan Pendapatan Daerah Malingping, telah dilaksanakan serah terima barang antara:</p>
        <ol class="bast-parties">
          <li><b>${esc(from)}</b>, dalam hal ini bertindak selaku Pengurus Barang pada UPTD Pengelolaan Pendapatan Daerah Malingping, yang menyerahkan barang.</li>
          <li><b>${esc(receiver)}</b>, dalam hal ini bertindak selaku penerima barang untuk ruangan <b>${esc(head.tujuan_ruangan||'Umum')}</b>.</li>
        </ol>
        <p>Pengurus Barang menyerahkan dan penerima barang menerima barang dengan rincian sebagai berikut:</p>
        <table class="data"><thead><tr><th style="width:7%">NO</th><th>NAMA BARANG</th><th>MEREK / TIPE</th><th style="width:13%">JUMLAH</th><th style="width:13%">SATUAN</th><th>KETERANGAN</th></tr></thead>
        <tbody>${rows(regular)}</tbody></table>
        <div class="bast-closing">
          <p>Barang sebagaimana tercantum dalam daftar di atas telah diserahterimakan sesuai jumlah dan satuan yang tercantum untuk dipergunakan sesuai peruntukannya. Sejak diterimanya barang, penyimpanan dan penggunaannya menjadi tanggung jawab penerima barang.</p>
          <p>Demikian Berita Acara Serah Terima Barang ini dibuat dan ditandatangani dengan sebenarnya untuk dipergunakan sebagaimana mestinya.</p>
          <table class="bast-made-layout"><tr><td></td><td><div class="bend-made">Dibuat di Malingping<br>Tanggal : ${dateWithDay(head.tanggal_keluar)}</div></td></tr></table>
          <div class="signature-group"><table class="sign"><tr>
            <td>Yang Menerima,</td><td>Yang Menyerahkan,</td>
          </tr><tr><td class="space-sm"></td><td class="space-sm"></td></tr>
          <tr><td><span class="name">${esc(receiver.toUpperCase())}</span><br>NIP. ${esc(head.penerima_nip||'-')}</td>
          <td><span class="name">${esc(from.toUpperCase())}</span><br>NIP. ${esc(senderNip)}</td></tr></table></div>
        </div>
      </section>`:'';


      const kuasiDate=new Date(head.tanggal_keluar);
      const kuasiDay=titleCase(dayName(head.tanggal_keluar));
      const kuasiDateWords=titleCase(terbilang(kuasiDate.getDate()));
      const kuasiMonth=titleCase(new Intl.DateTimeFormat('id-ID',{month:'long'}).format(kuasiDate));
      const kuasiYearWords=titleCase(terbilang(kuasiDate.getFullYear()));
      const kuasiDateLine='Pada Hari '+kuasiDay+' Tanggal '+kuasiDateWords+' Bulan '+kuasiMonth+' Tahun '+kuasiYearWords+',';
      const bastKuasi=kuasi.length?`<section class="sheet bast-kuasi-sheet">${kop()}
        <div class="kuasi-heading">BERITA ACARA SERAH TERIMA BARANG<br>UPTD PPD MALINGPING</div>
        <p class="kuasi-opening">${kuasiDateLine} Menyerahkan Barang dari Gudang UPTD PPD Malingping ke ${esc(head.tujuan_ruangan||receiver||"-")}.</p>
        <table class="data kuasi-data"><thead><tr><th>No</th><th>Jenis Barang</th><th>No Dus</th><th>No Rator</th><th>Merk</th><th>Jumlah</th><th>Satuan</th><th>Keterangan</th></tr></thead>
        <tbody>${kuasi.map((d,i)=>{const noDus=d.nomor_dus||'-';const noRator=(d.nomor_awal&&d.nomor_akhir)?(d.nomor_awal+' - '+d.nomor_akhir):'-';return `<tr><td class="center">${i+1}</td><td>${esc(d.barang?.nama_barang||'-')}</td><td class="center">${esc(noDus)}</td><td class="center">${esc(noRator)}</td><td class="center">${esc(d.barang?.merk||'')}</td><td class="center">${Number(d.jumlah)||0}</td><td class="center">${esc(d.barang?.satuan||'-')}</td><td>Barang Kuasi</td></tr>`;}).join('')}</tbody></table>
        <div class="kuasi-terms"><div>Dengan ketentuan sebagai berikut :</div><ol>
          <li>Berita Acara Serah Terima SKPD Ini Sesuai Dengan Nomor Rator yang Tertera di Dalam Dus Atas Dasar Dokumentasi Penyerahan SKPD.;</li>
          <li>Tidak diperkenankan mengalihkan Atau dimanfaatkan yang Bukan Semestinya ;</li>
          <li>Kasir Pelayanan yang Sudah Menerima SKPD Sesuai Poin 1 (satu), bertanggung jawab atas segala kerusakan dan Kehilangan.</li>
        </ol></div>
        <table class="kuasi-sign"><tr><td>Yang Menyerahkan<br>Pengurus Barang Pembantu</td><td>Yang Menerima<br>Koordinator Pelayanan</td></tr>
          <tr><td class="kuasi-sign-space"></td><td class="kuasi-sign-space"></td></tr>
          <tr><td><u>${esc(from.toUpperCase())}</u><br>NIP : ${esc(senderNip)}</td><td><u>${esc(receiver.toUpperCase())}</u><br>NIP : ${esc(receiverNip)}</td></tr></table>
      </section>`:'';


      // BEND29 hanya memuat rincian kuantitas barang; tidak menampilkan harga/nilai.
      const totalQty=details.reduce((sum,d)=>sum+(Number(d.jumlah)||0),0);
      const bendRows=details.map((d,i)=>'<tr><td class="center">'+(i+1)+'</td><td>'+esc(d.barang?.nama_barang||'-')+'</td><td class="center">'+esc(d.barang?.satuan||'-')+'</td><td class="center">'+(Number(d.jumlah)||0)+'</td><td class="center">'+serial(d)+'</td></tr>').join('');
      const bend29='<section class="sheet bend29-landscape"><div class="bend29-document">'+kop()+
        '<table class="bend-head"><tr><td style="width:67%">'+
          '<div class="bend-title">BUKTI BARANG DARI PEMERINTAH PROVINSI BANTEN</div>'+
          '<div class="bend-subtitle">UPTD PENGELOLAAN PENDAPATAN DAERAH MALINGPING</div>'+
          '<table class="bend-meta"><tr><td>GUDANG</td><td>:</td><td>UPTD PPD Malingping</td></tr>'+
          '<tr><td>BUKTI BARANG DARI</td><td>:</td><td>PENGURUS BARANG</td></tr>'+
          '<tr><td>KEPADA</td><td>:</td><td><b>'+esc(head.tujuan_ruangan||'-')+'</b></td></tr></table></td>'+
          '<td style="width:33%"><table class="bend-model"><tr><th colspan="2">MODEL : 29</th></tr>'+
          '<tr><td>Nomor</td><td>'+no+'/BEND29/UPTD.PPD.MLP/'+String(new Date(head.tanggal_keluar).getFullYear())+'</td></tr>'+
          '<tr><td>Tanggal</td><td>'+dateWithDay(head.tanggal_keluar)+'</td></tr></table></td></tr></table>'+
        '<table class="data"><thead><tr><th style="width:7%">NO</th><th>NAMA BARANG</th>'+
          '<th style="width:15%">SATUAN</th><th style="width:13%">JUMLAH</th><th style="width:25%">NOMOR SERI</th></tr></thead>'+
          '<tbody>'+bendRows+'</tbody><tfoot><tr><th colspan="3" class="right">TOTAL JUMLAH</th>'+
          '<th class="center">'+totalQty.toLocaleString('id-ID')+'</th><th></th></tr></tfoot></table>'+
        '<div class="bend29-tail"><table class="tail-meta"><tr>'+
          '<td>Daerah/Unit : <b>'+esc(head.tujuan_ruangan||'-')+'</b><br>Tanggal : '+dateWithDay(head.tanggal_keluar)+'</td>'+
          '<td><div class="bend-made">Dibuat di Malingping<br>Tanggal : '+dateWithDay(head.tanggal_keluar)+'</div></td></tr></table>'+
          '<div class="signature-group"><table class="bend29-sign"><tr><td>Yang Menerima,</td><td>Pengurus Barang,</td>'+
          '<td>Mengetahui,<br>'+esc(kepala?.jabatan||'Kepala UPTD PPD Malingping')+'</td></tr>'+
          '<tr><td class="sign-space"></td><td class="sign-space"></td><td class="sign-space"></td></tr>'+
          '<tr><td><span class="name">'+esc(receiver.toUpperCase())+'</span><br>NIP. '+esc(head.penerima_nip||'-')+'</td>'+
          '<td><span class="name">'+esc(from.toUpperCase())+'</span><br>NIP. '+esc(senderNip)+'</td>'+
          '<td><span class="name">'+esc((kepala?.nama_pegawai||'-').toUpperCase())+'</span><br>NIP. '+esc(kepala?.nip||'-')+'</td>'+
          '</tr></table></div><p class="small" style="margin-top:3px">Rangkap 3 (tiga).</p></div></div></section>';
      openPrint('Dokumen Barang Keluar #'+id,nota+bastRegular+bastKuasi+bend29,'portrait',printWindow);
    } catch(e) {
      try { printWindow.close(); } catch (_) {}
      printNotice('Gagal menyiapkan dokumen: '+(e?.message||e));
    }
  }

  async function printKartu(id) {
    const printWindow = window.open('', '_blank');
    if (!printWindow) {
      printNotice('Popup diblokir browser. Izinkan popup untuk mencetak dokumen SIPB.');
      return;
    }
    printWindow.document.write('<!doctype html><html><body style="font-family:Arial;padding:30px">Menyiapkan kartu persediaan...</body></html>');
    try {
      const [itemQ,masukQ,keluarQ,opnameQ]=await Promise.all([
        printClient.from('barang').select('id,nama_barang,satuan,merk,tipe,sisa,harga_terakhir,kategori:kategori_id(nama_kategori)').eq('id',id).single(),
        printClient.from('barang_masuk').select('id,tanggal_masuk,jumlah,harga_satuan,nama_penyerah,nama_penerima,nomor_awal,nomor_akhir,nomor_dus').eq('barang_id',id).order('tanggal_masuk').order('id'),
        printClient.from('detail_barang_keluar').select('id,jumlah,nomor_awal,nomor_akhir,nomor_dus,transaksi:transaksi_keluar_id(tanggal_keluar,penerima_nama,tujuan_ruangan,status)').eq('barang_id',id).order('id'),
        printClient.from('riwayat_opname').select('id,tanggal_opname,stok_sistem,stok_fisik,selisih,keterangan,petugas').eq('barang_id',id).order('tanggal_opname').order('id')
      ]);
      if(itemQ.error||masukQ.error||keluarQ.error||opnameQ.error) throw itemQ.error||masukQ.error||keluarQ.error||opnameQ.error;
      const item=itemQ.data;
      const isKuasi=String(item.kategori?.nama_kategori||'').toLowerCase().includes('kuasi');
      const activeOutgoing=(keluarQ.data||[]).filter(x=>(x.transaksi?.status||'AKTIF')!=='DIBATALKAN');
      const negativeOpname=(opnameQ.data||[]).filter(x=>Number(x.selisih)<0);
      const detailIds=activeOutgoing.map(x=>x.id).filter(Boolean);
      const opnameIds=negativeOpname.map(x=>x.id).filter(Boolean);
      const [detailAllocQ,opnameAllocQ]=await Promise.all([
        detailIds.length
          ? printClient.from('sipb_fifo_allocations').select('detail_barang_keluar_id,jumlah,harga_satuan,source_type,reversed_at').in('detail_barang_keluar_id',detailIds).eq('source_type','BARANG_KELUAR').is('reversed_at',null)
          : Promise.resolve({data:[],error:null}),
        opnameIds.length
          ? printClient.from('sipb_fifo_allocations').select('riwayat_opname_id,jumlah,harga_satuan,source_type,reversed_at').in('riwayat_opname_id',opnameIds).eq('source_type','OPNAME').is('reversed_at',null)
          : Promise.resolve({data:[],error:null})
      ]);
      if(detailAllocQ.error||opnameAllocQ.error)throw detailAllocQ.error||opnameAllocQ.error;
      const detailCosts=buildFifoCostMap(detailAllocQ.data,'detail_barang_keluar_id');
      const opnameCosts=buildFifoCostMap(opnameAllocQ.data,'riwayat_opname_id');
      const rows=[
        ...(masukQ.data||[]).map(x=>({date:x.tanggal_masuk,id:x.id,type:'MASUK',in:x.jumlah,out:0,price:x.harga_satuan,value:(Number(x.jumlah)||0)*(Number(x.harga_satuan)||0),desc:'Penerimaan dari '+(x.nama_penyerah||'-')+(x.nomor_awal?' · '+x.nomor_awal+' → '+x.nomor_akhir:'' )})),
        ...activeOutgoing.map(x=>{
          const cost=isKuasi
            ?{unitPrice:Number(item.harga_terakhir)||0,value:(Number(x.jumlah)||0)*(Number(item.harga_terakhir)||0)}
            :requireFifoCost(detailCosts,x.id,x.jumlah,'Kartu Persediaan');
          return {date:x.transaksi?.tanggal_keluar,id:x.id,type:'KELUAR',in:0,out:x.jumlah,price:cost.unitPrice,value:cost.value,desc:'Kepada '+(x.transaksi?.penerima_nama||'-')+' · '+(x.transaksi?.tujuan_ruangan||'-')+(x.nomor_awal?' · '+x.nomor_awal+' → '+x.nomor_akhir:'')};
        }),
        ...(opnameQ.data||[]).map(x=>{
          let cost={unitPrice:0,value:0};
          if(Number(x.selisih)<0){
            cost=isKuasi
              ?{unitPrice:Number(item.harga_terakhir)||0,value:Math.abs(Number(x.selisih))*(Number(item.harga_terakhir)||0)}
              :requireFifoCost(opnameCosts,x.id,Math.abs(Number(x.selisih)),'Kartu Persediaan Stock Opname');
          }
          return {date:x.tanggal_opname,id:x.id,type:x.selisih>=0?'OPNAME +':'OPNAME -',in:x.selisih>0?x.selisih:0,out:x.selisih<0?Math.abs(x.selisih):0,price:cost.unitPrice,value:cost.value,desc:'Stok sistem '+x.stok_sistem+' → fisik '+x.stok_fisik+(x.keterangan?' · '+x.keterangan:'')};
        })
      ].sort((a,b)=>String(a.date).localeCompare(String(b.date))||Number(a.id)-Number(b.id));
      let saldo=0;
      const body=rows.map((r,i)=>{saldo+=Number(r.in||0)-Number(r.out||0);return `<tr><td class="center">${i+1}</td><td class="center">${shortDate(r.date)}</td><td class="center">${esc(r.type)}</td><td class="right">${r.in?r.in:'-'}</td><td class="right">${r.out?r.out:'-'}</td><td class="right">${saldo}</td><td class="right">${r.price?rupiah(r.price):'-'}</td><td class="right">${r.value?rupiah(r.value):'-'}</td><td>${esc(r.desc)}</td></tr>`}).join('');
      const html=`<section class="sheet landscape page-landscape">${kop()}
        <div class="title">KARTU PERSEDIAAN BARANG</div>
        <table class="meta"><tr><td>Nama Barang</td><td>:</td><td><b>${esc(item.nama_barang)}</b></td><td style="width:13%">Satuan</td><td>:</td><td>${esc(item.satuan||'-')}</td></tr>
        <tr><td>Merk / Tipe</td><td>:</td><td>${esc([item.merk,item.tipe].filter(Boolean).join(' ')||'-')}</td><td>Saldo Saat Ini</td><td>:</td><td><b>${item.sisa??0}</b></td></tr></table>
        <table class="data"><thead><tr><th>NO</th><th>TANGGAL</th><th>JENIS</th><th>MASUK</th><th>KELUAR</th><th>SALDO</th><th>HARGA SATUAN / HPP</th><th>NILAI MUTASI</th><th>KETERANGAN</th></tr></thead><tbody>${body||'<tr><td colspan="9" class="center">Belum ada mutasi.</td></tr>'}</tbody></table>
        <p class="note">Saldo akhir kartu: ${saldo}. Saldo master barang saat ini: ${item.sisa??0}.</p>
      </section>`;
      openPrint('Kartu Persediaan - '+item.nama_barang,html,'landscape',printWindow);
    }catch(e){try { printWindow.close(); } catch (_) {} printNotice('Gagal menyiapkan kartu persediaan: '+(e?.message||e))}
  }

  function addButton(target, text, handler, cls='ghost') {
    if (!target || target.querySelector('.sipb-print-btn')) return;
    const b=document.createElement('button');
    b.className=cls+' sipb-print-btn';
    b.type='button';
    b.textContent=text;
    b.onclick=handler;
    target.appendChild(b);
  }

  function enhance() {
    document.querySelectorAll('.sipb-inline-print').forEach(btn=>{
      if(btn.dataset.bound) return;
      btn.dataset.bound='1';
      btn.onclick=()=>printTransaction(Number(btn.dataset.id));
    });
    document.querySelectorAll('.cancel-keluar').forEach(btn=>{
      const cell=btn.parentElement;
      if(!cell || cell.querySelector('.sipb-inline-print') || cell.querySelector('.sipb-print-btn')) return;
      const id=Number(btn.dataset.id);
      const p=document.createElement('button');
      p.className='btn-sm sipb-print-btn';
      p.type='button';p.textContent='Cetak';
      p.onclick=()=>printTransaction(id);
      cell.insertBefore(p,btn);
    });
    document.querySelectorAll('#kartuDetail .kartu-detail-card').forEach(card=>{
      const id=Number(card.dataset.id||card.querySelector('[data-barang-id]')?.dataset.barangId);
      if(!id) {
        const title=card.querySelector('h2')?.textContent||'';
        const row=document.querySelector('#kartuTable .view-kartu');
        if(row && document.querySelector('#kartuBarang')?.value) addButton(card.querySelector('.section-head'), 'Cetak Kartu', ()=>printKartu(Number(document.querySelector('#kartuBarang').value)));
      } else addButton(card.querySelector('.section-head'), 'Cetak Kartu', ()=>printKartu(id));
    });
  }

  const observer=new MutationObserver(enhance);
  observer.observe(document.body,{childList:true,subtree:true});
  window.SIPBPrint={transaction:printTransaction,kartu:printKartu};
  setTimeout(enhance,500);
})();